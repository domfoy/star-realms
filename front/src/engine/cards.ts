import type { CardDef, CardId, Effect, Faction, Zone } from "./types";

const trade = (amount: number): Effect => ({ kind: "gainTrade", amount });
const combat = (amount: number): Effect => ({ kind: "gainCombat", amount });
const authority = (amount: number): Effect => ({
  kind: "gainAuthority",
  amount,
});
const draw = (amount: number): Effect => ({ kind: "draw", amount });
const opponentDiscards: Effect = { kind: "opponentDiscards" };
const destroyBase: Effect = { kind: "destroyBase" };
const acquireShipFree: Effect = { kind: "acquireShipFree" };
const nextShipToTop: Effect = { kind: "nextShipToTop" };
const copyShip: Effect = { kind: "copyShip" };
const drawPerBlobPlayed: Effect = { kind: "drawPerBlobPlayed" };
const chooseOne = (...options: Effect[][]): Effect => ({
  kind: "chooseOne",
  options,
});

const scrapCards = (
  from: Zone[],
  max: number,
  optional: boolean,
  drawPerCard = false,
): Effect => ({ kind: "scrapCards", from, max, optional, drawPerCard });
/** "You may scrap a card in your hand or discard pile." */
const mayScrapOwnCard = scrapCards(["hand", "discard"], 1, true);
/** "You may scrap a card in the trade row." */
const mayScrapTradeRow = scrapCards(["tradeRow"], 1, true);

interface CardSpec {
  cost?: number;
  quantity?: number;
  primary?: Effect[];
  ally?: Effect[];
  scrap?: Effect[];
  passive?: CardDef["passive"];
}

function ship(
  id: string,
  name: string,
  faction: Faction,
  spec: CardSpec,
): CardDef {
  return {
    id,
    name,
    faction,
    type: "ship",
    cost: 0,
    defense: 0,
    outpost: false,
    quantity: 1,
    primary: [],
    ally: [],
    scrap: [],
    passive: "none",
    ...spec,
  };
}

function base(
  id: string,
  name: string,
  faction: Faction,
  spec: CardSpec & { defense: number; outpost?: boolean },
): CardDef {
  return { ...ship(id, name, faction, spec), type: "base", ...spec };
}

export const CARD_DEFS: readonly CardDef[] = [
  ship("explorer", "Explorer", "Unaligned", {
    cost: 2,
    quantity: 10,
    primary: [trade(2)],
    scrap: [combat(2)],
  }),
  ship("scout", "Scout", "Unaligned", { quantity: 16, primary: [trade(1)] }),
  ship("viper", "Viper", "Unaligned", { quantity: 4, primary: [combat(1)] }),

  // Blob
  ship("battleBlob", "Battle Blob", "Blob", {
    cost: 6,
    primary: [combat(8)],
    ally: [draw(1)],
    scrap: [combat(4)],
  }),
  ship("battlePod", "Battle Pod", "Blob", {
    cost: 2,
    quantity: 2,
    primary: [combat(4), mayScrapTradeRow],
    ally: [combat(2)],
  }),
  ship("blobCarrier", "Blob Carrier", "Blob", {
    cost: 6,
    primary: [combat(7)],
    ally: [acquireShipFree],
  }),
  ship("blobDestroyer", "Blob Destroyer", "Blob", {
    cost: 4,
    quantity: 2,
    primary: [combat(6)],
    ally: [destroyBase, mayScrapTradeRow],
  }),
  ship("blobFighter", "Blob Fighter", "Blob", {
    cost: 1,
    quantity: 3,
    primary: [combat(3)],
    ally: [draw(1)],
  }),
  base("blobWheel", "Blob Wheel", "Blob", {
    cost: 3,
    quantity: 3,
    defense: 5,
    primary: [combat(1)],
    scrap: [trade(3)],
  }),
  base("blobWorld", "Blob World", "Blob", {
    cost: 8,
    defense: 7,
    primary: [chooseOne([combat(5)], [drawPerBlobPlayed])],
  }),
  ship("mothership", "Mothership", "Blob", {
    cost: 7,
    primary: [combat(6), draw(1)],
    ally: [draw(1)],
  }),
  ship("ram", "Ram", "Blob", {
    cost: 3,
    quantity: 2,
    primary: [combat(5)],
    ally: [combat(2)],
    scrap: [trade(3)],
  }),
  base("theHive", "The Hive", "Blob", {
    cost: 5,
    defense: 5,
    primary: [combat(3)],
    ally: [draw(1)],
  }),
  ship("tradePod", "Trade Pod", "Blob", {
    cost: 2,
    quantity: 3,
    primary: [trade(3)],
    ally: [combat(2)],
  }),

  // Machine Cult
  ship("battleMech", "Battle Mech", "Machine Cult", {
    cost: 5,
    primary: [combat(4), mayScrapOwnCard],
    ally: [draw(1)],
  }),
  base("battleStation", "Battle Station", "Machine Cult", {
    cost: 3,
    quantity: 2,
    defense: 5,
    outpost: true,
    scrap: [combat(5)],
  }),
  base("brainWorld", "Brain World", "Machine Cult", {
    cost: 8,
    defense: 6,
    outpost: true,
    primary: [scrapCards(["hand", "discard"], 2, true, true)],
  }),
  base("junkyard", "Junkyard", "Machine Cult", {
    cost: 6,
    defense: 5,
    outpost: true,
    primary: [scrapCards(["hand", "discard"], 1, false)],
  }),
  base("machineBase", "Machine Base", "Machine Cult", {
    cost: 7,
    defense: 6,
    outpost: true,
    primary: [draw(1), scrapCards(["hand"], 1, false)],
  }),
  base("mechWorld", "Mech World", "Machine Cult", {
    cost: 5,
    defense: 6,
    outpost: true,
    passive: "allyForAll",
  }),
  ship("missileBot", "Missile Bot", "Machine Cult", {
    cost: 2,
    quantity: 3,
    primary: [combat(2), mayScrapOwnCard],
    ally: [combat(2)],
  }),
  ship("missileMech", "Missile Mech", "Machine Cult", {
    cost: 6,
    primary: [combat(6), destroyBase],
    ally: [draw(1)],
  }),
  ship("patrolMech", "Patrol Mech", "Machine Cult", {
    cost: 4,
    quantity: 2,
    primary: [chooseOne([trade(3)], [combat(5)])],
    ally: [mayScrapOwnCard],
  }),
  ship("stealthNeedle", "Stealth Needle", "Machine Cult", {
    cost: 4,
    primary: [copyShip],
  }),
  ship("supplyBot", "Supply Bot", "Machine Cult", {
    cost: 3,
    quantity: 3,
    primary: [trade(2), mayScrapOwnCard],
    ally: [combat(2)],
  }),
  ship("tradeBot", "Trade Bot", "Machine Cult", {
    cost: 1,
    quantity: 3,
    primary: [trade(1), mayScrapOwnCard],
    ally: [combat(2)],
  }),

  // Star Empire
  ship("battlecruiser", "Battlecruiser", "Star Empire", {
    cost: 6,
    primary: [combat(5), draw(1)],
    ally: [opponentDiscards],
    scrap: [draw(1), destroyBase],
  }),
  ship("corvette", "Corvette", "Star Empire", {
    cost: 2,
    quantity: 2,
    primary: [combat(1), draw(1)],
    ally: [combat(2)],
  }),
  ship("dreadnaught", "Dreadnaught", "Star Empire", {
    cost: 7,
    primary: [combat(7), draw(1)],
    scrap: [combat(5)],
  }),
  base("fleetHq", "Fleet HQ", "Star Empire", {
    cost: 8,
    defense: 8,
    passive: "combatPerShip",
  }),
  ship("imperialFighter", "Imperial Fighter", "Star Empire", {
    cost: 1,
    quantity: 3,
    primary: [combat(2), opponentDiscards],
    ally: [combat(2)],
  }),
  ship("imperialFrigate", "Imperial Frigate", "Star Empire", {
    cost: 3,
    quantity: 3,
    primary: [combat(4), opponentDiscards],
    ally: [combat(2)],
    scrap: [draw(1)],
  }),
  base("recyclingStation", "Recycling Station", "Star Empire", {
    cost: 4,
    quantity: 2,
    defense: 4,
    outpost: true,
    primary: [chooseOne([trade(1)], [{ kind: "discardThenDraw", max: 2 }])],
  }),
  base("royalRedoubt", "Royal Redoubt", "Star Empire", {
    cost: 6,
    defense: 6,
    outpost: true,
    primary: [combat(3)],
    ally: [opponentDiscards],
  }),
  base("spaceStation", "Space Station", "Star Empire", {
    cost: 4,
    quantity: 2,
    defense: 4,
    outpost: true,
    primary: [combat(2)],
    ally: [combat(2)],
    scrap: [trade(4)],
  }),
  ship("surveyShip", "Survey Ship", "Star Empire", {
    cost: 3,
    quantity: 3,
    primary: [trade(1), draw(1)],
    scrap: [opponentDiscards],
  }),
  base("warWorld", "War World", "Star Empire", {
    cost: 5,
    defense: 4,
    outpost: true,
    primary: [combat(3)],
    ally: [combat(4)],
  }),

  // Trade Federation
  base("barterWorld", "Barter World", "Trade Federation", {
    cost: 4,
    quantity: 2,
    defense: 4,
    primary: [chooseOne([authority(2)], [trade(2)])],
    scrap: [combat(5)],
  }),
  base("centralOffice", "Central Office", "Trade Federation", {
    cost: 7,
    defense: 6,
    primary: [trade(2), nextShipToTop],
    ally: [draw(1)],
  }),
  ship("commandShip", "Command Ship", "Trade Federation", {
    cost: 8,
    primary: [authority(4), combat(5), draw(2)],
    ally: [destroyBase],
  }),
  ship("cutter", "Cutter", "Trade Federation", {
    cost: 2,
    quantity: 3,
    primary: [authority(4), trade(2)],
    ally: [combat(4)],
  }),
  base("defenseCenter", "Defense Center", "Trade Federation", {
    cost: 5,
    defense: 5,
    outpost: true,
    primary: [chooseOne([authority(3)], [combat(2)])],
    ally: [combat(2)],
  }),
  ship("embassyYacht", "Embassy Yacht", "Trade Federation", {
    cost: 3,
    quantity: 2,
    primary: [
      authority(3),
      trade(2),
      { kind: "ifBases", atLeast: 2, effects: [draw(2)] },
    ],
  }),
  ship("federationShuttle", "Federation Shuttle", "Trade Federation", {
    cost: 1,
    quantity: 3,
    primary: [trade(2)],
    ally: [authority(4)],
  }),
  ship("flagship", "Flagship", "Trade Federation", {
    cost: 6,
    primary: [combat(5), draw(1)],
    ally: [authority(5)],
  }),
  ship("freighter", "Freighter", "Trade Federation", {
    cost: 4,
    quantity: 2,
    primary: [trade(4)],
    ally: [nextShipToTop],
  }),
  base("portOfCall", "Port of Call", "Trade Federation", {
    cost: 6,
    defense: 6,
    outpost: true,
    primary: [trade(3)],
    scrap: [draw(1), destroyBase],
  }),
  ship("tradeEscort", "Trade Escort", "Trade Federation", {
    cost: 5,
    primary: [authority(4), combat(4)],
    ally: [draw(1)],
  }),
  base("tradingPost", "Trading Post", "Trade Federation", {
    cost: 3,
    quantity: 2,
    defense: 4,
    outpost: true,
    primary: [chooseOne([authority(1)], [trade(1)])],
    scrap: [combat(3)],
  }),
];

const defsById = new Map(CARD_DEFS.map((def) => [def.id, def]));

export function cardDef(defId: string): CardDef {
  const def = defsById.get(defId);
  if (!def) throw new Error(`Unknown card: ${defId}`);
  return def;
}

export function defOf(card: CardId): CardDef {
  const separator = card.lastIndexOf("#");
  if (separator < 0) throw new Error(`Unknown card: ${card}`);
  return cardDef(card.slice(0, separator));
}

export function isShip(card: CardId): boolean {
  return defOf(card).type === "ship";
}
