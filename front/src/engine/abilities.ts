import { cardDef, defOf } from "./cards";
import { queueAbility, wouldDoSomething } from "./effects";
import type {
  AbilityKind,
  AbilityStatus,
  CardDef,
  CardId,
  Effect,
  Faction,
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

/** The card's own faction, plus the one it copies. */
export function factionsOf(card: InPlayCard): Faction[] {
  const own = defOf(card.id).faction;
  if (card.copyOf === null) return [own];
  const copied = cardDef(card.copyOf).faction;
  return copied === own ? [own] : [own, copied];
}

/**
 * The effects of one of the card's abilities, or those of the card it copies.
 * They belong to the card definition: copy them, never change them.
 */
export function abilityEffects(
  card: InPlayCard,
  ability: AbilityKind,
): Effect[] {
  const def = card.copyOf === null ? defOf(card.id) : cardDef(card.copyOf);
  return def[ability];
}

/**
 * Whether using this ability would change anything now. A scrap ability always
 * does: its card leaves play.
 */
export function hasEffectNow(
  state: GameState,
  player: PlayerId,
  card: InPlayCard,
  ability: AbilityKind,
): boolean {
  return (
    ability === "scrap" ||
    abilityEffects(card, ability).some((effect) =>
      wouldDoSomething(state, player, card.id, effect),
    )
  );
}

/** Whether another card in play makes this card's ally ability trigger. */
function hasAlly(player: PlayerState, card: InPlayCard): boolean {
  const factions: Faction[] = factionsOf(card).filter((f) => f !== "Unaligned");
  return player.inPlay.some(
    (other) =>
      other !== card &&
      (defOf(other.id).passive === "allyForAll" ||
        factionsOf(other).some((f) => factions.includes(f))),
  );
}

/** Uses one of the card's abilities: marks it used and queues its effects. */
export function startAbility(
  state: GameState,
  playerId: PlayerId,
  card: InPlayCard,
  ability: AbilityKind,
): void {
  card.abilities[ability] = "used";
  const effects = abilityEffects(card, ability);
  queueAbility(state, playerId, card.id, ability, effects);
}

/** Uses and queues every waiting ally ability of the active player that has an ally. */
export function triggerAllies(state: GameState): void {
  const player = playerOf(state, state.turn.active);
  for (const card of player.inPlay) {
    if (card.abilities.ally !== "waiting" || !hasAlly(player, card)) continue;
    startAbility(state, player.id, card, "ally");
  }
}

/** Each of the player's Fleet HQs in play rewards the ship just played. */
function rewardShip(player: PlayerState, events: GameEvent[]): void {
  for (const { id } of player.inPlay) {
    if (defOf(id).passive !== "combatPerShip") continue;
    player.combat += 1;
    events.push({
      type: "gained",
      player: player.id,
      source: id,
      resource: "combat",
      amount: 1,
    });
  }
}

/** Queues a base's primary ability, unless it has to wait for its owner. */
function runBasePrimary(
  state: GameState,
  playerId: PlayerId,
  base: InPlayCard,
): void {
  const { primary } = defOf(base.id);
  if (base.abilities.primary !== "available" || needsDecision(primary)) return;
  startAbility(state, playerId, base, "primary");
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
    rewardShip(player, events);
    startAbility(state, playerId, inPlay, "primary");
  } else {
    runBasePrimary(state, playerId, inPlay);
  }
}

/**
 * Makes Stealth Needle a copy of another ship in play until it leaves play. A
 * copied Needle passes on the ship it copies. Returns the primary effects that
 * the copy now has to resolve.
 */
export function copyShip(
  state: GameState,
  playerId: PlayerId,
  needle: CardId,
  original: CardId,
  events: GameEvent[],
): Effect[] {
  const { inPlay } = playerOf(state, playerId);
  const copy = inPlay.find((c) => c.id === needle);
  const copied = inPlay.find((c) => c.id === original);
  if (!copy || !copied) throw new Error(`Not in play: ${needle}, ${original}`);
  const def = copied.copyOf === null ? defOf(original) : cardDef(copied.copyOf);
  copy.copyOf = def.id;
  events.push({
    type: "copied",
    player: playerId,
    card: needle,
    copyOf: def.id,
  });
  copy.abilities = { ...freshAbilities(def), primary: "used" };
  for (const played of state.turn.played)
    if (played.card === needle) played.factions = factionsOf(copy);
  // Card definitions share effect objects: the state must own its copy.
  return structuredClone(def.primary);
}
