import {
  hasEffectNow,
  playCard,
  startAbility,
  triggerAllies,
} from "./abilities";
import { defOf, isShip } from "./cards";
import { ANSWER_FIRST, answer } from "./choices";
import { runQueue, sideOf } from "./effects";
import { rulesOf } from "./modes";
import {
  canPlayAll,
  continuePlayAll,
  forgetCardsGone,
  startPlayAll,
} from "./playAll";
import { attackablePlayers, targetableBases } from "./targets";
import { endTurn } from "./turn";
import type {
  AbilityKind,
  AbilityStatus,
  Action,
  ActionResult,
  CardId,
  Choice,
  GameEvent,
  GameState,
  PlayerId,
} from "./types";
import {
  acquireCard,
  cardsOnOffer,
  destroyBase,
  mustAct,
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

/**
 * Runs the queue, the ally abilities it makes trigger, then the next step of
 * "Play all", until nothing is left to do or a choice is pending. A card that
 * leaves the hand while the queue runs must be filtered from `turn.playAll`
 * before the next one is played.
 */
function settle(state: GameState, events: GameEvent[]): void {
  forgetCardsGone(state);
  do {
    do {
      runQueue(state, events);
      if (state.result) state.turn.playAll = null;
      if (state.choice || state.result) return;
      triggerAllies(state);
    } while (state.queue.length > 0);
  } while (continuePlayAll(state, events));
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
    case "playAll":
      return startPlayAll(state);
    case "endTurn":
      endTurn(state, events);
      return null;
    default:
      return "There is no choice to answer";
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
  if (!hasEffectNow(state, playerId, inPlay, ability))
    return "This ability has nothing to act on";
  if (ability === "scrap") {
    // The card leaves play before its effects resolve.
    player.inPlay = player.inPlay.filter((c) => c !== inPlay);
    scrapCard(state, playerId, card, { from: "inPlay", source: null }, events);
  }
  // "Play all" does not offer again what the player has opened.
  if (ability === "primary") inPlay.offered = true;
  startAbility(state, playerId, inPlay, ability);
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
  acquireCard(state, playerId, card, "discard", { paid: cost }, events);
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
  const side = sideOf(state, target);
  const before = side.authority;
  side.authority -= amount;
  const after = Math.max(0, side.authority);
  events.push({
    type: "attacked",
    player: playerId,
    target,
    amount,
    before,
    after,
  });
  if (side.authority <= 0) rules.defeated(state, target, events);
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
  const cause = { by: playerId, using: { combat: defense } };
  destroyBase(state, card, cause, events);
  return null;
}

const ABILITIES: AbilityKind[] = ["primary", "ally", "scrap"];

/**
 * What the player can do now: nothing for one who has to wait, only answers
 * while a choice is pending. An attack on a player is listed with all the
 * combat, or what defeats them if that is less, though other amounts are
 * accepted too.
 */
export function legalActions(state: GameState, player: PlayerId): Action[] {
  if (state.result || player !== mustAct(state)) return [];
  if (state.choice) return legalAnswers(state.choice);
  const { hand, inPlay, trade, combat } = playerOf(state, player);
  const legal: Action[] = hand.map((card) => ({ type: "playCard", card }));
  if (canPlayAll(state)) legal.push({ type: "playAll" });
  for (const card of inPlay)
    for (const ability of ABILITIES)
      if (
        card.abilities[ability] === "available" &&
        hasEffectNow(state, player, card, ability)
      )
        legal.push({ type: "useAbility", card: card.id, ability });
  for (const card of cardsOnOffer(state))
    if (defOf(card).cost <= trade) legal.push({ type: "acquire", card });
  for (const card of targetableBases(state, player))
    if (defOf(card).defense <= combat) legal.push({ type: "attackBase", card });
  if (combat > 0)
    for (const target of attackablePlayers(state, player)) {
      const amount = Math.min(combat, sideOf(state, target).authority);
      legal.push({ type: "attackPlayer", target, amount });
    }
  legal.push({ type: "endTurn" });
  return legal;
}

function legalAnswers(choice: Choice): Action[] {
  const answers = answersTo(choice);
  return choice.postponable ? [...answers, { type: "postpone" }] : answers;
}

function answersTo(choice: Choice): Action[] {
  switch (choice.kind) {
    case "pickCards":
      return picks(choice.eligible, choice.min, choice.max).map((cards) => ({
        type: "pickCards",
        cards,
      }));
    case "option":
      return choice.options.map((_, index) => ({ type: "pickOption", index }));
    case "confirmAbility":
      return [{ type: "confirm" }];
    case "pickPlayer":
      return choice.eligible.map((player) => ({ type: "pickPlayer", player }));
    case "destination":
      return [
        { type: "pickDestination", to: "deck" },
        { type: "pickDestination", to: "discard" },
      ];
  }
}

/** Every way to pick `min` to `max` cards, smallest picks first. */
function picks(cards: CardId[], min: number, max: number): CardId[][] {
  const bySize: CardId[][][] = [];
  for (let size = min; size <= Math.min(max, cards.length); size += 1)
    bySize.push(combinations(cards, size));
  return bySize.flat();
}

function combinations(cards: CardId[], size: number): CardId[][] {
  if (size === 0) return [[]];
  return cards.flatMap((card, index) =>
    combinations(cards.slice(index + 1), size - 1).map((rest) => [
      card,
      ...rest,
    ]),
  );
}
