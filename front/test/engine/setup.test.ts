import { expect, test } from "vitest";
import { defOf } from "../../src/engine/cards";
import { createGame } from "../../src/engine/setup";
import { allCards, game, player } from "./helpers";

test("p.2: 50 authority each, 3 cards for the first player and 5 for the second", () => {
  const s = createGame({ mode: "standard", playerIds: ["0", "1"] }, 7);
  expect(s.sides.map((x) => x.authority)).toEqual([50, 50]);
  expect(player(s, s.turn.active).hand).toHaveLength(3);
  expect(
    s.players.filter((p) => p.id !== s.turn.active).map((p) => p.hand.length),
  ).toEqual([5]);
  expect(s.tradeRow).toHaveLength(5);
  expect(s.tradeDeck).toHaveLength(75);
  expect(s.explorers).toHaveLength(10);
});

test("the first player is random", () => {
  const firsts = Array.from(
    { length: 40 },
    (_, seed) =>
      createGame({ mode: "standard", playerIds: ["0", "1"] }, seed).turn.active,
  );
  expect(new Set(firsts)).toEqual(new Set(["0", "1"]));
});

test("p.2: each player owns 8 Scouts and 2 Vipers", () => {
  const s = createGame({ mode: "standard", playerIds: ["0", "1"] }, 7);
  for (const p of s.players) {
    const ids = [...p.hand, ...p.deck].map((c) => defOf(c).id);
    expect(ids.filter((id) => id === "scout")).toHaveLength(8);
    expect(ids.filter((id) => id === "viper")).toHaveLength(2);
    expect(ids).toHaveLength(10);
  }
});

test("a new game holds 110 different copies, and is plain JSON", () => {
  const s = createGame({ mode: "standard", playerIds: ["0", "1"] }, 7);
  expect(allCards(s)).toHaveLength(110);
  expect(new Set(allCards(s)).size).toBe(110);
  expect(JSON.parse(JSON.stringify(s))).toEqual(s);
});

test("the seed decides the whole setup", () => {
  const start = (seed: number) =>
    createGame({ mode: "standard", playerIds: ["0", "1"] }, seed);
  expect(start(7)).toEqual(start(7));
  expect(start(7).tradeDeck).not.toEqual(start(8).tradeDeck);
});

test("the test helper never gives two cards the same ID", () => {
  const ram = ["ram", "ram"];
  const s = game({
    hand: ram,
    deck: ram,
    discard: ["ram", "explorer"],
    bases: ["blobWheel"],
    enemyHand: ram,
    enemyBases: ["blobWheel"],
    tradeRow: ["ram", "blobWheel"],
  });
  expect(new Set(allCards(s)).size).toBe(allCards(s).length);
  expect(s.tradeRow).toHaveLength(5);
});
