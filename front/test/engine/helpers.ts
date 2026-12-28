import { needsDecision, putInPlay } from "../../src/engine/abilities";
import { applyAction } from "../../src/engine/actions";
import { CARD_DEFS, defOf } from "../../src/engine/cards";
import { newTurn } from "../../src/engine/turn";
import type {
  Action,
  CardId,
  GameState,
  PlayerId,
  PlayerState,
} from "../../src/engine/types";

export interface GamePatch {
  first?: PlayerId;
  hand?: string[];
  deck?: string[];
  discard?: string[];
  bases?: string[];
  enemyHand?: string[];
  enemyBases?: string[];
  tradeRow?: string[];
  trade?: number;
  combat?: number;
}

/**
 * A two-player game in the main phase, described with def ids. `hand`, `deck`,
 * `bases`, `trade`... belong to the active player, `enemy...` to the other one.
 * The trade deck and Explorer pile hold the real copies that were not asked for,
 * in a fixed order. A short `tradeRow` is completed with empty slots. Bases
 * have their primary "used" when it needs no decision, "available" otherwise.
 */
export function game(patch: GamePatch = {}): GameState {
  const copies = new Map<string, number>();
  const take = (defId: string): CardId => {
    const copy = (copies.get(defId) ?? 0) + 1;
    copies.set(defId, copy);
    return `${defId}#${copy}`;
  };
  const cards = (defIds: string[] = []) => defIds.map(take);
  const seat = (id: PlayerId): PlayerState => ({
    id,
    hand: [],
    deck: [],
    discard: [],
    inPlay: [],
    trade: 0,
    combat: 0,
    pendingDiscards: 0,
  });

  const active = patch.first ?? "0";
  const you: PlayerState = {
    ...seat(active),
    hand: cards(patch.hand),
    deck: cards(patch.deck),
    discard: cards(patch.discard),
    trade: patch.trade ?? 0,
    combat: patch.combat ?? 0,
  };
  const enemy: PlayerState = {
    ...seat(active === "0" ? "1" : "0"),
    hand: cards(patch.enemyHand),
  };
  // A primary that needs no decision has already run; its income is not added.
  const putBase = (owner: PlayerState, card: CardId) => {
    const { abilities } = putInPlay(owner, card);
    if (
      abilities.primary === "available" &&
      !needsDecision(defOf(card).primary)
    )
      abilities.primary = "used";
  };
  for (const base of cards(patch.bases)) putBase(you, base);
  for (const base of cards(patch.enemyBases)) putBase(enemy, base);
  const requestedRow = patch.tradeRow && cards(patch.tradeRow);

  // Built last: these are the real copies nobody asked for.
  const unused = CARD_DEFS.flatMap((def) =>
    Array.from(
      { length: Math.max(0, def.quantity - (copies.get(def.id) ?? 0)) },
      () => take(def.id),
    ),
  );
  const tradeDeck = unused.filter((c) => defOf(c).faction !== "Unaligned");
  const tradeRow: GameState["tradeRow"] =
    requestedRow ?? tradeDeck.splice(0, 5);
  while (tradeRow.length < 5) tradeRow.push(null);

  return {
    mode: "standard",
    rng: 1,
    players: active === "0" ? [you, enemy] : [enemy, you],
    sides: [
      { players: ["0"], authority: 50 },
      { players: ["1"], authority: 50 },
    ],
    tradeRow,
    tradeDeck,
    explorers: unused.filter((c) => defOf(c).id === "explorer"),
    scrapHeap: [],
    turn: newTurn(1, active),
    queue: [],
    choice: null,
    result: null,
  };
}

/** Applies actions for whoever must act; throws the reason of a refusal. */
export function act(state: GameState, ...actions: Action[]): GameState {
  return actions.reduce((current, action) => {
    const actor = current.choice?.player ?? current.turn.active;
    const result = applyAction(current, actor, action);
    if (!result.ok) throw new Error(result.reason);
    return result.state;
  }, state);
}

/** First copy in the active player's hand, in play, in the trade row, then anywhere. */
export function find(state: GameState, defId: string): CardId {
  const active = player(state, state.turn.active);
  const others = state.players.filter((p) => p !== active);
  const seats = [active, ...others];
  const card = [
    ...active.hand,
    ...seats.flatMap((p) => p.inPlay.map((c) => c.id)),
    ...state.tradeRow,
    ...seats.flatMap((p) => [...p.hand, ...p.discard, ...p.deck]),
    ...state.explorers,
    ...state.scrapHeap,
    ...state.tradeDeck,
  ].find((c) => c !== null && defOf(c).id === defId);
  if (!card) throw new Error(`No ${defId} in this game`);
  return card;
}

export function player(state: GameState, id: PlayerId): PlayerState {
  const found = state.players.find((p) => p.id === id);
  if (!found) throw new Error(`Unknown player: ${id}`);
  return found;
}

/** Every card copy of the game, zone by zone. */
export function allCards(state: GameState): CardId[] {
  return [
    ...state.players.flatMap((p) => [
      ...p.hand,
      ...p.deck,
      ...p.discard,
      ...p.inPlay.map((c) => c.id),
    ]),
    ...state.tradeRow.filter((c) => c !== null),
    ...state.tradeDeck,
    ...state.explorers,
    ...state.scrapHeap,
  ];
}
