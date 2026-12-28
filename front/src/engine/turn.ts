import { startAbilities } from "./abilities";
import { defOf } from "./cards";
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
  const isShip = (card: { id: string }) => defOf(card.id).type === "ship";
  const ships = player.inPlay.filter(isShip).map((card) => card.id);
  player.discard.push(...player.hand, ...ships);
  player.hand = [];
  player.inPlay = player.inPlay.filter((card) => !isShip(card));
  player.trade = 0;
  player.combat = 0;
  drawCards(state, player.id, CARDS_PER_TURN, events);
  startTurn(state, rulesOf(state.mode).nextPlayer(state), events);
}

function startTurn(
  state: GameState,
  player: PlayerId,
  events: GameEvent[],
): void {
  state.turn = newTurn(state.turn.number + 1, player);
  events.push({ type: "turnStarted", player });
  startAbilities(state, player);
}
