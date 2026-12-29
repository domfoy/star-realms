import {
  act as flush,
  fireEvent,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { StrictMode } from "react";
import { expect, onTestFinished, test, vi } from "vitest";
import { chooseAction } from "../../src/ai/chooseAction";
import { defOf, type PlayerId } from "../../src/engine";
import {
  act,
  createMatch,
  viewMatch,
  type MatchState,
} from "../../src/match/match";
import { withoutHands } from "../../src/match/shown";
import { useMatch } from "../../src/match/useMatch";
import { player } from "../engine/helpers";
import { accepted, seatsOf, setupOf } from "../match/helpers";
import {
  button,
  mainButton,
  openApp,
  storageWith,
  storeOf,
} from "./appHelpers";
import { area, names } from "./helpers";

const COMPUTER_DELAY = 300;

/**
 * A match where every seat, people too, plays like the computer: from any
 * position on, the computers of the application play the same actions.
 */
function wholeMatch(kinds: string, seed: number): MatchState[] {
  const seats = seatsOf(kinds);
  let match = createMatch(setupOf({ mode: "freeForAll", seed, seats }));
  const matches = [match];
  while (!match.state.result) {
    const next = waitingFor(match);
    const action = chooseAction(viewMatch(match, next).game);
    match = accepted(act(match, next, action));
    matches.push(match);
  }
  return matches;
}

/** The first position that fits, with what follows when the game goes on. */
function position(
  kinds: string,
  fits: (match: MatchState, next: MatchState | undefined) => boolean,
): { match: MatchState; following: MatchState[] } {
  for (let seed = 1; seed < 60; seed++) {
    const matches = wholeMatch(kinds, seed);
    const index = matches.findIndex((match, i) => fits(match, matches[i + 1]));
    const match = matches[index];
    if (match) return { match, following: matches.slice(index + 1) };
  }
  throw new Error(`No match of ${kinds} fits`);
}

const waitingFor = ({ state }: MatchState): PlayerId =>
  state.choice?.player ?? state.turn.active;

const outOf = ({ state }: MatchState): string =>
  state.sides
    .filter((side) => side.authority <= 0)
    .flatMap((side) => side.players)
    .join("");

const authorityOf = ({ state }: MatchState, id: PlayerId): number =>
  state.sides.find((side) => side.players.includes(id))?.authority ?? 0;

/** The start of a turn that asks nothing. */
const startsTurn = (match: MatchState, id: PlayerId) =>
  waitingFor(match) === id &&
  match.past.length === 0 &&
  match.state.choice === null;

const basesOf = (match: MatchState, id: PlayerId) =>
  player(match.state, id)
    .inPlay.map((card) => defOf(card.id))
    .filter((def) => def.type === "base")
    .map((def) => def.name)
    .sort();

/** What an area says, but not to a screen reader only. */
const textOf = (name: string) =>
  screen.getByRole("region", { name }).textContent;

const namesIn = (name: string) =>
  [...names("button", area(name)), ...names("group", area(name))]
    .map((label) => label?.split(",")[0])
    .sort();

const passingTo = (name: string) =>
  screen.queryByRole("heading", { name: `Pass to ${name}` });

/** `onMenu` runs just before the click that ends the turn. */
function endTurn(onMenu?: () => void) {
  fireEvent.click(button("Menu"));
  onMenu?.();
  fireEvent.click(button("End turn now"));
}

/**
 * Whose hands have a card in the document, at any moment since the last call,
 * with "area" for any card in "Your hand" and "enlarged" for an enlarged one.
 * Every commit counts, even one that is replaced before anything is painted.
 */
function handWatcher() {
  let commits = 0;
  let seen = new Set<string>();
  return {
    onCommit(match: MatchState | null) {
      if (!match) return;
      commits++;
      const page = document.documentElement.innerHTML;
      for (const { id, hand } of match.state.players)
        if (hand.some((card) => page.includes(`"${card}"`))) seen.add(id);
      const area = document.querySelector(".board__hand");
      if (area?.querySelector("[data-card], [role], button")) seen.add("area");
      // An enlarged card does not carry which copy it is.
      if (document.querySelector(".card-zoom")) seen.add("enlarged");
    },
    handsSeen(): string[] {
      expect(commits).toBeGreaterThan(0);
      const owners = [...seen].sort();
      seen = new Set();
      commits = 0;
      return owners;
    },
  };
}

/** Opens the application on a saved match, with a clock moved by the test. */
function resume(match: MatchState, options: { strict?: boolean } = {}) {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const watcher = handWatcher();
  const { storage } = openApp({
    storage: storageWith(match),
    computerDelayMs: COMPUTER_DELAY,
    onCommit: watcher.onCommit,
    ...options,
  });
  fireEvent.click(button("Continue"));
  const saved = () => storeOf(storage).load(match.setup.id);
  return {
    handsSeen: watcher.handsSeen,
    saved,
    actions: () => saved()?.actions.length,
    /** One action of the computer. */
    tick: () => flush(() => vi.advanceTimersByTime(COMPUTER_DELAY)),
  };
}

/** Lets the computers play until `done`, looking at each position. */
function letPlay(tick: () => void, done: () => boolean, each?: () => void) {
  for (let action = 0; action < 500 && !done(); action++) {
    each?.();
    tick();
  }
  expect(done()).toBe(true);
}

/** Ann starts, Bob has a base in play, and nobody is about to be out. */
const annThenBobWithBase = (match: MatchState) =>
  startsTurn(match, "0") &&
  basesOf(match, "1").length > 0 &&
  player(match.state, "1").pendingDiscards === 0 &&
  ["0", "1", "2"].every((id) => authorityOf(match, id) > 30);

test.each([false, true])(
  "two people and a computer: no hand while the computer plays (strict: %s)",
  (strict) => {
    const { match } = position("hhc", annThenBobWithBase);
    const { tick, handsSeen, saved } = resume(match, { strict });
    expect(passingTo("Ann")).not.toBeNull();
    expect(handsSeen()).toEqual([]);
    fireEvent.click(button("Show my hand"));
    expect(handsSeen()).toEqual(["0", "area"]);

    endTurn(handsSeen);
    expect(passingTo("Bob")).not.toBeNull();
    expect(handsSeen()).toEqual([]);
    fireEvent.click(button("Show my hand"));
    expect(handsSeen()).toEqual(["1", "area"]);

    endTurn(handsSeen);
    expect(namesIn("Your bases")).toEqual(basesOf(match, "1"));
    letPlay(
      tick,
      () => passingTo("Ann") !== null,
      () => {
        expect(textOf("Your hand")).toBe("Computer 1 is playing");
        const now = saved();
        expect(namesIn("Your bases")).toEqual(now && basesOf(now, "1"));
        expect(mainButton()).toBeNull();
        expect(button("Undo")).toHaveProperty("disabled", true);
      },
    );
    expect(document.querySelector(".board, [data-card]")).toBeNull();
    // From Bob's last click to "Pass to Ann", both included.
    expect(handsSeen()).toEqual([]);
  },
);

test("the history closes when the table gives way to a hand", () => {
  const { match } = position("hhc", (m) => startsTurn(m, "1"));
  const { tick, handsSeen } = resume(match);
  const history = () => screen.queryByRole("dialog", { name: "History" });
  fireEvent.click(button("Show my hand"));
  endTurn(handsSeen);
  expect(textOf("Your hand")).toBe("Computer 1 is playing");
  fireEvent.click(button("History"));
  letPlay(
    tick,
    () => passingTo("Ann") !== null,
    () => expect(history()).not.toBeNull(),
  );
  expect(history()).toBeNull();
  // The whole history was on screen: it gave no card of a hand away.
  expect(handsSeen()).toEqual([]);
  fireEvent.click(button("Show my hand"));
  expect(history()).toBeNull();
});

test("an enlarged card of the hand does not outlive the turn", () => {
  // Bob's turn: a card he keeps is shuffled, then drawn into his next hand.
  const drawnAgain = (match: MatchState) => {
    const before = player(match.state, "1").hand;
    const after = accepted(act(match, "1", { type: "endTurn" }));
    return before.find((card) => player(after.state, "1").hand.includes(card));
  };
  const { match } = position(
    "hhc",
    (m) => startsTurn(m, "1") && drawnAgain(m) !== undefined,
  );
  const { handsSeen } = resume(match);
  fireEvent.click(button("Show my hand"));
  const card = document.querySelector(
    `.board__hand [data-card="${drawnAgain(match)}"]`,
  );
  if (!card) throw new Error("Not in the hand");
  fireEvent.pointerOver(card, { pointerType: "mouse" });
  flush(() => vi.advanceTimersByTime(300));
  expect(screen.getByRole("tooltip")).toBeTruthy();
  endTurn(handsSeen);
  expect(textOf("Your hand")).toBe("Computer 1 is playing");
  expect(handsSeen()).toEqual([]);
});

test("the last person left is not asked to pass to themselves", () => {
  const { match } = position(
    "hhc",
    (m) => outOf(m) === "1" && startsTurn(m, "0") && authorityOf(m, "0") > 25,
  );
  const { tick, handsSeen, saved } = resume(match);
  // Nobody has said to be there yet.
  expect(passingTo("Ann")).not.toBeNull();
  fireEvent.click(button("Show my hand"));
  endTurn(handsSeen);
  const annsTurn = () => {
    const now = saved();
    return now !== null && waitingFor(now) === "0";
  };
  expect(annsTurn()).toBe(false);
  letPlay(tick, annsTurn, () => {
    expect(passingTo("Ann")).toBeNull();
    expect(textOf("Your hand")).toBe("Computer 1 is playing");
    expect(handsSeen()).toEqual([]);
  });
  expect(passingTo("Ann")).toBeNull();
  const now = saved();
  if (!now) throw new Error("Not saved");
  expect(namesIn("Your hand")).toHaveLength(player(now.state, "0").hand.length);
  expect(handsSeen()).toEqual(["0", "area"]);
});

test("resumed during a computer's turn: no hand, it carries on, then Pass to", () => {
  const { match } = position(
    "hhc",
    (m) =>
      waitingFor(m) === "2" &&
      m.past.length > 1 &&
      outOf(m) === "" &&
      authorityOf(m, "0") > 30,
  );
  const { tick, handsSeen, actions } = resume(match);
  // Nobody has said to be there: the table is that of the next person.
  expect(textOf("Your hand")).toBe("Computer 1 is playing");
  expect(namesIn("Your bases")).toEqual(basesOf(match, "0"));
  tick();
  expect(actions()).toBe(match.actions.length + 1);
  letPlay(tick, () => passingTo("Ann") !== null);
  expect(handsSeen()).toEqual([]);
});

test("alone and out: You are out, and the computers wait", () => {
  // The next action, of a computer, knocks Ann out.
  const { match } = position(
    "hcc",
    (m, next) => outOf(m) === "" && next !== undefined && outOf(next) === "0",
  );
  const { tick, handsSeen, actions } = resume(match, { strict: true });
  const message = () => screen.queryByRole("dialog", { name: "You are out" });
  expect(message()).toBeNull();
  tick();
  expect(message()).not.toBeNull();
  // A quick press on what was there before must not answer.
  expect(document.activeElement).toBe(message());
  handsSeen();

  flush(() => vi.advanceTimersByTime(5000));
  expect(actions()).toBe(match.actions.length + 1);
  fireEvent.click(button("Watch"));
  expect(message()).toBeNull();
  expect(actions()).toBe(match.actions.length + 1);
  tick();
  expect(actions()).toBe(match.actions.length + 2);
  tick();
  expect(message()).toBeNull();
  expect(textOf("Your hand")).toMatch(/^Computer \d is playing$/);
  expect(handsSeen()).toEqual([]);
});

test("several people, all out: Everyone is out", () => {
  // One of them is out already; the next action knocks the other one out.
  const { match } = position(
    "hhcc",
    (m, next) =>
      outOf(m).length === 1 && next !== undefined && outOf(next) === "01",
  );
  const { tick, handsSeen, actions } = resume(match);
  const message = () =>
    screen.queryByRole("dialog", { name: "Everyone is out" });
  expect(message()).toBeNull();
  tick();
  expect(message()).not.toBeNull();
  flush(() => vi.advanceTimersByTime(5000));
  expect(actions()).toBe(match.actions.length + 1);
  fireEvent.click(button("Watch"));
  tick();
  expect(actions()).toBe(match.actions.length + 2);
  expect(message()).toBeNull();
  expect(handsSeen()).toEqual([]);
});

test("one person out of two: the game goes on without a message", () => {
  const { match } = position(
    "hhcc",
    (m) => outOf(m) === "0" && waitingFor(m) === "2",
  );
  const { tick, actions } = resume(match);
  expect(screen.queryByRole("dialog")).toBeNull();
  tick();
  expect(actions()).toBe(match.actions.length + 1);
});

/** Ann is out, and two computers still play. */
const annIsOut = () => position("hcc", (m) => outOf(m) === "0");

test("resumed when out: the message again, and the computers wait", () => {
  const { match } = annIsOut();
  const { tick, actions } = resume(match);
  const isOut = () => screen.queryByRole("dialog", { name: "You are out" });
  expect(isOut()).not.toBeNull();
  fireEvent.click(button("Watch"));
  tick();
  const played = match.actions.length + 1;
  expect(actions()).toBe(played);

  fireEvent.click(button("Menu"));
  fireEvent.click(button("New game"));
  fireEvent.click(button("Continue"));
  expect(isOut()).not.toBeNull();
  flush(() => vi.advanceTimersByTime(5000));
  expect(actions()).toBe(played);
});

test("New game from the message keeps the match in the list", () => {
  const { match } = annIsOut();
  const { actions } = resume(match);
  fireEvent.click(button("New game"));
  expect(button("Two players")).toBeTruthy();
  expect(screen.getByRole("listitem").textContent).toContain("Ann");
  expect(button("Continue")).toBeTruthy();
  flush(() => vi.advanceTimersByTime(5000));
  expect(actions()).toBe(match.actions.length);
});

test("watching to the end shows who won", async () => {
  const { match, following } = annIsOut();
  const [winner] = following.at(-1)?.state.result?.winners ?? [];
  const watcher = handWatcher();
  const { storage } = openApp({
    storage: storageWith(match),
    onCommit: watcher.onCommit,
  });
  fireEvent.click(button("Continue"));
  fireEvent.click(button("Watch"));
  await waitFor(
    () =>
      expect(
        screen.getByRole("heading", { name: `Computer ${winner} wins` }),
      ).toBeTruthy(),
    { timeout: 20_000 },
  );
  expect(watcher.handsSeen()).toEqual([]);
  expect(screen.queryByRole("dialog", { name: "You are out" })).toBeNull();
  expect(storage.length).toBe(0);
}, 30_000);

// The hook

test("each render shows one position, and no hand unless its owner is there", () => {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const { match } = position("hhc", annThenBobWithBase);
  let latest = match;
  const saves = {
    ...storeOf(storageWith()),
    save(next: MatchState) {
      latest = next;
      return true;
    },
  };
  let tables = 0;
  const { result, rerender } = renderHook(
    () => {
      const table = useMatch(match, saves);
      const { view, shown } = table;
      const own = viewMatch(latest, shown.player);
      expect(view).toEqual(shown.kind === "own" ? own : withoutHands(own));
      if (shown.kind === "table") tables++;
      return table;
    },
    { wrapper: StrictMode },
  );
  const { confirm, watch, view } = result.current;
  rerender();
  expect(result.current.confirm).toBe(confirm);
  expect(result.current.watch).toBe(watch);
  expect(result.current.view).toBe(view);

  expect(result.current.shown).toEqual({ kind: "pass", player: "0" });
  flush(() => result.current.confirm());
  expect(result.current.shown).toEqual({ kind: "own", player: "0" });
  flush(() => result.current.handlers.act({ type: "endTurn" }));
  expect(result.current.shown).toEqual({ kind: "pass", player: "1" });
  flush(() => result.current.confirm());
  flush(() => result.current.handlers.act({ type: "endTurn" }));
  expect(result.current.shown).toEqual({ kind: "table", player: "1" });
  expect(result.current.busy).toBe(true);
  for (let action = 0; action < 100 && result.current.busy; action++)
    flush(() => vi.advanceTimersByTime(COMPUTER_DELAY));
  expect(result.current.shown).toEqual({ kind: "pass", player: "0" });
  expect(tables).toBeGreaterThan(1);
});
