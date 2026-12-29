import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Profiler, StrictMode } from "react";
import type { PlayerId } from "../../src/engine";
import { createMatch, type MatchState, type Seat } from "../../src/match/match";
import { createSaveStore, type SaveStore } from "../../src/match/saves";
import { App } from "../../src/ui/App";
import { MemoryStorage, setupOf } from "../match/helpers";

export const AGAINST_COMPUTER: Seat[] = [
  { name: "Ann", kind: "human" },
  { name: "Computer", kind: "computer" },
];

/**
 * The whole application, on its own storage unless one is given. `onCommit` runs
 * each time React has changed the document, even when it changes it again before
 * the screen is painted, with the match as it was last saved or loaded.
 */
export function openApp(options: {
  storage?: MemoryStorage;
  seed?: number;
  computerDelayMs?: number;
  strict?: boolean;
  onCommit?: (match: MatchState | null) => void;
}) {
  const { storage = new MemoryStorage(), seed = 1, strict } = options;
  let latest: MatchState | null = null;
  const store = storeOf(storage);
  const saves: SaveStore = {
    ...store,
    save(match) {
      latest = match;
      return store.save(match);
    },
    load(id) {
      latest = store.load(id);
      return latest;
    },
  };
  const app = (
    <Profiler id="app" onRender={() => options.onCommit?.(latest)}>
      <App
        saves={saves}
        newSeed={() => seed}
        computerDelayMs={options.computerDelayMs ?? 0}
      />
    </Profiler>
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

/** The first answer offered to a choice: a card to pick, then what confirms it. */
export function firstAnswer(): Element | null {
  const option = document.querySelector(".option-choice__options button");
  if (option) return option;
  // Without a question, a base with an ability to use has the same glow.
  if (!document.querySelector(".choice-panel")) return null;
  const buttons = [
    ...document.querySelectorAll<HTMLButtonElement>(
      ".choice-panel__buttons .button:not(.choice-panel__move)",
    ),
  ].filter((each) => !each.disabled);
  return (
    buttons[0] ??
    document.querySelector(".card--glow-pick:not(.card--selected)")
  );
}

/**
 * Keeps a key down on whatever has the focus, as browsers report it: Enter
 * clicks a button on every keydown, Space only once released.
 */
export function hold(key: "Enter" | " ", repeats: number) {
  let pressed: Element | null = null;
  for (let count = 0; count <= repeats; count += 1) {
    const target = document.activeElement ?? document.body;
    const goesOn = fireEvent.keyDown(target, { key, repeat: count > 0 });
    if (count === 0) pressed = target;
    if (key === "Enter" && goesOn && target.matches("button"))
      fireEvent.click(target, { detail: 0 });
  }
  const target = document.activeElement ?? document.body;
  const goesOn = fireEvent.keyUp(target, { key });
  if (key === " " && goesOn && target === pressed && target.matches("button"))
    fireEvent.click(target, { detail: 0 });
}
