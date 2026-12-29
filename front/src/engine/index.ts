import { rulesOf } from "./modes";
import type { GameMode } from "./types";

export { needsDecision } from "./abilities";
export { applyAction, legalActions } from "./actions";
export { cardDef, defOf } from "./cards";
export { createGame } from "./setup";
export type * from "./types";
export { viewFor } from "./view";

/** How many can play a mode. */
export function playersAllowed(mode: GameMode): { min: number; max: number } {
  return { ...rulesOf(mode).seats };
}
