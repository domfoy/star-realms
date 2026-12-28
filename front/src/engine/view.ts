import { legalActions } from "./actions";
import { attackablePlayers } from "./modes/standard";
import { canPlayAll } from "./playAll";
import type {
  GameState,
  GameView,
  MainButton,
  PlayerId,
  PlayerState,
  PlayerView,
} from "./types";
import { mustAct, playerOf } from "./zones";

/** What `player` may see. It shares nothing with the state. */
export function viewFor(state: GameState, player: PlayerId): GameView {
  const { turn, choice } = state;
  const view: GameView = {
    you: player,
    active: turn.active,
    turnNumber: turn.number,
    phase: turn.phase,
    players: state.players.map((seat) => playerView(state, seat, player)),
    tradeRow: state.tradeRow,
    tradeDeckCount: state.tradeDeck.length,
    explorer: state.explorers[0] ?? null,
    explorerCount: state.explorers.length,
    scrapHeap: state.scrapHeap,
    choice: choice?.player === player ? choice : null,
    waitingFor: mustAct(state),
    legal: legalActions(state, player),
    mainButton: mainButton(state, player),
    result: state.result,
  };
  return structuredClone(view);
}

function playerView(
  state: GameState,
  seat: PlayerState,
  viewer: PlayerId,
): PlayerView {
  const side = state.sides.findIndex((s) => s.players.includes(seat.id));
  return {
    id: seat.id,
    side,
    authority: state.sides[side]?.authority ?? 0,
    trade: seat.trade,
    combat: seat.combat,
    hand: seat.id === viewer ? seat.hand : null,
    handCount: seat.hand.length,
    deckCount: seat.deck.length,
    discard: seat.discard,
    inPlay: seat.inPlay,
    pendingDiscards: seat.pendingDiscards,
  };
}

/** What the main button does. A pending choice has its own buttons. */
function mainButton(state: GameState, player: PlayerId): MainButton | null {
  if (state.result || state.choice || state.turn.active !== player) return null;
  if (canPlayAll(state)) return "playAll";
  const canAttack =
    playerOf(state, player).combat > 0 &&
    attackablePlayers(state, player).length > 0;
  return canAttack ? "attack" : "endTurn";
}
