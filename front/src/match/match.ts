import { applyAction, createGame, playersAllowed, viewFor } from "../engine";
import type {
  Action,
  GameEvent,
  GameMode,
  GameState,
  GameView,
  PlayerId,
} from "../engine";

export interface Seat {
  name: string;
  kind: "human" | "computer";
}

export interface MatchSetup {
  id: string;
  mode: GameMode;
  seed: number;
  seats: Seat[]; // seat n is player `${n}`
  undo: "turn" | "off";
}

export interface Step {
  player: PlayerId;
  action: Action;
}

export interface LogEntry {
  turn: number;
  event: GameEvent;
}

/** The match before a step. */
interface Snapshot {
  state: GameState;
  actionCount: number;
  logLength: number;
}

/** Plain JSON, never mutated: snapshots share earlier states. */
export interface MatchState {
  setup: MatchSetup;
  state: GameState;
  actions: Step[];
  log: LogEntry[];
  past: Snapshot[]; // this turn since the last knock-out, oldest first
  future: Step[]; // undone steps, next to redo first
}

/** What one player may see of the match. */
export interface MatchView {
  setup: Omit<MatchSetup, "seed">;
  game: GameView;
  log: LogEntry[];
  canUndo: boolean;
  canRedo: boolean;
}

export type MatchResult =
  | { ok: true; match: MatchState }
  | { ok: false; reason: string };

/** Why no match can be made of this setup, or null. */
export function setupProblem(setup: MatchSetup): string | null {
  const { mode, seats } = setup;
  const { min, max } = playersAllowed(mode);
  if (seats.length < min || seats.length > max) {
    const range = min === max ? `${min}` : `${min} to ${max}`;
    return `This mode is for ${range} players`;
  }
  if (!seats.some((seat) => seat.kind === "human"))
    return "A game needs at least one person";
  return null;
}

/** Throws when the setup has a problem. */
export function createMatch(setup: MatchSetup): MatchState {
  const problem = setupProblem(setup);
  if (problem !== null) throw new Error(problem);
  const playerIds = setup.seats.map((_, seat) => String(seat));
  return {
    setup,
    state: createGame({ mode: setup.mode, playerIds }, setup.seed),
    actions: [],
    log: [],
    past: [],
    future: [],
  };
}

/** Returns a new match, or the reason of a refusal. Never changes its input. */
export function act(
  match: MatchState,
  player: PlayerId,
  action: Action,
): MatchResult {
  return advance(match, { player, action }, []);
}

/** Takes back the last step of the current turn. */
export function undo(match: MatchState, player: PlayerId): MatchResult {
  const reason = undoRefusal(match, player);
  if (reason !== null) return { ok: false, reason };
  const last = match.past.at(-1);
  if (!last) return { ok: false, reason: "Nothing to undo" };
  return {
    ok: true,
    match: {
      setup: match.setup,
      state: last.state,
      actions: match.actions.slice(0, last.actionCount),
      log: match.log.slice(0, last.logLength),
      past: match.past.slice(0, -1),
      future: [...match.actions.slice(last.actionCount), ...match.future],
    },
  };
}

/** Plays again the last step taken back. */
export function redo(match: MatchState, player: PlayerId): MatchResult {
  const reason = undoRefusal(match, player);
  if (reason !== null) return { ok: false, reason };
  const [next, ...rest] = match.future;
  if (!next) return { ok: false, reason: "Nothing to redo" };
  return advance(match, next, rest);
}

export function viewMatch(match: MatchState, player: PlayerId): MatchView {
  const { id, mode, seats, undo: undoSetting } = match.setup;
  const allowed = undoRefusal(match, player) === null;
  return {
    setup: { id, mode, seats, undo: undoSetting },
    game: viewFor(match.state, player),
    log: match.log,
    canUndo: allowed && match.past.length > 0,
    canRedo: allowed && match.future.length > 0,
  };
}

/**
 * Applies a step, leaving `future` to redo unless the turn or game is over, or
 * someone has been knocked out: their cards are now public, so undoing would
 * let a player look at them and take the attack back.
 */
function advance(match: MatchState, step: Step, future: Step[]): MatchResult {
  const { setup, state: before, actions, log, past } = match;
  const result = applyAction(before, step.player, step.action);
  if (!result.ok) return result;
  const { state, events } = result;
  const closed =
    state.result !== null ||
    state.turn.number !== before.turn.number ||
    events.some((event) => event.type === "eliminated");
  const snapshot: Snapshot = {
    state: before,
    actionCount: actions.length,
    logLength: log.length,
  };
  return {
    ok: true,
    match: {
      setup,
      state,
      actions: [...actions, step],
      log: [...log, ...logEntries(before, state, events)],
      past: closed ? [] : [...past, snapshot],
      future: closed ? [] : future,
    },
  };
}

/** Events up to "turnStarted" belong to the turn that is ending. */
function logEntries(
  before: GameState,
  after: GameState,
  events: GameEvent[],
): LogEntry[] {
  let turn = before.turn.number;
  return events.map((event) => {
    if (event.type === "turnStarted") turn = after.turn.number;
    return { turn, event };
  });
}

/** Why this player may neither undo nor redo now, or null. */
function undoRefusal(match: MatchState, player: PlayerId): string | null {
  const { setup, state } = match;
  if (setup.undo === "off") return "Undo is switched off for this game";
  if (player !== state.turn.active) return "It is not your turn";
  const seat = setup.seats[state.players.findIndex((p) => p.id === player)];
  if (seat?.kind !== "human") return "The computer cannot undo";
  return null;
}
