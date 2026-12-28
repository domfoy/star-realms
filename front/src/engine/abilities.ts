import { defOf } from "./cards";
import { queueAbility } from "./effects";
import type {
  AbilityStatus,
  CardDef,
  CardId,
  Effect,
  GameEvent,
  GameState,
  InPlayCard,
  PlayerId,
  PlayerState,
} from "./types";
import { playerOf, removeFrom } from "./zones";

/** The abilities of a card that has not used any of them. */
function freshAbilities(def: CardDef): InPlayCard["abilities"] {
  const unlessEmpty = (
    effects: Effect[],
    status: AbilityStatus,
  ): AbilityStatus => (effects.length > 0 ? status : "none");
  return {
    primary: unlessEmpty(def.primary, "available"),
    ally: unlessEmpty(def.ally, "waiting"),
    scrap: unlessEmpty(def.scrap, "available"),
  };
}

const DECISIONS: ReadonlySet<Effect["kind"]> = new Set<Effect["kind"]>([
  "scrapCards",
  "destroyBase",
  "chooseOne",
  "acquireShipFree",
  "copyShip",
  "discardThenDraw",
]);

/** Whether resolving these effects asks the player something. */
export function needsDecision(effects: Effect[]): boolean {
  return effects.some((effect) =>
    effect.kind === "ifBases"
      ? needsDecision(effect.effects)
      : DECISIONS.has(effect.kind),
  );
}

/** Adds a card to those in play, without triggering anything. */
export function putInPlay(player: PlayerState, card: CardId): InPlayCard {
  const inPlay: InPlayCard = {
    id: card,
    copyOf: null,
    abilities: freshAbilities(defOf(card)),
    offered: false,
  };
  player.inPlay.push(inPlay);
  return inPlay;
}

/** Queues a base's primary ability, unless it has to wait for its owner. */
function runBasePrimary(
  state: GameState,
  playerId: PlayerId,
  base: InPlayCard,
): void {
  const { primary } = defOf(base.id);
  if (base.abilities.primary !== "available" || needsDecision(primary)) return;
  base.abilities.primary = "used";
  queueAbility(state, playerId, base.id, "primary", primary);
}

/** Makes the player's cards in play fresh, then runs what needs no decision. */
export function startAbilities(state: GameState, playerId: PlayerId): void {
  for (const card of playerOf(state, playerId).inPlay) {
    card.abilities = freshAbilities(defOf(card.id));
    card.offered = false;
    runBasePrimary(state, playerId, card);
  }
}

/**
 * Moves a card from the hand into play. A ship's primary ability is queued at
 * once, and so is a base's when it needs no decision.
 */
export function playCard(
  state: GameState,
  playerId: PlayerId,
  card: CardId,
  events: GameEvent[],
): void {
  const player = playerOf(state, playerId);
  if (!removeFrom(player.hand, card)) throw new Error(`Not in hand: ${card}`);
  const def = defOf(card);
  const inPlay = putInPlay(player, card);
  state.turn.played.push({ card, factions: [def.faction] });
  events.push({ type: "played", player: playerId, card });
  if (def.type === "ship") {
    inPlay.abilities.primary = "used";
    queueAbility(state, playerId, card, "primary", def.primary);
  } else {
    runBasePrimary(state, playerId, inPlay);
  }
}
