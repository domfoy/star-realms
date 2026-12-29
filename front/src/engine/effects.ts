import { defOf, isShip } from "./cards";
import { rulesOf } from "./modes";
import { targetableBases } from "./targets";
import type {
  AbilityKind,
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
import { cardInPlay, cardsOnOffer, drawCards, playerOf } from "./zones";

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
    if (canWaitForTargets(state, next)) keepForLater(state, next);
    else resolve(state, next, events);
  }
}

/** Whether an ability is about to begin that could wait, and would do nothing now. */
function canWaitForTargets(state: GameState, queued: QueuedEffect): boolean {
  if (!queued.first || !canWait(queued)) return false;
  const effects = [queued, ...restOfAbility(state, queued)];
  return !effects.some(({ player, source, effect }) =>
    wouldDoSomething(state, player, source, effect),
  );
}

/**
 * Drops the rest of the ability that `queued`, just taken off the queue, belongs
 * to, and keeps it for later this turn. It does not trigger again by itself.
 */
export function keepForLater(state: GameState, queued: QueuedEffect): void {
  state.queue.splice(0, restOfAbility(state, queued).length);
  const card = cardInPlay(state, queued.player, queued.source);
  card.abilities[queued.ability] = "available";
}

/** The effects at the front of the queue that come after `queued` in its ability. */
function restOfAbility(state: GameState, queued: QueuedEffect): QueuedEffect[] {
  const end = state.queue.findIndex((next) => !follows(next, queued));
  return end < 0 ? [...state.queue] : state.queue.slice(0, end);
}

/** Whether resolving this effect of the card `source` would change anything now. */
export function wouldDoSomething(
  state: GameState,
  player: PlayerId,
  source: CardId,
  effect: Effect,
): boolean {
  const some = (effects: Effect[]) =>
    effects.some((e) => wouldDoSomething(state, player, source, e));
  const canDraw = () => {
    const { deck, discard } = playerOf(state, player);
    return deck.length > 0 || discard.length > 0;
  };
  switch (effect.kind) {
    case "gainTrade":
    case "gainCombat":
    case "gainAuthority":
    case "nextShipToTop":
      return true;
    case "draw":
      return canDraw();
    case "drawPerBlobPlayed":
      return countBlobsPlayed(state) > 0 && canDraw();
    case "opponentDiscards":
      return rulesOf(state.mode).attackTargets(state, player).length > 0;
    case "chooseOne":
      return effect.options.some(some);
    case "ifBases":
      return (
        countBases(state, player) >= effect.atLeast && some(effect.effects)
      );
    case "scrapCards":
    case "destroyBase":
    case "acquireShipFree":
    case "copyShip":
    case "discardThenDraw":
      return cardsToPick(state, player, source, effect).length > 0;
  }
}

/** The effects that ask to pick cards. */
type PickEffect = Extract<
  Effect,
  {
    kind:
      | "scrapCards"
      | "destroyBase"
      | "acquireShipFree"
      | "copyShip"
      | "discardThenDraw";
  }
>;

/** The cards that an effect of the card `source` can work on. */
function cardsToPick(
  state: GameState,
  player: PlayerId,
  source: CardId,
  effect: PickEffect,
): CardId[] {
  switch (effect.kind) {
    case "scrapCards":
      return effect.from.flatMap((zone) => cardsIn(state, player, zone));
    case "destroyBase":
      return targetableBases(state, player);
    case "acquireShipFree":
      return cardsOnOffer(state).filter(isShip);
    case "copyShip":
      return shipsToCopy(state, player, source);
    case "discardThenDraw":
      return [...playerOf(state, player).hand];
  }
}

function resolve(
  state: GameState,
  queued: QueuedEffect,
  events: GameEvent[],
): void {
  const { player, source, effect } = queued;
  switch (effect.kind) {
    case "gainTrade":
      playerOf(state, player).trade += effect.amount;
      events.push({
        type: "gained",
        player,
        source,
        resource: "trade",
        amount: effect.amount,
      });
      return;
    case "gainCombat":
      playerOf(state, player).combat += effect.amount;
      events.push({
        type: "gained",
        player,
        source,
        resource: "combat",
        amount: effect.amount,
      });
      return;
    case "gainAuthority": {
      const side = sideOf(state, player);
      const before = side.authority;
      side.authority += effect.amount;
      events.push({
        type: "gained",
        player,
        source,
        resource: "authority",
        amount: effect.amount,
        before,
        after: side.authority,
      });
      return;
    }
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
      else if (others.length === 0)
        mustDiscard(state, target, { by: player, source }, events);
      else
        ask(state, queued, {
          ...askedBy(queued),
          kind: "pickPlayer",
          eligible: opponents,
        });
      return;
    }
    case "scrapCards": {
      const eligible = cardsToPick(state, player, source, effect);
      const { max } = effect;
      const min = effect.optional ? 0 : Math.min(max, eligible.length);
      askForCards(state, queued, "scrap", eligible, min, max);
      return;
    }
    case "destroyBase": {
      const bases = cardsToPick(state, player, source, effect);
      askForCards(state, queued, "destroyBase", bases, 0, 1);
      return;
    }
    case "chooseOne":
      ask(state, queued, {
        ...askedBy(queued),
        kind: "option",
        options: effect.options,
      });
      return;
    case "acquireShipFree": {
      const ships = cardsToPick(state, player, source, effect);
      askForCards(state, queued, "acquireFree", ships, 1, 1);
      return;
    }
    case "nextShipToTop":
      state.turn.nextShipToTop += 1;
      return;
    case "copyShip": {
      const ships = cardsToPick(state, player, source, effect);
      askForCards(state, queued, "copyShip", ships, 1, 1);
      return;
    }
    case "discardThenDraw": {
      const hand = cardsToPick(state, player, source, effect);
      askForCards(state, queued, "discard", hand, 0, effect.max);
      return;
    }
    case "drawPerBlobPlayed":
      drawCards(state, player, countBlobsPlayed(state), events);
      return;
    default:
      effect satisfies never;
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
  queued: QueuedEffect,
): Pick<Choice, "player" | "source" | "postponable"> {
  const { player, source, first } = queued;
  return { player, source, postponable: first && canWait(queued) };
}

/** A ship's primary ability is immediate, and a scrapped card is gone. */
function canWait({ ability, source }: QueuedEffect): boolean {
  return (
    ability === "ally" ||
    (ability === "primary" && defOf(source).type === "base")
  );
}

type PickPurpose = Extract<Choice, { kind: "pickCards" }>["purpose"];

/** Asks to pick cards, or skips the effect when there are none to pick. */
function askForCards(
  state: GameState,
  queued: QueuedEffect,
  purpose: Exclude<PickPurpose, "forcedDiscard">,
  eligible: CardId[],
  min: number,
  max: number,
): void {
  if (eligible.length === 0) skip(state, queued);
  else
    ask(state, queued, {
      ...askedBy(queued),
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

export function mustDiscard(
  state: GameState,
  target: PlayerId,
  cause: { by: PlayerId; source: CardId },
  events: GameEvent[],
): void {
  playerOf(state, target).pendingDiscards += 1;
  events.push({ type: "mustDiscard", player: target, ...cause });
}

/** Puts `effects` at the front of the queue, in the place of `queued`. */
export function replaceWith(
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

function countBases(state: GameState, player: PlayerId): number {
  return playerOf(state, player).inPlay.filter(
    (card) => defOf(card.id).type === "base",
  ).length;
}

/**
 * The ships Stealth Needle can copy: the player's other ships in play, all
 * played this turn since ships leave play at its end. A Needle that has copied
 * nothing has nothing to give.
 */
function shipsToCopy(
  state: GameState,
  player: PlayerId,
  needle: CardId,
): CardId[] {
  return playerOf(state, player)
    .inPlay.filter(
      ({ id, copyOf }) =>
        id !== needle &&
        isShip(id) &&
        (copyOf !== null || defOf(id).id !== "stealthNeedle"),
    )
    .map((card) => card.id);
}

function countBlobsPlayed(state: GameState): number {
  return state.turn.played.filter((card) => card.factions.includes("Blob"))
    .length;
}
