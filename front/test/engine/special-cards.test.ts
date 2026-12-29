import { expect, test } from "vitest";
import { applyAction } from "../../src/engine/actions";
import type { Action, GameState } from "../../src/engine/types";
import { act, allCards, find, game, player } from "./helpers";

/** Plays a card of each kind, in order; only the last may ask something. */
function play(state: GameState, ...defIds: string[]): GameState {
  return defIds.reduce(
    (s, id) => act(s, { type: "playCard", card: find(s, id) }),
    state,
  );
}

function buy(state: GameState, defId: string): GameState {
  return act(state, { type: "acquire", card: find(state, defId) });
}

/** Uses a base's primary ability, and picks one of its options. */
function useOption(state: GameState, defId: string, index: number): GameState {
  return act(
    state,
    { type: "useAbility", card: find(state, defId), ability: "primary" },
    { type: "pickOption", index },
  );
}

const endTurn: Action = { type: "endTurn" };
const tradeRow = ["cutter", "warWorld", "ram", "corvette", "flagship"];

test("a forced discard waits for the victim's turn", () => {
  const s0 = game({
    hand: ["imperialFighter"],
    enemyHand: ["scout", "viper", "scout"],
  });
  const s1 = play(s0, "imperialFighter");
  expect(player(s1, "1")).toMatchObject({ pendingDiscards: 1 });
  expect(player(s1, "1").hand).toHaveLength(3);
  const s2 = act(s1, endTurn);
  expect(s2.turn.phase).toBe("discard");
  expect(s2.choice).toEqual({
    kind: "pickCards",
    player: "1",
    source: null,
    purpose: "forcedDiscard",
    eligible: player(s1, "1").hand,
    min: 1,
    max: 1,
    postponable: false,
  });
  const refused: Action[] = [endTurn, { type: "postpone" }];
  for (const action of refused)
    expect(applyAction(s2, "1", action).ok).toBe(false);
  const viper = find(s2, "viper");
  const answered = applyAction(s2, "1", { type: "pickCards", cards: [viper] });
  expect(answered).toMatchObject({
    ok: true,
    events: [{ type: "discarded", player: "1", card: viper }],
    state: { choice: null, queue: [], turn: { phase: "main", active: "1" } },
  });
});

test("forced discards stop at the hand size", () => {
  const s0 = game({
    hand: ["imperialFighter", "imperialFighter", "imperialFighter"],
    enemyHand: ["scout", "viper"],
  });
  const s1 = play(s0, "imperialFighter", "imperialFighter", "imperialFighter");
  expect(player(s1, "1").pendingDiscards).toBe(3);
  const s2 = act(s1, endTurn);
  expect(s2.choice).toMatchObject({ min: 2, max: 2 });
  const hand = player(s2, "1").hand;
  const s3 = act(s2, { type: "pickCards", cards: hand });
  expect(s3.turn.phase).toBe("main");
  expect(player(s3, "1")).toMatchObject({
    pendingDiscards: 0,
    hand: [],
    discard: hand,
  });
});

test("a forced discard is forgotten when the victim has no cards", () => {
  const s0 = game({ hand: ["imperialFighter"], enemyBases: ["warWorld"] });
  const s = act(play(s0, "imperialFighter"), endTurn);
  expect(s).toMatchObject({ choice: null, turn: { phase: "main" } });
  expect(player(s, "1")).toMatchObject({ pendingDiscards: 0, combat: 3 });
});

test("ally abilities of bases also wait for the forced discards", () => {
  const s0 = game({
    hand: ["imperialFighter"],
    enemyHand: ["scout"],
    enemyBases: ["warWorld", "royalRedoubt"],
  });
  const s1 = act(play(s0, "imperialFighter"), endTurn);
  expect(s1.choice).toMatchObject({ purpose: "forcedDiscard" });
  expect(player(s1, "1").combat).toBe(0);
  expect(player(s1, "0").pendingDiscards).toBe(0);
  const s2 = act(s1, { type: "pickCards", cards: [find(s1, "scout")] });
  // War World 3, its ally ability 4, Royal Redoubt 3
  expect(player(s2, "1").combat).toBe(10);
  expect(player(s2, "0").pendingDiscards).toBe(1);
});

test("bases give their abilities only after the forced discards", () => {
  const s0 = game({
    hand: ["imperialFighter"],
    enemyHand: ["scout"],
    enemyBases: ["warWorld"],
  });
  const s1 = act(play(s0, "imperialFighter"), endTurn);
  expect(player(s1, "1").combat).toBe(0);
  const s2 = act(s1, { type: "pickCards", cards: [find(s1, "scout")] });
  expect(player(s2, "1").combat).toBe(3);
});

test("Blob Carrier takes any ship for free onto the deck", () => {
  const s0 = game({
    bases: ["blobWheel"],
    hand: ["blobCarrier"],
    deck: ["scout"],
    tradeRow,
    trade: 1,
  });
  const s1 = play(s0, "blobCarrier");
  expect(s1.choice).toMatchObject({
    purpose: "acquireFree",
    eligible: ["cutter#1", "ram#1", "corvette#1", "flagship#1", "explorer#1"],
    min: 1,
    max: 1,
    postponable: true,
  });
  const none = applyAction(s1, "0", { type: "pickCards", cards: [] });
  expect(none.ok).toBe(false);
  const pick: Action = { type: "pickCards", cards: ["flagship#1"] };
  expect(applyAction(s1, "0", pick)).toMatchObject({
    events: [
      {
        type: "acquired",
        player: "0",
        card: "flagship#1",
        terms: { freeWith: "blobCarrier#1" },
      },
      { type: "movedToDeck", player: "0", card: "flagship#1" },
    ],
  });
  const s2 = act(s1, pick);
  expect(player(s2, "0")).toMatchObject({
    deck: ["flagship#1", "scout#1"],
    discard: [],
    trade: 1,
  });
  expect(s2.tradeRow[4]).toBe(s0.tradeDeck[0]);
  expect(s2).toMatchObject({ choice: null, queue: [] });
  const s3 = act(s1, { type: "pickCards", cards: ["explorer#1"] });
  expect(player(s3, "0").deck[0]).toBe("explorer#1");
  expect(s3.explorers).toHaveLength(9);
});

test("Blob Carrier can wait, and does nothing without a ship on offer", () => {
  const s0 = game({
    bases: ["blobWheel"],
    hand: ["blobCarrier"],
    tradeRow: ["warWorld"],
  });
  const later = act(play(s0, "blobCarrier"), { type: "postpone" });
  expect(player(later, "0").inPlay[1]?.abilities.ally).toBe("available");
  const s = play({ ...s0, explorers: [] }, "blobCarrier");
  expect(s).toMatchObject({ choice: null, queue: [] });
});

/** Cutter and Freighter in play, with 11 trade to spend. */
function nextShipToTop(): GameState {
  const s0 = game({
    hand: ["cutter", "freighter"],
    deck: ["scout"],
    tradeRow: ["ram", "corvette", "blobWheel", "viper"],
    trade: 5,
  });
  return play(s0, "cutter", "freighter");
}

test("Freighter's ally ability asks where the next ship goes", () => {
  const s1 = nextShipToTop();
  expect(s1.turn.nextShipToTop).toBe(1);
  const cards = allCards(s1).sort();
  const s2 = buy(s1, "ram");
  expect(s2.choice).toEqual({
    kind: "destination",
    player: "0",
    source: null,
    postponable: false,
    card: "ram#1",
  });
  expect(player(s2, "0")).toMatchObject({ trade: 8, discard: ["ram#1"] });
  expect(s2.tradeRow[0]).toBe(s1.tradeDeck[0]);
  expect(allCards(s2).sort()).toEqual(cards);
  const toDeck = applyAction(s2, "0", { type: "pickDestination", to: "deck" });
  expect(toDeck).toMatchObject({
    events: [{ type: "movedToDeck", player: "0", card: "ram#1" }],
  });
  const toDiscard = applyAction(s2, "0", {
    type: "pickDestination",
    to: "discard",
  });
  expect(toDiscard).toMatchObject({ events: [] });
  const s3 = act(s2, { type: "pickDestination", to: "deck" });
  expect(player(s3, "0")).toMatchObject({
    deck: ["ram#1", "scout#1"],
    discard: [],
  });
  expect(allCards(s3).sort()).toEqual(cards);
  expect(s3).toMatchObject({ choice: null, queue: [] });
  const s4 = buy(s3, "corvette");
  expect(s4.choice).toBeNull();
  expect(player(s4, "0").discard).toEqual(["corvette#1"]);
});

test("choosing the discard pile spends Freighter's effect too", () => {
  const s = act(buy(nextShipToTop(), "explorer"), {
    type: "pickDestination",
    to: "discard",
  });
  expect(player(s, "0")).toMatchObject({
    deck: ["scout#1"],
    discard: ["explorer#1"],
  });
  expect(s.turn.nextShipToTop).toBe(0);
  expect(buy(s, "ram").choice).toBeNull();
});

test("buying a base does not spend Freighter's effect", () => {
  const s = buy(nextShipToTop(), "blobWheel");
  expect(s.choice).toBeNull();
  expect(player(s, "0").discard).toEqual(["blobWheel#1"]);
  expect(buy(s, "ram").choice).toMatchObject({ kind: "destination" });
});

test("a free ship from Blob Carrier does not spend Freighter's effect", () => {
  const s0 = game({
    bases: ["blobWheel"],
    hand: ["cutter", "freighter", "blobCarrier"],
    tradeRow,
  });
  const s1 = act(play(s0, "cutter", "freighter", "blobCarrier"), {
    type: "pickCards",
    cards: [find(s0, "ram")],
  });
  expect(s1.choice).toBeNull();
  expect(s1.turn.nextShipToTop).toBe(1);
  expect(buy(s1, "corvette").choice).toMatchObject({ kind: "destination" });
});

test("two next-ship effects cover two ships", () => {
  const s0 = game({
    hand: ["freighter", "centralOffice"],
    tradeRow: ["ram", "corvette", "viper"],
  });
  const s1 = play(s0, "freighter", "centralOffice");
  expect(s1.turn.nextShipToTop).toBe(2);
  const toDeck: Action = { type: "pickDestination", to: "deck" };
  const s2 = act(buy(s1, "ram"), toDeck);
  const s3 = act(buy(s2, "corvette"), toDeck);
  expect(player(s3, "0").deck).toEqual(["corvette#1", "ram#1"]);
  expect(buy(s3, "viper").choice).toBeNull();
});

test("an unused next-ship effect ends with the turn", () => {
  expect(act(nextShipToTop(), endTurn).turn.nextShipToTop).toBe(0);
});

test("Recycling Station discards up to two cards, then draws as many", () => {
  const s0 = game({
    bases: ["recyclingStation"],
    hand: ["scout", "viper", "scout"],
    deck: ["ram", "ram", "cutter"],
  });
  const s1 = useOption(s0, "recyclingStation", 1);
  expect(s1.choice).toMatchObject({
    purpose: "discard",
    eligible: ["scout#1", "viper#1", "scout#2"],
    min: 0,
    max: 2,
    postponable: false,
  });
  const s2 = act(s1, { type: "pickCards", cards: ["scout#1", "viper#1"] });
  expect(player(s2, "0")).toMatchObject({
    hand: ["scout#2", "ram#1", "ram#2"],
    deck: ["cutter#1"],
    discard: ["scout#1", "viper#1"],
  });
  const none = act(s1, { type: "pickCards", cards: [] });
  expect(player(none, "0")).toEqual(player(s1, "0"));
  expect(none).toMatchObject({ choice: null, queue: [] });
});

const fiveCards = ["scout", "scout", "scout", "scout", "scout"];

test("Blob World draws for each Blob card played this turn, itself included", () => {
  const s0 = game({ hand: ["tradePod", "ram", "blobWorld"], deck: fiveCards });
  const s = useOption(play(s0, "tradePod", "ram", "blobWorld"), "blobWorld", 1);
  expect(player(s, "0").hand).toHaveLength(3);
  expect(player(s, "0").deck).toHaveLength(2);
});

test("Blob World does not count itself on later turns, nor Mech World", () => {
  const s0 = game({
    bases: ["blobWorld"],
    hand: ["tradePod", "mechWorld"],
    deck: fiveCards,
  });
  const s = useOption(play(s0, "tradePod", "mechWorld"), "blobWorld", 1);
  expect(player(s, "0").hand).toHaveLength(1);
});

test("Embassy Yacht draws only with two bases in play when it is played", () => {
  const s0 = game({
    bases: ["blobWheel"],
    hand: ["embassyYacht", "warWorld", "embassyYacht"],
    deck: ["scout", "viper"],
  });
  // Another base played afterwards does not bring the first Yacht's cards.
  const one = play(s0, "embassyYacht", "warWorld");
  expect(player(one, "0").hand).toEqual(["embassyYacht#2"]);
  const two = play(one, "embassyYacht");
  expect(player(two, "0").hand).toEqual(["scout#1", "viper#1"]);
});

test("Stealth Needle copies a ship in play, its faction and its abilities", () => {
  const s0 = game({ hand: ["ram", "stealthNeedle"] });
  const s1 = play(s0, "ram", "stealthNeedle");
  expect(s1.choice).toMatchObject({
    purpose: "copyShip",
    eligible: ["ram#1"],
    min: 1,
    max: 1,
    postponable: false,
  });
  const pick: Action = { type: "pickCards", cards: ["ram#1"] };
  const answered = applyAction(s1, "0", pick);
  if (!answered.ok) throw new Error(answered.reason);
  expect(answered.events[0]).toEqual({
    type: "copied",
    player: "0",
    card: "stealthNeedle#1",
    copyOf: "ram",
  });
  const s2 = answered.state;
  expect(player(s2, "0").combat).toBe(14);
  expect(player(s2, "0").inPlay[1]).toMatchObject({
    copyOf: "ram",
    abilities: { primary: "used", ally: "used", scrap: "available" },
  });
  expect(s2.turn.played[1]?.factions).toEqual(["Machine Cult", "Blob"]);
  const s3 = act(s2, {
    type: "useAbility",
    card: "stealthNeedle#1",
    ability: "scrap",
  });
  expect(player(s3, "0").trade).toBe(3);
  expect(s3.scrapHeap).toEqual(["stealthNeedle#1"]);
  expect(player(s3, "0").inPlay.map((c) => c.id)).toEqual(["ram#1"]);
});

test("a postponed ally ability and its copy are each used once, later", () => {
  const s0 = game({
    bases: ["blobWheel"],
    hand: ["blobCarrier", "stealthNeedle"],
    tradeRow,
  });
  const later: Action = { type: "postpone" };
  const s1 = act(play(s0, "blobCarrier"), later);
  const s2 = act(play(s1, "stealthNeedle"), {
    type: "pickCards",
    cards: ["blobCarrier#1"],
  });
  expect(s2.choice).toMatchObject({
    source: "stealthNeedle#1",
    purpose: "acquireFree",
    postponable: true,
  });
  const s3 = act(s2, later);
  expect(s3).toMatchObject({ choice: null, queue: [] });
  expect(player(s3, "0").combat).toBe(14);
  const use = (card: string): Action => ({
    type: "useAbility",
    card,
    ability: "ally",
  });
  const s4 = act(
    s3,
    use("blobCarrier#1"),
    { type: "pickCards", cards: ["ram#1"] },
    use("stealthNeedle#1"),
    { type: "pickCards", cards: ["cutter#1"] },
  );
  expect(player(s4, "0").deck).toEqual(["cutter#1", "ram#1"]);
  expect(s4).toMatchObject({ choice: null, queue: [] });
  for (const card of ["blobCarrier#1", "stealthNeedle#1"])
    expect(applyAction(s4, "0", use(card))).toEqual({
      ok: false,
      reason: "This ability has already been used",
    });
});

test("a copied primary ability asks its own choice", () => {
  const s0 = game({ hand: ["battlePod", "stealthNeedle"], tradeRow });
  const s = act(
    play(s0, "battlePod"),
    { type: "pickCards", cards: [] },
    { type: "playCard", card: find(s0, "stealthNeedle") },
    { type: "pickCards", cards: [find(s0, "battlePod")] },
  );
  expect(s.choice).toMatchObject({
    source: "stealthNeedle#1",
    purpose: "scrap",
    postponable: false,
  });
  // The ally abilities wait for the end of the primary one.
  expect(player(s, "0").combat).toBe(8);
  const done = act(s, { type: "pickCards", cards: [] });
  expect(player(done, "0").combat).toBe(12);
});

test("a copied Explorer's scrap ability scraps the Needle", () => {
  const s0 = game({ hand: ["explorer", "stealthNeedle"] });
  const s = act(
    play(s0, "explorer", "stealthNeedle"),
    { type: "pickCards", cards: [find(s0, "explorer")] },
    { type: "useAbility", card: "stealthNeedle#1", ability: "scrap" },
  );
  expect(player(s, "0")).toMatchObject({ trade: 4, combat: 2 });
  expect(s.scrapHeap).toEqual(["stealthNeedle#1"]);
  expect(s.explorers).toEqual(s0.explorers);
});

// The Core Set has one Needle; these two pin the rule for a second copy.
test("a Needle can copy a Needle that has copied a ship", () => {
  const s0 = game({ hand: ["ram", "stealthNeedle", "stealthNeedle"] });
  const s1 = act(play(s0, "ram", "stealthNeedle"), {
    type: "pickCards",
    cards: ["ram#1"],
  });
  const s2 = play(s1, "stealthNeedle");
  expect(s2.choice).toMatchObject({ eligible: ["ram#1", "stealthNeedle#1"] });
  const s3 = act(s2, { type: "pickCards", cards: ["stealthNeedle#1"] });
  expect(player(s3, "0").inPlay[2]?.copyOf).toBe("ram");
  expect(player(s3, "0").combat).toBe(21);
});

test("a Needle that has copied nothing cannot be copied", () => {
  const s0 = game({ hand: ["stealthNeedle", "stealthNeedle"] });
  const s = play(s0, "stealthNeedle", "stealthNeedle");
  expect(s).toMatchObject({ choice: null, queue: [] });
});

test("Stealth Needle ignores a ship that has left play, and bases", () => {
  const s0 = game({
    bases: ["blobWheel"],
    hand: ["explorer", "stealthNeedle"],
  });
  const explorer = find(s0, "explorer");
  const s = act(
    s0,
    { type: "playCard", card: explorer },
    { type: "useAbility", card: explorer, ability: "scrap" },
    { type: "playCard", card: find(s0, "stealthNeedle") },
  );
  expect(s).toMatchObject({ choice: null, queue: [] });
  expect(player(s, "0")).toMatchObject({ trade: 2, combat: 2 });
  expect(player(s, "0").inPlay[1]?.copyOf).toBeNull();
});

test("a Needle that copied a Blob ship counts as a Blob card for Blob World", () => {
  const s0 = game({
    bases: ["blobWorld"],
    hand: ["tradePod", "stealthNeedle"],
    deck: fiveCards,
  });
  const s1 = act(play(s0, "tradePod", "stealthNeedle"), {
    type: "pickCards",
    cards: [find(s0, "tradePod")],
  });
  const s2 = useOption(s1, "blobWorld", 1);
  expect(player(s2, "0").hand).toHaveLength(2);
});

test("Stealth Needle is a plain Machine Cult card again after leaving play", () => {
  const s0 = game({ hand: ["ram", "stealthNeedle"] });
  const s1 = act(
    play(s0, "ram", "stealthNeedle"),
    { type: "pickCards", cards: ["ram#1"] },
    endTurn,
    endTurn,
  );
  const s2 = play(s1, "stealthNeedle");
  expect(s2.choice).toBeNull();
  expect(player(s2, "0")).toMatchObject({
    combat: 0,
    inPlay: [
      {
        id: "stealthNeedle#1",
        copyOf: null,
        abilities: { ally: "none", scrap: "none" },
      },
    ],
  });
  expect(s2.turn.played).toEqual([
    { card: "stealthNeedle#1", factions: ["Machine Cult"] },
  ]);
});
