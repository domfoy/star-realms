import { CARD_DEFS } from "./cards";
import { rulesOf } from "./modes";
import { nextRandom, shuffle } from "./rng";
import { newTurn } from "./turn";
import type {
  CardId,
  GameMode,
  GameState,
  PlayerId,
  PlayerState,
} from "./types";
import { drawCards } from "./zones";

const SCOUTS_PER_PLAYER = 8;
const VIPERS_PER_PLAYER = 2;
const TRADE_ROW_SIZE = 5;

/** IDs of `count` copies of a card, after the first `skip` ones. */
function copies(defId: string, count: number, skip = 0): CardId[] {
  return Array.from({ length: count }, (_, i) => `${defId}#${skip + i + 1}`);
}

export function createGame(
  options: { mode: GameMode; playerIds: PlayerId[] },
  seed: number,
): GameState {
  const { mode, playerIds } = options;
  const pick = nextRandom(seed);
  let rng = pick.rng;
  const shuffled = (cards: CardId[]): CardId[] => {
    const result = shuffle(cards, rng);
    rng = result.rng;
    return result.items;
  };

  const first = playerIds[Math.floor(pick.value * playerIds.length)];
  if (first === undefined) throw new Error("A game needs players");
  const rules = rulesOf(mode);
  const { sides, handSizes } = rules.setup(playerIds, first);
  const marketCopies = rules.marketCopies(playerIds.length);

  const players = playerIds.map(
    (id, seat): PlayerState => ({
      id,
      hand: [],
      deck: shuffled([
        ...copies("scout", SCOUTS_PER_PLAYER, seat * SCOUTS_PER_PLAYER),
        ...copies("viper", VIPERS_PER_PLAYER, seat * VIPERS_PER_PLAYER),
      ]),
      discard: [],
      inPlay: [],
      trade: 0,
      combat: 0,
      pendingDiscards: 0,
    }),
  );
  const tradeDeck = shuffled(
    CARD_DEFS.filter((def) => def.faction !== "Unaligned").flatMap((def) =>
      copies(def.id, def.quantity * marketCopies),
    ),
  );
  const explorers = CARD_DEFS.filter((def) => def.id === "explorer").flatMap(
    (def) => copies(def.id, def.quantity * marketCopies),
  );

  const state: GameState = {
    mode,
    rng,
    players,
    sides,
    tradeRow: tradeDeck.splice(0, TRADE_ROW_SIZE),
    tradeDeck,
    explorers,
    scrapHeap: [],
    turn: newTurn(1, first),
    queue: [],
    choice: null,
    result: null,
  };
  // Opening hands are part of the setup, not events of the game.
  for (const id of playerIds) drawCards(state, id, handSizes[id] ?? 0, []);
  return state;
}
