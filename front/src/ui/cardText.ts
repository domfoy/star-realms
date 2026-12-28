import type { AbilityKind, CardDef, Effect, Zone } from "../engine";

export type Resource = "trade" | "combat" | "authority";

/** What a gain adds, or null for any other effect. */
export function gainOf(
  effect: Effect,
): { resource: Resource; amount: number } | null {
  switch (effect.kind) {
    case "gainTrade":
      return { resource: "trade", amount: effect.amount };
    case "gainCombat":
      return { resource: "combat", amount: effect.amount };
    case "gainAuthority":
      return { resource: "authority", amount: effect.amount };
    default:
      return null;
  }
}

export const RESOURCE_NAMES: Record<Resource, string> = {
  trade: "Trade",
  combat: "Combat",
  authority: "Authority",
};

export const ABILITY_NAMES: Record<AbilityKind, string> = {
  primary: "Use",
  ally: "Ally",
  scrap: "Scrap",
};

/** One sentence per effect, for example "Add 1 Combat. Draw a card." */
export function effectText(effects: Effect[]): string {
  return effects.map((effect) => `${phrase(effect)}.`).join(" ");
}

/** The same without a capital, to follow "or" in a sentence. */
export function effectTextAfterOr(effects: Effect[]): string {
  return uncapitalised(effectText(effects));
}

export const ALLY_FOR_ALL_TEXT = "Counts as an ally for all factions.";

export function kindOfCard(def: CardDef): "ship" | "base" | "outpost" {
  return def.outpost ? "outpost" : def.type;
}

const ZONES: Record<Zone, string> = {
  hand: "your hand",
  discard: "discard pile",
  tradeRow: "the trade row",
};

function phrase(effect: Effect): string {
  switch (effect.kind) {
    case "gainTrade":
      return `Add ${effect.amount} Trade`;
    case "gainCombat":
      return `Add ${effect.amount} Combat`;
    case "gainAuthority":
      return `Add ${effect.amount} Authority`;
    case "draw":
      return `Draw ${cards(effect.amount)}`;
    case "opponentDiscards":
      return "Target opponent discards a card";
    case "scrapCards":
      return scrapPhrase(effect);
    case "destroyBase":
      return "You may destroy target base";
    case "chooseOne":
      return effect.options
        .map((option) => option.map(phrase).join(", then "))
        .map((text, index) => (index === 0 ? text : uncapitalised(text)))
        .join(" or ");
    case "acquireShipFree":
      return "Acquire any ship for free and put it on top of your deck";
    case "nextShipToTop":
      return "You may put the next ship you acquire this turn on top of your deck";
    case "copyShip":
      return "Copy another ship you've played this turn. Stealth Needle has that ship's faction in addition to Machine Cult";
    case "discardThenDraw":
      return `Discard up to ${cards(effect.max)}, then draw that many`;
    case "drawPerBlobPlayed":
      return "Draw a card for each Blob card you've played this turn";
    case "ifBases":
      return `If you have ${numberWord(effect.atLeast)} or more bases in play, ${uncapitalised(effect.effects.map(phrase).join(", then "))}`;
  }
}

function scrapPhrase(effect: Extract<Effect, { kind: "scrapCards" }>): string {
  const { from, max, optional, drawPerCard } = effect;
  const where = `in ${from.map((zone) => ZONES[zone]).join(" or ")}`;
  const reward = drawPerCard
    ? ". Draw a card for each card scrapped this way"
    : "";
  if (max > 1) return `Scrap up to ${cards(max)} ${where}${reward}`;
  return `${optional ? "You may scrap" : "Scrap"} a card ${where}${reward}`;
}

function cards(count: number): string {
  return count === 1 ? "a card" : `${numberWord(count)} cards`;
}

function numberWord(count: number): string {
  const words = ["no", "one", "two", "three", "four", "five"];
  return words[count] ?? String(count);
}

function uncapitalised(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}
