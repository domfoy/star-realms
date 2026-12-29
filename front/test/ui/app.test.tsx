import {
  act as flush,
  fireEvent,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { StrictMode } from "react";
import { expect, onTestFinished, test, vi } from "vitest";
import { defOf } from "../../src/engine";
import { CARD_DEFS } from "../../src/engine/cards";
import { createMatch, viewMatch, type MatchState } from "../../src/match/match";
import { useMatch } from "../../src/match/useMatch";
import { player } from "../engine/helpers";
import { MemoryStorage, play, randomMatch, setupOf } from "../match/helpers";
import {
  AGAINST_COMPUTER,
  button,
  mainButton,
  openApp,
  seedStartedBy,
  storageWith,
  storeOf,
} from "./appHelpers";
import { area, names } from "./helpers";

/** Catches what is logged as errors during this test. */
function loggedErrors(): () => string[] {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  onTestFinished(() => spy.mockRestore());
  return () => spy.mock.calls.map((call) => call.join(" "));
}

/** Everything the document says, to a screen reader too. */
function everythingSaid(): string {
  const labels = [...document.querySelectorAll("[aria-label]")].map((e) =>
    e.getAttribute("aria-label"),
  );
  return [document.body.textContent, ...labels].join("\n");
}

function expectNoCard() {
  const said = everythingSaid();
  for (const { name } of CARD_DEFS) expect(said).not.toContain(name);
  expect(document.querySelector("[data-card], .board")).toBeNull();
}

/** The hand at the bottom of the board, as the names of its cards. */
const handShown = () =>
  [...names("button", area("Your hand")), ...names("group", area("Your hand"))]
    .map((name) => name?.split(",")[0])
    .sort();

const handOf = (match: MatchState, id: string) =>
  player(match.state, id)
    .hand.map((card) => defOf(card).name)
    .sort();

/** A match between two people, as it is once its first turn is over. */
function secondTurn(seed = 1): MatchState {
  return play(createMatch(setupOf({ seed })), { type: "endTurn" });
}

/** The last position of a random game of two people before it is won. */
function almostWon(): MatchState {
  for (let seed = 1; seed < 50; seed++) {
    const match = randomMatch(seed).at(-2);
    const id = match?.state.turn.active;
    if (match && id && viewMatch(match, id).game.mainButton === "attack")
      return match;
  }
  throw new Error("No game ends with an attack");
}

/** Ends the turn through the menu, whatever is left to do. */
function endTurn() {
  fireEvent.click(button("Menu"));
  fireEvent.click(button("End turn now"));
}

// Two players

test("a game of two people starts on the pass screen, with their names", async () => {
  const seed = seedStartedBy("1");
  const { user } = openApp({ seed });
  await user.type(screen.getByLabelText("Player 1"), "Ana");
  await user.type(screen.getByLabelText("Player 2"), "Bea");
  await user.click(button("Two players"));
  expect(screen.getByRole("heading", { name: "Pass to Bea" })).toBeTruthy();
  expectNoCard();
  await user.click(button("Show my hand"));
  expect(handShown()).toEqual(handOf(createMatch(setupOf({ seed })), "1"));
  expect(screen.getByRole("group", { name: /^Ana: 50/ })).toBeTruthy();
});

test("ending a turn hides everything until the next player clicks", () => {
  openApp({ storage: storageWith(createMatch(setupOf())) });
  fireEvent.click(button("Continue"));
  const first = createMatch(setupOf()).state.turn.active;
  const [next, name] = first === "0" ? ["1", "Bob"] : ["0", "Ann"];
  fireEvent.click(button("Show my hand"));
  expect(handShown()).toEqual(handOf(createMatch(setupOf()), first));

  endTurn();
  // At once: nothing was awaited.
  expect(screen.getByRole("heading", { name: `Pass to ${name}` })).toBeTruthy();
  expectNoCard();

  fireEvent.click(button("Show my hand"));
  expect(handShown()).toEqual(handOf(secondTurn(), next));
  expect(button("Undo")).toHaveProperty("disabled", true);
});

test("the next player's hand never reaches the document before the click", () => {
  openApp({ storage: storageWith(createMatch(setupOf())) });
  fireEvent.click(button("Continue"));
  fireEvent.click(button("Show my hand"));
  const added: Node[] = [];
  const observer = new MutationObserver(() => {});
  observer.observe(document.body, { childList: true, subtree: true });
  endTurn();
  for (const record of observer.takeRecords()) added.push(...record.addedNodes);
  observer.disconnect();
  const hands = added.filter(
    (node) =>
      node instanceof Element &&
      (node.matches(".board__hand *") || node.querySelector(".board__hand")),
  );
  expect(added.length).toBeGreaterThan(0);
  expect(hands).toEqual([]);
});

test("a forced discard is asked after the pass screen", () => {
  const match = [1, 2, 3, 4, 5]
    .flatMap((seed) => randomMatch(seed))
    .find((m) => m.state.choice?.kind === "pickCards" && m.past.length === 0);
  if (!match) throw new Error("Nobody ever has to discard");
  openApp({ storage: storageWith(match) });
  fireEvent.click(button("Continue"));
  expectNoCard();
  fireEvent.click(button("Show my hand"));
  expect(screen.getByRole("heading", { name: /^Discard/ })).toBeTruthy();
});

test("the second click of a double click does not reach the next screen", () => {
  openApp({});
  fireEvent.click(button("Two players"), { detail: 1 });
  fireEvent.click(button("Show my hand"), { detail: 2 });
  expect(screen.getByRole("heading", { name: /^Pass to/ })).toBeTruthy();
  fireEvent.click(button("Show my hand"), { detail: 1 });
  fireEvent.click(button("Play all"), { detail: 2 });
  expect(button("Undo")).toHaveProperty("disabled", true);
  fireEvent.click(button("Play all"), { detail: 1 });
  expect(button("Undo")).toHaveProperty("disabled", false);
});

// Against the computer

test("the computer plays its turn by itself, without a pass screen", async () => {
  const { user } = openApp({ seed: seedStartedBy("0") });
  await user.type(screen.getByLabelText("Your name"), "Ana");
  await user.click(button("Against the computer"));
  expect(handShown()).toHaveLength(3);
  endTurn();
  expect(mainButton()).toBeNull();
  expect(area("Your hand")).toBeTruthy();
  await waitFor(() => expect(mainButton()).not.toBeNull());
  expect(screen.queryByText(/^Pass to/)).toBeNull();
  expect(screen.getByRole("group", { name: /^Ana: / })).toBeTruthy();
  expect(button("Undo")).toHaveProperty("disabled", true);
  await user.click(button("Menu"));
  const log = within(screen.getByRole("log"));
  expect(log.getAllByText(/^Computer played/).length).toBeGreaterThan(0);
});

test("the computer starts by itself, once, even when effects run twice", async () => {
  const { storage } = openApp({ seed: seedStartedBy("1"), strict: true });
  const write = vi.spyOn(storage, "setItem");
  fireEvent.click(button("Against the computer"));
  await waitFor(() => expect(mainButton()).not.toBeNull());
  const [entry] = storeOf(storage).list();
  const match = entry && storeOf(storage).load(entry.id);
  expect(match?.state.turn.number).toBe(2);
  // Each action is written once, after the two of the start.
  expect(write).toHaveBeenCalledTimes((match?.actions.length ?? 0) + 2);
});

test("the computer waits before each action", () => {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const { storage } = openApp({
    seed: seedStartedBy("1"),
    computerDelayMs: 300,
  });
  fireEvent.click(button("Against the computer"));
  const actions = () => {
    const [entry] = storeOf(storage).list();
    return entry && storeOf(storage).load(entry.id)?.actions.length;
  };
  flush(() => vi.advanceTimersByTime(299));
  expect(actions()).toBe(0);
  flush(() => vi.advanceTimersByTime(1));
  expect(actions()).toBe(1);
  flush(() => vi.advanceTimersByTime(299));
  expect(actions()).toBe(1);
  flush(() => vi.advanceTimersByTime(1));
  expect(actions()).toBe(2);
});

test("a whole game against the computer, on the main button alone", async () => {
  openApp({ seed: seedStartedBy("0") });
  fireEvent.click(button("Against the computer"));
  const wins = () => screen.queryByRole("heading", { name: /wins$/ });

  /** The first answer offered: a card to pick, then what confirms it. */
  const answer = () => {
    const option = document.querySelector(".option-choice__options button");
    if (option) return option;
    const buttons = [
      ...document.querySelectorAll<HTMLButtonElement>(
        ".choice-panel__buttons .button:not(.choice-panel__move)",
      ),
    ].filter((each) => !each.disabled);
    return (
      buttons[0] ??
      document.querySelector(".card--glow-pick:not(.card--selected)")
    );
  };

  for (let step = 0; step < 3000 && !wins(); step++) {
    const next = await waitFor(() => {
      const found = wins() ?? answer() ?? mainButton();
      if (!found) throw new Error("Nothing to press");
      return found;
    });
    if (next !== wins()) fireEvent.click(next);
  }
  expect(wins()?.textContent).toMatch(/^(Player 1|Computer) wins$/);
  fireEvent.click(button("New game"));
  expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
}, 60_000);

// Saves

test("leaving in the middle of a turn loses nothing, undo included", async () => {
  const seed = seedStartedBy("0");
  const { storage, unmount } = openApp({ seed });
  fireEvent.click(button("Against the computer"));
  const atStart = document.querySelector(".board")?.textContent;
  fireEvent.click(button("Play all"));
  const board = document.querySelector(".board");
  // Labels fade: they are not part of the position.
  board?.querySelector(".labels")?.remove();
  const before = board?.innerHTML;
  unmount();

  const { user } = openApp({ storage });
  await user.click(button("Continue"));
  const resumed = document.querySelector(".board");
  resumed?.querySelector(".labels")?.remove();
  expect(withoutIds(resumed?.innerHTML)).toBe(withoutIds(before));
  await user.click(button("Undo"));
  expect(document.querySelector(".board")?.textContent).toBe(atStart);
});

const withoutIds = (html = "") => html.replaceAll(/:r\w+:/g, "");

test("leaving during the computer's turn lets it finish later", async () => {
  const first = openApp({
    seed: seedStartedBy("0"),
    computerDelayMs: 1_000_000,
  });
  fireEvent.click(button("Against the computer"));
  endTurn();
  expect(mainButton()).toBeNull();
  first.unmount();

  openApp({ storage: first.storage });
  fireEvent.click(button("Continue"));
  await waitFor(() => expect(mainButton()).not.toBeNull());
});

test("the list says who plays, which turn and when, and deletes on a second press", async () => {
  const saves = storageWith(secondTurn());
  const { user } = openApp({ storage: saves });
  const item = screen.getByRole("listitem");
  expect(item.textContent).toMatch(
    /^Ann and BobTurn 2, saved \w{3} \d+, \d{4}, \d+:\d\d/,
  );
  fireEvent.click(button("Delete"), { detail: 1 });
  fireEvent.click(button("Sure?"), { detail: 2 }); // still the same double click
  expect(saves.length).toBe(1);
  button("Sure?").focus();
  await user.tab(); // leaving the button is an answer too
  expect(button("Delete")).toBeTruthy();
  fireEvent.click(button("Delete"), { detail: 1 });
  fireEvent.click(button("Sure?"), { detail: 1 });
  expect(saves.length).toBe(0);
  expect(screen.queryByRole("listitem")).toBeNull();
});

test("damaged saves can only be deleted", () => {
  const storage = storageWith(secondTurn());
  storage.setItem("star-realms:match:broken", "{");
  openApp({ storage });
  const [good, broken] = screen.getAllByRole("listitem");
  if (!good || !broken) throw new Error("Two games were saved");
  expect(within(good).getByRole("button", { name: "Continue" })).toBeTruthy();
  expect(broken.textContent).toContain("Can't be opened");
  expect(within(broken).getAllByRole("button")).toHaveLength(1);
  fireEvent.click(within(broken).getByRole("button", { name: "Delete" }));
  fireEvent.click(button("Sure?"));
  expect(storage.length).toBe(1);
});

test("a save that looks fine but cannot be replayed says so", () => {
  const match = secondTurn();
  const storage = storageWith({
    ...match,
    actions: [...match.actions, { player: "0", action: { type: "confirm" } }],
  });
  openApp({ storage });
  fireEvent.click(button("Continue"));
  expect(screen.getByRole("listitem").textContent).toContain("Can't be opened");
  expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
  expect(button("Delete")).toBeTruthy();
});

test("a storage that refuses writes is reported, and play goes on", () => {
  const storage = new MemoryStorage();
  storage.setItem = () => {
    throw new Error("Full");
  };
  openApp({ storage, seed: seedStartedBy("0") });
  fireEvent.click(button("Against the computer"));
  expect(screen.getByText("This game is not being saved")).toBeTruthy();
  fireEvent.click(button("Play all"));
  expect(button("Undo")).toHaveProperty("disabled", false);
  expect(screen.getByText("This game is not being saved")).toBeTruthy();
});

test("the pass screen says too that the game is not being saved", () => {
  const storage = new MemoryStorage();
  storage.setItem = () => {
    throw new Error("Full");
  };
  openApp({ storage });
  fireEvent.click(button("Two players"));
  expect(screen.getByRole("heading", { name: /^Pass to/ })).toBeTruthy();
  expect(screen.getByText("This game is not being saved")).toBeTruthy();
  expectNoCard();
});

test("games start, each with its own ID, without crypto.randomUUID", () => {
  // As on plain http, when a phone opens the game from the home network.
  const { crypto } = globalThis;
  vi.stubGlobal("crypto", {
    getRandomValues: (array: Uint8Array) => crypto.getRandomValues(array),
  });
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  const { storage } = openApp({ seed: seedStartedBy("0") });
  for (const start of ["Against the computer", "Two players"]) {
    fireEvent.click(button(start));
    if (start === "Two players") fireEvent.click(button("Show my hand"));
    fireEvent.click(button("Menu"));
    fireEvent.click(button("New game"));
  }
  expect(storage.length).toBe(2);
});

test("New game in the menu keeps the current game in the list", () => {
  openApp({ seed: seedStartedBy("0") });
  fireEvent.click(button("Against the computer"));
  fireEvent.click(button("Menu"));
  fireEvent.click(button("New game"));
  expect(button("Two players")).toBeTruthy();
  expect(screen.getByRole("listitem").textContent).toContain(
    "Player 1 and ComputerTurn 1",
  );
});

test("two games started one after the other are both kept", () => {
  const { storage } = openApp({ seed: seedStartedBy("0") });
  for (let game = 0; game < 2; game++) {
    fireEvent.click(button("Against the computer"));
    fireEvent.click(button("Menu"));
    fireEvent.click(button("New game"));
  }
  expect(storage.length).toBe(2);
});

// The end

test("the winner is announced over the board, and the game leaves the list", () => {
  const match = almostWon();
  const name = match.state.turn.active === "0" ? "Ann" : "Bob";
  const { storage } = openApp({ storage: storageWith(match) });
  fireEvent.click(button("Continue"));
  fireEvent.click(button("Show my hand"));
  fireEvent.click(button("Attack"));
  expect(screen.getByRole("heading", { name: `${name} wins` })).toBeTruthy();
  expect(document.querySelector(".board")).not.toBeNull();
  // A quick second Enter must not leave the board.
  expect(document.activeElement).toBe(screen.getByRole("dialog"));
  fireEvent.click(button("New game"));
  expect(button("Two players")).toBeTruthy();
  expect(storage.length).toBe(0);
  expect(screen.queryByRole("listitem")).toBeNull();
});

// The hook

test("a refused action is logged and explained for 3 seconds, and play goes on", () => {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const errors = loggedErrors();
  const saves = storeOf(new MemoryStorage());
  const start = createMatch(setupOf());
  const { result, unmount } = renderHook(() => useMatch(start, saves));
  flush(() => result.current.confirm());
  const before = result.current.view;
  flush(() => result.current.handlers.act({ type: "confirm" }));
  const reason = result.current.refusal;
  expect(reason).toEqual(expect.any(String));
  expect(errors()).toContainEqual(expect.stringContaining(reason ?? "-"));
  expect(result.current.view).toBe(before);

  flush(() => vi.advanceTimersByTime(2000));
  flush(() => result.current.handlers.act({ type: "confirm" }));
  flush(() => vi.advanceTimersByTime(2999));
  expect(result.current.refusal).toBe(reason);
  flush(() => vi.advanceTimersByTime(1));
  expect(result.current.refusal).toBeNull();

  flush(() => result.current.handlers.act({ type: "playAll" }));
  expect(result.current.view.canUndo).toBe(true);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

test("the view is the same object until the match changes", () => {
  const saves = storeOf(new MemoryStorage());
  const start = createMatch(setupOf());
  const { result, rerender } = renderHook(() => useMatch(start, saves), {
    wrapper: StrictMode,
  });
  flush(() => result.current.confirm());
  const { view, handlers } = result.current;
  rerender();
  expect(result.current.view).toBe(view);
  expect(result.current.handlers).toBe(handlers);
  expect(view).toEqual(viewMatch(start, view.game.waitingFor));
  flush(() => handlers.act({ type: "playAll" }));
  const played = play(start, { type: "playAll" });
  expect(result.current.view).toEqual(viewMatch(played, view.game.you));
});

test("a refusal leaves the view alone, after an accepted action too", () => {
  loggedErrors();
  const saves = storeOf(new MemoryStorage());
  const start = createMatch(setupOf());
  const { result } = renderHook(() => useMatch(start, saves));
  flush(() => result.current.confirm());
  flush(() => result.current.handlers.act({ type: "playAll" }));
  const { view } = result.current;
  expect(view.canUndo).toBe(true);
  for (let time = 0; time < 2; time++) {
    flush(() => result.current.handlers.act({ type: "confirm" }));
    expect(result.current.refusal).not.toBeNull();
    expect(result.current.view).toBe(view);
  }
  flush(() => result.current.handlers.undo());
  expect(result.current.view).toEqual({
    ...viewMatch(start, view.game.you),
    canRedo: true,
  });
});

test("leaving stops the computer", () => {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const storage = new MemoryStorage();
  const start = createMatch(
    setupOf({ seats: AGAINST_COMPUTER, seed: seedStartedBy("1") }),
  );
  const { result, unmount } = renderHook(() =>
    useMatch(start, storeOf(storage)),
  );
  expect(result.current.busy).toBe(true);
  expect(result.current.view.game.you).toBe("0");
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
