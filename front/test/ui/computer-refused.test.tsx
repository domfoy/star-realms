import { act as flush, fireEvent, screen } from "@testing-library/react";
import { expect, onTestFinished, test, vi } from "vitest";
import { viewMatch } from "../../src/match/match";
import { button, mainButton, openApp, seedStartedBy } from "./appHelpers";

// The match refuses everything the computer does. That cannot happen with the
// real rules, so this file replaces `act`, and only for player "1".
const refused = vi.hoisted(() => vi.fn<[number], void>());
vi.mock("../../src/match/match", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../../src/match/match")>();
  const act: typeof original.act = (match, player, action) => {
    if (player !== "1") return original.act(match, player, action);
    refused(viewMatch(match, "1").game.legal.length);
    return { ok: false, reason: "Not today" };
  };
  return { ...original, act };
});

test("a computer whose every action is refused stops, and the page still works", () => {
  vi.useFakeTimers();
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  onTestFinished(() => {
    errors.mockRestore();
    vi.useRealTimers();
  });
  openApp({ seed: seedStartedBy("0"), computerDelayMs: 300 });
  fireEvent.click(button("Against the computer"));
  fireEvent.click(button("Menu"));
  fireEvent.click(button("End turn now"));
  expect(refused).not.toHaveBeenCalled();

  flush(() => vi.advanceTimersByTime(300));
  const tries = refused.mock.calls.length;
  // At most its own choice, the end of the turn, then each legal action.
  expect(tries).toBeGreaterThan(1);
  expect(tries).toBeLessThanOrEqual((refused.mock.calls[0]?.[0] ?? 0) + 2);
  for (let time = 0; time < 20; time++)
    flush(() => vi.advanceTimersByTime(300));
  expect(refused).toHaveBeenCalledTimes(tries);

  expect(mainButton()).toBeNull();
  fireEvent.click(button("History"));
  expect(screen.getByRole("log")).toBeTruthy();
  fireEvent.click(button("Close"));
  fireEvent.click(button("Menu"));
  fireEvent.click(button("New game"));
  expect(button("Two players")).toBeTruthy();
});
