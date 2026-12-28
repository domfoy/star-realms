import { fireEvent, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { createMatch } from "../../src/match/match";
import { MemoryStorage, play, setupOf } from "../match/helpers";
import {
  AGAINST_COMPUTER,
  button,
  mainButton,
  openApp,
  seedStartedBy,
  storageWith,
  storeOf,
} from "./appHelpers";
import { area } from "./helpers";

/**
 * Keeps a key down on whatever has the focus, as browsers report it: Enter
 * clicks a button on every keydown, Space only once released.
 */
function hold(key: "Enter" | " ", repeats: number) {
  let pressed: Element | null = null;
  for (let count = 0; count <= repeats; count += 1) {
    const target = document.activeElement ?? document.body;
    const goesOn = fireEvent.keyDown(target, { key, repeat: count > 0 });
    if (count === 0) pressed = target;
    if (key === "Enter" && goesOn && target.matches("button"))
      fireEvent.click(target, { detail: 0 });
  }
  const target = document.activeElement ?? document.body;
  const goesOn = fireEvent.keyUp(target, { key });
  if (key === " " && goesOn && target === pressed && target.matches("button"))
    fireEvent.click(target, { detail: 0 });
}

const actionsIn = (storage: MemoryStorage) =>
  (storeOf(storage).load("m1")?.actions ?? []).map((step) => step.action.type);

const forTwo = (seed = 1) => createMatch(setupOf({ seed }));

/** Opens a saved match between two people, past its pass screen. */
function open(match = forTwo()) {
  const { storage } = openApp({ storage: storageWith(match) });
  fireEvent.click(button("Continue"));
  fireEvent.click(button("Show my hand"));
  return storage;
}

const KEYS: ("Enter" | " ")[] = ["Enter", " "];

test.each(KEYS)("holding %j on the main button does one thing", (key) => {
  const storage = open();
  mainButton()?.focus();
  hold(key, 20);
  expect(actionsIn(storage)).toEqual(["playAll"]);
});

test("each press of Enter on the main button counts", () => {
  const storage = open();
  mainButton()?.focus();
  hold("Enter", 0);
  hold("Enter", 0);
  expect(actionsIn(storage)).toHaveLength(2);
});

test("holding Enter against the computer does one thing", () => {
  const seed = seedStartedBy("0");
  const match = createMatch(setupOf({ seed, seats: AGAINST_COMPUTER }));
  const { storage } = openApp({ storage: storageWith(match) });
  fireEvent.click(button("Continue"));
  mainButton()?.focus();
  hold("Enter", 20);
  expect(actionsIn(storage)).toEqual(["playAll"]);
});

test("holding Enter on a card for sale buys one", () => {
  // Trade for two Explorers: four or more Scouts in hand, of the five drawn.
  const start = [...Array(50).keys()]
    .map((seed) => play(forTwo(seed), { type: "endTurn" }, { type: "playAll" }))
    .find(({ state }) => state.players.some((p) => p.trade >= 4));
  if (!start) throw new Error("Nobody can buy two Explorers");
  const storage = open(start);
  screen
    .getByRole("group", { name: /^Explorer pile/ })
    .querySelector("button")
    ?.focus();
  hold("Enter", 20);
  expect(actionsIn(storage)).toEqual(["endTurn", "playAll", "acquire"]);
});

test("holding Enter on the menu button leaves the menu open", () => {
  open();
  button("Menu").focus();
  hold("Enter", 5);
  expect(screen.getByRole("dialog", { name: "Menu" })).toBeTruthy();
});

test("holding Enter on Delete only asks whether it is sure", () => {
  const { storage } = openApp({ storage: storageWith(forTwo()) });
  button("Delete").focus();
  hold("Enter", 5);
  expect(button("Sure?")).toBeTruthy();
  expect(storeOf(storage).list()).toHaveLength(1);
});

test("holding Enter on Undo takes back every action", () => {
  const start = forTwo();
  const [first, second] =
    start.state.players.find((p) => p.id === start.state.turn.active)?.hand ??
    [];
  if (!first || !second) throw new Error("No two cards in hand");
  const storage = open(
    play(
      start,
      { type: "playCard", card: first },
      { type: "playCard", card: second },
    ),
  );
  button("Undo").focus();
  hold("Enter", 1);
  expect(actionsIn(storage)).toEqual([]);
  expect(area("Your hand").getAllByRole("button")).toHaveLength(3);
});

test("a held Space still writes spaces in a name", () => {
  openApp({});
  const name = screen.getByLabelText("Your name");
  expect(fireEvent.keyDown(name, { key: " ", repeat: true })).toBe(true);
});
