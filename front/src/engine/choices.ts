import { copyShip, startAbility } from "./abilities";
import { follows, mustDiscard, replaceWith } from "./effects";
import { startMainPhase } from "./turn";
import type {
  Action,
  CardId,
  Choice,
  GameEvent,
  GameState,
  InPlayCard,
  PlayerId,
  QueuedEffect,
} from "./types";
import {
  acquireCard,
  destroyBase,
  discardCards,
  moveToDeck,
  playerOf,
  removeFrom,
  scrapCard,
  takeFromOffer,
} from "./zones";

export const ANSWER_FIRST = "Answer the pending choice first";

type PickCardsChoice = Extract<Choice, { kind: "pickCards" }>;

/**
 * Answers or postpones the pending choice, without running the queue. Returns
 * the reason of a refusal, in which case nothing has changed.
 */
export function answer(
  state: GameState,
  action: Action,
  events: GameEvent[],
): string | null {
  const { choice } = state;
  if (!choice) throw new Error("There is no choice to answer");
  if (action.type === "postpone") return postpone(state, choice);

  if (choice.kind === "pickCards" && action.type === "pickCards") {
    const refusal = checkPick(choice, action.cards);
    if (refusal !== null) return refusal;
    pickCards(state, choice, action.cards, events);
    return null;
  }
  if (choice.kind === "option" && action.type === "pickOption") {
    const effects = choice.options[action.index];
    if (!effects) return "This option does not exist";
    // The ability has begun: what the option asks next cannot wait.
    replaceWith(state, { ...takeAsked(state), first: false }, effects);
    return null;
  }
  if (choice.kind === "confirmAbility" && action.type === "confirm") {
    // "Play all" asked this, before queuing the ability.
    state.choice = null;
    const card = cardInPlay(state, choice.player, choice.source);
    startAbility(state, choice.player, card, choice.ability);
    return null;
  }
  if (choice.kind === "pickPlayer" && action.type === "pickPlayer") {
    if (!choice.eligible.includes(action.player))
      return "This player cannot be picked";
    takeAsked(state);
    mustDiscard(state, action.player, events);
    return null;
  }
  if (choice.kind === "destination" && action.type === "pickDestination") {
    // Buying the ship asked this, not a queued effect.
    state.choice = null;
    state.turn.nextShipToTop -= 1;
    if (action.to === "deck")
      moveToDeck(state, choice.player, choice.card, events);
    return null;
  }
  return ANSWER_FIRST;
}

/** Does what the choice is for with the cards picked. */
function pickCards(
  state: GameState,
  { player, purpose }: PickCardsChoice,
  cards: CardId[],
  events: GameEvent[],
): void {
  if (purpose === "forcedDiscard") {
    // The start of the turn asked this, not a queued effect.
    state.choice = null;
    discardCards(state, player, cards, events);
    startMainPhase(state);
    return;
  }
  const asked = takeAsked(state);
  switch (purpose) {
    case "scrap":
      scrapPicked(state, asked, cards, events);
      return;
    case "destroyBase":
      for (const card of cards) destroyBase(state, card, events);
      return;
    case "acquireFree":
      for (const card of cards)
        acquireCard(state, player, card, "deck", events);
      return;
    case "discard":
      discardCards(state, player, cards, events);
      drawAsMany(state, asked, cards);
      return;
    case "copyShip":
      for (const card of cards) {
        const primary = copyShip(state, player, asked.source, card, events);
        replaceWith(state, asked, primary);
      }
      return;
    default:
      purpose satisfies never;
  }
}

/** Ends the pending choice, and takes the effect that asked it off the queue. */
function takeAsked(state: GameState): QueuedEffect {
  const asked = state.queue.shift();
  if (!asked) throw new Error("No effect is waiting for an answer");
  state.choice = null;
  return asked;
}

/** Drops the rest of the ability that is asking, and keeps it for later this turn. */
function postpone(state: GameState, choice: Choice): string | null {
  if (!choice.postponable) return "This choice cannot wait";
  if (choice.kind === "confirmAbility") {
    // The ability has not begun: it is still available, and not queued.
    state.choice = null;
    return null;
  }
  const asked = takeAsked(state);
  while (state.queue[0] && follows(state.queue[0], asked)) state.queue.shift();
  const card = cardInPlay(state, asked.player, asked.source);
  card.abilities[asked.ability] = "available";
  return null;
}

function cardInPlay(
  state: GameState,
  player: PlayerId,
  id: CardId | null,
): InPlayCard {
  const card = playerOf(state, player).inPlay.find((c) => c.id === id);
  if (!card) throw new Error(`Not in play: ${id}`);
  return card;
}

function checkPick(
  { eligible, min, max }: PickCardsChoice,
  cards: CardId[],
): string | null {
  if (cards.some((card) => !eligible.includes(card)))
    return "This card cannot be picked";
  if (new Set(cards).size < cards.length)
    return "A card can be picked only once";
  if (cards.length > max) return "Too many cards picked";
  if (cards.length < min) return "Not enough cards picked";
  return null;
}

function scrapPicked(
  state: GameState,
  asked: QueuedEffect,
  cards: CardId[],
  events: GameEvent[],
): void {
  const { hand, discard } = playerOf(state, asked.player);
  for (const card of cards) {
    if (!removeFrom(hand, card) && !removeFrom(discard, card))
      takeFromOffer(state, card);
    scrapCard(state, asked.player, card, events);
  }
  const { effect } = asked;
  if (effect.kind === "scrapCards" && effect.drawPerCard)
    drawAsMany(state, asked, cards);
}

/** Queues a draw of one card for each card picked. */
function drawAsMany(
  state: GameState,
  asked: QueuedEffect,
  cards: CardId[],
): void {
  if (cards.length > 0)
    replaceWith(state, asked, [{ kind: "draw", amount: cards.length }]);
}
