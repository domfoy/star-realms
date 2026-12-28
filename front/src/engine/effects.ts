import { defOf } from "./cards";
import type {
  AbilityKind,
  CardId,
  Effect,
  GameEvent,
  GameState,
  PlayerId,
  QueuedEffect,
  SideState,
} from "./types";
import { drawCards, playerOf } from "./zones";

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
    default:
      throw new Error(`Unsupported effect: ${effect.kind}`);
  }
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
