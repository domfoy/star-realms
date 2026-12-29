import { readFileSync, readdirSync } from "node:fs";
import { screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { defOf } from "../../src/engine";
import { demoBoards } from "../../src/ui/demoBoards";
import { clickable, showView } from "./helpers";

function boardNamed(name: string) {
  const view = demoBoards.get(name);
  if (!view) throw new Error(`No board named ${name}`);
  return view;
}

test("there is a board for each situation to look at", () => {
  expect([...demoBoards.keys()]).toEqual([
    "start",
    "middle",
    "endTurn",
    "crowded",
    "scrapChoice",
    "destroyChoice",
    "optionChoice",
    "forcedDiscard",
    "menu",
    "three",
    "six",
    "sixCrowded",
    "history",
    "sixHistory",
  ]);
});

test.each(["start", "middle", "endTurn", "crowded"])(
  "%s offers all its legal cards",
  (name) => {
    const view = boardNamed(name);
    showView(view);
    const cards = view.game.legal.flatMap((a) => ("card" in a ? [a.card] : []));
    // One button per card, and the main button.
    expect(clickable()).toHaveLength(new Set(cards).size + 1);
  },
);

test.each([
  ["scrapChoice", "Scrap a card from your hand or discard pile"],
  ["destroyChoice", "Destroy target base"],
  ["optionChoice", "Choose one"],
  ["forcedDiscard", "Discard 2 cards"],
])("%s asks: %s", (name, question) => {
  showView(boardNamed(name));
  expect(screen.getByText(question)).toBeTruthy();
});

test("the menu board has a log of two turns, a scrap heap and a discard to come", () => {
  const { log, game } = boardNamed("menu");
  expect(new Set(log.map((entry) => entry.turn)).size).toBeGreaterThanOrEqual(
    2,
  );
  expect(game.scrapHeap).not.toEqual([]);
  expect(game.players.some((p) => p.pendingDiscards > 0)).toBe(true);
  expect(game.choice).toBeNull();
});

test.each([
  ["history", 2, 13],
  ["sixHistory", 6, 31],
])(
  "%s has %i players and at least %i turns to read",
  (name, players, turns) => {
    const { log, game } = boardNamed(name);
    expect(game.players).toHaveLength(players);
    expect(log.at(-1)?.turn).toBeGreaterThanOrEqual(turns);
    expect(game).toMatchObject({ you: "0", active: "0", choice: null });
  },
);

test("the crowded board has 10 cards in hand, 12 played and 6 bases a side", () => {
  const players = demoBoards.get("crowded")?.game.players ?? [];
  const isBase = (id: string) => defOf(id).type === "base";
  const counts = players.map(({ handCount, inPlay }) => ({
    hand: handCount,
    bases: inPlay.filter((c) => isBase(c.id)).length,
    ships: inPlay.filter((c) => !isBase(c.id)).length,
  }));
  expect(counts).toEqual([
    { hand: 10, bases: 6, ships: 12 },
    { hand: 10, bases: 6, ships: 0 },
  ]);
});

test.each([
  ["three", "Pick a target"],
  ["six", "Attack Bruno"],
  ["sixCrowded", "Attack Bartholomew-Jonathan"],
])("%s: the main button says %s", (name, label) => {
  showView(boardNamed(name));
  expect(screen.getByRole("button", { name: label })).toBeTruthy();
});

test("sixCrowded has 6 bases a side, 10 cards in hand, long names and a player out", () => {
  const { game, setup } = boardNamed("sixCrowded");
  const [you, facing] = game.players;
  const basesOf = (seat: typeof you) =>
    seat?.inPlay.filter((card) => defOf(card.id).type === "base").length;
  expect([basesOf(you), basesOf(facing)]).toEqual([6, 6]);
  expect([you?.hand?.length, facing?.handCount]).toEqual([10, 10]);
  expect(game.players.filter((seat) => seat.authority <= 0)).toHaveLength(1);
  const people = setup.seats.filter((seat) => seat.kind === "human");
  expect(people.map(({ name }) => name.length)).toEqual([20, 20, 20, 20]);
});

test("no card is twice on a board", () => {
  for (const [name, { game }] of demoBoards) {
    const cards = [
      ...game.players.flatMap(({ hand, inPlay, discard }) => [
        ...(hand ?? []),
        ...inPlay.map(({ id }) => id),
        ...discard,
      ]),
      ...game.tradeRow.filter((card) => card !== null),
    ];
    const twice = cards.filter((card, i) => cards.indexOf(card) !== i);
    expect({ name, twice }).toEqual({ name, twice: [] });
  }
});

test("only the demo page uses the demo boards, so they never ship", () => {
  const importers = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((file) => /\.[jt]sx?$/.test(file))
    .filter((file) =>
      /["'][^"']*\/demoBoards["'.]/.test(readFileSync(`src/${file}`, "utf8")),
    );
  expect(importers).toEqual(["ui/demo.tsx"]);
});
