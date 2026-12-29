import { needsDecision, putInPlay } from "../../src/engine/abilities";
import { applyAction } from "../../src/engine/actions";
import { CARD_DEFS, defOf } from "../../src/engine/cards";
import { rulesOf } from "../../src/engine/modes";
import { newTurn } from "../../src/engine/turn";
import type {
  Action,
  CardId,
  GameMode,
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

/** What one seat holds, described with def ids. */
interface SeatPatch {
  id: PlayerId;
  authority: number;
  hand?: string[];
  deck?: string[];
  discard?: string[];
  bases?: string[];
}

type TablePatch = Pick<GamePatch, "tradeRow" | "trade" | "combat">;

/**
 * A game in the main phase. `seats` come in turn order, the active player
 * first. Copies are numbered in the order they are asked for.
 */
function table(
  mode: GameMode,
  seats: SeatPatch[],
  patch: TablePatch,
): GameState {
  const copies = new Map<string, number>();
  const take = (defId: string): CardId => {
    const copy = (copies.get(defId) ?? 0) + 1;
    copies.set(defId, copy);
    return `${defId}#${copy}`;
  };
  const cards = (defIds: string[] = []) => defIds.map(take);

  const [activeSeat] = seats;
  if (!activeSeat) throw new Error("A game needs players");
  const active = activeSeat.id;
  const dealt = seats.map((seat) => {
    const state: PlayerState = {
      id: seat.id,
      hand: cards(seat.hand),
      deck: cards(seat.deck),
      discard: cards(seat.discard),
      inPlay: [],
      trade: seat.id === active ? patch.trade ?? 0 : 0,
      combat: seat.id === active ? patch.combat ?? 0 : 0,
      pendingDiscards: 0,
    };
    return { seat, state };
  });
  // A primary that needs no decision has already run; its income is not added.
  const putBase = (owner: PlayerState, card: CardId) => {
    const { abilities } = putInPlay(owner, card);
    if (
      abilities.primary === "available" &&
      !needsDecision(defOf(card).primary)
    )
      abilities.primary = "used";
  };
  for (const { seat, state } of dealt)
    for (const base of cards(seat.bases)) putBase(state, base);
  const requestedRow = patch.tradeRow && cards(patch.tradeRow);

  // Built last: these are the real copies nobody asked for.
  const boxes = rulesOf(mode).marketCopies(seats.length);
  const unused = CARD_DEFS.flatMap((def) =>
    Array.from(
      {
        length: Math.max(0, def.quantity * boxes - (copies.get(def.id) ?? 0)),
      },
      () => take(def.id),
    ),
  );
  const tradeDeck = unused.filter((c) => defOf(c).faction !== "Unaligned");
  const tradeRow: GameState["tradeRow"] =
    requestedRow ?? tradeDeck.splice(0, 5);
  while (tradeRow.length < 5) tradeRow.push(null);

  const inSeatOrder = [...dealt].sort(
    (a, b) => Number(a.seat.id) - Number(b.seat.id),
  );
  return {
    mode,
    rng: 1,
    players: inSeatOrder.map(({ state }) => state),
    sides: inSeatOrder.map(({ seat }) => ({
      players: [seat.id],
      authority: seat.authority,
    })),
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

/**
 * A two-player game in the main phase, described with def ids. `hand`, `deck`,
 * `bases`, `trade`... belong to the active player, `enemy...` to the other one.
 * The trade deck and Explorer pile hold the real copies that were not asked for,
 * in a fixed order. A short `tradeRow` is completed with empty slots. Bases
 * have their primary "used" when it needs no decision, "available" otherwise.
 */
export function game(patch: GamePatch = {}): GameState {
  const active = patch.first ?? "0";
  const { hand, deck, discard, bases, enemyHand, enemyBases } = patch;
  return table(
    "standard",
    [
      { id: active, authority: 50, hand, deck, discard, bases },
      {
        id: active === "0" ? "1" : "0",
        authority: 50,
        hand: enemyHand,
        bases: enemyBases,
      },
    ],
    patch,
  );
}

/** Like game(), with `count` players in "freeForAll" mode. `authority`, `hands`,
 *  `decks`, `discards` and `basesOf` are by player; authority is 50 unless given. */
export function freeForAll(
  count: number,
  patch: Pick<
    GamePatch,
    "first" | "hand" | "bases" | "tradeRow" | "trade" | "combat"
  > & {
    authority?: Record<PlayerId, number>;
    hands?: Record<PlayerId, string[]>;
    decks?: Record<PlayerId, string[]>;
    discards?: Record<PlayerId, string[]>;
    basesOf?: Record<PlayerId, string[]>;
  } = {},
): GameState {
  const active = patch.first ?? "0";
  const seats = Array.from({ length: count }, (_, i): SeatPatch => {
    const id = String((Number(active) + i) % count);
    const yours = id === active;
    return {
      id,
      authority: patch.authority?.[id] ?? 50,
      hand: patch.hands?.[id] ?? (yours ? patch.hand : []),
      deck: patch.decks?.[id],
      discard: patch.discards?.[id],
      bases: patch.basesOf?.[id] ?? (yours ? patch.bases : []),
    };
  });
  return table("freeForAll", seats, patch);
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
