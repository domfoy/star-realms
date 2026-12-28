import { ActivePlayers, INVALID_MOVE } from "boardgame.io/core";
import type { Game, Move } from "boardgame.io";
import type { Action, PlayerId } from "../engine";
import {
  act,
  redo,
  undo,
  viewMatch,
  type MatchResult,
  type MatchState,
  type MatchView,
} from "./match";

/** The master holds the match; a client only receives its view of it. */
type G = MatchState | MatchView;

export function isMatchView(g: G): g is MatchView {
  return "game" in g;
}

/**
 * A plain copy of what a move receives: a draft, which the engine cannot clone.
 * The only immer is the one inside boardgame.io, which does not share its
 * `current`, and that of another immer cannot read these drafts in a browser. A
 * copy through JSON needs neither.
 *
 * The result of `JSON.parse` is not checked, and need not be: it is the copy of
 * a value of the same type, made in the same line, and a match or a view is
 * plain JSON, which the copy gives back unchanged.
 */
function withoutDrafts(g: G): G {
  return JSON.parse(JSON.stringify(g));
}

/**
 * Runs a match through boardgame.io. Every rule stays in the match module:
 * `act`, `undo` and `redo` are the only ways to change the match.
 * Clients must be created with one player per seat (`numPlayers`).
 * `onChange` runs before boardgame.io stores the match: it must not throw, and
 * must not send another move before it returns.
 */
export function createMatchGame(
  initial: MatchState,
  onChange: (match: MatchState) => void,
  onRefused: (reason: string) => void,
): Game<G> {
  /** A move calling one of the match functions for the player who made it. */
  function matchMove<Args extends unknown[]>(
    run: (match: MatchState, player: PlayerId, ...args: Args) => MatchResult,
  ): Move<G> {
    return {
      // Only the master has the whole match, so only it can run a move.
      client: false,
      noLimit: true,
      move: ({ G, playerID }, ...args: Args) => {
        const match = withoutDrafts(G);
        if (isMatchView(match)) return INVALID_MOVE;
        const result = run(match, playerID, ...args);
        if (!result.ok) {
          onRefused(result.reason);
          return INVALID_MOVE;
        }
        onChange(result.match);
        return result.match;
      },
    };
  }

  const seats = initial.setup.seats.length;
  return {
    name: "star-realms",
    minPlayers: seats,
    maxPlayers: seats,
    setup: () => initial,
    moves: {
      act: matchMove((match, player, action: Action) =>
        act(match, player, action),
      ),
      undo: matchMove(undo),
      redo: matchMove(redo),
    },
    // The match says who may act, so boardgame.io lets everyone try.
    turn: { activePlayers: ActivePlayers.ALL },
    // A spectator is no player of the match: it sees no hand and cannot act.
    playerView: ({ G, playerID }) =>
      isMatchView(G) ? G : viewMatch(G, playerID ?? ""),
    endIf: ({ G }) =>
      (isMatchView(G) ? G.game.result : G.state.result) ?? undefined,
    // boardgame.io's own undo and events would bypass the three moves.
    disableUndo: true,
    events: {
      endTurn: false,
      pass: false,
      endPhase: false,
      setPhase: false,
      endGame: false,
      setActivePlayers: false,
      endStage: false,
      setStage: false,
    },
  };
}
