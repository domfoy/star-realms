import { readFileSync, readdirSync } from "node:fs";
import {
  act as flush,
  createEvent,
  fireEvent,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import type { Action, GameEvent } from "../../src/engine";
import {
  viewMatch,
  type LogEntry,
  type MatchState,
  type MatchView,
} from "../../src/match/match";
import { describeEvent } from "../../src/ui/describe";
import { act, game, player } from "../engine/helpers";
import { play } from "../match/helpers";
import {
  area,
  matchOf,
  names,
  playBoard,
  showBoard,
  showView,
} from "./helpers";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const inHand = (name: RegExp) =>
  area("Your hand").getByRole("button", { name });
const viewOf = (match: MatchState) => viewMatch(match, "0");

/** Lets `ms` go by, and React draw. Needs fake timers. */
const wait = (ms: number) => flush(() => vi.advanceTimersByTime(ms));

// Undo and redo

test.each([
  [true, false],
  [false, true],
])("undo is %s and redo is %s, as the match says", async (canUndo, canRedo) => {
  const view = viewOf(matchOf(game()));
  const { undo, redo, user } = showView({ ...view, canUndo, canRedo });
  await user.click(button("Undo"));
  await user.click(button("Redo"));
  expect(undo).toHaveBeenCalledTimes(canUndo ? 1 : 0);
  expect(redo).toHaveBeenCalledTimes(canRedo ? 1 : 0);
});

const KEYS: [string, "undo" | "redo"][] = [
  ["{Control>}z{/Control}", "undo"],
  ["{Meta>}z{/Meta}", "undo"],
  ["{Control>}{Shift>}Z{/Shift}{/Control}", "redo"],
  ["{Meta>}{Shift>}Z{/Shift}{/Meta}", "redo"],
];

test.each(KEYS)("%s: %s", async (keys, called) => {
  const view = viewOf(matchOf(game()));
  const shown = showView({ ...view, canUndo: true, canRedo: true });
  await shown.user.keyboard(keys);
  expect(shown.undo).toHaveBeenCalledTimes(called === "undo" ? 1 : 0);
  expect(shown.redo).toHaveBeenCalledTimes(called === "redo" ? 1 : 0);
});

test("the keys do nothing while busy, or with nothing to undo", async () => {
  const view = viewOf(matchOf(game()));
  const shown = showView(
    { ...view, canUndo: true, canRedo: true },
    { busy: true },
  );
  for (const [keys] of KEYS) await shown.user.keyboard(keys);
  expect(button("Undo")).toHaveProperty("disabled", true);
  shown.update({ ...view, canUndo: false, canRedo: false }, false);
  for (const [keys] of KEYS) await shown.user.keyboard(keys);
  expect(shown.undo).not.toHaveBeenCalled();
  expect(shown.redo).not.toHaveBeenCalled();
});

test("undo takes back the card that asked something", async () => {
  const { user } = playBoard(matchOf(game({ hand: ["tradeBot", "scout"] })));
  await user.click(inHand(/^Trade Bot/));
  expect(screen.getByText("Scrap a card from your hand")).toBeTruthy();
  await user.click(button("Undo"));
  expect(screen.queryByText("Scrap a card from your hand")).toBeNull();
  expect(inHand(/^Trade Bot/)).toBeTruthy();
});

// Double clicks

test("a double click on a card plays only that card", async () => {
  const { sent, user } = playBoard(
    matchOf(game({ hand: ["scout", "viper", "viper"] })),
  );
  await user.dblClick(inHand(/^Scout/));
  expect(sent.mock.calls).toEqual([[{ type: "playCard", card: "scout#1" }]]);
});

test("a double click on the main button does one thing", async () => {
  const { sent, user } = playBoard(matchOf(game({ hand: ["viper"] })));
  await user.dblClick(button("Play all"));
  expect(sent.mock.calls).toEqual([[{ type: "playAll" }]]);
  expect(button("Attack")).toBeTruthy();
});

/** Clicks a button again as the browser reports a double click. */
const secondClick = (name: string) =>
  fireEvent.click(button(name), { detail: 2 });

test("a slow double click on Play all does not attack, a later click does", () => {
  vi.useFakeTimers();
  const { sent } = playBoard(matchOf(game({ hand: ["viper"] })));
  fireEvent.click(button("Play all"), { detail: 1 });
  wait(450);
  secondClick("Attack");
  expect(sent.mock.calls).toEqual([[{ type: "playAll" }]]);
  wait(50);
  secondClick("Attack");
  expect(sent).toHaveBeenCalledTimes(2);
});

test("the main button waits less for the same action again", () => {
  vi.useFakeTimers();
  const state = game({ hand: ["scout"] });
  const { act: sent, update } = showBoard(state);
  fireEvent.click(button("Play all"), { detail: 1 });
  update(viewOf(matchOf({ ...state, rng: 2, scrapHeap: ["ram#2"] })));
  wait(350);
  secondClick("Play all");
  expect(sent).toHaveBeenCalledTimes(2);
});

test("a fast series of undos and redos is not half ignored", async () => {
  const start = matchOf(game({ hand: ["scout", "viper", "ram"] }));
  const cards = ["scout#1", "viper#1", "ram#1"];
  const { sent } = playBoard(
    play(start, ...cards.map((card): Action => ({ type: "playCard", card }))),
  );
  fireEvent.click(button("Undo"), { detail: 1 });
  fireEvent.click(button("Undo"), { detail: 2 });
  fireEvent.click(button("Undo"), { detail: 3 });
  fireEvent.click(button("Redo"), { detail: 1 });
  fireEvent.click(button("Redo"), { detail: 2 });
  expect(sent.mock.calls.flat()).toEqual([
    "undo",
    "undo",
    "undo",
    "redo",
    "redo",
  ]);
});

test("the keys leave an ability menu and text fields alone", async () => {
  const view = viewOf(matchOf(game({ bases: ["tradingPost"] })));
  const { undo, user } = showView({ ...view, canUndo: true });
  await user.click(button(/^Trading Post/));
  await user.keyboard("{Control>}z{/Control}");
  expect(undo).not.toHaveBeenCalled();
  await user.keyboard("{Escape}");

  const field = document.createElement("input");
  document.body.append(field);
  field.focus();
  // `fireEvent` returns false when the browser's own undo is prevented.
  expect(fireEvent.keyDown(field, { key: "z", ctrlKey: true })).toBe(true);
  field.remove();
  expect(undo).not.toHaveBeenCalled();
  await user.keyboard("{Control>}z{/Control}");
  expect(undo).toHaveBeenCalledTimes(1);
});

test("undo then redo does not open an ability menu again", async () => {
  const start = matchOf(
    game({ hand: ["scout"], bases: ["tradingPost"], tradeRow: ["ram"] }),
  );
  const { user } = playBoard(
    play(start, { type: "playCard", card: "scout#1" }),
  );
  await user.click(button(/^Trading Post/));
  expect(screen.getByRole("dialog", { name: /abilities$/ })).toBeTruthy();
  await user.click(button("Undo"));
  await user.click(button("Redo"));
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("clicks are ignored until the view changes", () => {
  const state = game({ hand: ["scout", "viper"], trade: 2 });
  const { act: sent, undo, update, view } = showBoard(state);
  fireEvent.click(inHand(/^Scout/));
  fireEvent.click(inHand(/^Viper/));
  fireEvent.click(button("Play all"));
  fireEvent.click(button(/^Explorer/));
  // The same view again changes nothing.
  update({ ...structuredClone(view), canUndo: false });
  fireEvent.click(inHand(/^Viper/));
  expect(sent).toHaveBeenCalledTimes(1);

  const next = act(state, { type: "playCard", card: "scout#1" });
  update({ ...viewOf(matchOf(next)), canUndo: true });
  fireEvent.click(inHand(/^Viper/));
  fireEvent.click(button("Undo"));
  expect(sent).toHaveBeenCalledTimes(2);
  expect(undo).not.toHaveBeenCalled();
});

test("a choice is answered once", () => {
  const state = act(game({ hand: ["tradeBot", "scout"] }), {
    type: "playCard",
    card: "tradeBot#1",
  });
  const { act: sent } = showBoard(state);
  fireEvent.click(button("None"));
  fireEvent.click(button("None"));
  fireEvent.click(inHand(/^Scout/));
  fireEvent.click(button("Scout"));
  expect(sent).toHaveBeenCalledTimes(1);
});

test("after a refusal the controls come back within 500 ms", () => {
  vi.useFakeTimers();
  const { act: sent } = showBoard(
    act(game({ hand: ["tradeBot", "scout"] }), {
      type: "playCard",
      card: "tradeBot#1",
    }),
  );
  fireEvent.click(inHand(/^Scout/));
  fireEvent.click(button("Scout"));
  wait(200);
  fireEvent.click(button("Scout"));
  expect(sent).toHaveBeenCalledTimes(1);
  wait(300);
  fireEvent.click(button("Scout"));
  expect(sent).toHaveBeenCalledTimes(2);
});

// Zoom

const zoom = () => screen.queryByRole("tooltip");

/** One event of a finger. jsdom has no `pointerType` of its own. */
function touch(
  card: HTMLElement,
  type: "pointerDown" | "pointerUp" | "pointerCancel",
) {
  const event = createEvent[type](card);
  Object.defineProperty(event, "pointerType", { value: "touch" });
  fireEvent(card, event);
}

/** A mouse or a finger, with fake timers. */
function pointer() {
  vi.useFakeTimers();
  // Testing Library only moves fake timers on when it finds Jest.
  const advanceTimersByTime = (ms: number) => vi.advanceTimersByTime(ms);
  vi.stubGlobal("jest", { advanceTimersByTime });
  return userEvent.setup({ delay: null });
}

test("hovering a card for 300 ms enlarges it, leaving closes it", async () => {
  const user = pointer();
  showBoard(game({ tradeRow: ["freighter"], hand: ["scout"] }));
  const card = area("Trade row").getByRole("group", { name: /^Freighter/ });
  await user.hover(card);
  wait(299);
  expect(zoom()).toBeNull();
  wait(1);
  const text =
    "You may put the next ship you acquire this turn on top of your deck.";
  expect(within(screen.getByRole("tooltip")).getByText(text)).toBeTruthy();
  await user.unhover(card);
  expect(zoom()).toBeNull();
});

test("a pointer that only passes over a card enlarges nothing", async () => {
  const user = pointer();
  showBoard(game({ hand: ["scout"] }));
  await user.hover(inHand(/^Scout/));
  wait(200);
  await user.unhover(inHand(/^Scout/));
  wait(1000);
  expect(zoom()).toBeNull();
});

test("a base is enlarged upright", async () => {
  const user = pointer();
  showBoard(game({ tradeRow: ["warWorld"] }));
  await user.hover(area("Trade row").getByLabelText(/^War World/));
  wait(300);
  const large = within(screen.getByRole("tooltip")).getByLabelText(/^War/);
  expect(large.className).toContain("card--large");
  expect(large.className).not.toContain("card--sideways");
});

test("cards in piles, in the panel and in lists can be enlarged", async () => {
  const user = pointer();
  showBoard(
    act(game({ hand: ["tradeBot"], discard: ["cutter", "ram"] }), {
      type: "playCard",
      card: "tradeBot#1",
    }),
  );
  const expectZoom = async (element: HTMLElement, name: RegExp) => {
    await user.hover(element);
    wait(300);
    expect(
      within(screen.getByRole("tooltip")).getByLabelText(name),
    ).toBeTruthy();
    await user.unhover(element);
  };
  await expectZoom(button("Your discard pile, show all"), /^Ram/);
  const panel = area("Scrap a card from your discard pile");
  await expectZoom(panel.getByLabelText(/^Cutter/), /^Cutter/);
  await user.click(button("Your discard pile, show all"));
  const list = within(screen.getByRole("dialog"));
  await expectZoom(list.getByLabelText(/^Cutter/), /^Cutter/);
});

test("a long press enlarges the card without playing it", async () => {
  const user = pointer();
  const { act: sent } = showBoard(game({ hand: ["scout"] }));
  const card = inHand(/^Scout/);
  await user.pointer({ keys: "[TouchA>]", target: card });
  wait(399);
  expect(zoom()).toBeNull();
  wait(1);
  expect(zoom()).toBeTruthy();
  await user.pointer({ keys: "[/TouchA]", target: card });
  expect(zoom()).toBeNull();
  expect(sent).not.toHaveBeenCalled();
  // A short tap still plays it.
  await user.pointer({ keys: "[TouchA]", target: card });
  expect(sent).toHaveBeenCalledTimes(1);
});

test.each(["pointerUp", "pointerCancel"] satisfies (
  | "pointerUp"
  | "pointerCancel"
)[])(
  "a long press ended by %s without a click leaves the keyboard working",
  (end) => {
    vi.useFakeTimers();
    const { act: sent } = showBoard(game({ hand: ["scout"] }));
    const card = inHand(/^Scout/);
    touch(card, "pointerDown");
    wait(400);
    expect(zoom()).toBeTruthy();
    touch(card, end);
    if (end === "pointerUp") wait(100);
    // What Enter does on a button.
    fireEvent.click(card, { detail: 0 });
    expect(sent).toHaveBeenCalledTimes(1);
  },
);

test("the enlarged card goes away with the card itself", async () => {
  const user = pointer();
  const state = game({ hand: ["scout"], tradeRow: ["ram"], trade: 3 });
  const { update } = showBoard(state);
  await user.hover(area("Trade row").getByLabelText(/^Ram/));
  wait(300);
  expect(zoom()).toBeTruthy();
  const next = act(state, { type: "acquire", card: "ram#1" });
  update(viewOf(matchOf(next)));
  expect(zoom()).toBeNull();
});

// Log, menu and piles

const ANN_AND_BOB = { "0": "Ann", "1": "Bob" };

test.each([
  [{ type: "turnStarted", player: "0" }, "Ann's turn begins"],
  [
    { type: "shuffled", player: "0" },
    "Ann shuffled the discard pile into a new deck",
  ],
  [{ type: "drew", player: "0", count: 1 }, "Ann drew a card"],
  [{ type: "drew", player: "0", count: 2 }, "Ann drew 2 cards"],
  [{ type: "played", player: "0", card: "cutter#1" }, "Ann played Cutter"],
  [
    { type: "acquired", player: "1", card: "ram#1", terms: { paid: 3 } },
    "Bob acquired Ram",
  ],
  [
    {
      type: "scrapped",
      player: "0",
      card: "viper#1",
      from: "hand",
      source: "tradeBot#1",
    },
    "Ann scrapped Viper",
  ],
  [{ type: "discarded", player: "0", card: "scout#1" }, "Ann discarded Scout"],
  [
    {
      type: "baseDestroyed",
      player: "1",
      card: "theHive#1",
      by: "0",
      using: { combat: 5 },
    },
    "Bob's The Hive was destroyed",
  ],
  [
    {
      type: "gained",
      player: "0",
      source: "cutter#1",
      resource: "authority",
      amount: 4,
      before: 50,
      after: 54,
    },
    "Ann gained 4 authority from Cutter",
  ],
  [
    { type: "movedToDeck", player: "0", card: "ram#1" },
    "Ann put Ram on top of the deck",
  ],
  [
    { type: "copied", player: "0", card: "stealthNeedle#1", copyOf: "ram" },
    "Ann's Stealth Needle copied Ram",
  ],
  [
    {
      type: "attacked",
      player: "0",
      target: "1",
      amount: 5,
      before: 50,
      after: 45,
    },
    "Ann attacked Bob for 5",
  ],
  [
    { type: "mustDiscard", player: "1", by: "0", source: "corvette#1" },
    "Bob must discard a card",
  ],
  [{ type: "won", players: ["0"] }, "Ann won the game"],
  [{ type: "won", players: ["0", "1"] }, "Ann and Bob won the game"],
] satisfies [GameEvent, string][])("the log says %j as: %s", (event, text) => {
  expect(describeEvent(event, ANN_AND_BOB)).toBe(text);
});

test("the log says who is out", async () => {
  const event: GameEvent = { type: "eliminated", player: "1" };
  const view = viewOf(matchOf(game()));
  const { user } = showView({ ...view, log: [{ turn: 1, event }] });
  await user.click(button("Menu"));
  expect(within(screen.getByRole("log")).getByText("Bob is out")).toBeTruthy();
});

/** Ann's turn 1, Bob's turn 2, then Ann's turn 3 with a Scout played. */
function threeTurns(): MatchState {
  const state = game({
    hand: ["cutter"],
    deck: ["scout", "scout", "scout", "scout", "scout"],
    enemyHand: ["ram"],
  });
  return play(
    matchOf(state),
    { type: "playCard", card: "cutter#1" },
    { type: "endTurn" },
    { type: "playCard", card: "ram#1" },
    { type: "endTurn" },
    { type: "playCard", card: "scout#1" },
  );
}

/** The texts of the log, headings included. */
const logTexts = () =>
  within(screen.getByRole("log"))
    .getAllByText(/./)
    .filter((element) => element.children.length === 0)
    .map((element) => element.textContent);

test("the log marks where your last turn ended", async () => {
  const { user } = showView(viewOf(threeTurns()));
  await user.click(button("Menu"));
  expect(
    screen.getByRole("heading", { name: "Since your last turn" }),
  ).toBeTruthy();
  const texts = logTexts();
  const mark = texts.indexOf("Since your last turn");
  expect(texts.slice(0, mark)).toEqual([
    "Ann played Cutter",
    "Ann gained 4 authority from Cutter",
    "Ann gained 2 trade from Cutter",
    "Ann drew 5 cards",
  ]);
  expect(texts.slice(mark + 1)).toEqual([
    "Bob's turn begins",
    "Bob played Ram",
    "Bob gained 5 combat from Ram",
    "Bob shuffled the discard pile into a new deck",
    "Bob drew a card",
    "Ann's turn begins",
    "Ann played Scout",
    "Ann gained 1 trade from Scout",
  ]);
});

test("no mark before your first turn has ended", async () => {
  const match = play(matchOf(game({ hand: ["cutter"] })), {
    type: "playCard",
    card: "cutter#1",
  });
  const { user } = showView(viewOf(match));
  await user.click(button("Menu"));
  expect(screen.queryByText("Since your last turn")).toBeNull();
});

test("the menu shows the scrap heap, and only calls back", async () => {
  const state = game({ hand: ["scout"] });
  state.scrapHeap = ["ram#1", "viper#1"];
  const { act: sent, onNewGame, user } = showBoard(state);
  await user.click(button("Menu"));
  const menu = within(screen.getByRole("dialog", { name: "Menu" }));
  expect(menu.getByLabelText(/^Ram/)).toBeTruthy();
  expect(menu.getByLabelText(/^Viper/)).toBeTruthy();
  await user.click(menu.getByRole("button", { name: "End turn now" }));
  expect(sent.mock.calls).toEqual([[{ type: "endTurn" }]]);
  expect(onNewGame).not.toHaveBeenCalled();
});

test("New game in the menu", async () => {
  const { act: sent, onNewGame, user } = showBoard(game());
  await user.click(button("Menu"));
  await user.click(button("New game"));
  expect(onNewGame).toHaveBeenCalledTimes(1);
  expect(sent).not.toHaveBeenCalled();
});

test("the turn cannot be ended from the menu during a choice", async () => {
  const state = act(game({ hand: ["tradeBot", "scout"] }), {
    type: "playCard",
    card: "tradeBot#1",
  });
  const { user } = showBoard(state);
  await user.click(button("Menu"));
  expect(button("End turn now")).toHaveProperty("disabled", true);
});

test("the menu keeps the keyboard inside, and Escape closes it", async () => {
  const { user } = showBoard(game({ hand: ["scout"] }));
  await user.click(button("Menu"));
  const menu = screen.getByRole("dialog", { name: "Menu" });
  for (let step = 0; step < 12; step += 1) {
    expect(menu.contains(document.activeElement)).toBe(true);
    await user.tab({ shift: step > 6 });
  }
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(button("Menu"));
});

test("clicking a discard pile lists its cards, last one first", async () => {
  const state = game({ discard: ["cutter", "ram"] });
  player(state, "1").discard = ["patrolMech#1"];
  const { user } = showBoard(state, { busy: true });
  await user.click(button("Your discard pile, show all"));
  const yours = within(
    screen.getByRole("dialog", { name: "Your discard pile" }),
  );
  expect(names("group", yours)).toEqual([
    "Ram, Blob ship, cost 3",
    "Cutter, Trade Federation ship, cost 2",
  ]);
  await user.click(yours.getByRole("button", { name: "Close" }));
  await user.click(button("Bob's discard pile, show all"));
  const theirs = within(
    screen.getByRole("dialog", { name: "Bob's discard pile" }),
  );
  expect(theirs.getByLabelText(/^Patrol Mech/)).toBeTruthy();
});

/** Bob ends his turn while Ann looks elsewhere: she has a card to discard. */
function discardDuringBobsTurn() {
  const state = game({
    first: "1",
    hand: ["scout"],
    enemyHand: ["viper", "ram"],
    tradeRow: ["freighter"],
  });
  player(state, "0").discard = ["cutter#1"];
  player(state, "0").pendingDiscards = 1;
  const shown = showBoard(state, { busy: true });
  const next = act(state, { type: "endTurn" });
  return {
    ...shown,
    endTurn: () => shown.update(viewOf(matchOf(next)), false),
  };
}

test.each([
  ["Menu", "Menu"],
  ["Your discard pile, show all", "Your discard pile"],
])(
  "a forced discard waits behind an open window: %s",
  async (opener, title) => {
    const { endTurn, user } = discardDuringBobsTurn();
    await user.click(button(opener));
    const dialog = screen.getByRole("dialog", { name: title });
    endTurn();
    const panel = screen.getByRole("region", { name: "Discard a card" });
    expect(dialog.contains(document.activeElement)).toBe(true);
    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(panel);
  },
);

test("the panel takes the keyboard once, not after each enlarged card", async () => {
  const user = pointer();
  const { endTurn } = discardDuringBobsTurn();
  const freighter = () => area("Trade row").getByLabelText(/^Freighter/);
  await user.hover(freighter());
  wait(300);
  endTurn();
  const panel = screen.getByRole("region", { name: "Discard a card" });
  expect(document.activeElement).not.toBe(panel);
  await user.unhover(freighter());
  expect(zoom()).toBeNull();
  expect(document.activeElement).toBe(panel);

  inHand(/^Ram/).focus();
  await user.hover(freighter());
  wait(300);
  expect(zoom()).toBeTruthy();
  await user.unhover(freighter());
  expect(document.activeElement).toBe(inHand(/^Ram/));
});

test("a counter shows the discards a player still has to make", () => {
  const state = game();
  player(state, "1").pendingDiscards = 2;
  showBoard(state);
  const bob = within(screen.getByRole("group", { name: /^Bob: 50/ }));
  expect(bob.getByLabelText("Must discard 2 cards")).toBeTruthy();
  const ann = within(screen.getByRole("group", { name: /^Ann: 50/ }));
  expect(ann.queryByLabelText(/^Must discard/)).toBeNull();
});

// Labels

const labels = () =>
  [...document.querySelectorAll(".label")].map((label) => label.textContent);

test("new gains show for less than a second, over a board that still works", () => {
  vi.useFakeTimers();
  const before = matchOf(game({ hand: ["cutter", "scout"] }));
  const { act: sent, update } = showView(viewOf(before));
  const after = play(before, { type: "playCard", card: "cutter#1" });
  update(viewOf(after));
  expect(labels()).toEqual(["+4 Authority", "+2 Trade"]);
  fireEvent.click(inHand(/^Scout/));
  expect(sent).toHaveBeenCalledTimes(1);
  const css = readFileSync("src/ui/Labels.css", "utf8");
  expect(css).toContain("pointer-events: none");
  wait(900);
  expect(labels()).toEqual([]);
});

test("leaving the board stops the timers of the labels", () => {
  const before = matchOf(game({ hand: ["cutter"] }));
  const { unmount, update } = showView(viewOf(before));
  vi.useFakeTimers();
  update(viewOf(play(before, { type: "playCard", card: "cutter#1" })));
  expect(vi.getTimerCount()).toBeGreaterThan(0);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

test("the log of the past shows no label, nor does an undo", () => {
  const before = matchOf(game({ hand: ["cutter", "viper"] }));
  const after = play(before, { type: "playCard", card: "cutter#1" });
  const { update } = showView(viewOf(after));
  expect(labels()).toEqual([]);
  update(viewOf(before));
  expect(labels()).toEqual([]);
  // Another card instead: only what is new.
  update(viewOf(play(before, { type: "playCard", card: "viper#1" })));
  expect(labels()).toEqual(["+1 Combat"]);
});

test("an undo takes back the labels still on screen", () => {
  const before = matchOf(game({ hand: ["cutter"] }));
  const { update } = showView(viewOf(before));
  update(viewOf(play(before, { type: "playCard", card: "cutter#1" })));
  expect(labels()).toHaveLength(2);
  update(viewOf(before));
  expect(labels()).toEqual([]);
});

test("a log that did not change shows no label twice", () => {
  vi.useFakeTimers();
  const before = matchOf(game({ hand: ["viper"] }));
  const { update } = showView(viewOf(before));
  const after: MatchView = viewOf(
    play(before, { type: "playCard", card: "viper#1" }),
  );
  update(after);
  wait(900);
  const log: LogEntry[] = structuredClone(after.log);
  update({ ...after, log });
  expect(labels()).toEqual([]);
});

// Reduced motion: jsdom ignores media queries, so the style sheets are read.

const STYLE_SHEETS = readdirSync("src/ui").filter((f) => f.endsWith(".css"));
const MOTION_ALLOWED = "@media (prefers-reduced-motion: no-preference) {";

/** Splits a style sheet into what is always applied and what needs motion. */
function byMotion(css: string): { always: string; moving: string } {
  const start = css.indexOf(MOTION_ALLOWED);
  if (start < 0) return { always: css, moving: "" };
  let end = start + MOTION_ALLOWED.length;
  for (let depth = 1; depth > 0; end += 1) {
    if (css[end] === undefined) throw new Error("Unclosed block");
    if (css[end] === "{") depth += 1;
    if (css[end] === "}") depth -= 1;
  }
  const rest = byMotion(css.slice(end));
  return {
    always: css.slice(0, start) + rest.always,
    moving: css.slice(start, end) + rest.moving,
  };
}

test.each(STYLE_SHEETS)("%s moves nothing when motion is reduced", (file) => {
  const css = readFileSync(`src/ui/${file}`, "utf8");
  expect(byMotion(css).always).not.toMatch(/transition|animation|@keyframes/);
});

test("card movement takes at most 150 ms", () => {
  const moving = STYLE_SHEETS.map((file) => {
    const css = readFileSync(`src/ui/${file}`, "utf8");
    return byMotion(css).moving;
  }).join("\n");
  const durations = [...moving.matchAll(/transition:[^;]*?(\d+)ms/g)].map(
    ([, ms]) => Number(ms),
  );
  expect(durations).not.toEqual([]);
  expect(Math.max(...durations)).toBeLessThanOrEqual(150);
});
