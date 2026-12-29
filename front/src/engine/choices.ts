import { copyShip, startAbility } from "./abilities";
import { keepForLater, mustDiscard, replaceWith } from "./effects";
import { startMainPhase } from "./turn";
import type {
  Action,
  CardId,
  Choice,
  GameEvent,
  GameState,
  PlayerId,
  QueuedEffect,
  ScrapOrigin,
} from "./types";
import {
  acquireCard,
  cardInPlay,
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
    replaceWith(state, takeAsked(state), effects);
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
    const { player: by, source } = takeAsked(state);
    mustDiscard(state, action.player, { by, source }, events);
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
      for (const card of cards)
        destroyBase(
          state,
          card,
          { by: player, using: { card: asked.source } },
          events,
        );
      return;
    case "acquireFree":
      for (const card of cards)
        acquireCard(
          state,
          player,
          card,
          "deck",
          { freeWith: asked.source },
          events,
        );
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

/**
 * Ends the pending choice, and takes the effect that asked it off the queue. Its
 * ability has begun: what takes the place of the effect cannot wait.
 */
function takeAsked(state: GameState): QueuedEffect {
  const asked = state.queue.shift();
  if (!asked) throw new Error("No effect is waiting for an answer");
  state.choice = null;
  return { ...asked, first: false };
}

/** Drops the rest of the ability that is asking, and keeps it for later this turn. */
function postpone(state: GameState, choice: Choice): string | null {
  if (!choice.postponable) return "This choice cannot wait";
  if (choice.kind === "confirmAbility") {
    // The ability has not begun: it is still available, and not queued.
    state.choice = null;
    return null;
  }
  keepForLater(state, takeAsked(state));
  return null;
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
  const { player, source, effect } = asked;
  for (const card of cards) {
    const from = takeToScrap(state, player, card);
    scrapCard(state, player, card, { from, source }, events);
  }
  if (effect.kind === "scrapCards" && effect.drawPerCard)
    drawAsMany(state, asked, cards);
}

/** Takes a card out of its place, and says which it was. */
function takeToScrap(
  state: GameState,
  player: PlayerId,
  card: CardId,
): ScrapOrigin {
  const { hand, discard } = playerOf(state, player);
  if (removeFrom(hand, card)) return "hand";
  if (removeFrom(discard, card)) return "discard";
  takeFromOffer(state, card);
  return "tradeRow";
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
