import { playCard } from "./abilities";
import { defOf } from "./cards";
import { runQueue, sideOf } from "./effects";
import { attackablePlayers, rulesOf, targetableBases } from "./modes/standard";
import { endTurn } from "./turn";
import type {
  Action,
  ActionResult,
  CardId,
  GameEvent,
  GameState,
  PlayerId,
} from "./types";
import { acquireCard, destroyBase, isForSale, playerOf } from "./zones";

/** Returns a new state, or the reason of a refusal. Never changes its input. */
export function applyAction(
  state: GameState,
  player: PlayerId,
  action: Action,
): ActionResult {
  if (state.result) return { ok: false, reason: "The game is over" };
  if (player !== state.turn.active)
    return { ok: false, reason: "It is not your turn" };
  const next = structuredClone(state);
  const events: GameEvent[] = [];
  const refusal = perform(next, player, action, events);
  if (refusal !== null) return { ok: false, reason: refusal };
  runQueue(next, events);
  return { ok: true, state: next, events };
}

/** Changes `state`, or returns the reason of a refusal. */
function perform(
  state: GameState,
  player: PlayerId,
  action: Action,
  events: GameEvent[],
): string | null {
  switch (action.type) {
    case "playCard":
      if (!playerOf(state, player).hand.includes(action.card))
        return "This card is not in your hand";
      playCard(state, player, action.card, events);
      return null;
    case "acquire":
      return buy(state, player, action.card, events);
    case "attackPlayer":
      return attackPlayer(state, player, action.target, action.amount, events);
    case "attackBase":
      return attackBase(state, player, action.card, events);
    case "endTurn":
      endTurn(state, events);
      return null;
    default:
      return "This action is not possible yet";
  }
}

function buy(
  state: GameState,
  playerId: PlayerId,
  card: CardId,
  events: GameEvent[],
): string | null {
  if (!isForSale(state, card)) return "This card is not for sale";
  const player = playerOf(state, playerId);
  const { cost } = defOf(card);
  if (player.trade < cost) return "Not enough trade";
  player.trade -= cost;
  acquireCard(state, playerId, card, events);
  return null;
}

function attackPlayer(
  state: GameState,
  playerId: PlayerId,
  target: PlayerId,
  amount: number,
  events: GameEvent[],
): string | null {
  const rules = rulesOf(state.mode);
  if (!rules.attackTargets(state, playerId).includes(target))
    return "This player cannot be attacked";
  if (!attackablePlayers(state, playerId).includes(target))
    return "An outpost is in the way";
  if (!Number.isInteger(amount) || amount <= 0)
    return "This amount is not valid";
  const player = playerOf(state, playerId);
  if (amount > player.combat) return "Not enough combat";
  player.combat -= amount;
  sideOf(state, target).authority -= amount;
  events.push({ type: "attacked", player: playerId, target, amount });
  const winners = rules.winners(state);
  if (winners) {
    state.result = { winners };
    events.push({ type: "won", players: winners });
  }
  return null;
}

function attackBase(
  state: GameState,
  playerId: PlayerId,
  card: CardId,
  events: GameEvent[],
): string | null {
  const isEnemyBase = rulesOf(state.mode)
    .attackTargets(state, playerId)
    .some((id) => playerOf(state, id).inPlay.some((c) => c.id === card));
  if (!isEnemyBase || defOf(card).type !== "base")
    return "This base cannot be attacked";
  if (!targetableBases(state, playerId).includes(card))
    return "An outpost is in the way";
  const player = playerOf(state, playerId);
  const { defense } = defOf(card);
  if (player.combat < defense) return "Not enough combat";
  player.combat -= defense;
  destroyBase(state, card, events);
  return null;
}
