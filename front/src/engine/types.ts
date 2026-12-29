export type PlayerId = string; // "0", "1", ... in seat order
export type CardId = string; // one copy: `${defId}#${n}`, n from 1
export type Faction =
  | "Blob"
  | "Machine Cult"
  | "Star Empire"
  | "Trade Federation"
  | "Unaligned";
export type AbilityKind = "primary" | "ally" | "scrap";
export type Zone = "hand" | "discard" | "tradeRow";

export type Effect =
  | {
      kind: "gainTrade" | "gainCombat" | "gainAuthority" | "draw";
      amount: number;
    }
  | { kind: "opponentDiscards" }
  | {
      kind: "scrapCards";
      from: Zone[];
      max: number;
      optional: boolean;
      drawPerCard: boolean;
    }
  | { kind: "destroyBase" } // always optional
  | { kind: "chooseOne"; options: Effect[][] }
  | { kind: "acquireShipFree" }
  | { kind: "nextShipToTop" }
  | { kind: "copyShip" }
  | { kind: "discardThenDraw"; max: number }
  | { kind: "drawPerBlobPlayed" }
  | { kind: "ifBases"; atLeast: number; effects: Effect[] };

export interface CardDef {
  id: string;
  name: string;
  faction: Faction;
  type: "ship" | "base";
  cost: number;
  defense: number; // ships: 0
  outpost: boolean;
  quantity: number;
  primary: Effect[];
  ally: Effect[];
  scrap: Effect[];
  passive: "none" | "allyForAll" | "combatPerShip";
}

/** "none": the card has no such ability. */
export type AbilityStatus = "none" | "waiting" | "available" | "used";

export interface InPlayCard {
  id: CardId;
  copyOf: string | null; // def id copied by Stealth Needle
  abilities: Record<AbilityKind, AbilityStatus>;
  offered: boolean; // base choice already offered this turn
}

export interface PlayerState {
  id: PlayerId;
  hand: CardId[];
  deck: CardId[]; // index 0 is the top
  discard: CardId[];
  inPlay: InPlayCard[];
  trade: number;
  combat: number;
  pendingDiscards: number;
}

export interface SideState {
  players: PlayerId[];
  authority: number;
}

export interface QueuedEffect {
  player: PlayerId;
  source: CardId;
  ability: AbilityKind;
  effect: Effect;
  first: boolean; // first effect of its ability
}

export interface TurnState {
  number: number;
  active: PlayerId;
  phase: "discard" | "main";
  played: { card: CardId; factions: Faction[] }[];
  nextShipToTop: number;
  playAll: CardId[] | null; // hand cards still to play
}

export type GameMode = "standard" | "freeForAll";

/** Plain JSON: it can be saved, compared and cloned. */
export interface GameState {
  mode: GameMode;
  rng: number;
  players: PlayerState[];
  sides: SideState[];
  tradeRow: (CardId | null)[];
  tradeDeck: CardId[];
  explorers: CardId[];
  scrapHeap: CardId[];
  turn: TurnState;
  queue: QueuedEffect[];
  choice: Choice | null;
  result: { winners: PlayerId[] } | null;
}

export type Choice = {
  player: PlayerId;
  source: CardId | null;
  postponable: boolean;
} & (
  | {
      kind: "pickCards";
      purpose:
        | "scrap"
        | "discard"
        | "forcedDiscard"
        | "destroyBase"
        | "acquireFree"
        | "copyShip";
      eligible: CardId[];
      min: number;
      max: number;
    }
  | { kind: "option"; options: Effect[][] }
  | { kind: "confirmAbility"; ability: AbilityKind }
  | { kind: "pickPlayer"; eligible: PlayerId[] }
  | { kind: "destination"; card: CardId }
);

export type Action =
  | { type: "playCard" | "acquire" | "attackBase"; card: CardId }
  | { type: "playAll" | "confirm" | "postpone" | "endTurn" }
  | { type: "useAbility"; card: CardId; ability: AbilityKind }
  | { type: "attackPlayer"; target: PlayerId; amount: number }
  | { type: "pickCards"; cards: CardId[] }
  | { type: "pickOption"; index: number }
  | { type: "pickPlayer"; player: PlayerId }
  | { type: "pickDestination"; to: "deck" | "discard" };

/** Where a scrapped card was. */
export type ScrapOrigin = "hand" | "discard" | "tradeRow" | "inPlay";

/** What happened, and why. All players read the same events: nothing hidden may be named. */
export type GameEvent =
  | { type: "turnStarted"; player: PlayerId }
  | { type: "shuffled"; player: PlayerId }
  | { type: "drew"; player: PlayerId; count: number } // never says which cards
  | { type: "played" | "discarded"; player: PlayerId; card: CardId }
  | {
      type: "acquired";
      player: PlayerId;
      card: CardId;
      terms: { paid: number } | { freeWith: CardId };
    }
  | {
      type: "scrapped";
      player: PlayerId;
      card: CardId;
      from: ScrapOrigin;
      source: CardId | null; // null: by its own ability
    }
  | {
      type: "baseDestroyed";
      player: PlayerId; // the owner
      card: CardId;
      by: PlayerId;
      using: { combat: number } | { card: CardId };
    }
  | {
      type: "gained";
      player: PlayerId;
      source: CardId;
      resource: "trade" | "combat";
      amount: number;
    }
  | {
      type: "gained";
      player: PlayerId;
      source: CardId;
      resource: "authority";
      amount: number;
      before: number;
      after: number;
    }
  | { type: "movedToDeck"; player: PlayerId; card: CardId } // on top, once acquired
  | { type: "copied"; player: PlayerId; card: CardId; copyOf: string } // a def id
  | {
      type: "attacked";
      player: PlayerId;
      target: PlayerId;
      amount: number;
      before: number; // the target's authority
      after: number; // never below 0
    }
  | { type: "mustDiscard"; player: PlayerId; by: PlayerId; source: CardId }
  | { type: "eliminated"; player: PlayerId }
  | { type: "won"; players: PlayerId[] };

export type ActionResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; reason: string };

export type MainButton = "playAll" | "attack" | "endTurn";

export interface PlayerView {
  id: PlayerId;
  side: number;
  authority: number;
  trade: number;
  combat: number;
  hand: CardId[] | null; // null: not yours
  handCount: number;
  deckCount: number;
  discard: CardId[];
  inPlay: InPlayCard[];
  pendingDiscards: number;
}

/** What one player may see of the game. */
export interface GameView {
  you: PlayerId;
  active: PlayerId;
  turnNumber: number;
  phase: "discard" | "main";
  players: PlayerView[];
  tradeRow: (CardId | null)[];
  tradeDeckCount: number;
  explorer: CardId | null;
  explorerCount: number;
  scrapHeap: CardId[];
  choice: Choice | null; // null unless it is yours
  waitingFor: PlayerId; // who must act
  legal: Action[];
  mainButton: MainButton | null; // null when you cannot act
  result: GameState["result"];
}

/** Everything that depends on the game mode. */
export interface ModeRules {
  /** How many can play. */
  seats: { min: number; max: number };
  /** Copies of the 80 trade cards and of the 10 Explorers. */
  marketCopies(players: number): number;
  setup(
    playerIds: PlayerId[],
    first: PlayerId,
  ): { sides: SideState[]; handSizes: Record<PlayerId, number> };
  /** Hostile, undefeated players; outposts are ignored. */
  attackTargets(state: GameState, attacker: PlayerId): PlayerId[];
  /** Called once for a player who has just reached 0 authority. */
  defeated(state: GameState, player: PlayerId, events: GameEvent[]): void;
  nextPlayer(state: GameState): PlayerId;
  winners(state: GameState): PlayerId[] | null;
}
