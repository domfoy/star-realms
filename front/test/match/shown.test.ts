import { expect, test } from "vitest";
import type { PlayerId } from "../../src/engine";
import { createMatch, viewMatch, type MatchView } from "../../src/match/match";
import {
  everyPersonOut,
  whatToShow,
  withoutHands,
  type Shown,
} from "../../src/match/shown";
import { randomMatch, seatsOf, setupOf } from "./helpers";

interface Position {
  waitingFor: PlayerId;
  out?: PlayerId[];
  wonBy?: PlayerId;
}

/** What everybody sees of a match in this position. */
function viewOf(kinds: string, position: Position): MatchView {
  const { waitingFor, out = [], wonBy } = position;
  const mode = kinds.length > 2 ? "freeForAll" : "standard";
  const setup = setupOf({ mode, seats: seatsOf(kinds) });
  const view = viewMatch(createMatch(setup), "0");
  return {
    ...view,
    game: {
      ...view.game,
      waitingFor,
      players: view.game.players.map((player) =>
        out.includes(player.id) ? { ...player, authority: 0 } : player,
      ),
      result: wonBy === undefined ? null : { winners: [wonBy] },
    },
  };
}

interface Case extends Position {
  seats: string;
  present: PlayerId | null;
  shown: `${Shown["kind"]} ${PlayerId}`;
}

const CASES: Case[] = [
  { seats: "hc", waitingFor: "1", present: null, shown: "own 0" },
  {
    seats: "hcc",
    waitingFor: "1",
    present: null,
    out: ["0"],
    shown: "table 0",
  },
  {
    seats: "hcc",
    waitingFor: "1",
    present: null,
    out: ["0", "2"],
    wonBy: "1",
    shown: "own 0",
  },
  {
    seats: "hc",
    waitingFor: "1",
    present: null,
    out: ["0"],
    wonBy: "1",
    shown: "own 0",
  },
  { seats: "hh", waitingFor: "1", present: "0", shown: "pass 1" },
  { seats: "hh", waitingFor: "1", present: "1", shown: "own 1" },
  { seats: "hhc", waitingFor: "2", present: "1", shown: "table 1" },
  { seats: "hhc", waitingFor: "0", present: "1", shown: "pass 0" },
  { seats: "hhc", waitingFor: "0", present: "0", out: ["1"], shown: "own 0" },
  { seats: "hhc", waitingFor: "0", present: null, out: ["1"], shown: "pass 0" },
  { seats: "chcch", waitingFor: "2", present: null, shown: "table 4" },
  {
    seats: "chcch",
    waitingFor: "2",
    present: null,
    out: ["4"],
    shown: "table 1",
  },
  {
    seats: "hhc",
    waitingFor: "2",
    present: "1",
    out: ["0", "1"],
    shown: "table 1",
  },
  {
    seats: "hhc",
    waitingFor: "2",
    present: null,
    out: ["0", "1"],
    shown: "table 0",
  },
  {
    seats: "hhcc",
    waitingFor: "0",
    present: "1",
    out: ["1"],
    wonBy: "0",
    shown: "table 1",
  },
];

test.each(CASES)(
  "$seats waiting for $waitingFor, present $present, out $out, won by $wonBy: $shown",
  ({ seats, present, shown, ...position }) => {
    const { kind, player } = whatToShow(viewOf(seats, position), present);
    expect(`${kind} ${player}`).toBe(shown);
  },
);

test.each([
  ["hhc", { waitingFor: "2", out: ["0"] }, false],
  ["hhcc", { waitingFor: "2", out: ["0", "1"] }, true],
  ["hhcc", { waitingFor: "2", out: ["0", "1", "3"], wonBy: "2" }, false],
  ["hc", { waitingFor: "0" }, false],
])("every person out of %s with %o: %s", (seats, position, expected) => {
  expect(everyPersonOut(viewOf(seats, position))).toBe(expected);
});

test("without hands, a view holds no hand and nothing to do, whoever it is given to", () => {
  const matches = randomMatch(3, "m1", 3);
  let couldAct = 0;
  let hadChoice = 0;
  for (const match of matches) {
    for (const { id } of match.state.players) {
      const view = viewMatch(match, id);
      if (view.game.legal.length > 0) couldAct++;
      if (view.game.choice) hadChoice++;
      const { game, canUndo, canRedo, log } = withoutHands(view);
      expect(game.players.map(({ hand }) => hand)).toEqual([null, null, null]);
      expect(game.legal).toEqual([]);
      expect(game.choice).toBeNull();
      expect(game.mainButton).toBeNull();
      expect([canUndo, canRedo]).toEqual([false, false]);
      // Everything else is still there.
      expect(game.you).toBe(id);
      expect(game.players.map((p) => p.handCount)).toEqual(
        match.state.players.map((p) => p.hand.length),
      );
      expect(log).toEqual(match.log);
    }
  }
  expect(couldAct).toBeGreaterThan(0);
  expect(hadChoice).toBeGreaterThan(0);
});
