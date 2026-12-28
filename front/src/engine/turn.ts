import { startAbilities } from "./abilities";
import { isShip } from "./cards";
import { rulesOf } from "./modes/standard";
import type { GameEvent, GameState, PlayerId, TurnState } from "./types";
import { drawCards, playerOf } from "./zones";

const CARDS_PER_TURN = 5;

/** The state of a turn that has just begun. */
export function newTurn(number: number, active: PlayerId): TurnState {
  return {
    number,
    active,
    phase: "main",
    played: [],
    nextShipToTop: 0,
    playAll: null,
  };
}

/** Cleans up after the active player, then starts the next player's turn. */
export function endTurn(state: GameState, events: GameEvent[]): void {
  const player = playerOf(state, state.turn.active);
  const ships = player.inPlay.map((card) => card.id).filter(isShip);
  player.discard.push(...player.hand, ...ships);
  player.hand = [];
  player.inPlay = player.inPlay.filter((card) => !isShip(card.id));
  player.trade = 0;
  player.combat = 0;
  drawCards(state, player.id, CARDS_PER_TURN, events);
  startTurn(state, rulesOf(state.mode).nextPlayer(state), events);
}

/** Forced discards come first; the bases wait until they are done. */
function startTurn(
  state: GameState,
  playerId: PlayerId,
  events: GameEvent[],
): void {
  state.turn = newTurn(state.turn.number + 1, playerId);
  events.push({ type: "turnStarted", player: playerId });
  const { hand, pendingDiscards } = playerOf(state, playerId);
  const count = Math.min(pendingDiscards, hand.length);
  if (count === 0) {
    startMainPhase(state);
    return;
  }
  state.turn.phase = "discard";
  state.choice = {
    kind: "pickCards",
    purpose: "forcedDiscard",
    player: playerId,
    source: null,
    eligible: [...hand],
    min: count,
    max: count,
    postponable: false,
  };
}

/** Forgets the discards still due, and lets the active player's bases work. */
export function startMainPhase(state: GameState): void {
  const { active } = state.turn;
  playerOf(state, active).pendingDiscards = 0;
  state.turn.phase = "main";
  startAbilities(state, active);
}
