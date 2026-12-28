import { abilityEffects, playCard, triggerAllies } from "./abilities";
import { defOf, isShip } from "./cards";
import { ANSWER_FIRST, answer } from "./choices";
import { queueAbility, runQueue, sideOf } from "./effects";
import { attackablePlayers, rulesOf, targetableBases } from "./modes/standard";
import { endTurn } from "./turn";
import type {
  AbilityKind,
  AbilityStatus,
  Action,
  ActionResult,
  CardId,
  GameEvent,
  GameState,
  PlayerId,
} from "./types";
import {
  acquireCard,
  cardsOnOffer,
  destroyBase,
  playerOf,
  scrapCard,
} from "./zones";

/** Returns a new state, or the reason of a refusal. Never changes its input. */
export function applyAction(
  state: GameState,
  player: PlayerId,
  action: Action,
): ActionResult {
  if (state.result) return { ok: false, reason: "The game is over" };
  if (state.choice && player !== state.choice.player)
    return { ok: false, reason: ANSWER_FIRST };
  if (!state.choice && player !== state.turn.active)
    return { ok: false, reason: "It is not your turn" };
  const next = structuredClone(state);
  const events: GameEvent[] = [];
  const refusal = perform(next, player, action, events);
  if (refusal !== null) return { ok: false, reason: refusal };
  settle(next, events);
  return { ok: true, state: next, events };
}

/** Runs the queue, and the ally abilities it makes trigger, until nothing is left to do. */
function settle(state: GameState, events: GameEvent[]): void {
  do {
    runQueue(state, events);
    if (state.choice || state.result) return;
    triggerAllies(state);
  } while (state.queue.length > 0);
}

const UNAVAILABLE: Record<Exclude<AbilityStatus, "available">, string> = {
  none: "This card has no such ability",
  waiting: "This ability is waiting for an ally",
  used: "This ability has already been used",
};

/** Changes `state`, or returns the reason of a refusal. */
function perform(
  state: GameState,
  player: PlayerId,
  action: Action,
  events: GameEvent[],
): string | null {
  if (state.choice) return answer(state, action, events);
  switch (action.type) {
    case "playCard":
      if (!playerOf(state, player).hand.includes(action.card))
        return "This card is not in your hand";
      playCard(state, player, action.card, events);
      return null;
    case "useAbility":
      return useAbility(state, player, action.card, action.ability, events);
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

function useAbility(
  state: GameState,
  playerId: PlayerId,
  card: CardId,
  ability: AbilityKind,
  events: GameEvent[],
): string | null {
  const player = playerOf(state, playerId);
  const inPlay = player.inPlay.find((c) => c.id === card);
  if (!inPlay) return "This card is not in play";
  const status = inPlay.abilities[ability];
  if (status !== "available") return UNAVAILABLE[status];
  const effects = abilityEffects(inPlay, ability);
  if (ability === "scrap") {
    // The card leaves play before its effects resolve.
    player.inPlay = player.inPlay.filter((c) => c !== inPlay);
    scrapCard(state, playerId, card, events);
  } else {
    inPlay.abilities[ability] = "used";
  }
  queueAbility(state, playerId, card, ability, effects);
  return null;
}

function buy(
  state: GameState,
  playerId: PlayerId,
  card: CardId,
  events: GameEvent[],
): string | null {
  if (!cardsOnOffer(state).includes(card)) return "This card is not for sale";
  const player = playerOf(state, playerId);
  const { cost } = defOf(card);
  if (player.trade < cost) return "Not enough trade";
  player.trade -= cost;
  acquireCard(state, playerId, card, "discard", events);
  if (state.turn.nextShipToTop > 0 && isShip(card))
    state.choice = {
      kind: "destination",
      player: playerId,
      source: null,
      postponable: false,
      card,
    };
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
