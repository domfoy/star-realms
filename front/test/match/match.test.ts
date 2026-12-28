import { expect, test } from "vitest";
import type { Action } from "../../src/engine";
import {
  act,
  createMatch,
  redo,
  undo,
  viewMatch,
  type MatchSetup,
  type MatchState,
} from "../../src/match/match";
import { find, game, player, type GamePatch } from "../engine/helpers";
import { accepted, play, randomMatch, setupOf } from "./helpers";

/** A match in the middle of a game described with def ids. */
function matchOf(patch: GamePatch, setup?: Partial<MatchSetup>): MatchState {
  return { ...createMatch(setupOf(setup)), state: game(patch) };
}

const playCard = (match: MatchState, defId: string): Action => ({
  type: "playCard",
  card: find(match.state, defId),
});

const NOTHING_TO_UNDO = { ok: false, reason: "Nothing to undo" };

test("undoing a whole turn restores its start, and redoing restores its end", () => {
  for (let seed = 1; seed <= 10; seed += 1) {
    const matches = randomMatch(seed);
    let start = matches[0];
    matches.forEach((end, index) => {
      if (!start) throw new Error("No match");
      const next = matches[index + 1];
      const { number, active } = start.state.turn;
      if (!next || (!next.state.result && next.state.turn.number === number))
        return;
      let match = end;
      while (viewMatch(match, active).canUndo)
        match = accepted(undo(match, active));
      expect(match.state).toEqual(start.state);
      expect(match.log).toEqual(start.log);
      expect(match.actions).toEqual(start.actions);
      while (viewMatch(match, active).canRedo)
        match = accepted(redo(match, active));
      expect(match).toEqual(end);
      start = next;
    });
  }
});

test("undo while a choice is pending takes the card back", () => {
  const start = matchOf({ hand: ["battlePod"] });
  const asked = play(start, playCard(start, "battlePod"));
  expect(asked.state.choice).not.toBeNull();
  expect(viewMatch(asked, "0").canUndo).toBe(true);

  const { state } = accepted(undo(asked, "0"));
  expect(player(state, "0").hand).toEqual(["battlePod#1"]);
  expect(player(state, "0").combat).toBe(0);
  expect(state.choice).toBeNull();
});

test("undo steps back one answer at a time", () => {
  const start = matchOf({ hand: ["battlePod", "patrolMech"] });
  const steps: Action[] = [
    playCard(start, "battlePod"),
    { type: "pickCards", cards: [] },
    playCard(start, "patrolMech"),
    { type: "pickOption", index: 0 },
  ];
  const matches = [start];
  let match = start;
  for (const step of steps) {
    match = play(match, step);
    matches.push(match);
  }
  for (const earlier of matches.slice(0, -1).reverse()) {
    match = accepted(undo(match, "0"));
    expect(match.state).toEqual(earlier.state);
  }
  expect(undo(match, "0")).toEqual(NOTHING_TO_UNDO);
});

test("doing the same again after undoing a draw gives the same card", () => {
  // The deck is empty, so the draw shuffles the discard pile first.
  const start = matchOf({
    hand: ["corvette"],
    discard: ["scout", "viper", "cutter", "explorer", "surveyShip"],
  });
  const corvette = playCard(start, "corvette");
  const drawn = play(start, corvette);
  expect(player(drawn.state, "0").hand).toHaveLength(1);
  const again = play(accepted(undo(drawn, "0")), corvette);
  expect(again.state).toEqual(drawn.state);
});

test("a new action after undo clears redo", () => {
  const start = matchOf({ hand: ["scout", "viper"] });
  const undone = accepted(undo(play(start, playCard(start, "scout")), "0"));
  expect(viewMatch(undone, "0").canRedo).toBe(true);
  const match = play(undone, playCard(start, "viper"));
  expect(viewMatch(match, "0").canRedo).toBe(false);
  expect(redo(match, "0")).toEqual({ ok: false, reason: "Nothing to redo" });
});

test("a refused action changes nothing and keeps redo", () => {
  const start = matchOf({ hand: ["scout"] });
  const undone = accepted(undo(play(start, playCard(start, "scout")), "0"));
  const before = structuredClone(undone);
  expect(act(undone, "0", { type: "confirm" })).toEqual({
    ok: false,
    reason: "There is no choice to answer",
  });
  expect(undone).toEqual(before);
});

test("a finished turn cannot be undone", () => {
  const start = matchOf({ hand: ["scout"], enemyHand: ["viper"] });
  const match = play(start, playCard(start, "scout"), { type: "endTurn" });
  expect(match.state.turn.active).toBe("1");
  expect(undo(match, "1")).toEqual(NOTHING_TO_UNDO);
  expect(undo(match, "0")).toEqual({
    ok: false,
    reason: "It is not your turn",
  });
  expect(viewMatch(match, "0").canUndo).toBe(false);
  expect(viewMatch(match, "1").canUndo).toBe(false);
});

test("ending the turn after an undo clears redo", () => {
  const start = matchOf({ hand: ["scout"], enemyHand: ["viper"] });
  const undone = accepted(undo(play(start, playCard(start, "scout")), "0"));
  const match = play(undone, { type: "endTurn" });
  expect(redo(match, "1")).toEqual({ ok: false, reason: "Nothing to redo" });
});

test("a forced discard is the first step that can be undone", () => {
  const start = matchOf({
    hand: ["imperialFrigate"],
    enemyHand: ["viper", "scout"],
  });
  const asked = play(start, playCard(start, "imperialFrigate"), {
    type: "endTurn",
  });
  expect(asked.state.turn.phase).toBe("discard");
  expect(undo(asked, "1")).toEqual(NOTHING_TO_UNDO);
  const discarded = play(asked, { type: "pickCards", cards: ["viper#1"] });
  const undone = accepted(undo(discarded, "1"));
  expect(undone.state).toEqual(asked.state);
  expect(undo(undone, "1")).toEqual(NOTHING_TO_UNDO);
});

test("the winning attack cannot be undone", () => {
  const start = matchOf({ combat: 50, hand: ["scout"] });
  const match = play(start, playCard(start, "scout"), {
    type: "attackPlayer",
    target: "1",
    amount: 50,
  });
  expect(match.state.result).toEqual({ winners: ["0"] });
  expect(undo(match, "0")).toEqual(NOTHING_TO_UNDO);
  expect(viewMatch(match, "0").canUndo).toBe(false);
});

test("undo can be switched off for a match", () => {
  const start = matchOf({ hand: ["scout"] }, { undo: "off" });
  const match = play(start, playCard(start, "scout"));
  expect(viewMatch(match, "0")).toMatchObject({
    canUndo: false,
    canRedo: false,
  });
  const refusal = { ok: false, reason: "Undo is switched off for this game" };
  expect(undo(match, "0")).toEqual(refusal);
  expect(redo(match, "0")).toEqual(refusal);
});

test("nobody can undo or redo during the computer's turn", () => {
  const start = matchOf(
    { hand: ["scout", "viper"] },
    {
      seats: [
        { name: "Computer", kind: "computer" },
        { name: "Bob", kind: "human" },
      ],
    },
  );
  const match = play(start, playCard(start, "scout"));
  const undoable: MatchState = {
    ...match,
    future: [{ player: "0", action: playCard(start, "viper") }],
  };
  for (const id of ["0", "1"]) {
    expect(undo(undoable, id).ok).toBe(false);
    expect(redo(undoable, id).ok).toBe(false);
    expect(viewMatch(undoable, id)).toMatchObject({
      canUndo: false,
      canRedo: false,
    });
  }
});

test("only the active player can undo and redo", () => {
  const start = matchOf({ hand: ["scout", "viper"] });
  const played = play(
    start,
    playCard(start, "scout"),
    playCard(start, "viper"),
  );
  const match = accepted(undo(played, "0"));
  expect(viewMatch(match, "0")).toMatchObject({ canUndo: true, canRedo: true });
  expect(viewMatch(match, "1")).toMatchObject({
    canUndo: false,
    canRedo: false,
  });
  const refusal = { ok: false, reason: "It is not your turn" };
  expect(undo(match, "1")).toEqual(refusal);
  expect(redo(match, "1")).toEqual(refusal);
});

test("the log gives each event the turn it belongs to", () => {
  const start = matchOf({ hand: ["scout"], deck: ["viper"] });
  const { log } = play(start, playCard(start, "scout"), { type: "endTurn" });
  expect(log.map(({ turn, event }) => [turn, event.type])).toEqual([
    [1, "played"],
    [1, "gained"],
    [1, "shuffled"],
    [1, "drew"],
    [2, "turnStarted"],
  ]);
});

test("a view reveals neither the seed nor undo history", () => {
  const start = matchOf({ hand: ["scout", "viper"] });
  const played = play(
    start,
    playCard(start, "scout"),
    playCard(start, "viper"),
  );
  const view = viewMatch(accepted(undo(played, "0")), "1");
  const json = JSON.stringify(view);
  for (const key of ["seed", "past", "future", "rng", "actions"])
    expect(json).not.toContain(`"${key}"`);
  const { id, seats, undo: setting } = setupOf();
  expect(view.setup).toEqual({ id, seats, undo: setting });
  expect(view.game.you).toBe("1");
  expect(view.log).toEqual(play(start, playCard(start, "scout")).log);
});
