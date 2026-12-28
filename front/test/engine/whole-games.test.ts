import { isDeepStrictEqual } from "node:util";
import { describe, expect, test } from "vitest";
import { applyAction, legalActions } from "../../src/engine";
import type { Action, GameState, PlayerId } from "../../src/engine";
import { cardsOnOffer } from "../../src/engine/zones";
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

test("the same actions from the same seed give the same game", () => {
  for (const seed of seeds(10)) {
    const { state, actions } = simulate(seed, BOTH_RANDOM);
    expect(replay(seed, actions).at(-1)?.after).toEqual(state);
  }
});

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
      return { type: "attackPlayer", target: id, amount: combat };
    }),
    { type: "playAll" },
    { type: "endTurn" },
    { type: "postpone" },
    { type: "confirm" },
  ];
}

test("legal actions and applyAction agree on what is allowed", () => {
  for (const seed of seeds(10)) {
    const states = [newGame(seed)];
    simulate(seed, BOTH_RANDOM, (state) => states.push(state));
    for (const state of states.filter((_, index) => index % 10 === 0)) {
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
  const broken: [string, (state: GameState) => void, RegExp][] = [
    ["a missing card", (s) => s.tradeDeck.pop(), /110 cards/],
    ["a doubled card", (s) => (s.tradeDeck[0] = "scout#1"), /110 cards/],
    ["a short trade row", (s) => s.tradeRow.pop(), /110 cards|5 slots/],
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
