import { defOf } from "./cards";
import { rulesOf, targetableBases } from "./modes/standard";
import type {
  AbilityKind,
  Action,
  CardId,
  Choice,
  Effect,
  GameEvent,
  GameState,
  PlayerId,
  QueuedEffect,
  SideState,
  Zone,
} from "./types";
import {
  destroyBase,
  drawCards,
  playerOf,
  removeFrom,
  scrapCard,
  takeFromOffer,
} from "./zones";

export const ANSWER_FIRST = "Answer the pending choice first";

export function sideOf(state: GameState, player: PlayerId): SideState {
  const side = state.sides.find((s) => s.players.includes(player));
  if (!side) throw new Error(`Player without a side: ${player}`);
  return side;
}

/** Adds the effects of an ability at the end of the queue. */
export function queueAbility(
  state: GameState,
  player: PlayerId,
  source: CardId,
  ability: AbilityKind,
  effects: Effect[],
): void {
  effects.forEach((effect, index) => {
    // Card definitions share effect objects: the state must own its copy.
    const copy = structuredClone(effect);
    const first = index === 0;
    state.queue.push({ player, source, ability, effect: copy, first });
  });
}

/** Resolves effects in order until the queue is empty, or a choice or the end of the game stops it. */
export function runQueue(state: GameState, events: GameEvent[]): void {
  while (!state.choice && !state.result) {
    const next = state.queue.shift();
    if (!next) return;
    resolve(state, next, events);
  }
}

function resolve(
  state: GameState,
  queued: QueuedEffect,
  events: GameEvent[],
): void {
  const { player, effect } = queued;
  switch (effect.kind) {
    case "gainTrade":
      playerOf(state, player).trade += effect.amount;
      events.push(gained(queued, "trade", effect.amount));
      return;
    case "gainCombat":
      playerOf(state, player).combat += effect.amount;
      events.push(gained(queued, "combat", effect.amount));
      return;
    case "gainAuthority":
      sideOf(state, player).authority += effect.amount;
      events.push(gained(queued, "authority", effect.amount));
      return;
    case "draw":
      drawCards(state, player, effect.amount, events);
      return;
    case "ifBases":
      if (countBases(state, player) >= effect.atLeast)
        replaceWith(state, queued, effect.effects);
      return;
    case "opponentDiscards": {
      const opponents = rulesOf(state.mode).attackTargets(state, player);
      const [target, ...others] = opponents;
      if (target === undefined) skip(state, queued);
      else if (others.length === 0) mustDiscard(state, target, events);
      else
        ask(state, queued, {
          ...askedBy(state, queued),
          kind: "pickPlayer",
          eligible: opponents,
        });
      return;
    }
    case "scrapCards": {
      const eligible = effect.from.flatMap((zone) =>
        cardsIn(state, player, zone),
      );
      const { max } = effect;
      const min = effect.optional ? 0 : Math.min(max, eligible.length);
      askForCards(state, queued, "scrap", eligible, min, max);
      return;
    }
    case "destroyBase":
      askForCards(
        state,
        queued,
        "destroyBase",
        targetableBases(state, player),
        0,
        1,
      );
      return;
    case "chooseOne":
      ask(state, queued, {
        ...askedBy(state, queued),
        kind: "option",
        options: effect.options,
      });
      return;
    default:
      throw new Error(`Unsupported effect: ${effect.kind}`);
  }
}

/**
 * Asks the player something. The effect goes back to the front of the queue
 * until it is answered or postponed.
 */
function ask(state: GameState, queued: QueuedEffect, choice: Choice): void {
  state.queue.unshift(queued);
  state.choice = choice;
}

/** Who is asked, for which card, and whether the answer can wait. */
function askedBy(
  state: GameState,
  { player, source, ability, first }: QueuedEffect,
): Pick<Choice, "player" | "source" | "postponable"> {
  const canWait =
    ability === "ally" ||
    (ability === "primary" && defOf(source).type === "base");
  return { player, source, postponable: first && canWait };
}

/** Asks to pick cards, or skips the effect when there are none to pick. */
function askForCards(
  state: GameState,
  queued: QueuedEffect,
  purpose: "scrap" | "destroyBase",
  eligible: CardId[],
  min: number,
  max: number,
): void {
  if (eligible.length === 0) skip(state, queued);
  else
    ask(state, queued, {
      ...askedBy(state, queued),
      kind: "pickCards",
      purpose,
      eligible,
      min,
      max,
    });
}

/** Leaves out an effect without a target: the next one of its ability takes its rank. */
function skip(state: GameState, skipped: QueuedEffect): void {
  const next = state.queue[0];
  if (next && follows(next, skipped)) next.first = skipped.first;
}

/** Whether `next`, queued right behind `effect`, belongs to the same use of an ability. */
function follows(next: QueuedEffect, effect: QueuedEffect): boolean {
  return (
    !next.first &&
    next.player === effect.player &&
    next.source === effect.source &&
    next.ability === effect.ability
  );
}

function cardsIn(state: GameState, player: PlayerId, zone: Zone): CardId[] {
  return zone === "tradeRow"
    ? state.tradeRow.filter((card) => card !== null)
    : playerOf(state, player)[zone];
}

function mustDiscard(
  state: GameState,
  target: PlayerId,
  events: GameEvent[],
): void {
  playerOf(state, target).pendingDiscards += 1;
  events.push({ type: "mustDiscard", player: target });
}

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
    const asked = takeAsked(state);
    if (choice.purpose === "scrap")
      scrapPicked(state, asked, action.cards, events);
    else if (choice.purpose === "destroyBase")
      for (const card of action.cards) destroyBase(state, card, events);
    else throw new Error(`Unsupported choice: ${choice.purpose}`);
    return null;
  }
  if (choice.kind === "option" && action.type === "pickOption") {
    const effects = choice.options[action.index];
    if (!effects) return "This option does not exist";
    // The ability has begun: what the option asks next cannot wait.
    replaceWith(state, { ...takeAsked(state), first: false }, effects);
    return null;
  }
  if (choice.kind === "pickPlayer" && action.type === "pickPlayer") {
    if (!choice.eligible.includes(action.player))
      return "This player cannot be picked";
    takeAsked(state);
    mustDiscard(state, action.player, events);
    return null;
  }
  return ANSWER_FIRST;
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
  const asked = takeAsked(state);
  while (state.queue[0] && follows(state.queue[0], asked)) state.queue.shift();
  const card = playerOf(state, asked.player).inPlay.find(
    (c) => c.id === asked.source,
  );
  if (!card) throw new Error(`Not in play: ${asked.source}`);
  card.abilities[asked.ability] = "available";
  return null;
}

function checkPick(
  { eligible, min, max }: { eligible: CardId[]; min: number; max: number },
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
  if (effect.kind === "scrapCards" && effect.drawPerCard && cards.length > 0)
    replaceWith(state, asked, [{ kind: "draw", amount: cards.length }]);
}

/** Puts `effects` at the front of the queue, in the place of `queued`. */
function replaceWith(
  state: GameState,
  queued: QueuedEffect,
  effects: Effect[],
): void {
  state.queue.unshift(
    ...effects.map((effect, index) => ({
      ...queued,
      effect,
      first: queued.first && index === 0,
    })),
  );
}

function gained(
  { player, source }: QueuedEffect,
  resource: "trade" | "combat" | "authority",
  amount: number,
): GameEvent {
  return { type: "gained", player, source, resource, amount };
}

function countBases(state: GameState, player: PlayerId): number {
  return playerOf(state, player).inPlay.filter(
    (card) => defOf(card.id).type === "base",
  ).length;
}
