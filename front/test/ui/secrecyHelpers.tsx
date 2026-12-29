import { act as flush, fireEvent } from "@testing-library/react";
import { expect, onTestFinished, vi } from "vitest";
import { defOf, type PlayerId } from "../../src/engine";
import { createMatch, type MatchState } from "../../src/match/match";
import { seatsOf, setupOf } from "../match/helpers";
import {
  button,
  firstAnswer,
  mainButton,
  openApp,
  storageWith,
} from "./appHelpers";

/** Actions between two looks at the history. */
const HISTORY_EVERY = 20;

/** Actions played once someone is out. */
const ACTIONS_AFTER = 30;

const waitingFor = ({ state }: MatchState): PlayerId =>
  state.choice?.player ?? state.turn.active;

// Not by role: that is too slow for thousands of documents.
const passScreen = () => document.querySelector(".pass-screen");

const handArea = () => document.querySelector(".board__hand");

/** The cards named in the hand area, to a screen reader. */
const handShown = () =>
  [...(handArea()?.querySelectorAll("button, [role='group']") ?? [])]
    .map((card) => card.getAttribute("aria-label")?.split(",")[0])
    .sort();

/**
 * Checks each document React makes, even one that is replaced before anything is
 * painted, against the real hands. `present`: the last person who pressed "Show
 * my hand".
 */
function secrecyGuard(people: PlayerId[]) {
  const seen = { hands: new Set<PlayerId>(), pass: 0, computer: 0, history: 0 };
  let present: PlayerId | null = null;

  /** The only player whose hand may be in the page, if any. */
  const owner = (match: MatchState): PlayerId | null => {
    if (people.length === 1) return people[0] ?? null;
    if (passScreen() || !people.includes(waitingFor(match))) return null;
    return present;
  };

  return {
    seen,
    confirm(match: MatchState) {
      present = waitingFor(match);
    },
    check(match: MatchState) {
      const allowed = owner(match);
      const cards = [...document.querySelectorAll("[data-card]")].map((card) =>
        card.getAttribute("data-card"),
      );
      if (passScreen()) {
        seen.pass++;
        expect(cards).toEqual([]);
        expect(document.querySelector(".board")).toBeNull();
        return;
      }
      if (document.querySelector(".history")) {
        seen.history++;
        // By kind of card: which copy it was could be followed into a hand.
        const names = document.querySelectorAll(".history [data-card]");
        for (const name of names)
          expect(name.getAttribute("data-card")).toMatch(/#0$/);
      }
      if (!people.includes(waitingFor(match))) seen.computer++;
      const absent = match.state.players.filter(({ id }) => id !== allowed);
      const hidden = new Set(absent.flatMap(({ hand }) => hand));
      expect(cards.filter((card) => card && hidden.has(card))).toEqual([]);

      const hand =
        match.state.players.find(({ id }) => id === allowed)?.hand ?? [];
      expect(handShown()).toEqual(hand.map((card) => defOf(card).name).sort());
      if (allowed === null)
        expect(handArea()?.textContent).toMatch(/^(.+ is playing)?$/);
      if (allowed !== null && hand.length > 0) seen.hands.add(allowed);
    },
  };
}

/** Opens the history over the board, if there is one, then closes it. */
function lookAtHistory(): void {
  const opens = document.querySelector(".board__history");
  if (!opens || document.querySelector(".end-screen")) return;
  fireEvent.click(opens);
  const closes = document.querySelector(".history .button");
  if (!closes) throw new Error("The history did not open");
  fireEvent.click(closes);
}

/** What a person can press now, or null while a computer plays. */
const nextPress = () =>
  document.querySelector(".pass-screen button, .end-screen button") ??
  firstAnswer() ??
  (mainButton()?.matches(".main-button--pick") ? target() : mainButton());

/** The base to destroy on the table, or an opponent who can be attacked. */
const target = () =>
  document.querySelector(".board__top .card--glow-attack") ??
  document.querySelector(".opponent--attackable:not(.opponent--on-display)");

/**
 * Plays a free-for-all on screen until a little after someone is out, checking
 * every document. `kinds`: a letter per seat, "h" a person, "c" the computer.
 * The test files that call it are two, so that they run side by side.
 */
export function playSecretly(kinds: string): void {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const seats = seatsOf(kinds);
  const people = seats.flatMap((seat, id) =>
    seat.kind === "human" ? [String(id)] : [],
  );
  const guard = secrecyGuard(people);
  let match = createMatch(setupOf({ mode: "freeForAll", seats }));
  openApp({
    storage: storageWith(match),
    computerDelayMs: 0,
    onCommit(latest) {
      if (!latest) return;
      match = latest;
      // The start screen has no board and no pass screen.
      if (document.querySelector(".board, .pass-screen")) guard.check(match);
    },
  });
  fireEvent.click(button("Continue"));

  let end = Infinity;
  let nextLook = 0;
  for (let step = 0; step < 3000; step++) {
    const { sides, result } = match.state;
    if (end === Infinity && sides.some((side) => side.authority <= 0))
      end = match.actions.length + ACTIONS_AFTER;
    if (result || match.actions.length >= end) break;
    // Once each time: it closes the amount of an attack, like any click.
    if (match.actions.length >= nextLook) {
      lookAtHistory();
      nextLook = match.actions.length + HISTORY_EVERY;
    }
    const press = nextPress();
    if (press?.textContent === "Show my hand") guard.confirm(match);
    if (press) fireEvent.click(press);
    // One action of a computer. The labels over the cards go away too.
    flush(() => vi.advanceTimersByTime(1000));
  }
  expect(end).toBeLessThan(Infinity);
  // The last knock-outs can come sooner than that.
  if (!match.state.result) expect(match.actions.length).toBe(end);
  // Otherwise the checks above would have had nothing to look at.
  expect([...guard.seen.hands].sort()).toEqual(people);
  expect(guard.seen.pass > 0).toBe(people.length > 1);
  expect(guard.seen.history).toBeGreaterThan(0);
  expect(guard.seen.computer > 0).toBe(kinds.includes("c"));
}
