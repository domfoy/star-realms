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

test("only the demo page uses the demo boards, so they never ship", () => {
  const importers = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((file) => /\.[jt]sx?$/.test(file))
    .filter((file) =>
      /["'][^"']*\/demoBoards["'.]/.test(readFileSync(`src/${file}`, "utf8")),
    );
  expect(importers).toEqual(["ui/demo.tsx"]);
});
