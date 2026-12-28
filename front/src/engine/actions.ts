import { playCard } from "./abilities";
import { defOf } from "./cards";
import { runQueue } from "./effects";
import { endTurn } from "./turn";
import type {
  Action,
  ActionResult,
  CardId,
  GameEvent,
  GameState,
  PlayerId,
} from "./types";
import { acquireCard, isForSale, playerOf } from "./zones";

/** Returns a new state, or the reason of a refusal. Never changes its input. */
export function applyAction(
  state: GameState,
  player: PlayerId,
  action: Action,
): ActionResult {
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
