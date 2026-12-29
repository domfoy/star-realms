import { defOf } from "./cards";
import { shuffle } from "./rng";
import type {
  CardId,
  GameEvent,
  GameState,
  InPlayCard,
  PlayerId,
  PlayerState,
  ScrapOrigin,
} from "./types";

type Acquired = Extract<GameEvent, { type: "acquired" }>;
type BaseDestroyed = Extract<GameEvent, { type: "baseDestroyed" }>;

// Every function here changes the state it is given. `applyAction` hands them
// a clone, so callers of the engine never see that.

export function playerOf(state: GameState, id: PlayerId): PlayerState {
  const player = state.players.find((p) => p.id === id);
  if (!player) throw new Error(`Unknown player: ${id}`);
  return player;
}

export function cardInPlay(
  state: GameState,
  player: PlayerId,
  id: CardId | null,
): InPlayCard {
  const card = playerOf(state, player).inPlay.find((c) => c.id === id);
  if (!card) throw new Error(`Not in play: ${id}`);
  return card;
}

/** The only player who can act now. */
export function mustAct(state: GameState): PlayerId {
  return state.choice?.player ?? state.turn.active;
}

/** Removes `card` from a pile; false when it is not there. */
export function removeFrom(pile: CardId[], card: CardId): boolean {
  const index = pile.indexOf(card);
  if (index < 0) return false;
  pile.splice(index, 1);
  return true;
}

/** Draws up to `count` cards, reshuffling the discard pile when the deck is empty. */
export function drawCards(
  state: GameState,
  playerId: PlayerId,
  count: number,
  events: GameEvent[],
): void {
  const player = playerOf(state, playerId);
  let drawn = 0;
  while (drawn < count) {
    if (player.deck.length === 0 && player.discard.length > 0) {
      const { items, rng } = shuffle(player.discard, state.rng);
      player.deck = items;
      player.discard = [];
      state.rng = rng;
      events.push({ type: "shuffled", player: playerId });
    }
    const card = player.deck.shift();
    if (card === undefined) break;
    player.hand.push(card);
    drawn += 1;
  }
  if (drawn > 0) events.push({ type: "drew", player: playerId, count: drawn });
}

/** Cards on offer: the trade row and the top Explorer. */
export function cardsOnOffer(state: GameState): CardId[] {
  return [
    ...state.tradeRow.filter((card) => card !== null),
    ...state.explorers.slice(0, 1),
  ];
}

/** Takes a card on offer out of its place, and refills its trade row slot. */
export function takeFromOffer(state: GameState, card: CardId): void {
  const slot = state.tradeRow.indexOf(card);
  if (slot >= 0) {
    state.tradeRow[slot] = state.tradeDeck.shift() ?? null;
  } else if (!removeFrom(state.explorers, card)) {
    throw new Error(`Not on offer: ${card}`);
  }
}

/** Moves a card on offer to the player's discard pile, or on top of the deck. Payment is up to the caller. */
export function acquireCard(
  state: GameState,
  playerId: PlayerId,
  card: CardId,
  to: "deck" | "discard",
  terms: Acquired["terms"],
  events: GameEvent[],
): void {
  takeFromOffer(state, card);
  playerOf(state, playerId).discard.push(card);
  events.push({ type: "acquired", player: playerId, card, terms });
  if (to === "deck") moveToDeck(state, playerId, card, events);
}

/** Moves a card from the player's discard pile to the top of the deck. */
export function moveToDeck(
  state: GameState,
  playerId: PlayerId,
  card: CardId,
  events: GameEvent[],
): void {
  const { deck, discard } = playerOf(state, playerId);
  if (!removeFrom(discard, card)) throw new Error(`Not discarded: ${card}`);
  deck.unshift(card);
  events.push({ type: "movedToDeck", player: playerId, card });
}

/** Moves cards from the player's hand to the discard pile. */
export function discardCards(
  state: GameState,
  playerId: PlayerId,
  cards: CardId[],
  events: GameEvent[],
): void {
  const { hand, discard } = playerOf(state, playerId);
  for (const card of cards) {
    if (!removeFrom(hand, card)) throw new Error(`Not in hand: ${card}`);
    discard.push(card);
    events.push({ type: "discarded", player: playerId, card });
  }
}

/** Moves a base from play to its owner's discard pile, as a plain card. */
export function destroyBase(
  state: GameState,
  card: CardId,
  cause: Pick<BaseDestroyed, "by" | "using">,
  events: GameEvent[],
): void {
  const owner = state.players.find((p) => p.inPlay.some((c) => c.id === card));
  if (!owner) throw new Error(`Not in play: ${card}`);
  owner.inPlay = owner.inPlay.filter((c) => c.id !== card);
  owner.discard.push(card);
  events.push({ type: "baseDestroyed", player: owner.id, card, ...cause });
}

/** Scraps a card the caller has taken out of its place. */
export function scrapCard(
  state: GameState,
  playerId: PlayerId,
  card: CardId,
  cause: { from: ScrapOrigin; source: CardId | null },
  events: GameEvent[],
): void {
  putInScrapHeap(state, card);
  events.push({ type: "scrapped", player: playerId, card, ...cause });
}

/**
 * The same without an event. An Explorer returns to the Explorer pile instead
 * of the scrap heap.
 */
export function putInScrapHeap(state: GameState, card: CardId): void {
  const pile =
    defOf(card).id === "explorer" ? state.explorers : state.scrapHeap;
  pile.push(card);
}
