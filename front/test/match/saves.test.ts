import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { z } from "zod";
import {
  createMatch,
  redo,
  undo,
  viewMatch,
  type MatchState,
} from "../../src/match/match";
import {
  createSaveStore,
  SAVE_VERSION,
  type SavedMatch,
} from "../../src/match/saves";
import {
  accepted,
  MemoryStorage,
  play,
  randomMatch,
  seatsOf,
  setupOf,
} from "./helpers";

const KEY = "star-realms:match:m1";

const refuse = (): never => {
  throw new Error("Storage refused");
};

const NOON = () => new Date("2026-12-28T12:00:00.000Z");

/** An unfinished random match, `back` actions before its end. */
function unfinished(back: number, seed = 1, id = "m1"): MatchState {
  const match = randomMatch(seed, id).at(-1 - back);
  if (!match || match.state.result) throw new Error("No unfinished match");
  return match;
}

/** A random match with at least two steps to undo. */
function midTurn(): MatchState {
  const match = randomMatch(1).findLast((m) => m.past.length >= 2);
  if (!match) throw new Error("No turn is long enough");
  return match;
}

/** Storage holding `match`, with some fields of its save replaced. */
function tampered(match: MatchState, patch: object): MemoryStorage {
  const storage = new MemoryStorage();
  createSaveStore(storage, NOON).save(match);
  const saved: SavedMatch = JSON.parse(storage.getItem(KEY) ?? "");
  storage.setItem(KEY, JSON.stringify({ ...saved, ...patch }));
  return storage;
}

/** Saves and reloads random games at many points, then plays on. */
function expectResumedGamesToContinue(players: number) {
  let choices = 0;
  let playAlls = 0;
  for (let seed = 1; seed <= 5; seed += 1) {
    const matches = randomMatch(seed, "m1", players);
    const firstChoice = matches.findIndex((m) => m.state.choice);
    const firstPlayAll = matches.findIndex((m) => m.state.turn.playAll);
    matches.forEach((match, index) => {
      if (match.state.result) return;
      const resumePoint =
        index % 25 === 0 || index === firstChoice || index === firstPlayAll;
      if (!resumePoint) return;
      if (match.state.choice) choices += 1;
      if (match.state.turn.playAll) playAlls += 1;
      const store = createSaveStore(new MemoryStorage(), NOON);
      expect(store.save(match)).toBe(true);
      const loaded = store.load("m1");
      expect(loaded).toEqual(match);
      if (!loaded) return;
      const later = matches[Math.min(index + 25, matches.length - 1)];
      const next = later?.actions.slice(index).map((step) => step.action) ?? [];
      expect(next.length).toBeGreaterThan(0);
      expect(play(loaded, ...next)).toEqual(later);
    });
  }
  expect(choices).toBeGreaterThan(0);
  expect(playAlls).toBeGreaterThan(0);
}

test("a game resumed at any point continues identically", () => {
  expectResumedGamesToContinue(2);
});

test("a free-for-all resumed at any point continues identically", () => {
  expectResumedGamesToContinue(4);
});

test("undo and redo of the current turn survive a reload", () => {
  const match = midTurn();
  const { active } = match.state.turn;
  const undone = accepted(undo(match, active));
  const store = createSaveStore(new MemoryStorage(), NOON);
  store.save(undone);
  const loaded = store.load("m1");
  if (!loaded) throw new Error("Not loaded");
  expect(viewMatch(loaded, active)).toMatchObject({
    canUndo: true,
    canRedo: true,
  });
  expect(accepted(redo(loaded, active))).toEqual(match);
  expect(accepted(undo(loaded, active))).toEqual(
    accepted(undo(undone, active)),
  );
});

test.each(["", "{", "{}", '{"version":999}', "null"])(
  "a damaged save %j is listed as unusable and can be removed",
  (text) => {
    const storage = new MemoryStorage();
    storage.setItem(KEY, text);
    const store = createSaveStore(storage, NOON);
    expect(store.list()).toEqual([{ usable: false, id: "m1" }]);
    expect(store.load("m1")).toBeNull();
    store.remove("m1");
    expect(store.list()).toEqual([]);
  },
);

test.each([
  ["another version", { version: SAVE_VERSION + 1 }],
  ["another id than its key", { setup: setupOf({ id: "m2" }) }],
  ["an unknown action", { actions: [{ player: "0", action: { type: "?" } }] }],
  ["a date that is not one", { savedAt: "yesterday" }],
])("a complete save with %s is unusable", (_, patch) => {
  const store = createSaveStore(tampered(unfinished(10), patch), NOON);
  expect(store.list()).toEqual([{ usable: false, id: "m1" }]);
  expect(store.load("m1")).toBeNull();
});

test("a save whose actions no longer replay is unusable", () => {
  const refused = [{ player: "0", action: { type: "confirm" } }];
  const match = unfinished(10);
  expect(
    createSaveStore(tampered(match, { actions: refused }), NOON).load("m1"),
  ).toBeNull();
  // The engine throws on a game without players.
  const empty = { setup: setupOf({ seats: [] }) };
  expect(createSaveStore(tampered(match, empty), NOON).load("m1")).toBeNull();
});

test("a missing save loads as null", () => {
  expect(createSaveStore(new MemoryStorage(), NOON).load("m1")).toBeNull();
});

test("a storage that throws on writing makes save return false", () => {
  const storage = new MemoryStorage();
  storage.setItem = refuse;
  expect(createSaveStore(storage, NOON).save(unfinished(10))).toBe(false);
});

test("a storage that throws on reading gives an empty list", () => {
  const storage = new MemoryStorage();
  const store = createSaveStore(storage, NOON);
  store.save(unfinished(10));
  storage.getItem = refuse;
  expect(store.list()).toEqual([]);
  expect(store.load("m1")).toBeNull();
  storage.key = refuse;
  expect(store.list()).toEqual([]);
});

test("a storage that throws on removing does not make the store throw", () => {
  const storage = new MemoryStorage();
  storage.removeItem = refuse;
  const store = createSaveStore(storage, NOON);
  expect(() => store.remove("m1")).not.toThrow();
  expect(store.save(randomMatch(1).at(-1) ?? refuse())).toBe(false);
});

test("two stores writing the same game always leave one complete game: the last written", () => {
  const storage = new MemoryStorage();
  const first = createSaveStore(storage, NOON);
  const second = createSaveStore(storage, NOON);
  const longer = unfinished(10);
  const shorter = unfinished(40);
  for (const [store, match] of [
    [first, longer],
    [second, shorter],
    [first, longer],
  ] satisfies [typeof first, MatchState][]) {
    store.save(match);
    expect(storage.length).toBe(1);
    expect(first.load("m1")).toEqual(match);
    expect(second.load("m1")).toEqual(match);
  }
});

test("a finished game is removed from the list", () => {
  const storage = new MemoryStorage();
  const store = createSaveStore(storage, NOON);
  store.save(unfinished(1));
  expect(store.list()).toHaveLength(1);
  const finished = randomMatch(1).at(-1) ?? refuse();
  expect(finished.state.result).not.toBeNull();
  expect(store.save(finished)).toBe(true);
  expect(store.list()).toEqual([]);
  expect(storage.length).toBe(0);
});

test("saves are listed most recent first, and foreign keys are ignored", () => {
  const storage = new MemoryStorage();
  storage.setItem("theme", "dark");
  storage.setItem("star-realms:match:broken", "{");
  const saveAt = (match: MatchState, time: string) =>
    createSaveStore(storage, () => new Date(time)).save(match);
  const old = unfinished(10, 1, "old");
  const recent = unfinished(20, 2, "recent");
  const middle = unfinished(30, 3, "middle");
  saveAt(old, "2026-12-26T08:00:00.000Z");
  saveAt(recent, "2026-12-28T08:00:00.000Z");
  saveAt(middle, "2026-12-27T08:00:00.000Z");

  const entry = (match: MatchState, savedAt: string) => ({
    usable: true,
    id: match.setup.id,
    savedAt,
    mode: match.setup.mode,
    seats: match.setup.seats,
    turn: match.state.turn.number,
  });
  expect(createSaveStore(storage, NOON).list()).toEqual([
    entry(recent, "2026-12-28T08:00:00.000Z"),
    entry(middle, "2026-12-27T08:00:00.000Z"),
    entry(old, "2026-12-26T08:00:00.000Z"),
    { usable: false, id: "broken" },
  ]);
});

/** A 1v1 save as written before matches had a mode. Never regenerate it. */
const SAVE_WITHOUT_MODE =
  '{"version":1,"savedAt":"2026-12-28T12:00:00.000Z","setup":{"id":"m1",' +
  '"seed":1,"seats":[{"name":"Ann","kind":"human"},' +
  '{"name":"Bob","kind":"human"}],"undo":"turn"},"actions":[' +
  '{"player":"1","action":{"type":"playAll"}},' +
  '{"player":"1","action":{"type":"endTurn"}},' +
  '{"player":"0","action":{"type":"playAll"}}],"redo":[' +
  '{"player":"0","action":{"type":"acquire","card":"ram#2"}}]}';

test("a save without a mode opens as 1v1", () => {
  const storage = new MemoryStorage();
  storage.setItem(KEY, SAVE_WITHOUT_MODE);
  const store = createSaveStore(storage, NOON);
  expect(store.list()).toMatchObject([
    { usable: true, id: "m1", mode: "standard", turn: 2 },
  ]);
  const loaded = store.load("m1");
  if (!loaded) throw new Error("Not loaded");
  expect(loaded.setup).toEqual(setupOf());
  const played = play(
    createMatch(setupOf()),
    { type: "playAll" },
    { type: "endTurn" },
    { type: "playAll" },
  );
  expect(loaded.state).toEqual(played.state);
  const redone = accepted(redo(loaded, "0"));
  expect(redone.state).toEqual(
    play(played, { type: "acquire", card: "ram#2" }).state,
  );
});

test("a save made before the history opens with its details", () => {
  const { key, text } = z
    .object({ key: z.string(), text: z.string() })
    .parse(
      JSON.parse(readFileSync("test/match/save-before-history.json", "utf8")),
    );
  const storage = new MemoryStorage();
  storage.setItem(key, text);
  const loaded = createSaveStore(storage, NOON).load("old");
  const events = loaded?.log.map(({ event }) => event) ?? [];
  const acquired = events.filter(({ type }) => type === "acquired");
  const attacked = events.filter(({ type }) => type === "attacked");
  expect(acquired).toHaveLength(26);
  expect(acquired.every((event) => "terms" in event)).toBe(true);
  expect(attacked).toHaveLength(13);
  expect(attacked.every((event) => "before" in event && "after" in event)).toBe(
    true,
  );
});

test("undo after a knock-out survives a reload", () => {
  // A random game with steps to undo in the turn of a knock-out, after it.
  const match = randomMatch(1, "m1", 4).find(
    (m) =>
      !m.state.result &&
      m.past.length >= 1 &&
      m.log.some(
        ({ turn, event }) =>
          turn === m.state.turn.number && event.type === "eliminated",
      ),
  );
  if (!match) throw new Error("No step follows a knock-out");
  const { active } = match.state.turn;
  const undone = accepted(undo(match, active));
  const store = createSaveStore(new MemoryStorage(), NOON);
  store.save(undone);
  const loaded = store.load("m1");
  if (!loaded) throw new Error("Not loaded");
  expect(loaded).toEqual(undone);
  expect(accepted(redo(loaded, active))).toEqual(match);
  // Back to the knock-out, and no further.
  let back = loaded;
  while (viewMatch(back, active).canUndo) back = accepted(undo(back, active));
  expect(back.log.at(-1)?.turn).toBe(match.state.turn.number);
  expect(back.log.map(({ event }) => event.type)).toContain("eliminated");
});

test("a free-for-all is listed with its mode", () => {
  const match = randomMatch(1, "m1", 3).at(10) ?? refuse();
  const store = createSaveStore(new MemoryStorage(), NOON);
  store.save(match);
  expect(store.list()).toMatchObject([{ usable: true, mode: "freeForAll" }]);
});

test.each([
  ["two seats for a free-for-all", setupOf({ mode: "freeForAll" })],
  ["three seats for a 1v1", setupOf({ seats: seatsOf("hhh") })],
  ["nobody but computers", setupOf({ seats: seatsOf("cc") })],
])("a save with %s is listed as unusable", (_, setup) => {
  const storage = tampered(unfinished(10), { setup, actions: [], redo: [] });
  const store = createSaveStore(storage, NOON);
  expect(store.list()).toEqual([{ usable: false, id: "m1" }]);
  expect(store.load("m1")).toBeNull();
});
