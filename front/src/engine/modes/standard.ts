import type { ModeRules } from "../types";
import { everyoneForThemselves, sidesOfOne } from "./shared";

/** 1v1. */
export const standard: ModeRules = {
  ...everyoneForThemselves,
  seats: { min: 2, max: 2 },
  marketCopies: () => 1,

  setup(playerIds, first) {
    return {
      sides: sidesOfOne(playerIds),
      handSizes: Object.fromEntries(
        playerIds.map((id) => [id, id === first ? 3 : 5]),
      ),
    };
  },

  // The game ends with the first defeat: the loser's cards can stay.
  defeated() {},
};
