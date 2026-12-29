import { z } from "zod";
import type { Action, GameMode } from "../engine";
import {
  act,
  createMatch,
  setupProblem,
  type MatchSetup,
  type MatchState,
  type Seat,
  type Step,
} from "./match";

/**
 * Raise it whenever a change of the rules, the cards or the random generator
 * could alter a replay: a save holds the actions, not the game they led to.
 */
export const SAVE_VERSION = 1;

export interface SavedMatch {
  version: number;
  savedAt: string; // ISO date, in UTC
  setup: MatchSetup;
  actions: Step[];
  redo: Step[];
}

export type SaveEntry =
  | {
      usable: true;
      id: string;
      savedAt: string;
      mode: GameMode;
      seats: Seat[];
      turn: number;
    }
  | { usable: false; id: string };

/** No function of the store ever throws. */
export interface SaveStore {
  /** Saves the match, or forgets it once finished; false: the browser refused. */
  save(match: MatchState): boolean;
  /** Null when the save is missing or unusable. */
  load(id: string): MatchState | null;
  /** Most recent first, then the unusable ones. */
  list(): SaveEntry[];
  remove(id: string): void;
}

const KEY_PREFIX = "star-realms:match:";

const actionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.enum(["playCard", "acquire", "attackBase"]),
    card: z.string(),
  }),
  z.object({ type: z.enum(["playAll", "confirm", "postpone", "endTurn"]) }),
  z.object({
    type: z.literal("useAbility"),
    card: z.string(),
    ability: z.enum(["primary", "ally", "scrap"]),
  }),
  z.object({
    type: z.literal("attackPlayer"),
    target: z.string(),
    amount: z.number(),
  }),
  z.object({ type: z.literal("pickCards"), cards: z.array(z.string()) }),
  z.object({ type: z.literal("pickOption"), index: z.number() }),
  z.object({ type: z.literal("pickPlayer"), player: z.string() }),
  z.object({
    type: z.literal("pickDestination"),
    to: z.enum(["deck", "discard"]),
  }),
]) satisfies z.ZodType<Action>;

const stepSchema = z.object({
  player: z.string(),
  action: actionSchema,
}) satisfies z.ZodType<Step>;

const savedMatchSchema = z.object({
  version: z.literal(SAVE_VERSION),
  savedAt: z.iso.datetime(),
  setup: z.object({
    id: z.string(),
    // Saves made before there were modes are all 1v1.
    mode: z.enum(["standard", "freeForAll"]).default("standard"),
    seed: z.number(),
    seats: z.array(
      z.object({ name: z.string(), kind: z.enum(["human", "computer"]) }),
    ),
    undo: z.enum(["turn", "off"]),
  }),
  actions: z.array(stepSchema),
  redo: z.array(stepSchema),
}) satisfies z.ZodType<SavedMatch>;

export function createSaveStore(
  storage: Pick<
    Storage,
    "getItem" | "setItem" | "removeItem" | "key" | "length"
  >,
  now: () => Date,
): SaveStore {
  return {
    save(match) {
      const key = KEY_PREFIX + match.setup.id;
      return attempt(() => {
        if (match.state.result) storage.removeItem(key);
        else storage.setItem(key, JSON.stringify(toSave(match, now())));
        return true;
      }, false);
    },
    load(id) {
      return attempt(() => {
        const text = storage.getItem(KEY_PREFIX + id);
        const saved = text === null ? null : readSave(id, text);
        return saved && replay(saved);
      }, null);
    },
    list() {
      return attempt(() => {
        const keys = Array.from({ length: storage.length }, (_, index) =>
          storage.key(index),
        );
        return keys
          .filter((key) => key !== null)
          .filter((key) => key.startsWith(KEY_PREFIX))
          .map((key) => {
            const id = key.slice(KEY_PREFIX.length);
            return toEntry(id, readSave(id, storage.getItem(key) ?? ""));
          })
          .sort((a, b) => savedAtOf(b).localeCompare(savedAtOf(a)));
      }, []);
    },
    remove(id) {
      attempt(() => storage.removeItem(KEY_PREFIX + id), undefined);
    },
  };
}

/** What `run` returns, or `fallback` when it throws. */
function attempt<T>(run: () => T, fallback: T): T {
  try {
    return run();
  } catch {
    return fallback;
  }
}

/**
 * The return type is the schema's, so that an action the schema does not know
 * fails to compile here: `satisfies` above only checks the other direction.
 */
function toSave(
  match: MatchState,
  date: Date,
): z.infer<typeof savedMatchSchema> {
  return {
    version: SAVE_VERSION,
    savedAt: date.toISOString(),
    setup: match.setup,
    actions: match.actions,
    redo: match.future,
  };
}

/**
 * The save in `text`, or null when it is damaged, too old, not `id`'s or of a
 * setup no match can be made of.
 */
function readSave(id: string, text: string): SavedMatch | null {
  const json: unknown = attempt(() => JSON.parse(text), null);
  const { data } = savedMatchSchema.safeParse(json);
  if (data?.setup.id !== id) return null;
  return setupProblem(data.setup) === null ? data : null;
}

/** The match a save describes, or null when an action is refused. */
function replay(saved: SavedMatch): MatchState | null {
  let match = createMatch(saved.setup);
  for (const { player, action } of saved.actions) {
    const result = act(match, player, action);
    if (!result.ok) return null;
    match = result.match;
  }
  return { ...match, future: saved.redo };
}

function toEntry(id: string, saved: SavedMatch | null): SaveEntry {
  if (!saved) return { usable: false, id };
  const { savedAt, setup, actions } = saved;
  // Each turn but the current one was ended by one "endTurn".
  const ended = actions.filter(({ action }) => action.type === "endTurn");
  return {
    usable: true,
    id,
    savedAt,
    mode: setup.mode,
    seats: setup.seats,
    turn: ended.length + 1,
  };
}

function savedAtOf(entry: SaveEntry): string {
  return entry.usable ? entry.savedAt : "";
}
