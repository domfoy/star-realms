import { isDeepStrictEqual } from "node:util";
import { describe, expect, test } from "vitest";
import { applyAction, legalActions } from "../../src/engine";
import type {
  Action,
  CardId,
  Choice,
  GameState,
  PlayerId,
} from "../../src/engine";
import { sideOf } from "../../src/engine/effects";
import { cardsOnOffer } from "../../src/engine/zones";
import { allCards, player } from "./helpers";
import {
  checkInvariants,
  newGame,
  randomLegal,
  replay,
  simulate,
} from "./simulate";

const BOTH_RANDOM = { "0": randomLegal, "1": randomLegal };

const seeds = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

test.each(seeds(100))("game %i keeps the rules after every action", (seed) => {
  checkInvariants(newGame(seed));
  const { actions } = simulate(seed, BOTH_RANDOM, checkInvariants);
  expect(actions.length).toBeGreaterThan(0);
});

test.each(
  [3, 4, 5, 6].flatMap((count) => seeds(15).map((seed) => [count, seed])),
)("%i players, game %i keeps the rules after every action", (count, seed) => {
  const choosers = Object.fromEntries(
    Array.from({ length: count }, (_, i) => [String(i), randomLegal]),
  );
  checkInvariants(newGame(seed, count));
  const { state, actions } = simulate(seed, choosers, checkInvariants);
  expect(state.result?.winners).toHaveLength(1);
  expect(replay(seed, actions, count).at(-1)?.after).toEqual(state);
});

test("the same actions from the same seed give the same game", () => {
  for (const seed of seeds(10)) {
    const { state, actions } = simulate(seed, BOTH_RANDOM);
    expect(replay(seed, actions).at(-1)?.after).toEqual(state);
  }
});

/** Answers to a pending choice, right and wrong. Cards stay in `eligible` order. */
function answers(state: GameState, choice: Choice): Action[] {
  const pick = (cards: CardId[]): Action => ({ type: "pickCards", cards });
  switch (choice.kind) {
    case "pickCards": {
      const { eligible, min, max } = choice;
      const [first] = eligible;
      const other = allCards(state).find((card) => !eligible.includes(card));
      const size = Math.max(min, 1);
      return [
        ...eligible.map((card) => pick([card])),
        // Of a size that is allowed: only the card is wrong.
        ...(other ? [pick([...eligible.slice(0, size - 1), other])] : []),
        ...(first ? [pick([first, first])] : []),
        ...(eligible.length > max ? [pick(eligible.slice(0, max + 1))] : []),
        ...(min > 0 ? [pick(eligible.slice(0, min - 1))] : []),
      ];
    }
    case "option":
      return Array.from({ length: choice.options.length + 2 }, (_, i) => ({
        type: "pickOption",
        index: i - 1,
      }));
    case "pickPlayer":
      return state.players.map(({ id }) => ({
        type: "pickPlayer",
        player: id,
      }));
    case "destination":
      return [
        { type: "pickDestination", to: "deck" },
        { type: "pickDestination", to: "discard" },
      ];
    case "confirmAbility":
      return []; // "confirm" is always tried
  }
}

/** What a player could try, whether it is allowed or not. */
function candidates(state: GameState, player: PlayerId): Action[] {
  const { hand, combat } = state.players.find((p) => p.id === player) ?? {
    hand: [],
    combat: 0,
  };
  const inPlay = state.players.flatMap((p) => p.inPlay.map((c) => c.id));
  return [
    ...hand.map((card): Action => ({ type: "playCard", card })),
    ...cardsOnOffer(state).map((card): Action => ({ type: "acquire", card })),
    ...inPlay.flatMap((card): Action[] => [
      { type: "useAbility", card, ability: "primary" },
      { type: "useAbility", card, ability: "ally" },
      { type: "useAbility", card, ability: "scrap" },
      { type: "attackBase", card },
    ]),
    ...state.players.map(({ id }): Action => {
      // What is listed: a last attack takes no more than is left.
      const amount = Math.min(combat, sideOf(state, id).authority);
      return { type: "attackPlayer", target: id, amount };
    }),
    { type: "playAll" },
    { type: "endTurn" },
    { type: "postpone" },
    { type: "confirm" },
    ...(state.choice ? answers(state, state.choice) : []),
  ];
}

test("legal actions and applyAction agree on what is allowed", () => {
  const met = new Set<Choice["kind"]>();
  for (const seed of seeds(10)) {
    const states = [newGame(seed)];
    simulate(seed, BOTH_RANDOM, (state) => states.push(state));
    const sampled = states.filter(
      (state, index) => state.choice || index % 10 === 0,
    );
    for (const state of sampled) {
      if (state.choice) met.add(state.choice.kind);
      for (const { id } of state.players) {
        const legal = legalActions(state, id);
        for (const action of candidates(state, id)) {
          const allowed = applyAction(state, id, action).ok;
          const listed = legal.some((a) => isDeepStrictEqual(a, action));
          expect({ seed, id, action, allowed }).toEqual({
            seed,
            id,
            action,
            allowed: listed,
          });
        }
      }
    }
  }
  expect([...met]).toEqual(expect.arrayContaining(["pickCards", "option"]));
});

test("a refused action stops the simulation, and says which", () => {
  const confirm = (): Action => ({ type: "confirm" });
  expect(() => simulate(7, { "0": confirm, "1": confirm })).toThrow(
    /Seed 7: \{"type":"confirm"\}.*There is no choice to answer/,
  );
});

test("a simulation stops after its last turn", () => {
  const { state } = simulate(1, BOTH_RANDOM, undefined, 3);
  expect(state.turn.number).toBe(4);
  expect(state.result).toBeNull();
});

describe("checkInvariants rejects", () => {
  test.each([
    ["cards", /still holds cards/],
    ["nothing left, but the turn", /still plays/],
  ])("a player who is out with %s", (left, message) => {
    const state = newGame(1, 3);
    const out = state.turn.active;
    sideOf(state, out).authority = 0;
    if (left !== "cards") {
      const loser = player(state, out);
      state.scrapHeap.push(...loser.hand, ...loser.deck);
      loser.hand = [];
      loser.deck = [];
    }
    expect(() => checkInvariants(state)).toThrow(message);
  });

  const broken: [string, (state: GameState) => void, RegExp][] = [
    ["a missing card", (s) => s.tradeDeck.pop(), /110 cards/],
    ["a doubled card", (s) => (s.tradeDeck[0] = "scout#1"), /110 cards/],
    ["a sixth trade row slot", (s) => s.tradeRow.push(null), /5 slots/],
    [
      "an effect queued without a choice",
      (s) =>
        s.queue.push({
          player: "0",
          source: "scout#1",
          ability: "primary",
          effect: { kind: "draw", amount: 1 },
          first: true,
        }),
      /queued without a choice/,
    ],
    [
      "negative authority",
      (s) => s.sides.forEach((x) => (x.authority = -1)),
      /authority/,
    ],
    ["half a trade", (s) => s.players.forEach((p) => (p.trade = 0.5)), /Trade/],
    ["a stopped Play all", (s) => (s.turn.playAll = []), /Play all/],
  ];

  test.each(broken)("%s", (_, breakIt, message) => {
    const state = newGame(1);
    checkInvariants(state);
    breakIt(state);
    expect(() => checkInvariants(state)).toThrow(message);
  });
});
