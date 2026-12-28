import type { Action } from "../../src/engine";
import {
  act,
  createMatch,
  type MatchResult,
  type MatchSetup,
  type MatchState,
} from "../../src/match/match";
import { randomLegal, simulate } from "../engine/simulate";

export { MemoryStorage } from "../../src/match/memoryStorage";

export function setupOf(patch: Partial<MatchSetup> = {}): MatchSetup {
  return {
    id: "m1",
    seed: 1,
    seats: [
      { name: "Ann", kind: "human" },
      { name: "Bob", kind: "human" },
    ],
    undo: "turn",
    ...patch,
  };
}

/** The match of an accepted result; throws the reason of a refusal. */
export function accepted(result: MatchResult): MatchState {
  if (!result.ok) throw new Error(result.reason);
  return result.match;
}

/** Applies actions for whoever must act. */
export function play(match: MatchState, ...actions: Action[]): MatchState {
  return actions.reduce((current, action) => {
    const { choice, turn } = current.state;
    return accepted(act(current, choice?.player ?? turn.active, action));
  }, match);
}

/** A whole random game: the match at its start, then after each action. */
export function randomMatch(seed: number, id = "m1"): MatchState[] {
  const { actions } = simulate(seed, { "0": randomLegal, "1": randomLegal });
  let match = createMatch(setupOf({ id, seed }));
  const matches = [match];
  for (const { player, action } of actions) {
    match = accepted(act(match, player, action));
    matches.push(match);
  }
  return matches;
}
