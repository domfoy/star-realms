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
