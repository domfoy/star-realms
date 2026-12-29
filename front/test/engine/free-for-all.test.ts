import { expect, test } from "vitest";
import {
  applyAction,
  createGame,
  defOf,
  legalActions,
  playersAllowed,
} from "../../src/engine";
import type {
  Action,
  ActionResult,
  GameState,
  PlayerId,
} from "../../src/engine";
import { rulesOf } from "../../src/engine/modes";
import { act, allCards, find, freeForAll, game, player } from "./helpers";

const ids = (count: number) => Array.from({ length: count }, (_, i) => `${i}`);

const authorities = (state: GameState) =>
  state.sides.map((side) => side.authority);

const attack = (target: PlayerId, amount: number): Action => ({
  type: "attackPlayer",
  target,
  amount,
});

/** The state and events of an action of player "0" that must be allowed. */
function allowed(state: GameState, action: Action) {
  const result: ActionResult = applyAction(state, "0", action);
  if (!result.ok) throw new Error(result.reason);
  return result;
}

test("2 players play 1v1, 3 to 6 play free-for-all", () => {
  expect(playersAllowed("standard")).toEqual({ min: 2, max: 2 });
  expect(playersAllowed("freeForAll")).toEqual({ min: 3, max: 6 });
});

test.each([
  [3, 1],
  [4, 1],
  [5, 2],
  [6, 2],
])("%i players use %i of each card on offer", (count, copies) => {
  expect(rulesOf("freeForAll").marketCopies(count)).toBe(copies);
});

test.each([3, 4, 5, 6])(
  "%i players: 50 authority, hands of 3, 4, then 5",
  (count) => {
    const s = createGame({ mode: "freeForAll", playerIds: ids(count) }, 7);
    const first = Number(s.turn.active);
    const hands = s.players.map(
      (_, i) => s.players[(first + i) % count]?.hand.length,
    );
    expect(s.mode).toBe("freeForAll");
    expect(hands).toEqual([3, 4, 5, 5, 5, 5].slice(0, count));
    expect(authorities(s)).toEqual(Array(count).fill(50));
  },
);

test.each([
  [3, 120],
  [4, 130],
  [5, 230],
  [6, 240],
])("%i players use %i cards, all different", (count, total) => {
  const cards = allCards(
    createGame({ mode: "freeForAll", playerIds: ids(count) }, 7),
  );
  expect(cards).toHaveLength(total);
  expect(new Set(cards).size).toBe(total);
});

test("combat can be split over players and bases", () => {
  const s0 = freeForAll(3, { combat: 12, basesOf: { "1": ["blobWheel"] } });
  const s = act(
    s0,
    { type: "attackBase", card: find(s0, "blobWheel") },
    attack("1", 3),
    attack("2", 4),
  );
  expect(player(s, "0").combat).toBe(0);
  expect(player(s, "1").inPlay).toEqual([]);
  expect(authorities(s)).toEqual([50, 47, 46]);
});

test("an outpost protects only its owner", () => {
  const s = freeForAll(3, { combat: 9, basesOf: { "1": ["warWorld"] } });
  expect(applyAction(s, "0", attack("1", 9))).toEqual({
    ok: false,
    reason: "An outpost is in the way",
  });
  expect(authorities(act(s, attack("2", 9)))).toEqual([50, 50, 41]);
});

test("a player at 0 is out: all their cards leave, Explorers to their own pile", () => {
  const s0 = freeForAll(3, {
    combat: 9,
    authority: { "1": 5 },
    hands: { "1": ["scout", "explorer"] },
    decks: { "1": ["viper"] },
    discards: { "1": ["cutter"] },
    basesOf: { "1": ["blobWheel"] },
  });
  const cards = allCards(s0).sort();
  const { state: s, events } = allowed(s0, attack("1", 5));
  expect(player(s, "1")).toMatchObject({
    hand: [],
    deck: [],
    discard: [],
    inPlay: [],
    pendingDiscards: 0,
  });
  expect(s.scrapHeap.map((c) => defOf(c).id).sort()).toEqual([
    "blobWheel",
    "cutter",
    "scout",
    "viper",
  ]);
  expect(s.explorers).toHaveLength(s0.explorers.length + 1);
  expect(allCards(s).sort()).toEqual(cards);
  expect(events).toEqual([
    {
      type: "attacked",
      player: "0",
      target: "1",
      amount: 5,
      before: 5,
      after: 0,
    },
    { type: "eliminated", player: "1" },
  ]);
  expect(s.turn.active).toBe("0");
  expect(player(s, "0").combat).toBe(4);
  expect(s.result).toBeNull();
});

test("discards still owed are forgotten", () => {
  const s = freeForAll(3, { combat: 5, authority: { "1": 5 } });
  player(s, "1").pendingDiscards = 2;
  expect(player(act(s, attack("1", 5)), "1").pendingDiscards).toBe(0);
});

test("a player who is out is skipped and cannot be targeted", () => {
  const s = act(
    freeForAll(3, { combat: 9, authority: { "1": 5 } }),
    attack("1", 5),
  );
  expect(applyAction(s, "0", attack("1", 1))).toEqual({
    ok: false,
    reason: "This player cannot be attacked",
  });
  const second = act(s, { type: "endTurn" });
  expect(second.turn.active).toBe("2");
  expect(act(second, { type: "endTurn" }).turn.active).toBe("0");
});

test("a discard asks who with two opponents left, not with one", () => {
  const s = freeForAll(3, {
    hand: ["imperialFighter"],
    combat: 5,
    authority: { "1": 5 },
  });
  const play: Action = { type: "playCard", card: find(s, "imperialFighter") };
  expect(act(s, play).choice).toMatchObject({
    kind: "pickPlayer",
    eligible: ["1", "2"],
  });
  const after = act(s, attack("1", 5), play);
  expect(after.choice).toBeNull();
  expect(player(after, "2").pendingDiscards).toBe(1);
});

test("destroying a base offers those of every opponent, outposts first for each", () => {
  const s = freeForAll(3, {
    hand: ["missileMech"],
    basesOf: { "1": ["warWorld", "blobWheel"], "2": ["blobWheel"] },
  });
  const after = act(s, { type: "playCard", card: find(s, "missileMech") });
  expect(after.choice).toMatchObject({
    kind: "pickCards",
    purpose: "destroyBase",
    eligible: ["warWorld#1", "blobWheel#2"],
  });
});

test("the last one left wins, after the cards of the other are scrapped", () => {
  const s0 = freeForAll(3, {
    combat: 9,
    authority: { "1": 0, "2": 5 },
    hands: { "2": ["scout"] },
    basesOf: { "2": ["blobWheel"] },
  });
  const { state: s, events } = allowed(s0, attack("2", 5));
  expect(s.result).toEqual({ winners: ["0"] });
  expect(player(s, "2")).toMatchObject({ hand: [], inPlay: [] });
  expect(s.scrapHeap).toEqual(["scout#1", "blobWheel#1"]);
  expect(events).toEqual([
    {
      type: "attacked",
      player: "0",
      target: "2",
      amount: 5,
      before: 5,
      after: 0,
    },
    { type: "eliminated", player: "2" },
    { type: "won", players: ["0"] },
  ]);
});

test.each([
  [9, 5, 5],
  [4, 5, 4],
])(
  "with %i combat against %i authority, the attack offered is %i",
  (combat, authority, amount) => {
    const legal = legalActions(
      freeForAll(3, { combat, authority: { "1": authority } }),
      "0",
    );
    expect(legal).toContainEqual(attack("1", amount));
    expect(legal).toContainEqual(attack("2", combat));
  },
);

test("1v1 offers no more than what wins, and still accepts more", () => {
  const s0 = game({ combat: 60, enemyHand: ["scout"] });
  expect(legalActions(s0, "0")).toContainEqual(attack("1", 50));
  const { state: s, events } = allowed(s0, attack("1", 60));
  expect(s.result).toEqual({ winners: ["0"] });
  expect(events.map((event) => event.type)).toEqual(["attacked", "won"]);
  expect(player(s, "1").hand).toEqual(["scout#1"]);
  expect(s.scrapHeap).toEqual([]);
});
