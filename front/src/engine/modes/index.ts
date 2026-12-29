import type { GameMode, ModeRules } from "../types";
import { freeForAll } from "./freeForAll";
import { standard } from "./standard";

const MODES: Record<GameMode, ModeRules> = { standard, freeForAll };

export function rulesOf(mode: GameMode): ModeRules {
  return MODES[mode];
}
