import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { chooseAction } from "../../src/ai/chooseAction";
import type { GameView } from "../../src/engine";
import { createMatch, viewMatch } from "../../src/match/match";
import { play, randomMatch, seatsOf, setupOf } from "../match/helpers";
import {
  AGAINST_COMPUTER,
  button,
  mainButton,
  openApp,
  seedStartedBy,
  storageWith,
  storeOf,
} from "./appHelpers";

vi.mock("../../src/ai/chooseAction", () => ({ chooseAction: vi.fn() }));

beforeEach(() => {
  vi.mocked(chooseAction).mockReset();
});

/** Hides what is logged as errors during this test, and returns it. */
function loggedErrors(): () => string[] {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  onTestFinished(() => spy.mockRestore());
  return () => spy.mock.calls.map((call) => call.join(" "));
}

const fail = (): never => {
  throw new Error("No idea");
};

test("a computer that fails ends its turn", async () => {
  const errors = loggedErrors();
  const seen: GameView[] = [];
  vi.mocked(chooseAction).mockImplementation((view) => {
    seen.push(view);
    return fail();
  });
  openApp({ seed: seedStartedBy("1") });
  fireEvent.click(button("Against the computer"));
  expect(mainButton()).toBeNull();
  await waitFor(() => expect(mainButton()).not.toBeNull());
  expect(chooseAction).toHaveBeenCalledTimes(1);
  expect(errors()).toEqual([expect.stringContaining("No idea")]);
  // It only ever sees its own view.
  expect(seen[0]?.you).toBe("1");
  expect(seen[0]?.players[0]?.hand).toBeNull();
});

test("a computer that fails on a choice takes the first answer", async () => {
  loggedErrors();
  vi.mocked(chooseAction).mockImplementation(fail);
  const match = [1, 2, 3, 4, 5, 6, 7, 8]
    .flatMap((seed) => randomMatch(seed))
    .find((m) => m.state.choice?.player === "1");
  if (!match) throw new Error("Player 1 never has a choice");
  const setup = { ...match.setup, seats: AGAINST_COMPUTER };
  const [first] = viewMatch(match, "1").game.legal;
  if (!first) throw new Error("No answer");
  const { storage } = openApp({ storage: storageWith({ ...match, setup }) });
  fireEvent.click(button("Continue"));
  await waitFor(() => expect(mainButton()).not.toBeNull());
  const after = storeOf(storage).load(match.setup.id);
  expect(after?.actions[match.actions.length]).toEqual({
    player: "1",
    action: first,
  });
});

test("a refused action of the computer ends its turn, without a loop", async () => {
  const errors = loggedErrors();
  vi.mocked(chooseAction).mockReturnValue({ type: "confirm" });
  const start = createMatch(
    setupOf({ seats: AGAINST_COMPUTER, seed: seedStartedBy("1") }),
  );
  const { storage } = openApp({ storage: storageWith(start) });
  fireEvent.click(button("Continue"));
  await waitFor(() => expect(mainButton()).not.toBeNull());
  expect(chooseAction).toHaveBeenCalledTimes(1);
  expect(errors().length).toBeGreaterThan(0);
  expect(within(screen.getByRole("status")).getByText(/./)).toBeTruthy();
  const after = storeOf(storage).load(start.setup.id);
  expect(after?.state).toEqual(play(start, { type: "endTurn" }).state);
});

test("a computer that fails ends its own turn, and the next player goes on", async () => {
  const errors = loggedErrors();
  vi.mocked(chooseAction).mockImplementation(fail);
  const seats = seatsOf("hcc");
  const start = [1, 2, 3, 4, 5, 6, 7, 8, 9]
    .map((seed) => createMatch(setupOf({ mode: "freeForAll", seed, seats })))
    .find((match) => match.state.turn.active === "1");
  if (!start) throw new Error("No game is started by player 1");
  const { storage } = openApp({ storage: storageWith(start) });
  fireEvent.click(button("Continue"));
  await waitFor(() => expect(mainButton()).not.toBeNull());
  expect(errors()).toHaveLength(2);
  expect(storeOf(storage).load(start.setup.id)?.actions).toEqual([
    { player: "1", action: { type: "endTurn" } },
    { player: "2", action: { type: "endTurn" } },
  ]);
});
