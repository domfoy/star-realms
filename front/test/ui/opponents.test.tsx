import { fireEvent, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import type { PlayerId } from "../../src/engine";
import { createMatch, viewMatch, type MatchState } from "../../src/match/match";
import { freeForAll, game, player } from "../engine/helpers";
import { seatsOf, setupOf } from "../match/helpers";
import { button, openApp, storageWith } from "./appHelpers";
import { area, names, showBoard, showTable, tableOf } from "./helpers";

const list = () => area("Opponents");
const row = (name: string) =>
  list().getByRole("button", { name: new RegExp(`^${name}:`) });
const preview = () => screen.queryByText("Preview");
/** Whose bases are on the table, yours aside. */
const facing = () =>
  names("region").filter(
    (name) => name?.endsWith("'s bases") && name !== "Your bases",
  );

/** Ann, then two computers with a base each. */
const threePlayers = (combat = 0) =>
  freeForAll(3, {
    combat,
    basesOf: { "1": ["blobWheel"], "2": ["barterWorld"] },
  });

/** A pointer that comes over an element. jsdom has no `pointerType`. */
function pointerEnters(element: HTMLElement, pointerType: string) {
  const event = new MouseEvent("pointerover", { bubbles: true });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  fireEvent(element, event);
}

test("the list names every opponent in turn order, with what matters", () => {
  const state = freeForAll(4, {
    first: "1",
    authority: { "0": 0, "3": 41 },
    basesOf: { "3": ["warWorld", "blobWheel"] },
  });
  player(state, "3").pendingDiscards = 1;
  showTable(state, "hccc", "1");
  expect(names("button", list())).toEqual([
    "Computer 2: 50 authority, on display",
    "Computer 3: 41 authority, 2 bases, protected by an outpost, must discard a card",
    "Ann: out",
  ]);
  expect(row("Ann")).toHaveProperty("disabled", true);
  expect(row("Computer 3")).toHaveProperty("disabled", false);
});

test("the row of the player whose turn it is says so", () => {
  const state = freeForAll(3, {
    first: "1",
    basesOf: { "1": ["warWorld"] },
  });
  player(state, "1").pendingDiscards = 1;
  showTable(state, "hcc");
  expect(names("button", list())).toEqual([
    "Computer 1: 50 authority, playing, 1 base, protected by an outpost, must discard a card, on display",
    "Computer 2: 50 authority",
  ]);
  expect(within(row("Computer 1")).getByText("Playing")).toBeTruthy();
  expect(within(row("Computer 2")).queryByText("Playing")).toBeNull();
});

test("only the one on display has bases and piles on the table", () => {
  showTable(threePlayers(), "hcc");
  expect(facing()).toEqual(["Computer 1's bases"]);
  expect(area("Computer 1's bases").getByLabelText(/^Blob Wheel/)).toBeTruthy();
  const groups = names("group").filter((name) => name?.startsWith("Computer"));
  expect(groups).toEqual([
    "Computer 1's hand: 0 cards",
    "Computer 1's discard pile: 0 cards",
    "Computer 1's deck: 0 cards",
  ]);
  expect(screen.queryByLabelText(/^Barter World/)).toBeNull();
});

test("hovering shows another opponent, marked Preview, until the mouse leaves the list", async () => {
  const { user } = showTable(threePlayers(), "hcc");
  await user.hover(row("Computer 2"));
  expect(facing()).toEqual(["Computer 2's bases"]);
  expect(preview()).not.toBeNull();
  // The one on display stays marked in the list.
  expect(names("button", list())).toEqual([
    "Computer 1: 50 authority, 1 base, on display",
    "Computer 2: 50 authority, 1 base",
  ]);

  await user.hover(row("Computer 1"));
  expect(facing()).toEqual(["Computer 1's bases"]);
  expect(preview()).toBeNull();

  await user.hover(row("Computer 2"));
  await user.hover(screen.getByRole("region", { name: "Trade row" }));
  expect(facing()).toEqual(["Computer 1's bases"]);
  expect(preview()).toBeNull();
});

test("clicking keeps that opponent", async () => {
  const { user } = showTable(threePlayers(), "hcc");
  await user.click(row("Computer 2"));
  expect(preview()).toBeNull();
  await user.hover(screen.getByRole("region", { name: "Trade row" }));
  expect(facing()).toEqual(["Computer 2's bases"]);
  expect(names("button", list())).toEqual([
    "Computer 1: 50 authority, 1 base",
    "Computer 2: 50 authority, 1 base, on display",
  ]);
});

test("a tap keeps, without a preview", () => {
  showTable(threePlayers(), "hcc");
  pointerEnters(row("Computer 2"), "touch");
  expect(preview()).toBeNull();
  expect(facing()).toEqual(["Computer 1's bases"]);
  fireEvent.click(row("Computer 2"));
  expect(preview()).toBeNull();
  expect(facing()).toEqual(["Computer 2's bases"]);
  // The same event of a mouse does show one.
  pointerEnters(row("Computer 1"), "mouse");
  expect(preview()).not.toBeNull();
});

test("a preview ends when that player is out", async () => {
  const { user, update } = showTable(threePlayers(), "hcc");
  await user.hover(row("Computer 2"));
  expect(preview()).not.toBeNull();
  const after = freeForAll(3, {
    authority: { "2": 0 },
    basesOf: { "1": ["blobWheel"] },
  });
  update(viewMatch(tableOf(after, "hcc"), "0"));
  expect(preview()).toBeNull();
  expect(facing()).toEqual(["Computer 1's bases"]);
});

test("when the one on display is out, the next opponent takes the place", async () => {
  const { user, update } = showTable(threePlayers(), "hcc");
  await user.click(row("Computer 2"));
  const after = freeForAll(3, { authority: { "2": 0 } });
  update(viewMatch(tableOf(after, "hcc"), "0"));
  expect(facing()).toEqual(["Computer 1's bases"]);
});

test("a row glows when the player or one of their bases can be attacked", () => {
  const state = freeForAll(5, {
    combat: 4,
    basesOf: {
      // War World has 4 defense, Brain World 6: both are outposts.
      "2": ["warWorld"],
      "3": ["brainWorld"],
    },
    authority: { "4": 0 },
  });
  showTable(state, "hcccc");
  expect(names("button", list())).toEqual([
    "Computer 1: 50 authority, on display, can be attacked",
    "Computer 2: 50 authority, 1 base, protected by an outpost, can be attacked",
    "Computer 3: 50 authority, 1 base, protected by an outpost",
    "Computer 4: out",
  ]);
  expect(
    list()
      .getAllByRole("button")
      .map((button) => button.classList.contains("opponent--attackable")),
  ).toEqual([true, true, false, false]);
});

test("hovering does not rebuild the cards of the one on display", async () => {
  const { user } = showTable(threePlayers(9), "hcc");
  const base = () => area("Computer 1's bases").getByRole("button");
  const before = base();
  await user.hover(row("Computer 1"));
  expect(base()).toBe(before);
  await user.hover(before);
  expect(base()).toBe(before);
});

test("a base of the one on display can be attacked after a click on the row", async () => {
  const { act, user } = showTable(threePlayers(9), "hcc");
  await user.click(row("Computer 2"));
  await user.click(area("Computer 2's bases").getByRole("button"));
  expect(act.mock.calls).toEqual([
    [{ type: "attackBase", card: "barterWorld#1" }],
  ]);
});

/** A new match that this player starts, with a seat per letter as in `seatsOf`. */
function startedBy(first: PlayerId, kinds: string): MatchState {
  for (let seed = 1; seed < 100; seed++) {
    const seats = seatsOf(kinds);
    const match = createMatch(setupOf({ mode: "freeForAll", seed, seats }));
    if (match.state.turn.active === first) return match;
  }
  throw new Error(`Nobody starts as ${first}`);
}

test("the choice survives Pass to…", async () => {
  const { user } = openApp({ storage: storageWith(startedBy("0", "hhc")) });
  const endTurn = async () => {
    await user.click(button("Menu"));
    await user.click(button("End turn now"));
  };
  await user.click(button("Continue"));
  await user.click(button("Show my hand"));
  expect(facing()).toEqual(["Bob's bases"]);
  await user.click(row("Computer 1"));
  expect(facing()).toEqual(["Computer 1's bases"]);
  await endTurn();

  expect(screen.getByRole("heading", { name: "Pass to Bob" })).toBeTruthy();
  await user.click(button("Show my hand"));
  // Bob has chosen nobody: the next one in turn order.
  expect(facing()).toEqual(["Computer 1's bases"]);
  await user.click(row("Ann"));
  await endTurn();

  await screen.findByRole("heading", { name: "Pass to Ann" });
  await user.click(button("Show my hand"));
  expect(facing()).toEqual(["Computer 1's bases"]);
});

test("while a computer plays, it is the one on display", async () => {
  // Not the first of the list, who would be there anyway.
  const { user } = openApp({
    storage: storageWith(startedBy("2", "hccc")),
    computerDelayMs: 1_000_000,
  });
  await user.click(button("Continue"));
  expect(facing()).toEqual(["Computer 2's bases"]);
  expect(names("button", list())).toEqual([
    "Computer 1: 50 authority",
    "Computer 2: 50 authority, playing, on display",
    "Computer 3: 50 authority",
  ]);
  // Looking at someone else does not hide who plays.
  await user.click(row("Computer 3"));
  expect(facing()).toEqual(["Computer 3's bases"]);
  expect(names("button", list())).toEqual([
    "Computer 1: 50 authority",
    "Computer 2: 50 authority, playing",
    "Computer 3: 50 authority, on display",
  ]);
});

test("with one opponent there is no list", () => {
  showBoard(game({ enemyBases: ["blobWheel"] }));
  expect(screen.queryByRole("region", { name: "Opponents" })).toBeNull();
  expect(screen.getByRole("group", { name: "Bob: 50 authority" })).toBeTruthy();
  expect(facing()).toEqual(["Bob's bases"]);
});

test("with one of two opponents out, the list stays", () => {
  showTable(freeForAll(3, { authority: { "1": 0 } }), "hcc");
  expect(names("button", list())).toEqual([
    "Computer 1: out",
    "Computer 2: 50 authority, on display",
  ]);
  expect(facing()).toEqual(["Computer 2's bases"]);
});
