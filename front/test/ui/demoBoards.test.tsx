import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { defOf } from "../../src/engine";
import { Board } from "../../src/ui/Board";
import { demoBoards } from "../../src/ui/demoBoards";

test("there is a board for each situation to look at", () => {
  expect([...demoBoards.keys()]).toEqual([
    "start",
    "middle",
    "endTurn",
    "crowded",
  ]);
});

test.each([...demoBoards])("%s offers all its legal cards", (_, view) => {
  const handlers = { act: vi.fn(), undo: vi.fn(), redo: vi.fn() };
  render(<Board view={view} handlers={handlers} busy={false} />);
  const cards = view.game.legal.flatMap((a) => ("card" in a ? [a.card] : []));
  // One button per card, and the main button.
  expect(screen.getAllByRole("button")).toHaveLength(new Set(cards).size + 1);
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
