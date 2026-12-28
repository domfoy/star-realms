import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import type { Action, GameState, PlayerId } from "../../src/engine";
import { createMatch, viewMatch } from "../../src/match/match";
import { Board } from "../../src/ui/Board";
import { setupOf } from "../match/helpers";

/** Ann ("0") and Bob ("1") at a table: the board one of them sees. */
export function showBoard(
  state: GameState,
  { you = "0", busy = false }: { you?: PlayerId; busy?: boolean } = {},
) {
  const view = viewMatch({ ...createMatch(setupOf()), state }, you);
  const act = vi.fn<[Action], void>();
  const handlers = { act, undo: vi.fn(), redo: vi.fn() };
  render(<Board view={view} handlers={handlers} busy={busy} />);
  return { act, view, user: userEvent.setup() };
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
