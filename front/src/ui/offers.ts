import {
  defOf,
  type AbilityKind,
  type Action,
  type CardId,
  type GameView,
  type InPlayCard,
} from "../engine";
import type { Glow } from "./CardFace";

export const isBase = (card: InPlayCard) => defOf(card.id).type === "base";

/** What the player may do with one card, and how it is lit. */
export interface CardOffer {
  /** The action a click sends, or null. */
  click: Action | null;
  /** Abilities to name in a menu because a click alone would be unclear. */
  menu: AbilityKind[];
  glow: Glow;
}

/**
 * Reads only `legal` and `mainButton`: the ability statuses of a view are out
 * of date while a player has to discard.
 */
export function offerFor(game: GameView, card: CardId): CardOffer {
  const abilities: AbilityKind[] = [];
  for (const action of game.legal) {
    if (!("card" in action) || action.card !== card) continue;
    if (action.type !== "useAbility")
      return {
        click: action,
        menu: [],
        glow: action.type === "attackBase" ? "attack" : "pick",
      };
    abilities.push(action.ability);
  }
  const [only] = abilities;
  if (only === undefined) return { click: null, menu: [], glow: "none" };
  const scraps = abilities.includes("scrap");
  const glow = glowOf(abilities, game);
  return scraps || abilities.length > 1
    ? { click: null, menu: abilities, glow }
    : {
        click: { type: "useAbility", card, ability: only },
        menu: [],
        glow,
      };
}

/** At the end of the turn, a scrap ability left unused comes first. */
function glowOf(abilities: AbilityKind[], game: GameView): Glow {
  if (abilities.includes("scrap") && game.mainButton === "endTurn")
    return "scrap";
  return abilities.some((ability) => ability !== "scrap") ? "pick" : "none";
}
