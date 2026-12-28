import { expect, test } from "vitest";
import { cardDef } from "../../src/engine";
import { effectText } from "../../src/ui/cardText";

test.each([
  ["explorer", "primary", "Add 2 Trade."],
  ["blobFighter", "ally", "Draw a card."],
  ["commandShip", "primary", "Add 4 Authority. Add 5 Combat. Draw two cards."],
  ["commandShip", "ally", "You may destroy target base."],
  [
    "battlePod",
    "primary",
    "Add 4 Combat. You may scrap a card in the trade row.",
  ],
  [
    "tradeBot",
    "primary",
    "Add 1 Trade. You may scrap a card in your hand or discard pile.",
  ],
  ["junkyard", "primary", "Scrap a card in your hand or discard pile."],
  ["machineBase", "primary", "Draw a card. Scrap a card in your hand."],
  [
    "brainWorld",
    "primary",
    "Scrap up to two cards in your hand or discard pile. Draw a card for each card scrapped this way.",
  ],
  ["tradingPost", "primary", "Add 1 Authority or add 1 Trade."],
  [
    "blobWorld",
    "primary",
    "Add 5 Combat or draw a card for each Blob card you've played this turn.",
  ],
  [
    "recyclingStation",
    "primary",
    "Add 1 Trade or discard up to two cards, then draw that many.",
  ],
  ["surveyShip", "scrap", "Target opponent discards a card."],
  [
    "freighter",
    "ally",
    "You may put the next ship you acquire this turn on top of your deck.",
  ],
  [
    "blobCarrier",
    "ally",
    "Acquire any ship for free and put it on top of your deck.",
  ],
  [
    "embassyYacht",
    "primary",
    "Add 3 Authority. Add 2 Trade. If you have two or more bases in play, draw two cards.",
  ],
  ["scout", "ally", ""],
] satisfies [string, "primary" | "ally" | "scrap", string][])(
  "%s, %s: %s",
  (card, ability, text) => {
    expect(effectText(cardDef(card)[ability])).toBe(text);
  },
);
