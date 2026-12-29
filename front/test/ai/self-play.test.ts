import { expect, test } from "vitest";
import { chooseAction } from "../../src/ai/chooseAction";
import { checkInvariants, newGame, simulate } from "../engine/simulate";

const BOTH_COMPUTERS = { "0": chooseAction, "1": chooseAction };

const seeds = Array.from({ length: 200 }, (_, i) => i + 1);

test.each(seeds)(
  "game %i against itself finishes and keeps the rules",
  (seed) => {
    const { state } = simulate(seed, BOTH_COMPUTERS, checkInvariants);
    expect(state.result).not.toBeNull();
  },
);

test.each([3, 4, 5, 6])(
  "%i computers finish 50 games and keep the rules",
  (players) => {
    const computers = Object.fromEntries(
      Array.from({ length: players }, (_, i) => [String(i), chooseAction]),
    );
    for (const seed of seeds.slice(0, 50)) {
      const { state } = simulate(seed, computers, checkInvariants);
      expect(state.result, `seed ${seed}`).not.toBeNull();
    }
  },
  120_000,
);

test("no seat or place in turn order is mostly the first one out", () => {
  const computers = Object.fromEntries(
    Array.from({ length: 6 }, (_, i) => [String(i), chooseAction]),
  );
  // By seat as well: a random starter hides a tie broken by seat.
  const bySeat = [0, 0, 0, 0, 0, 0];
  const byPlace = [0, 0, 0, 0, 0, 0];
  for (const seed of seeds.slice(0, 100)) {
    const starter = Number(newGame(seed, 6).turn.active);
    let out: number | undefined;
    simulate(seed, computers, (state) => {
      if (out !== undefined) return;
      const seat = state.sides.findIndex((side) => side.authority <= 0);
      if (seat >= 0) out = seat;
    });
    if (out === undefined) throw new Error(`Seed ${seed}: nobody is out`);
    const place = (out - starter + 6) % 6;
    bySeat[out] = (bySeat[out] ?? 0) + 1;
    byPlace[place] = (byPlace[place] ?? 0) + 1;
  }
  const counts = `by seat ${bySeat}, by place ${byPlace}`;
  expect(Math.max(...bySeat, ...byPlace), counts).toBeLessThanOrEqual(33);
}, 120_000);
