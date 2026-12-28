import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import type { PlayerId } from "../../src/engine";
import { createMatch, type MatchState, type Seat } from "../../src/match/match";
import { createSaveStore } from "../../src/match/saves";
import { App } from "../../src/ui/App";
import { MemoryStorage, setupOf } from "../match/helpers";

export const AGAINST_COMPUTER: Seat[] = [
  { name: "Ann", kind: "human" },
  { name: "Computer", kind: "computer" },
];

/** The whole application, on its own storage unless one is given. */
export function openApp(options: {
  storage?: MemoryStorage;
  seed?: number;
  computerDelayMs?: number;
  strict?: boolean;
}) {
  const { storage = new MemoryStorage(), seed = 1, strict } = options;
  const saves = storeOf(storage);
  const app = (
    <App
      saves={saves}
      newSeed={() => seed}
      computerDelayMs={options.computerDelayMs ?? 0}
    />
  );
  const { unmount } = render(strict ? <StrictMode>{app}</StrictMode> : app);
  return { storage, saves, unmount, user: userEvent.setup() };
}

export const storeOf = (storage: MemoryStorage) =>
  createSaveStore(storage, () => new Date());

/** Storage where these matches have been saved. */
export function storageWith(...matches: MatchState[]): MemoryStorage {
  const storage = new MemoryStorage();
  for (const match of matches) storeOf(storage).save(match);
  return storage;
}

/** A seed whose game is started by this player. */
export function seedStartedBy(first: PlayerId): number {
  for (let seed = 1; seed < 100; seed++) {
    const { state } = createMatch(setupOf({ seed }));
    if (state.turn.active === first) return seed;
  }
  throw new Error(`No game is started by ${first}`);
}

export const button = (name: string | RegExp) =>
  screen.getByRole("button", { name });

export const mainButton = () =>
  document.querySelector<HTMLButtonElement>(".main-button");
