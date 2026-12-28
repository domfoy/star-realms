import { expect, test } from "vitest";
import { chooseAction } from "../../src/ai/chooseAction";
import { checkInvariants, simulate } from "../engine/simulate";

const BOTH_COMPUTERS = { "0": chooseAction, "1": chooseAction };

const seeds = Array.from({ length: 200 }, (_, i) => i + 1);

test.each(seeds)(
  "game %i against itself finishes and keeps the rules",
  (seed) => {
    const { state } = simulate(seed, BOTH_COMPUTERS, checkInvariants);
    expect(state.result).not.toBeNull();
  },
);
