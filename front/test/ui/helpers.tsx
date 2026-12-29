import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { vi } from "vitest";
import type { Action, GameState, PlayerId } from "../../src/engine";
import {
  act as actOn,
  createMatch,
  redo,
  undo,
  viewMatch,
  type MatchResult,
  type MatchState,
  type MatchView,
} from "../../src/match/match";
import { Board } from "../../src/ui/Board";
import { useDisplay } from "../../src/ui/display";
import { game } from "../engine/helpers";
import { play, seatsOf, setupOf } from "../match/helpers";

/** Ann ("0") and Bob ("1") at a table: the board one of them sees. */
export function showBoard(
  state: GameState,
  { you = "0", busy = false }: { you?: PlayerId; busy?: boolean } = {},
) {
  return showView(viewMatch(matchOf(state), you), { busy });
}

/** The same for a free-for-all. A letter per seat, as in `seatsOf`. */
export function showTable(
  state: GameState,
  seats: string,
  you: PlayerId = "0",
) {
  return showView(viewMatch(tableOf(state, seats), you));
}

/** The same for a view, which only changes when the test calls `update`. */
export function showView(view: MatchView, { busy = false } = {}) {
  const act = vi.fn<[Action], void>();
  const handlers = { act, undo: vi.fn(), redo: vi.fn() };
  const onNewGame = vi.fn();
  function Shown({ view, busy }: { view: MatchView; busy: boolean }) {
    const display = useDisplay(view.game);
    return <Board {...{ view, handlers, busy, onNewGame }} {...display} />;
  }
  const board = (shown: MatchView, isBusy: boolean) => (
    <Shown view={shown} busy={isBusy} />
  );
  const { rerender, unmount } = render(board(view, busy));
  const update = (next: MatchView, isBusy = busy) =>
    rerender(board(next, isBusy));
  const user = userEvent.setup();
  return { ...handlers, onNewGame, view, update, unmount, user };
}

/** A match whose current position is `state`. */
export function matchOf(state: GameState): MatchState {
  return { ...createMatch(setupOf()), state };
}

/** The same for a free-for-all. */
export function tableOf(state: GameState, seats: string): MatchState {
  const setup = setupOf({ mode: "freeForAll", seats: seatsOf(seats) });
  return { ...createMatch(setup), state };
}

/** Ann's turn 1, Bob's turn 2, then Ann's turn 3 with a Scout played. */
export function threeTurns(): MatchState {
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

/** Ann's board on a real match: what she clicks happens. */
export function playBoard(start: MatchState) {
  const sent = vi.fn<[Action | "undo" | "redo"], void>();
  function Table() {
    const [match, setMatch] = useState(start);
    const apply = (name: Action | "undo" | "redo", result: MatchResult) => {
      sent(name);
      if (!result.ok) throw new Error(result.reason);
      setMatch(result.match);
    };
    const view = viewMatch(match, "0");
    const display = useDisplay(view.game);
    return (
      <Board
        view={view}
        {...display}
        handlers={{
          act: (action) => apply(action, actOn(match, "0", action)),
          undo: () => apply("undo", undo(match, "0")),
          redo: () => apply("redo", redo(match, "0")),
        }}
        busy={false}
        onNewGame={vi.fn()}
      />
    );
  }
  render(<Table />);
  return { sent, user: userEvent.setup() };
}

/** The buttons that are always there: menu, history, undo, redo and discard piles. */
const ALWAYS_THERE = /^(Menu|History|Undo|Redo|.*, show all)$/;

/** Everything else that can be clicked. */
export function clickable(): HTMLElement[] {
  return screen
    .queryAllByRole("button")
    .filter((button) => !ALWAYS_THERE.test(nameOf(button)));
}

/** What a button says, or its label. */
export function nameOf(element: HTMLElement): string {
  return element.getAttribute("aria-label") ?? element.textContent ?? "";
}

/** The labelled part of the board, such as "Your hand". */
export function area(name: string | RegExp) {
  return within(screen.getByRole("region", { name }));
}

/** The accessible names of the elements that have this role. */
export function names(
  role: string,
  parent: { queryAllByRole(role: string): HTMLElement[] } = screen,
): (string | null)[] {
  return parent.queryAllByRole(role).map((e) => e.getAttribute("aria-label"));
}
