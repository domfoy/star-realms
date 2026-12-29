import { expect, test } from "vitest";
import { applyAction } from "../../src/engine/actions";
import type {
  Action,
  CardId,
  GameEvent,
  GameState,
} from "../../src/engine/types";
import { act, freeForAll, game } from "./helpers";
import { randomLegal, replay, simulate, type Step } from "./simulate";

/** The events of the last of these actions. */
function eventsOf(start: GameState, ...actions: Action[]): GameEvent[] {
  const last = actions.at(-1);
  if (!last) throw new Error("No action");
  const state = act(start, ...actions.slice(0, -1));
  const actor = state.choice?.player ?? state.turn.active;
  const result = applyAction(state, actor, last);
  if (!result.ok) throw new Error(result.reason);
  return result.events;
}

const play = (card: CardId): Action => ({ type: "playCard", card });
const pick = (...cards: CardId[]): Action => ({ type: "pickCards", cards });

test("a purchase says its price", () => {
  const s = game({ trade: 5, tradeRow: ["ram"] });
  expect(eventsOf(s, { type: "acquire", card: "ram#1" })).toContainEqual({
    type: "acquired",
    player: "0",
    card: "ram#1",
    terms: { paid: 3 },
  });
});

test("a free ship says which card gave it", () => {
  const s = game({
    hand: ["blobCarrier"],
    bases: ["blobWheel"],
    tradeRow: ["ram"],
  });
  expect(eventsOf(s, play("blobCarrier#1"), pick("ram#1"))).toContainEqual({
    type: "acquired",
    player: "0",
    card: "ram#1",
    terms: { freeWith: "blobCarrier#1" },
  });
});

test("a scrap says from where, and for which card", () => {
  const s = game({ hand: ["tradeBot", "scout"], discard: ["scout"] });
  const scrapOf = (card: CardId) => eventsOf(s, play("tradeBot#1"), pick(card));
  const scrapped = { type: "scrapped", player: "0", source: "tradeBot#1" };
  expect(scrapOf("scout#1")).toContainEqual({
    ...scrapped,
    card: "scout#1",
    from: "hand",
  });
  expect(scrapOf("scout#2")).toContainEqual({
    ...scrapped,
    card: "scout#2",
    from: "discard",
  });
});

test("a scrap from the trade row", () => {
  const s = game({ hand: ["battlePod"], tradeRow: ["cutter"] });
  expect(eventsOf(s, play("battlePod#1"), pick("cutter#1"))).toContainEqual({
    type: "scrapped",
    player: "0",
    card: "cutter#1",
    from: "tradeRow",
    source: "battlePod#1",
  });
});

test("a card that scraps itself leaves play, for no other card", () => {
  const s = game({ hand: ["explorer"] });
  const scrap: Action = {
    type: "useAbility",
    card: "explorer#1",
    ability: "scrap",
  };
  expect(eventsOf(s, play("explorer#1"), scrap)).toContainEqual({
    type: "scrapped",
    player: "0",
    card: "explorer#1",
    from: "inPlay",
    source: null,
  });
});

test("a base destroyed by combat", () => {
  const s = game({ combat: 7, enemyBases: ["theHive"] });
  expect(eventsOf(s, { type: "attackBase", card: "theHive#1" })).toEqual([
    {
      type: "baseDestroyed",
      player: "1",
      card: "theHive#1",
      by: "0",
      using: { combat: 5 },
    },
  ]);
});

test("a base destroyed by a card", () => {
  const s = game({ hand: ["missileMech"], enemyBases: ["theHive"] });
  expect(eventsOf(s, play("missileMech#1"), pick("theHive#1"))).toEqual([
    {
      type: "baseDestroyed",
      player: "1",
      card: "theHive#1",
      by: "0",
      using: { card: "missileMech#1" },
    },
  ]);
});

test("a forced discard says who caused it, with which card", () => {
  const discard = {
    type: "mustDiscard",
    by: "0",
    source: "imperialFighter#1",
  };
  const two = game({ hand: ["imperialFighter"], enemyHand: ["scout"] });
  expect(eventsOf(two, play("imperialFighter#1"))).toContainEqual({
    ...discard,
    player: "1",
  });
  const three = freeForAll(3, { hand: ["imperialFighter"] });
  const target: Action = { type: "pickPlayer", player: "2" };
  expect(eventsOf(three, play("imperialFighter#1"), target)).toContainEqual({
    ...discard,
    player: "2",
  });
});

test("an authority gain says what it changes", () => {
  const s = game({ hand: ["cutter"] });
  expect(eventsOf(s, play("cutter#1"))).toContainEqual({
    type: "gained",
    player: "0",
    source: "cutter#1",
    resource: "authority",
    amount: 4,
    before: 50,
    after: 54,
  });
});

test.each([
  [5, 45],
  [60, 0],
])("an attack for %i leaves %i authority", (amount, after) => {
  const s = game({ combat: 60 });
  expect(
    eventsOf(s, { type: "attackPlayer", target: "1", amount }),
  ).toContainEqual({
    type: "attacked",
    player: "0",
    target: "1",
    amount,
    before: 50,
    after,
  });
});

/** A random game of `count` players, action by action. */
function steps(seed: number, count: number): Step[] {
  const choosers = Object.fromEntries(
    Array.from({ length: count }, (_, seat) => [String(seat), randomLegal]),
  );
  return replay(seed, simulate(seed, choosers).actions, count);
}

/** The cards nobody, or only their owner, can see. */
const hiddenCards = (state: GameState): Set<CardId> =>
  new Set([
    ...state.players.flatMap(({ hand, deck }) => [...hand, ...deck]),
    ...state.tradeDeck,
  ]);

function cardsNamed(event: GameEvent): CardId[] {
  const cards: CardId[] = [];
  if ("card" in event) cards.push(event.card);
  if ("source" in event && event.source !== null) cards.push(event.source);
  if (event.type === "acquired" && "freeWith" in event.terms)
    cards.push(event.terms.freeWith);
  if (event.type === "baseDestroyed" && "card" in event.using)
    cards.push(event.using.card);
  return cards;
}

test.each([2, 3, 4, 5, 6])(
  "%i players: no event names a hidden card",
  (count) => {
    for (const seed of [1, 2, 3])
      for (const { before, after, events } of steps(seed, count)) {
        const shuffled = events.some((event) => event.type === "shuffled");
        const hiddenAfter = hiddenCards(after);
        const hidden = new Set(
          [...hiddenCards(before)].filter((card) => hiddenAfter.has(card)),
        );
        for (const event of events) {
          if (event.type === "movedToDeck") continue; // openly put there
          if (event.type === "discarded" && shuffled) continue; // seen on the way
          const named = cardsNamed(event);
          expect(named.filter((card) => hidden.has(card))).toEqual([]);
        }
      }
  },
);
