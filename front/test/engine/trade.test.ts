import { expect, test } from "vitest";
import { applyAction } from "../../src/engine/actions";
import { act, find, game, player } from "./helpers";

const tradeRow = ["cutter", "ram", "scout", "viper", "corvette"];

test("p.4-5: buying pays the cost, goes to the discard pile and refills the same slot", () => {
  const s0 = game({ trade: 5, tradeRow });
  const s = act(s0, { type: "acquire", card: find(s0, "ram") });
  expect(player(s, "0").trade).toBe(2);
  expect(player(s, "0").discard).toEqual([find(s0, "ram")]);
  expect(s.tradeRow[1]).toBe(s0.tradeDeck[0]);
  expect(s.tradeRow[0]).toBe(s0.tradeRow[0]);
  expect(s.tradeDeck).toEqual(s0.tradeDeck.slice(1));
});

test("an empty trade deck leaves the slot empty", () => {
  const s0 = { ...game({ trade: 5, tradeRow }), tradeDeck: [] };
  const s = act(s0, { type: "acquire", card: find(s0, "ram") });
  expect(s.tradeRow[1]).toBeNull();
  expect(s.tradeRow).toHaveLength(5);
});

test("an Explorer costs 2 and comes from its own pile", () => {
  const s0 = game({ trade: 2, tradeRow });
  expect(s0.explorers).toHaveLength(10);
  const card = find(s0, "explorer");
  const s = act(s0, { type: "acquire", card });
  expect(s.explorers).toHaveLength(9);
  expect(player(s, "0")).toMatchObject({ trade: 0, discard: [card] });
  expect(s.tradeRow).toEqual(s0.tradeRow);
});

test("a card that is too expensive is refused", () => {
  const s0 = game({ trade: 2, tradeRow });
  expect(
    applyAction(s0, "0", { type: "acquire", card: find(s0, "ram") }),
  ).toEqual({ ok: false, reason: "Not enough trade" });
});

test("only the trade row and the top Explorer are for sale", () => {
  const s0 = game({ trade: 9, tradeRow, hand: ["flagship"] });
  const hidden = [find(s0, "flagship"), s0.tradeDeck[0], s0.explorers[1]];
  for (const card of [...hidden, "nonsense"]) {
    expect(applyAction(s0, "0", { type: "acquire", card: card ?? "" })).toEqual(
      { ok: false, reason: "This card is not for sale" },
    );
  }
});

test("a refusal from inside an action leaves the state untouched", () => {
  const s0 = game({ trade: 2, tradeRow });
  const before = structuredClone(s0);
  const card = find(s0, "ram");
  expect(applyAction(s0, "0", { type: "acquire", card })).toEqual({
    ok: false,
    reason: "Not enough trade",
  });
  expect(s0).toEqual(before);
});
