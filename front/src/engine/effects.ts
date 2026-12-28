import { defOf, isShip } from "./cards";
import { rulesOf, targetableBases } from "./modes/standard";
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
import { cardsOnOffer, drawCards, playerOf } from "./zones";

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
    case "acquireShipFree": {
      const ships = cardsOnOffer(state).filter(isShip);
      askForCards(state, queued, "acquireFree", ships, 1, 1);
      return;
    }
    case "nextShipToTop":
      state.turn.nextShipToTop += 1;
      return;
    case "copyShip": {
      const ships = shipsToCopy(state, player, queued.source);
      askForCards(state, queued, "copyShip", ships, 1, 1);
      return;
    }
    case "discardThenDraw": {
      const { hand } = playerOf(state, player);
      askForCards(state, queued, "discard", [...hand], 0, effect.max);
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
  state: GameState,
  { player, source, ability, first }: QueuedEffect,
): Pick<Choice, "player" | "source" | "postponable"> {
  const canWait =
    ability === "ally" ||
    (ability === "primary" && defOf(source).type === "base");
  return { player, source, postponable: first && canWait };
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
export function follows(next: QueuedEffect, effect: QueuedEffect): boolean {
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
  events: GameEvent[],
): void {
  playerOf(state, target).pendingDiscards += 1;
  events.push({ type: "mustDiscard", player: target });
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
