import {
  abilityEffects,
  needsDecision,
  playCard,
  startAbility,
} from "./abilities";
import { defOf } from "./cards";
import type {
  CardId,
  Effect,
  GameEvent,
  GameState,
  InPlayCard,
  PlayerState,
} from "./types";
import { playerOf } from "./zones";

/** Bases that scrap or discard from the hand, in the order they are offered. */
const HAND_BASES = [
  "machineBase",
  "brainWorld",
  "junkyard",
  "recyclingStation",
];

/** Whether "Play all" would play or offer something. */
export function canPlayAll(state: GameState): boolean {
  const player = playerOf(state, state.turn.active);
  return player.hand.length > 0 || baseToOffer(player) !== undefined;
}

/** Starts the sequence with the cards now in hand. `continuePlayAll` runs it. */
export function startPlayAll(state: GameState): string | null {
  if (!canPlayAll(state)) return "There is nothing to play";
  const { hand } = playerOf(state, state.turn.active);
  state.turn.playAll = [...hand].sort((a, b) => playRank(a) - playRank(b));
  return null;
}

/**
 * Takes out the cards that have just left the hand. Call it before anything is
 * drawn: a card that comes back to the hand counts as drawn.
 */
export function forgetCardsGone(state: GameState): void {
  const { playAll, active } = state.turn;
  if (!playAll) return;
  const { hand } = playerOf(state, active);
  state.turn.playAll = playAll.filter((card) => hand.includes(card));
}

/**
 * Takes the next step of the sequence, once nothing is waiting to resolve.
 * Returns whether there was one; otherwise the sequence is over.
 */
export function continuePlayAll(
  state: GameState,
  events: GameEvent[],
): boolean {
  const { playAll, active } = state.turn;
  if (!playAll) return false;
  const player = playerOf(state, active);
  const base = baseToOffer(player);
  if (base) {
    offer(state, player, base);
    return true;
  }
  const [card, ...others] = playAll;
  if (card === undefined) {
    state.turn.playAll = null;
    return false;
  }
  state.turn.playAll = others;
  playCard(state, active, card, events);
  return true;
}

/** Bases first, then ships in the order that serves the player best. */
function playRank(card: CardId): number {
  const def = defOf(card);
  if (def.type === "base") return 0;
  if (def.id === "embassyYacht") return 3;
  if (def.id === "stealthNeedle") return 4;
  return [...def.primary, ...def.ally].some(scrapsFromHand) ? 1 : 2;
}

function scrapsFromHand(effect: Effect): boolean {
  return effect.kind === "scrapCards" && effect.from.includes("hand");
}

/**
 * The next base whose choice was not offered this turn. Those that use the
 * hand come first, the others once the hand is empty.
 */
function baseToOffer(player: PlayerState): InPlayCard | undefined {
  const bases = player.inPlay.filter((card) => canBeOffered(player, card));
  const usingHand = HAND_BASES.flatMap((id) =>
    bases.filter((base) => defOf(base.id).id === id),
  );
  if (usingHand.length > 0) return usingHand[0];
  return player.hand.length === 0 ? bases[0] : undefined;
}

function canBeOffered(player: PlayerState, card: InPlayCard): boolean {
  if (defOf(card.id).type !== "base" || card.offered) return false;
  if (card.abilities.primary !== "available") return false;
  const effects = abilityEffects(card, "primary");
  return (
    needsDecision(effects) &&
    effects.some((effect) => wouldDoSomething(player, effect))
  );
}

/**
 * Whether an effect of a base's choice has cards to work on. A future base
 * whose primary needs a target must be handled here.
 */
function wouldDoSomething(player: PlayerState, effect: Effect): boolean {
  if (effect.kind === "draw")
    return player.deck.length > 0 || player.discard.length > 0;
  if (effect.kind === "scrapCards")
    return effect.from.some(
      (zone) => zone === "tradeRow" || player[zone].length > 0,
    );
  return true;
}

/** Opens the base's choice, asking first when it would begin without one. */
function offer(state: GameState, player: PlayerState, base: InPlayCard): void {
  base.offered = true;
  const [first] = abilityEffects(base, "primary");
  if (first && needsDecision([first])) {
    startAbility(state, player.id, base, "primary");
    return;
  }
  state.choice = {
    kind: "confirmAbility",
    ability: "primary",
    player: player.id,
    source: base.id,
    postponable: true,
  };
}
