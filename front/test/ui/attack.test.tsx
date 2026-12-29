import { act as flush, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { GameState } from "../../src/engine";
import { createMatch, viewMatch, type MatchState } from "../../src/match/match";
import { freeForAll, game } from "../engine/helpers";
import { play, randomMatch, seatsOf, setupOf } from "../match/helpers";
import { button, hold, mainButton, openApp, storageWith } from "./appHelpers";
import {
  area,
  nameOf,
  playBoard,
  showBoard,
  showTable,
  showView,
  tableOf,
} from "./helpers";

afterEach(() => {
  vi.useRealTimers();
});

/** What the main button says. */
const main = () => {
  const element = mainButton();
  return element && nameOf(element);
};
const row = (name: string) =>
  area("Opponents").getByRole("button", { name: new RegExp(`^${name}:`) });
// Not `disabled`, which would drop the keyboard's focus.
const isDisabled = (name: string) =>
  button(name).getAttribute("aria-disabled") === "true";

/** Ann, Bob and a computer: Ann's turn, with Bob on display. */
const threePlayers = (
  combat: number,
  patch: Parameters<typeof freeForAll>[1] = {},
) => freeForAll(3, { combat, ...patch });
/** The board Ann sees, whose clicks change nothing. */
const show = (state: GameState) => showTable(state, "hhc");
/** The same, where they do. */
const playTable = (state: GameState) => playBoard(tableOf(state, "hhc"));

const attackBob = (amount: number) => [
  { type: "attackPlayer", target: "1", amount },
];

// The amount

test("the first click shows the amount and sends nothing, the second sends it all", async () => {
  const { act, user } = show(threePlayers(9));
  expect(main()).toBe("Attack Bob");
  expect(screen.queryByRole("button", { name: "Less" })).toBeNull();
  await user.click(button("Attack Bob"));
  expect(main()).toBe("Send 9 to Bob");
  expect(screen.getByRole("group", { name: "Amount" }).textContent).toContain(
    "9",
  );
  expect(act).not.toHaveBeenCalled();
  await user.click(button("Send 9 to Bob"));
  expect(act.mock.calls).toEqual([attackBob(9)]);
});

test("a double click is a full attack", async () => {
  const { sent, user } = playTable(threePlayers(9));
  await user.dblClick(button("Attack Bob"));
  expect(sent.mock.calls).toEqual([attackBob(9)]);
  expect(row("Bob").getAttribute("aria-label")).toContain("41 authority");
  expect(main()).toBe("End turn");
});

test("less can be sent, the rest stays", async () => {
  const { sent, user } = playTable(threePlayers(9));
  await user.click(button("Attack Bob"));
  await user.click(button("Less"));
  await user.click(button("Less"));
  await user.click(button("Send 7 to Bob"));
  expect(sent.mock.calls).toEqual([attackBob(7)]);
  expect(screen.getByLabelText("2 combat to spend")).toBeTruthy();
  // The amount starts again from all there is.
  expect(main()).toBe("Attack Bob");
  await user.click(button("Attack Bob"));
  expect(main()).toBe("Send 2 to Bob");
});

test("More takes back a Less, up to the start", async () => {
  const { user } = show(threePlayers(3));
  await user.click(button("Attack Bob"));
  expect(isDisabled("More")).toBe(true);
  await user.click(button("Less"));
  await user.click(button("Less"));
  expect(main()).toBe("Send 1 to Bob");
  expect(isDisabled("Less")).toBe(true);
  await user.click(button("More"));
  expect(main()).toBe("Send 2 to Bob");
  expect(isDisabled("Less")).toBe(false);
});

test.each([
  { name: "Less", amount: 1 },
  { name: "More", amount: 3 },
])(
  "$name at its limit does nothing and keeps the keyboard",
  async ({ name, amount }) => {
    const { act, user } = show(threePlayers(3));
    await user.click(button("Attack Bob"));
    button(name).focus();
    hold("Enter", 20);
    hold(" ", 0);
    await user.click(button(name));
    expect(main()).toBe(`Send ${amount} to Bob`);
    expect(button(name).hasAttribute("disabled")).toBe(false);
    expect(isDisabled(name)).toBe(true);
    expect(document.activeElement).toBe(button(name));
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(button("Attack Bob"));
    expect(act).not.toHaveBeenCalled();
  },
);

test("never more than what knocks the player out", async () => {
  const { sent, user } = playTable(threePlayers(9, { authority: { "1": 7 } }));
  await user.click(button("Attack Bob"));
  expect(main()).toBe("Send 7 to Bob");
  expect(isDisabled("More")).toBe(true);
  await user.click(button("Send 7 to Bob"));
  expect(sent.mock.calls).toEqual([attackBob(7)]);
  expect(row("Bob").getAttribute("aria-label")).toBe("Bob: out");
});

test("with 1 to send, neither Less nor More", async () => {
  const { act, user } = show(threePlayers(1));
  await user.click(button("Attack Bob"));
  expect(isDisabled("Less")).toBe(true);
  expect(isDisabled("More")).toBe(true);
  await user.click(button("Send 1 to Bob"));
  expect(act.mock.calls).toEqual([attackBob(1)]);
});

// Who

test("it attacks the one on display, not one being previewed", async () => {
  const { act, user } = show(threePlayers(9));
  await user.hover(row("Computer 1"));
  expect(screen.getByText("Preview")).toBeTruthy();
  expect(main()).toBe("Attack Bob");
  await user.click(row("Computer 1"));
  await user.dblClick(button("Attack Computer 1"));
  expect(act.mock.calls).toEqual([
    [{ type: "attackPlayer", target: "2", amount: 9 }],
  ]);
});

test("protected, with someone else to attack: Pick a target, and End turn above", async () => {
  const { act, user } = show(
    threePlayers(3, { basesOf: { "1": ["warWorld"] } }),
  );
  expect(main()).toBe("Pick a target");
  expect(button("Pick a target").getAttribute("aria-disabled")).toBe("true");
  await user.click(button("Pick a target"));
  expect(act).not.toHaveBeenCalled();
  await user.click(button("End turn"));
  expect(act.mock.calls).toEqual([[{ type: "endTurn" }]]);
});

test("Pick a target gives way to the attack on another player", async () => {
  const { user } = show(threePlayers(3, { basesOf: { "1": ["warWorld"] } }));
  await user.click(row("Computer 1"));
  expect(main()).toBe("Attack Computer 1");
  expect(screen.queryByRole("button", { name: "End turn" })).toBeNull();
});

test("nobody can be attacked: End turn", () => {
  show(threePlayers(3, { basesOf: { "1": ["warWorld"], "2": ["warWorld"] } }));
  expect(main()).toBe("End turn");
  expect(screen.getAllByRole("button", { name: "End turn" })).toHaveLength(1);
});

test("with one opponent left, one click sends", async () => {
  const { act, user } = show(threePlayers(9, { authority: { "2": 0 } }));
  await user.click(button("Attack Bob"));
  expect(act.mock.calls).toEqual([attackBob(9)]);
});

test("in 1v1 the button names nobody and sends at once", async () => {
  const { act, user } = showBoard(game({ combat: 9 }));
  await user.click(button("Attack"));
  expect(act.mock.calls).toEqual([attackBob(9)]);
});

// Closing the amount

test.each(["Escape", "Undo", "another row", "a card in play"])(
  "%s closes the amount without sending an attack",
  async (what) => {
    const state = threePlayers(9, { bases: ["spaceStation"] });
    // A click on it opens the menu with its scrap ability, and sends nothing.
    const view = viewMatch(tableOf(state, "hhc"), "0");
    const { act, undo, user } = showView({ ...view, canUndo: true });
    await user.click(button("Attack Bob"));
    expect(main()).toBe("Send 9 to Bob");

    if (what === "Escape") await user.keyboard("{Escape}");
    if (what === "Undo") await user.click(button("Undo"));
    if (what === "another row") await user.click(row("Computer 1"));
    if (what === "a card in play") await user.click(button(/^Space Station,/));

    expect(main()).toBe(
      what === "another row" ? "Attack Computer 1" : "Attack Bob",
    );
    expect(act).not.toHaveBeenCalled();
    expect(undo).toHaveBeenCalledTimes(what === "Undo" ? 1 : 0);
  },
);

test("the keyboard closes the amount too, and coming back does not reopen it", async () => {
  const { user } = show(threePlayers(9));
  await user.click(button("Attack Bob"));
  row("Computer 1").focus();
  await user.keyboard("{Enter}");
  expect(main()).toBe("Attack Computer 1");
  row("Bob").focus();
  await user.keyboard("{Enter}");
  expect(main()).toBe("Attack Bob");
});

test("a press that never becomes a click closes the amount too", async () => {
  const { user } = show(threePlayers(9));
  await user.click(button("Attack Bob"));
  fireEvent.pointerDown(button("Send 9 to Bob"));
  expect(main()).toBe("Send 9 to Bob");
  fireEvent.pointerDown(area("Trade row").getAllByRole("group")[0] ?? document);
  expect(main()).toBe("Attack Bob");
});

test("so does the menu of a card opened with the keyboard", async () => {
  const { user } = show(threePlayers(9, { bases: ["spaceStation"] }));
  await user.click(button("Attack Bob"));
  button(/^Space Station,/).focus();
  await user.keyboard("{Enter}");
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(main()).toBe("Attack Bob");
});

test("the amount does not survive a new position", async () => {
  const state = threePlayers(9);
  const { update, user } = show(state);
  await user.click(button("Attack Bob"));
  update(
    viewMatch(tableOf({ ...state, rng: 2, scrapHeap: ["ram#2"] }, "hhc"), "0"),
  );
  expect(main()).toBe("Attack Bob");
  // As after a redo.
  update(viewMatch(tableOf(state, "hhc"), "0"));
  expect(main()).toBe("Attack Bob");
});

test("Escape gives the keyboard back to the button", async () => {
  const { user } = show(threePlayers(9));
  await user.click(button("Attack Bob"));
  button("Less").focus();
  await user.keyboard("{Escape}");
  expect(document.activeElement).toBe(button("Attack Bob"));
});

// Double clicks. `detail` is how many clicks the browser counts in a row.

const click = (name: string, detail: number) =>
  fireEvent.click(button(name), { detail });
/** Lets `ms` go by. Needs fake timers. */
const wait = (ms: number) => flush(() => vi.advanceTimersByTime(ms));

test("a double click on Play all does not open the attack", () => {
  vi.useFakeTimers();
  const { sent } = playTable(freeForAll(3, { hand: ["viper", "viper"] }));
  click("Play all", 1);
  expect(main()).toBe("Attack Bob");
  click("Attack Bob", 2);
  expect(main()).toBe("Attack Bob");
  wait(450);
  click("Attack Bob", 2);
  expect(main()).toBe("Attack Bob");
  // Later, it is a click like any other.
  wait(50);
  click("Attack Bob", 3);
  expect(main()).toBe("Send 2 to Bob");
  expect(sent.mock.calls).toEqual([[{ type: "playAll" }]]);
});

test.each([
  ["End turn", 9, {}],
  // Bob is out, and the next opponent takes his place.
  ["Attack Computer 1", 9, { authority: { "1": 7 } }],
  // The same, with an outpost: the small End turn is another button.
  [
    "Pick a target",
    9,
    { authority: { "1": 7 }, basesOf: { "2": ["warWorld"] } },
  ],
])(
  "a third fast click after Send does nothing on %s",
  (next, combat, patch) => {
    vi.useFakeTimers();
    const seats = "hhcc";
    const { sent } = playBoard(
      tableOf(freeForAll(4, { combat, ...patch }), seats),
    );
    click("Attack Bob", 1);
    fireEvent.click(button(/^Send/), { detail: 2 });
    expect(main()).toBe(next);
    for (const pause of [0, 400]) {
      wait(pause);
      click(next, 3);
      expect(main()).toBe(next);
    }
    expect(sent).toHaveBeenCalledTimes(1);
  },
);

// Keyboard

/** Ann plays her hand and has combat to spare, in a real match. */
function annCanAttack(): MatchState {
  for (let seed = 1; seed < 500; seed++) {
    const match = createMatch(
      setupOf({ mode: "freeForAll", seed, seats: seatsOf("hcc") }),
    );
    if (match.state.turn.active !== "0") continue;
    const played = play(match, { type: "playAll" });
    const ann = played.state.players.find((p) => p.id === "0");
    if (ann && ann.combat > 1) return match;
  }
  throw new Error("Ann never has two combat");
}

/** The application, on Ann's hand. What was sent is read from the save. */
async function openAnnsTurn() {
  const match = annCanAttack();
  const { saves, user } = openApp({ storage: storageWith(match) });
  await user.click(button("Continue"));
  const sent = () => saves.load(match.setup.id)?.actions.map((a) => a.action);
  return { sent, user };
}

test("holding Enter opens the amount and stops there", async () => {
  const { sent } = await openAnnsTurn();
  mainButton()?.focus();
  hold("Enter", 20);
  expect(main()).toBe("Attack Computer 1");
  hold("Enter", 20);
  expect(main()).toBe("Send 2 to Computer 1");
  expect(sent()).toEqual([{ type: "playAll" }]);
});

/** Ann, in a real match, with Bob to attack and this much combat or more. */
function annWithCombat(least: number): MatchState {
  for (let seed = 1; seed < 100; seed++)
    for (const match of randomMatch(seed, "m1", 3)) {
      const { legal, mainButton } = viewMatch(match, "0").game;
      const canAttackBob = legal.some(
        (a) =>
          a.type === "attackPlayer" && a.target === "1" && a.amount >= least,
      );
      const out = match.state.sides.some((side) => side.authority <= 0);
      if (mainButton === "attack" && canAttackBob && !out) return match;
    }
  throw new Error("Ann never has that much");
}

test("holding Enter on Less goes on", async () => {
  const { user } = openApp({ storage: storageWith(annWithCombat(5)) });
  await user.click(button("Continue"));
  await user.click(button("Show my hand"));
  await user.click(button("Attack Bob"));
  const amount = () => Number(/^Send (\d+) to Bob$/.exec(main() ?? "")?.[1]);
  const most = amount();
  button("Less").focus();
  hold("Enter", 2);
  expect(amount()).toBe(most - 3);
});

test("the keyboard stays on the button after the first press", async () => {
  const { sent, user } = await openAnnsTurn();
  mainButton()?.focus();
  await user.keyboard("{Enter}");
  const attack = button("Attack Computer 1");
  // Play all was another element: the focus has moved on to this one.
  expect(document.activeElement).toBe(attack);
  await user.keyboard("{Enter}");
  expect(button("Send 2 to Computer 1")).toBe(attack);
  expect(document.activeElement).toBe(attack);
  await user.keyboard("{Enter}");
  expect(sent()).toEqual([
    { type: "playAll" },
    { type: "attackPlayer", target: "1", amount: 2 },
  ]);
  expect(document.activeElement).toBe(button("End turn"));
});

/** Ann has a Scout to play, and only War World to attack Bob through. */
const behindWarWorld = () =>
  threePlayers(4, { hand: ["scout"], basesOf: { "1": ["warWorld"] } });

test("the keyboard stays on Pick a target, which does nothing", async () => {
  const { sent, user } = playTable(behindWarWorld());
  mainButton()?.focus();
  await user.keyboard("{Enter}");
  expect(document.activeElement).toBe(button("Pick a target"));
  await user.keyboard("{Enter}");
  await user.keyboard(" ");
  await user.click(button("Pick a target"));
  expect(sent.mock.calls).toEqual([[{ type: "playAll" }]]);
  expect(document.activeElement).toBe(button("Pick a target"));
});

test("the keyboard stays there too after knocking a player out", async () => {
  const state = freeForAll(4, {
    combat: 9,
    authority: { "1": 7 },
    basesOf: { "2": ["warWorld"] },
  });
  const { user } = playBoard(tableOf(state, "hhcc"));
  mainButton()?.focus();
  await user.keyboard("{Enter}{Enter}");
  expect(document.activeElement).toBe(button("Pick a target"));
});

// Focus that has left the main button must not come back by itself: the next
// Enter would end the turn.

test("a base attacked with the keyboard does not send the focus to End turn", async () => {
  const { sent, user } = playTable(behindWarWorld());
  mainButton()?.focus();
  await user.keyboard("{Enter}");
  area("Bob's bases").getByRole("button").focus();
  await user.keyboard("{Enter}");
  expect(main()).toBe("End turn");
  expect(document.activeElement).toBe(document.body);
  await user.keyboard("{Enter}");
  expect(sent.mock.calls).toEqual([
    [{ type: "playAll" }],
    [{ type: "attackBase", card: "warWorld#1" }],
  ]);
});

test("nor does a choice, once answered", async () => {
  const { user } = playTable(threePlayers(0, { hand: ["tradeBot", "scout"] }));
  mainButton()?.focus();
  await user.keyboard("{Enter}");
  button("None").focus();
  await user.keyboard("{Enter}");
  expect(mainButton()).not.toBeNull();
  expect(document.activeElement).not.toBe(mainButton());
});

test("nor does the turn of a computer, once over", async () => {
  const state = threePlayers(0);
  const view = viewMatch(tableOf(state, "hhc"), "0");
  const { update, user } = showView(view);
  mainButton()?.focus();
  await user.keyboard("{Enter}");
  update(view, true);
  expect(mainButton()).toBeNull();
  update(view, false);
  expect(main()).toBe("End turn");
  expect(document.activeElement).toBe(document.body);
});

test("nor does a window that was opened and closed", async () => {
  const state = threePlayers(4);
  const { update, user } = show(state);
  mainButton()?.focus();
  button("Menu").focus();
  await user.keyboard("{Enter}");
  await user.keyboard("{Escape}");
  expect(document.activeElement).toBe(button("Menu"));
  button("Menu").blur();
  update(viewMatch(tableOf(threePlayers(0), "hhc"), "0"));
  expect(main()).toBe("End turn");
  expect(document.activeElement).toBe(document.body);
});
