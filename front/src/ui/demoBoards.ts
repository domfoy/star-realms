// Demo data, for demo.tsx and the tests only: it never ships. That is why this
// file, alone in src/ui, may work on a GameState instead of a player's view.

import { chooseAction } from "../ai/chooseAction";
import {
  defOf,
  needsDecision,
  type Action,
  type CardId,
  type GameView,
  type InPlayCard,
  type MainButton,
  type PlayerId,
  type PlayerView,
} from "../engine";
import {
  act,
  createMatch,
  viewMatch,
  type MatchState,
  type MatchView,
  type Seat,
} from "../match/match";

const SEATS: Seat[] = [
  { name: "Player", kind: "human" },
  { name: "Computer", kind: "computer" },
];

/** Copies of a card, numbered from `from`: "scout#1", "scout#2"... */
function copies(defId: string, count: number, from = 1): CardId[] {
  return Array.from({ length: count }, (_, n) => `${defId}#${from + n}`);
}

/** A card whose abilities are all used, except those named. */
function inPlay(
  id: CardId,
  patch: Partial<InPlayCard["abilities"]> = {},
): InPlayCard {
  const def = defOf(id);
  return {
    id,
    copyOf: null,
    abilities: {
      primary: def.primary.length === 0 ? "none" : "used",
      ally: def.ally.length === 0 ? "none" : "waiting",
      scrap: def.scrap.length === 0 ? "none" : "available",
      ...patch,
    },
    offered: needsDecision(def.primary),
  };
}

function player(id: PlayerId, patch: Partial<PlayerView>): PlayerView {
  return {
    id,
    side: Number(id),
    authority: 50,
    trade: 0,
    combat: 0,
    hand: null,
    handCount: patch.hand?.length ?? 5,
    deckCount: 5,
    discard: [],
    inPlay: [],
    pendingDiscards: 0,
    ...patch,
  };
}

type Market = Pick<GameView, "tradeRow" | "legal"> & { mainButton: MainButton };

/** The view of the player "0", whose turn it is. */
function board(
  you: Partial<PlayerView>,
  opponent: Partial<PlayerView>,
  game: Market,
): MatchView {
  return tableOf(SEATS, [you, opponent], game);
}

/** The same with a player per seat, "0" first. */
function tableOf(
  seats: Seat[],
  players: Partial<PlayerView>[],
  game: Market,
): MatchView {
  const mode = seats.length > 2 ? "freeForAll" : "standard";
  return {
    setup: { id: "demo", mode, seats, undo: "turn" },
    game: {
      you: "0",
      active: "0",
      turnNumber: 9,
      phase: "main",
      players: players.map((patch, seat) => player(String(seat), patch)),
      tradeDeckCount: 62,
      explorer: "explorer#10",
      explorerCount: 8,
      scrapHeap: [],
      choice: null,
      waitingFor: "0",
      result: null,
      ...game,
    },
    log: [],
    canUndo: true,
    canRedo: false,
  };
}

const playCards = (cards: CardId[]): Action[] =>
  cards.map((card) => ({ type: "playCard", card }));
const acquire = (...cards: CardId[]): Action[] =>
  cards.map((card) => ({ type: "acquire", card }));
/** The scrap ability of each of these cards that has one. */
const scraps = (cards: InPlayCard[]): Action[] =>
  cards
    .filter((card) => card.abilities.scrap === "available")
    .map(({ id }) => ({ type: "useAbility", card: id, ability: "scrap" }));

function start(): MatchView {
  const hand = ["viper#1", ...copies("scout", 3), "viper#2"];
  return board(
    { authority: 48, hand, deckCount: 2, discard: copies("scout", 3, 4) },
    { deckCount: 4, discard: ["viper#3"] },
    {
      tradeRow: [
        "spaceStation#1",
        "stealthNeedle#1",
        "freighter#1",
        "brainWorld#1",
        "battlecruiser#1",
      ],
      legal: [...playCards(hand), { type: "playAll" }, { type: "endTurn" }],
      mainButton: "playAll",
    },
  );
}

function middle(): MatchView {
  const hand = ["scout#1", "embassyYacht#1", "tradingPost#2"];
  const cards = [
    inPlay("recyclingStation#1", { primary: "available" }),
    inPlay("blobWheel#1"),
    inPlay("patrolMech#1", { ally: "available" }),
    inPlay("tradeBot#1", { ally: "used" }),
    inPlay("ram#1"),
    { ...inPlay("stealthNeedle#1"), copyOf: "cutter" },
  ];
  return board(
    {
      authority: 33,
      trade: 4,
      combat: 7,
      hand,
      inPlay: cards,
      discard: ["battleMech#1"],
    },
    {
      authority: 45,
      inPlay: [inPlay("warWorld#1"), inPlay("theHive#1")],
      discard: ["portOfCall#1"],
    },
    {
      tradeRow: [
        "cutter#2",
        "blobDestroyer#1",
        null,
        "machineBase#1",
        "federationShuttle#1",
      ],
      legal: [
        ...playCards(hand),
        { type: "playAll" },
        { type: "useAbility", card: "recyclingStation#1", ability: "primary" },
        { type: "useAbility", card: "patrolMech#1", ability: "ally" },
        ...scraps(cards),
        ...acquire(
          "explorer#10",
          "cutter#2",
          "blobDestroyer#1",
          "federationShuttle#1",
        ),
        { type: "attackBase", card: "warWorld#1" },
        { type: "endTurn" },
      ],
      mainButton: "playAll",
    },
  );
}

function endTurn(): MatchView {
  const cards = [
    inPlay("tradingPost#1", { primary: "available" }),
    inPlay("imperialFrigate#1"),
    inPlay("battleMech#1"),
    inPlay("commandShip#1"),
    inPlay("freighter#1"),
    inPlay("explorer#1"),
    inPlay("scout#1"),
  ];
  return board(
    {
      authority: 25,
      hand: [],
      inPlay: cards,
      deckCount: 6,
      discard: ["embassyYacht#1"],
    },
    { authority: 24, deckCount: 8, discard: ["scout#9"], pendingDiscards: 1 },
    {
      tradeRow: [
        "tradeBot#1",
        "blobFighter#1",
        "blobWorld#1",
        "missileMech#1",
        "mechWorld#1",
      ],
      legal: [
        { type: "useAbility", card: "tradingPost#1", ability: "primary" },
        ...scraps(cards),
        { type: "endTurn" },
      ],
      mainButton: "endTurn",
    },
  );
}

function crowded(): MatchView {
  const hand = [
    ...copies("scout", 3),
    "federationShuttle#1",
    "junkyard#1",
    "embassyYacht#1",
    "royalRedoubt#1",
    "commandShip#1",
    "supplyBot#1",
    "viper#1",
  ];
  const cards = [
    ...["blobWheel#1", "barterWorld#1", "fleetHq#1"],
    ...["centralOffice#1", "defenseCenter#1", "mechWorld#1"],
    ...["battlecruiser#1", "corvette#1", "corvette#2", "dreadnaught#1"],
    ...["imperialFrigate#1", "surveyShip#1", "mothership#1", "ram#1"],
    ...["blobFighter#1", "cutter#1", "explorer#1", "tradeEscort#1"],
  ].map((id) => inPlay(id));
  return board(
    {
      authority: 104,
      trade: 12,
      combat: 38,
      hand,
      inPlay: cards,
      deckCount: 14,
      discard: ["tradePod#1"],
    },
    {
      authority: 61,
      handCount: 10,
      deckCount: 21,
      inPlay: [
        ...["blobWheel#2", "theHive#1", "blobWheel#3"],
        ...["barterWorld#2", "portOfCall#1", "recyclingStation#1"],
      ].map((id) => inPlay(id)),
      discard: ["battleStation#1"],
    },
    {
      tradeRow: [
        "blobCarrier#1",
        "battleStation#2",
        "battlePod#1",
        "warWorld#1",
        "patrolMech#1",
      ],
      legal: [
        ...playCards(hand),
        { type: "playAll" },
        ...scraps(cards),
        ...acquire("explorer#10", "blobCarrier#1", "battleStation#2"),
        ...acquire("battlePod#1", "warWorld#1", "patrolMech#1"),
        { type: "attackBase", card: "portOfCall#1" },
        { type: "attackBase", card: "recyclingStation#1" },
        { type: "endTurn" },
      ],
      mainButton: "playAll",
    },
  );
}

const attacks = (amounts: Record<PlayerId, number>): Action[] =>
  Object.entries(amounts).map(([target, amount]) => ({
    type: "attackPlayer",
    target,
    amount,
  }));

/** The opponent on display is protected, the other one is not. */
function three(): MatchView {
  const cards = [
    inPlay("tradingPost#1", { primary: "used" }),
    inPlay("battleMech#1"),
    inPlay("corvette#1"),
    inPlay("scout#1"),
  ];
  return tableOf(
    [
      { name: "Ana", kind: "human" },
      { name: "Bruno", kind: "human" },
      { name: "Computer 1", kind: "computer" },
    ],
    [
      {
        authority: 41,
        trade: 3,
        combat: 5,
        hand: [],
        inPlay: cards,
        discard: ["viper#1"],
      },
      {
        authority: 38,
        inPlay: [inPlay("battleStation#1"), inPlay("theHive#1")],
        discard: ["scout#9"],
      },
      {
        authority: 27,
        inPlay: [inPlay("blobWheel#1")],
        discard: ["ram#1"],
        pendingDiscards: 1,
      },
    ],
    {
      tradeRow: [
        "cutter#1",
        "blobFighter#1",
        "warWorld#1",
        "tradeBot#1",
        "supplyBot#1",
      ],
      legal: [
        ...scraps(cards),
        ...acquire("explorer#10", "cutter#1", "blobFighter#1", "tradeBot#1"),
        ...acquire("supplyBot#1"),
        { type: "attackBase", card: "battleStation#1" },
        { type: "attackBase", card: "blobWheel#1" },
        ...attacks({ "2": 5 }),
        { type: "endTurn" },
      ],
      mainButton: "attack",
    },
  );
}

/** Every opponent can be attacked. */
function six(): MatchView {
  const cards = [
    inPlay("blobWheel#1"),
    inPlay("battlecruiser#1"),
    inPlay("corvette#1"),
    inPlay("viper#1"),
    inPlay("scout#1"),
  ];
  return tableOf(
    [
      { name: "Ana", kind: "human" },
      { name: "Bruno", kind: "human" },
      { name: "Chloé", kind: "human" },
      { name: "Computer 1", kind: "computer" },
      { name: "Computer 2", kind: "computer" },
      { name: "Computer 3", kind: "computer" },
    ],
    [
      { authority: 33, trade: 2, combat: 9, hand: [], inPlay: cards },
      { authority: 44, inPlay: [inPlay("theHive#1")], discard: ["scout#9"] },
      { authority: 50 },
      { authority: 21, pendingDiscards: 2 },
      { authority: 6, inPlay: [inPlay("barterWorld#1")] },
      { authority: 37 },
    ],
    {
      tradeRow: [
        "cutter#1",
        "battlePod#1",
        "warWorld#1",
        "freighter#1",
        "blobFighter#1",
      ],
      legal: [
        ...scraps(cards),
        ...acquire("explorer#10", "cutter#1", "battlePod#1", "blobFighter#1"),
        { type: "attackBase", card: "theHive#1" },
        { type: "attackBase", card: "barterWorld#1" },
        ...attacks({ "1": 9, "2": 9, "3": 9, "4": 6, "5": 9 }),
        { type: "endTurn" },
      ],
      mainButton: "attack",
    },
  );
}

/**
 * The most there can be on the table, with the longest names. In a game this
 * hand would be played before the button attacks: here both must fit.
 */
function sixCrowded(): MatchView {
  const { game } = crowded();
  const [you, opponent] = game.players;
  const theirs = [
    ...["blobWheel#2", "theHive#1", "blobWheel#3"],
    ...["barterWorld#2", "blobWorld#1", "centralOffice#2"],
  ].map((id) => inPlay(id));
  return tableOf(
    [
      { name: "Maximiliana Theodora", kind: "human" },
      { name: "Bartholomew-Jonathan", kind: "human" },
      { name: "WWWWWWWWWWWWWWWWWWWW", kind: "human" },
      { name: "Computer 1", kind: "computer" },
      { name: "Christopher-Augustin", kind: "human" },
      { name: "Computer 2", kind: "computer" },
    ],
    [
      { ...you, combat: 12 },
      { ...opponent, inPlay: theirs },
      {
        authority: 48,
        inPlay: ["battleStation#3", "warWorld#2", "theHive#2"].map((id) =>
          inPlay(id),
        ),
        pendingDiscards: 2,
      },
      { authority: 0, handCount: 0, deckCount: 0 },
      { authority: 104, inPlay: [inPlay("blobWheel#4")] },
      { authority: 9, pendingDiscards: 1 },
    ],
    {
      tradeRow: game.tradeRow,
      legal: [
        ...game.legal.filter(
          ({ type }) => type !== "playAll" && type !== "attackBase",
        ),
        ...[...theirs.map(({ id }) => id), "battleStation#3"].map(
          (card): Action => ({ type: "attackBase", card }),
        ),
        { type: "attackBase", card: "blobWheel#4" },
        ...attacks({ "1": 12, "4": 12, "5": 9 }),
      ],
      mainButton: "attack",
    },
  );
}

/** What a player has, by def id. The rest of their first deck is shuffled. */
interface Side {
  hand: string[];
  deck?: string[]; // from the top
  discard?: string[];
  bases?: string[];
}

/** A real match, with these cards dealt instead of random ones. */
function deal(
  first: PlayerId,
  sides: [Side, Side],
  tradeRow: string[],
): MatchState {
  const match = createMatch({
    id: "demo",
    mode: "standard",
    seed: 1,
    seats: SEATS,
    undo: "turn",
  });
  const state = structuredClone(match.state);
  const market = [
    ...state.tradeRow.filter((card) => card !== null),
    ...state.tradeDeck,
  ];
  sides.forEach((side, seat) => {
    const owner = state.players[seat];
    if (!owner) return;
    const own = [...owner.hand, ...owner.deck];
    const take = (defIds: string[] = []): CardId[] =>
      defIds.map((id) => takeFrom([own, market], id));
    owner.hand = take(side.hand);
    owner.discard = take(side.discard);
    owner.inPlay = take(side.bases).map((id) =>
      inPlay(
        id,
        needsDecision(defOf(id).primary) ? { primary: "available" } : {},
      ),
    );
    owner.deck = [...take(side.deck), ...own];
  });
  state.tradeRow = tradeRow.map((id) => takeFrom([market], id));
  state.tradeDeck = market;
  state.turn.active = first;
  return { ...match, state };
}

function takeFrom(piles: CardId[][], defId: string): CardId {
  for (const pile of piles) {
    const index = pile.findIndex((card) => defOf(card).id === defId);
    const [card] = index < 0 ? [] : pile.splice(index, 1);
    if (card !== undefined) return card;
  }
  throw new Error(`No ${defId} left for this demo`);
}

/** Plays an action for whoever must act. `card` finds a legal card by def id. */
type Move = (card: (defId: string) => CardId) => Action;

function played(start: MatchState, ...moves: Move[]): MatchView {
  const end = moves.reduce((match, move) => {
    const { choice, turn } = match.state;
    const player = choice?.player ?? turn.active;
    const { legal } = viewMatch(match, player).game;
    const cards = legal.flatMap((action) => {
      if ("card" in action) return [action.card];
      return action.type === "pickCards" ? action.cards : [];
    });
    const result = act(
      match,
      player,
      move((defId) => takeFrom([cards], defId)),
    );
    if (!result.ok) throw new Error(result.reason);
    return result.match;
  }, start);
  return viewMatch(end, "0");
}

const playCard =
  (defId: string): Move =>
  (card) => ({ type: "playCard", card: card(defId) });
const pick =
  (...defIds: string[]): Move =>
  (card) => ({ type: "pickCards", cards: defIds.map(card) });
const buy =
  (defId: string): Move =>
  (card) => ({ type: "acquire", card: card(defId) });
const playAll: Move = () => ({ type: "playAll" });
const endOfTurn: Move = () => ({ type: "endTurn" });

function scrapChoice(): MatchView {
  const start = deal(
    "0",
    [
      {
        hand: ["tradeBot", "scout", "viper", "freighter", "battleStation"],
        discard: [
          ...["scout", "scout", "viper", "patrolMech"],
          ...["recyclingStation", "surveyShip"],
        ],
      },
      { hand: ["scout", "scout", "viper", "scout", "scout"] },
    ],
    ["warWorld", "corvette", "commandShip", "theHive", "missileBot"],
  );
  return played(start, playCard("tradeBot"));
}

function destroyChoice(): MatchView {
  const start = deal(
    "0",
    [
      {
        hand: ["cutter", "commandShip", "scout"],
        bases: ["battleStation"],
        discard: ["battleMech"],
      },
      {
        hand: ["scout", "scout", "viper", "scout", "scout"],
        bases: ["theHive", "warWorld", "royalRedoubt"],
        discard: ["scout"],
      },
    ],
    ["cutter", "blobFighter", "imperialFighter", "corvette", "tradeBot"],
  );
  return played(start, playCard("cutter"), playCard("commandShip"));
}

function optionChoice(): MatchView {
  const start = deal(
    "0",
    [
      { hand: ["scout", "scout", "viper"], bases: ["tradingPost"] },
      { hand: ["scout", "scout", "viper", "scout", "scout"] },
    ],
    ["spaceStation", "tradeBot", "ram", "battlecruiser", "patrolMech"],
  );
  return played(start, (card) => ({
    type: "useAbility",
    card: card("tradingPost"),
    ability: "primary",
  }));
}

function forcedDiscard(): MatchView {
  const start = deal(
    "1",
    [
      { hand: ["embassyYacht", "scout", "scout", "battleStation", "scout"] },
      { hand: ["imperialFighter", "imperialFrigate", "scout"] },
    ],
    ["tradeBot", "stealthNeedle", "dreadnaught", "surveyShip", "cutter"],
  );
  return played(
    start,
    playCard("imperialFighter"),
    playCard("imperialFrigate"),
    endOfTurn,
  );
}

function menu(): MatchView {
  const start = deal(
    "0",
    [
      {
        hand: ["tradeBot", "cutter", "viper", "scout"],
        deck: ["imperialFrigate", "missileBot", "scout", "viper", "scout"],
      },
      { hand: ["battlePod", "ram", "scout", "scout", "viper"] },
    ],
    ["blobWheel", "corvette", "freighter", "mechWorld", "blobFighter"],
  );
  return played(
    start,
    playAll,
    pick("viper"),
    buy("freighter"),
    endOfTurn,
    playAll,
    pick("mechWorld"),
    buy("corvette"),
    () => ({ type: "attackPlayer", target: "0", amount: 10 }),
    endOfTurn,
    playCard("missileBot"),
    pick("viper"),
    playCard("imperialFrigate"),
  );
}

/**
 * A real match where the computer plays for everyone, stopped once "0" has
 * played their hand, from turn `fromTurn` on.
 */
function simulated(seats: Seat[], seed: number, fromTurn: number): MatchView {
  const mode = seats.length > 2 ? "freeForAll" : "standard";
  let match = createMatch({ id: "demo", mode, seed, seats, undo: "turn" });
  while (!match.state.result) {
    const { choice, turn } = match.state;
    const player = choice?.player ?? turn.active;
    const action = chooseAction(viewMatch(match, player).game);
    const handPlayed =
      action.type === "attackPlayer" || action.type === "endTurn";
    if (turn.active === "0" && turn.number >= fromTurn && !choice && handPlayed)
      return viewMatch(match, "0");
    const result = act(match, player, action);
    if (!result.ok) throw new Error(result.reason);
    match = result.match;
  }
  throw new Error(`The match of seed ${seed} ends before turn ${fromTurn}`);
}

const SIX_SEATS: Seat[] = [
  { name: "Player", kind: "human" },
  ...Array.from(
    { length: 5 },
    (_, i): Seat => ({ name: `Computer ${i + 1}`, kind: "computer" }),
  ),
];

/** Boards to look at during development, by name. */
export const demoBoards: ReadonlyMap<string, MatchView> = new Map([
  ["start", start()],
  ["middle", middle()],
  ["endTurn", endTurn()],
  ["crowded", crowded()],
  ["scrapChoice", scrapChoice()],
  ["destroyChoice", destroyChoice()],
  ["optionChoice", optionChoice()],
  ["forcedDiscard", forcedDiscard()],
  ["menu", menu()],
  ["three", three()],
  ["six", six()],
  ["sixCrowded", sixCrowded()],
  ["history", simulated(SEATS, 4, 13)],
  ["sixHistory", simulated(SIX_SEATS, 11, 31)],
]);
