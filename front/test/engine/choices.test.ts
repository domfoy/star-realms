import { expect, test } from "vitest";
import { applyAction } from "../../src/engine/actions";
import type {
  Action,
  GameEvent,
  GameState,
  PlayerId,
} from "../../src/engine/types";
import { act, find, game, player } from "./helpers";

/** The reason `action` is refused for whoever must act, or for `actor`. */
function refusal(
  state: GameState,
  action: Action,
  actor: PlayerId = state.choice?.player ?? state.turn.active,
): string | null {
  const result = applyAction(state, actor, action);
  return result.ok ? null : result.reason;
}

function eventsOf(state: GameState, action: Action): GameEvent[] {
  const actor = state.choice?.player ?? state.turn.active;
  const result = applyAction(state, actor, action);
  if (!result.ok) throw new Error(result.reason);
  return result.events;
}

test("Battle Pod asks which trade row card to scrap, and refills the slot", () => {
  const s0 = game({
    hand: ["battlePod"],
    tradeRow: ["ram", "cutter", "corvette", "flagship", "junkyard"],
  });
  const s1 = act(s0, { type: "playCard", card: find(s0, "battlePod") });
  expect(s1.choice).toMatchObject({
    kind: "pickCards",
    purpose: "scrap",
    min: 0,
    max: 1,
    eligible: s0.tradeRow,
    postponable: false,
  });
  const s2 = act(s1, { type: "pickCards", cards: [find(s0, "cutter")] });
  expect(s2.scrapHeap).toEqual([find(s0, "cutter")]);
  expect(s2.tradeRow[1]).toBe(s0.tradeDeck[0]);
  expect(player(s2, "0").combat).toBe(4);
});

test("empty trade row slots cannot be picked", () => {
  const s0 = game({ hand: ["battlePod"], tradeRow: ["ram"] });
  const s = act(s0, { type: "playCard", card: find(s0, "battlePod") });
  expect(s.choice).toMatchObject({ eligible: [find(s0, "ram")] });
});

test("an optional choice can be answered with nothing", () => {
  const s0 = game({ hand: ["battlePod"] });
  const s = act(
    s0,
    { type: "playCard", card: find(s0, "battlePod") },
    { type: "pickCards", cards: [] },
  );
  expect(s.scrapHeap).toEqual([]);
  expect(s.tradeRow).toEqual(s0.tradeRow);
  expect(s.choice).toBeNull();
  expect(s.queue).toEqual([]);
});

test("p.4: a card scrapped by an effect gives no scrap bonus", () => {
  const s0 = game({ hand: ["missileBot", "explorer"] });
  const explorer = find(s0, "explorer");
  const s = act(
    s0,
    { type: "playCard", card: find(s0, "missileBot") },
    { type: "pickCards", cards: [explorer] },
  );
  expect(player(s, "0")).toMatchObject({ combat: 2, trade: 0, hand: [] });
  expect(s.explorers).toContain(explorer);
});

test("a scrap from hand and discard pile lists the hand first", () => {
  const s0 = game({
    hand: ["missileBot", "viper"],
    discard: ["scout", "ram"],
    deck: ["cutter"],
  });
  const s1 = act(s0, { type: "playCard", card: find(s0, "missileBot") });
  expect(s1.choice).toMatchObject({
    eligible: ["viper#1", "scout#1", "ram#1"],
  });
  const pick: Action = { type: "pickCards", cards: ["scout#1"] };
  expect(eventsOf(s1, pick)).toEqual([
    { type: "scrapped", player: "0", card: "scout#1" },
  ]);
  const s2 = act(s1, pick);
  expect(player(s2, "0")).toMatchObject({
    hand: ["viper#1"],
    discard: ["ram#1"],
  });
  expect(s2.scrapHeap).toEqual(["scout#1"]);
});

test("nothing else can be done while a choice is pending", () => {
  const s0 = game({ hand: ["battlePod", "ram"], trade: 9 });
  const s = act(s0, { type: "playCard", card: find(s0, "battlePod") });
  const reason = "Answer the pending choice first";
  const others: Action[] = [
    { type: "endTurn" },
    { type: "playAll" },
    { type: "playCard", card: find(s0, "ram") },
    { type: "acquire", card: find(s, "explorer") },
    { type: "attackPlayer", target: "1", amount: 1 },
    { type: "useAbility", card: find(s, "battlePod"), ability: "ally" },
    // answers to another kind of choice
    { type: "pickOption", index: 0 },
    { type: "pickPlayer", player: "1" },
    { type: "pickDestination", to: "deck" },
    { type: "confirm" },
  ];
  for (const action of others) expect(refusal(s, action)).toBe(reason);
  expect(refusal(s, { type: "pickCards", cards: [] }, "1")).toBe(reason);
  expect(
    refusal({ ...s, result: { winners: ["1"] } }, { type: "endTurn" }),
  ).toBe("The game is over");
});

test("only eligible cards can be picked, each once", () => {
  const s0 = game({
    hand: ["scout", "viper"],
    discard: ["scout"],
    enemyHand: ["ram"],
    bases: ["brainWorld"],
  });
  const s = act(s0, {
    type: "useAbility",
    card: find(s0, "brainWorld"),
    ability: "primary",
  });
  const before = structuredClone(s);
  const pick = (...cards: string[]) => refusal(s, { type: "pickCards", cards });
  expect(pick("ram#1")).toBe("This card cannot be picked");
  expect(pick("scout#1", "scout#1")).toBe("A card can be picked only once");
  expect(pick("scout#1", "viper#1", "scout#2")).toBe("Too many cards picked");
  expect(s).toEqual(before);
  expect(pick("scout#1", "viper#1")).toBeNull();
});

test("Patrol Mech gives either trade or combat", () => {
  const s0 = game({ hand: ["patrolMech"] });
  const s1 = act(s0, { type: "playCard", card: find(s0, "patrolMech") });
  expect(s1.choice).toMatchObject({ kind: "option", postponable: false });
  const trade = act(s1, { type: "pickOption", index: 0 });
  expect(player(trade, "0")).toMatchObject({ trade: 3, combat: 0 });
  const combat = act(s1, { type: "pickOption", index: 1 });
  expect(player(combat, "0")).toMatchObject({ trade: 0, combat: 5 });
  for (const index of [2, -1, 0.5])
    expect(refusal(s1, { type: "pickOption", index })).toBe(
      "This option does not exist",
    );
});

test("a lost effect never happens: Blob Destroyer offers both of its choices", () => {
  const s0 = game({
    hand: ["tradePod", "blobDestroyer"],
    enemyBases: ["blobWheel"],
  });
  const s1 = act(
    s0,
    { type: "playCard", card: find(s0, "tradePod") },
    { type: "playCard", card: find(s0, "blobDestroyer") },
  );
  expect(s1.choice).toMatchObject({
    purpose: "destroyBase",
    min: 0,
    max: 1,
    postponable: true,
  });
  const s2 = act(s1, { type: "pickCards", cards: [find(s0, "blobWheel")] });
  expect(player(s2, "1")).toMatchObject({
    inPlay: [],
    discard: [find(s0, "blobWheel")],
  });
  expect(s2.choice).toMatchObject({ purpose: "scrap", postponable: false });
  const s3 = act(s2, { type: "pickCards", cards: [] });
  expect(s3.queue).toEqual([]);
  expect(player(s3, "0")).toMatchObject({ combat: 8, trade: 3 });
});

test("a skipped first effect leaves the next one postponable", () => {
  const s0 = game({ hand: ["tradePod", "blobDestroyer"] });
  const s = act(
    s0,
    { type: "playCard", card: find(s0, "tradePod") },
    { type: "playCard", card: find(s0, "blobDestroyer") },
  );
  expect(s.choice).toMatchObject({ purpose: "scrap", postponable: true });
  expect(act(s, { type: "postpone" })).toMatchObject({
    choice: null,
    queue: [],
  });
});

test("an effect without a target is skipped without a choice", () => {
  const s0 = game({ hand: ["missileMech", "missileBot"], discard: [] });
  const s = act(
    s0,
    { type: "playCard", card: find(s0, "missileBot") },
    { type: "pickCards", cards: [] },
    { type: "playCard", card: find(s0, "missileMech") },
  );
  expect(s.choice).toBeNull();
  expect(s.queue).toEqual([]);
  // 2 + 6, and Missile Bot's ally ability 2
  expect(player(s, "0").combat).toBe(10);
});

test("destroying a base by effect respects outposts", () => {
  const s0 = game({
    hand: ["missileMech"],
    enemyBases: ["theHive", "warWorld"],
  });
  const s = act(s0, { type: "playCard", card: find(s0, "missileMech") });
  expect(s.choice).toMatchObject({
    purpose: "destroyBase",
    eligible: [find(s0, "warWorld")],
  });
});

test("Later keeps an ally ability for the same turn", () => {
  const s0 = game({
    hand: ["cutter", "commandShip"],
    enemyBases: ["blobWheel"],
  });
  const s1 = act(
    s0,
    { type: "playCard", card: find(s0, "cutter") },
    { type: "playCard", card: find(s0, "commandShip") },
    { type: "postpone" },
  );
  expect(s1.choice).toBeNull();
  const s2 = act(s1, {
    type: "useAbility",
    card: find(s0, "commandShip"),
    ability: "ally",
  });
  expect(s2.choice).toMatchObject({ purpose: "destroyBase" });
  const s3 = act(s2, { type: "pickCards", cards: [] });
  expect(
    refusal(s3, {
      type: "useAbility",
      card: find(s0, "commandShip"),
      ability: "ally",
    }),
  ).toBe("This ability has already been used");
});

test("a postponed ability does not trigger again by itself", () => {
  const s0 = game({
    hand: ["cutter", "commandShip", "federationShuttle"],
    enemyBases: ["blobWheel"],
  });
  const s = act(
    s0,
    { type: "playCard", card: find(s0, "cutter") },
    { type: "playCard", card: find(s0, "commandShip") },
    { type: "postpone" },
    { type: "playCard", card: find(s0, "federationShuttle") },
  );
  expect(s.choice).toBeNull();
  // cutter 4, command ship 4, shuttle's ally ability 4
  expect(s.sides[0]?.authority).toBe(62);
  expect(player(s, "0").inPlay[1]?.abilities.ally).toBe("available");
});

test("Later drops the whole ability, which starts over when used", () => {
  const s0 = game({
    hand: ["tradePod", "blobDestroyer"],
    enemyBases: ["blobWheel"],
  });
  const destroyer = find(s0, "blobDestroyer");
  const s1 = act(
    s0,
    { type: "playCard", card: find(s0, "tradePod") },
    { type: "playCard", card: destroyer },
    { type: "postpone" },
  );
  expect(s1).toMatchObject({ choice: null, queue: [] });
  const s2 = act(
    s1,
    { type: "useAbility", card: destroyer, ability: "ally" },
    { type: "pickCards", cards: [] },
  );
  expect(s2.choice).toMatchObject({ purpose: "scrap", postponable: false });
  expect(act(s2, { type: "pickCards", cards: [] })).toMatchObject({
    choice: null,
    queue: [],
  });
});

/** Mech World makes the ally abilities of both ships trigger at once. */
function twoAllyChoices(): GameState {
  const s0 = game({
    hand: ["commandShip", "patrolMech", "mechWorld", "viper"],
    enemyBases: ["blobWheel"],
  });
  return act(
    s0,
    { type: "playCard", card: find(s0, "commandShip") },
    { type: "playCard", card: find(s0, "patrolMech") },
    { type: "pickOption", index: 0 },
    { type: "playCard", card: find(s0, "mechWorld") },
  );
}

test("two ally abilities triggered by one card are both asked, in turn", () => {
  const s1 = twoAllyChoices();
  expect(s1.choice).toMatchObject({
    source: "commandShip#1",
    purpose: "destroyBase",
    postponable: true,
  });
  const s2 = act(s1, { type: "pickCards", cards: ["blobWheel#1"] });
  expect(s2.choice).toMatchObject({
    source: "patrolMech#1",
    purpose: "scrap",
    eligible: ["viper#1"],
    postponable: true,
  });
  const s3 = act(s2, { type: "pickCards", cards: ["viper#1"] });
  expect(s3).toMatchObject({
    choice: null,
    queue: [],
    scrapHeap: ["viper#1"],
  });
  expect(player(s3, "1").discard).toEqual(["blobWheel#1"]);
});

test("Later on one ability still asks the other one", () => {
  const s1 = act(twoAllyChoices(), { type: "postpone" });
  expect(s1.choice).toMatchObject({ source: "patrolMech#1", purpose: "scrap" });
  const s2 = act(s1, { type: "pickCards", cards: ["viper#1"] });
  expect(s2).toMatchObject({ choice: null, queue: [], scrapHeap: ["viper#1"] });
  expect(player(s2, "0").inPlay.map((c) => c.abilities.ally)).toEqual([
    "available",
    "used",
    "none",
  ]);
});

test("the state stays plain JSON while a choice is pending", () => {
  const s1 = twoAllyChoices();
  expect(JSON.parse(JSON.stringify(s1))).toStrictEqual(s1);
});

test("a ship's own choice cannot be postponed", () => {
  const s0 = game({ hand: ["battlePod"] });
  const s = act(s0, { type: "playCard", card: find(s0, "battlePod") });
  expect(refusal(s, { type: "postpone" })).toBe("This choice cannot wait");
});

test("a scrap ability's choice cannot be postponed", () => {
  // With and without a card to draw: the choice is never the ability's to keep.
  for (const deck of [["scout"], []]) {
    const s0 = game({
      bases: ["portOfCall"],
      deck,
      enemyBases: ["blobWheel"],
    });
    const port = find(s0, "portOfCall");
    const s = act(s0, { type: "useAbility", card: port, ability: "scrap" });
    expect(s.choice).toMatchObject({
      purpose: "destroyBase",
      postponable: false,
    });
    expect(s.scrapHeap).toEqual([port]);
    expect(player(s, "0").hand).toHaveLength(deck.length);
    expect(refusal(s, { type: "postpone" })).toBe("This choice cannot wait");
  }
});

test("Junkyard must scrap once used", () => {
  const s0 = game({ bases: ["junkyard"], hand: ["viper"], discard: ["scout"] });
  const junkyard = find(s0, "junkyard");
  const use: Action = {
    type: "useAbility",
    card: junkyard,
    ability: "primary",
  };
  const s1 = act(s0, use);
  expect(s1.choice).toMatchObject({ min: 1, max: 1, postponable: true });
  expect(refusal(s1, { type: "pickCards", cards: [] })).toBe(
    "Not enough cards picked",
  );
  const s2 = act(s1, { type: "pickCards", cards: [find(s0, "viper")] });
  expect(s2.scrapHeap).toEqual([find(s0, "viper")]);
  expect(refusal(s2, use)).toBe("This ability has already been used");
  // "Later" leaves the ability for another click.
  const s3 = act(s1, { type: "postpone" }, use);
  expect(s3).toEqual(s1);
});

test("Machine Base draws, then scraps from the hand", () => {
  const s0 = game({
    bases: ["machineBase"],
    deck: ["viper"],
    discard: ["scout"],
  });
  const s = act(s0, {
    type: "useAbility",
    card: find(s0, "machineBase"),
    ability: "primary",
  });
  expect(s.choice).toMatchObject({
    eligible: ["viper#1"],
    min: 1,
    max: 1,
    postponable: false,
  });
});

test("Brain World draws one card per card scrapped", () => {
  const s0 = game({
    bases: ["brainWorld"],
    hand: ["viper", "viper"],
    deck: ["ram", "ram"],
  });
  const s1 = act(s0, {
    type: "useAbility",
    card: find(s0, "brainWorld"),
    ability: "primary",
  });
  expect(s1.choice).toMatchObject({ min: 0, max: 2, postponable: true });
  const both = act(s1, { type: "pickCards", cards: ["viper#1", "viper#2"] });
  expect(player(both, "0").hand).toEqual(["ram#1", "ram#2"]);
  const one = act(s1, { type: "pickCards", cards: ["viper#2"] });
  expect(player(one, "0").hand).toEqual(["viper#1", "ram#1"]);
  const none = act(s1, { type: "pickCards", cards: [] });
  expect(player(none, "0").hand).toEqual(["viper#1", "viper#2"]);
});

test("a base's either/or waits for a click, and can be postponed", () => {
  const s0 = game({ hand: ["tradingPost"] });
  const post = find(s0, "tradingPost");
  const s1 = act(s0, { type: "playCard", card: post });
  expect(s1.choice).toBeNull();
  const s2 = act(s1, { type: "useAbility", card: post, ability: "primary" });
  expect(s2.choice).toMatchObject({ kind: "option", postponable: true });
  const s3 = act(s2, { type: "pickOption", index: 0 });
  expect(s3.sides[0]?.authority).toBe(51);
  expect(player(s3, "0")).toMatchObject({ trade: 0 });
});

test("the only opponent is picked automatically to discard", () => {
  const s0 = game({ hand: ["imperialFighter"], enemyHand: ["scout"] });
  const play: Action = {
    type: "playCard",
    card: find(s0, "imperialFighter"),
  };
  expect(eventsOf(s0, play)).toContainEqual({
    type: "mustDiscard",
    player: "1",
  });
  const s = act(s0, play);
  expect(s.choice).toBeNull();
  expect(player(s, "1")).toMatchObject({
    pendingDiscards: 1,
    hand: ["scout#1"],
  });
});

test("with several opponents, the player picks who discards", () => {
  const s0 = game({ hand: ["imperialFighter"] });
  s0.players.push({ ...structuredClone(player(s0, "1")), id: "2" });
  s0.sides.push({ players: ["2"], authority: 50 });
  const s1 = act(s0, { type: "playCard", card: find(s0, "imperialFighter") });
  expect(s1.choice).toMatchObject({
    kind: "pickPlayer",
    player: "0",
    eligible: ["1", "2"],
    postponable: false,
  });
  expect(refusal(s1, { type: "pickPlayer", player: "0" })).toBe(
    "This player cannot be picked",
  );
  const s2 = act(s1, { type: "pickPlayer", player: "2" });
  expect(s2.players.map((p) => p.pendingDiscards)).toEqual([0, 0, 1]);
  expect(s2).toMatchObject({ choice: null, queue: [] });
});
