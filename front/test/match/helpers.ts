import type { Action } from "../../src/engine";
import {
  act,
  createMatch,
  type MatchResult,
  type MatchSetup,
  type MatchState,
  type Seat,
} from "../../src/match/match";
import { randomLegal, simulate } from "../engine/simulate";

export { MemoryStorage } from "../../src/match/memoryStorage";

export function setupOf(patch: Partial<MatchSetup> = {}): MatchSetup {
  return {
    id: "m1",
    mode: "standard",
    seed: 1,
    seats: [
      { name: "Ann", kind: "human" },
      { name: "Bob", kind: "human" },
    ],
    undo: "turn",
    ...patch,
  };
}

const PEOPLE = ["Ann", "Bob", "Cy", "Dee", "Eli", "Flo"];

/** A seat per letter: "h" is a person, "c" a computer. */
export function seatsOf(kinds: string): Seat[] {
  let people = 0;
  let computers = 0;
  return [...kinds].map((kind): Seat => {
    if (kind === "c") {
      computers += 1;
      return { name: `Computer ${computers}`, kind: "computer" };
    }
    people += 1;
    return { name: PEOPLE[people - 1] ?? `Person ${people}`, kind: "human" };
  });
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

/**
 * A whole random game: the match at its start, then after each action.
 * More than two players is a free-for-all.
 */
export function randomMatch(
  seed: number,
  id = "m1",
  players = 2,
): MatchState[] {
  const choosers = Object.fromEntries(
    Array.from({ length: players }, (_, seat) => [String(seat), randomLegal]),
  );
  const { actions } = simulate(seed, choosers);
  const mode = players > 2 ? "freeForAll" : "standard";
  const seats = seatsOf("h".repeat(players));
  let match = createMatch(setupOf({ id, seed, mode, seats }));
  const matches = [match];
  for (const { player, action } of actions) {
    match = accepted(act(match, player, action));
    matches.push(match);
  }
  return matches;
}
