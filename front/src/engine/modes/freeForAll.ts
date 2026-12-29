import type { ModeRules } from "../types";
import { playerOf, scrapCard } from "../zones";
import { everyoneForThemselves, sidesOfOne } from "./shared";

/** The first player draws 3 cards, the second 4, everyone else this many. */
const HAND_SIZES = [3, 4];
const FULL_HAND = 5;

/** From this many players on, the rulebook asks for a second box. */
const TWO_BOXES_FROM = 5;

/** 3 to 6 players, each on their own. A player who is defeated leaves the game. */
export const freeForAll: ModeRules = {
  ...everyoneForThemselves,
  seats: { min: 3, max: 6 },
  marketCopies: (players) => (players >= TWO_BOXES_FROM ? 2 : 1),

  setup(playerIds, first) {
    const start = playerIds.indexOf(first);
    const inTurnOrder = [
      ...playerIds.slice(start),
      ...playerIds.slice(0, start),
    ];
    return {
      sides: sidesOfOne(playerIds),
      handSizes: Object.fromEntries(
        inTurnOrder.map((id, turn) => [id, HAND_SIZES[turn] ?? FULL_HAND]),
      ),
    };
  },

  defeated(state, player, events) {
    const loser = playerOf(state, player);
    const cards = [
      ...loser.hand,
      ...loser.deck,
      ...loser.discard,
      ...loser.inPlay.map((card) => card.id),
    ];
    loser.hand = [];
    loser.deck = [];
    loser.discard = [];
    loser.inPlay = [];
    loser.pendingDiscards = 0;
    // The log does not name these cards: their events are thrown away.
    for (const card of cards) scrapCard(state, player, card, []);
    events.push({ type: "eliminated", player });
  },
};
