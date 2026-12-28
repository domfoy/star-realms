import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { button } from "./appHelpers";

beforeEach(() => {
  vi.resetModules(); // main.tsx runs once per import
  window.localStorage.clear();
  document.body.innerHTML = '<div id="root"></div>';
});

/** Runs the entry point of the page, as index.html does. */
async function openPage() {
  const { root } = await act(() => import("../../src/main"));
  onTestFinished(() => act(() => root.unmount()));
  return userEvent.setup();
}

const NOT_SAVED = "This game is not being saved";

test("the page keeps its games in the browser's storage", async () => {
  const user = await openPage();
  await user.click(button("Two players"));
  expect(window.localStorage).toHaveLength(1);
  expect(screen.queryByText(NOT_SAVED)).toBeNull();
});

test("a browser that denies its storage can still play, and says so", async () => {
  const denied = vi.spyOn(window, "localStorage", "get");
  denied.mockImplementation(() => {
    throw new DOMException("Access is denied", "SecurityError");
  });
  onTestFinished(() => denied.mockRestore());
  const user = await openPage();
  await user.click(button("Two players"));
  expect(screen.getByRole("heading", { name: /^Pass to/ })).toBeTruthy();
  expect(screen.getByText(NOT_SAVED)).toBeTruthy();

  // Until the page is closed, the game can be left and taken up again.
  await user.click(button("Show my hand"));
  await user.click(button("Menu"));
  await user.click(button("New game"));
  expect(button("Continue")).toBeTruthy();
});
