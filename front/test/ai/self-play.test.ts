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

test("no place in turn order is mostly the first one out", () => {
  const computers = Object.fromEntries(
    Array.from({ length: 6 }, (_, i) => [String(i), chooseAction]),
  );
  const firstOut = [0, 0, 0, 0, 0, 0];
  for (const seed of seeds.slice(0, 100)) {
    const starter = Number(newGame(seed, 6).turn.active);
    let out: number | undefined;
    simulate(seed, computers, (state) => {
      if (out !== undefined) return;
      const seat = state.sides.findIndex((side) => side.authority <= 0);
      if (seat >= 0) out = (seat - starter + 6) % 6;
    });
    if (out === undefined) throw new Error(`Seed ${seed}: nobody is out`);
    firstOut[out] = (firstOut[out] ?? 0) + 1;
  }
  expect(Math.max(...firstOut), String(firstOut)).toBeLessThanOrEqual(33);
}, 120_000);
