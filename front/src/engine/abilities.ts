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

/**
 * Moves a card from the hand into play. A ship's primary ability is queued at
 * once; a base keeps its own available.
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
  }
}
