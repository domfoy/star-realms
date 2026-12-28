import { expect, test } from "vitest";
import { applyAction } from "../../src/engine/actions";
import { rulesOf } from "../../src/engine/modes/standard";
import { createGame } from "../../src/engine/setup";
import type { Action } from "../../src/engine/types";
import { act, allCards, find, game, player } from "./helpers";

test("p.3: a ship's primary ability happens when it is played", () => {
  const s0 = game({ hand: ["cutter"] });
  const s = act(s0, { type: "playCard", card: find(s0, "cutter") });
  expect(player(s, "0")).toMatchObject({ trade: 2, hand: [] });
  expect(s.sides[0]?.authority).toBe(54);
});

test("playing a card reports it, then what it gives", () => {
  const s0 = game({ hand: ["corvette"], deck: ["scout"] });
  const card = find(s0, "corvette");
  expect(applyAction(s0, "0", { type: "playCard", card })).toMatchObject({
    ok: true,
    events: [
      { type: "played", player: "0", card },
      {
        type: "gained",
        player: "0",
        source: card,
        resource: "combat",
        amount: 1,
      },
      { type: "drew", player: "0", count: 1 },
    ],
  });
});

test("a base in play is counted by Embassy Yacht, two are needed", () => {
  const cardsDrawn = (bases: string[]) => {
    const s0 = game({
      hand: ["embassyYacht"],
      deck: ["scout", "viper"],
      bases,
    });
    const s = act(s0, { type: "playCard", card: find(s0, "embassyYacht") });
    return player(s, "0").hand.length;
  };
  expect(cardsDrawn(["blobWheel"])).toBe(0);
  expect(cardsDrawn(["blobWheel", "warWorld"])).toBe(2);
});

test("p.5: ending the turn discards hand and ships, clears pools and draws 5", () => {
  const s0 = game({
    hand: ["scout", "viper"],
    deck: ["scout", "scout", "scout", "scout", "scout", "viper"],
  });
  const s = act(
    s0,
    { type: "playCard", card: find(s0, "scout") },
    { type: "endTurn" },
  );
  expect(player(s, "0")).toMatchObject({ trade: 0, combat: 0, inPlay: [] });
  expect(player(s, "0").hand).toHaveLength(5);
  expect(player(s, "0").discard).toHaveLength(2);
  expect(s.turn).toMatchObject({ active: "1", number: 2 });
});

test("bases stay in play at the end of the turn", () => {
  const s0 = game({ hand: ["warWorld", "scout"] });
  const s = act(
    s0,
    { type: "playCard", card: find(s0, "warWorld") },
    { type: "playCard", card: find(s0, "scout") },
    { type: "endTurn" },
  );
  expect(player(s, "0").inPlay.map((c) => c.id)).toEqual([
    find(s0, "warWorld"),
  ]);
});

test("the turn comes back to the first player", () => {
  const s = act(game(), { type: "endTurn" }, { type: "endTurn" });
  expect(s.turn).toMatchObject({ active: "0", number: 3 });
});

test("p.5: an empty deck is refilled from the discard pile in the middle of a draw", () => {
  const s0 = game({
    deck: ["scout", "scout", "scout"],
    discard: ["viper", "viper", "viper", "viper"],
  });
  const s = act(s0, { type: "endTurn" });
  expect(player(s, "0").hand).toHaveLength(5);
  expect(player(s, "0").deck).toHaveLength(2);
  expect(player(s, "0").discard).toEqual([]);
  expect(player(s, "0").hand.slice(0, 3)).toEqual(player(s0, "0").deck);
  expect(s.rng).not.toBe(s0.rng);
});

test("drawing with nothing left draws nothing", () => {
  const s0 = game({ hand: ["corvette"] });
  const s = act(s0, { type: "playCard", card: find(s0, "corvette") });
  expect(player(s, "0").hand).toEqual([]);
});

test("a refused action explains itself and changes nothing", () => {
  const s0 = game({ hand: ["scout"] });
  const before = structuredClone(s0);
  expect(applyAction(s0, "1", { type: "endTurn" })).toEqual({
    ok: false,
    reason: "It is not your turn",
  });
  expect(s0).toEqual(before);
});

test("an accepted action does not change its input", () => {
  const s0 = game({ hand: ["cutter"], deck: ["scout"] });
  const before = structuredClone(s0);
  act(s0, { type: "playCard", card: find(s0, "cutter") }, { type: "endTurn" });
  expect(s0).toEqual(before);
});

test("only a card in hand can be played", () => {
  const s0 = game({ discard: ["scout"], enemyHand: ["viper"] });
  for (const card of [find(s0, "scout"), find(s0, "viper"), "nonsense"]) {
    expect(applyAction(s0, "0", { type: "playCard", card })).toEqual({
      ok: false,
      reason: "This card is not in your hand",
    });
  }
});

test("actions that are not supported yet are refused, not thrown", () => {
  const s0 = game({ combat: 5, bases: ["blobWheel"] });
  const card = find(s0, "blobWheel");
  const actions: Action[] = [
    { type: "playAll" },
    { type: "confirm" },
    { type: "postpone" },
    { type: "attackBase", card },
    { type: "attackPlayer", target: "1", amount: 5 },
    { type: "useAbility", card, ability: "scrap" },
    { type: "pickCards", cards: [card] },
    { type: "pickOption", index: 0 },
    { type: "pickPlayer", player: "1" },
    { type: "pickDestination", to: "deck" },
  ];
  for (const action of actions) {
    expect(applyAction(s0, "0", action)).toEqual({
      ok: false,
      reason: "This action is not possible yet",
    });
  }
});

test("no card is lost or duplicated by playing, buying and ending turns", () => {
  const s0 = game({
    hand: ["cutter", "corvette", "warWorld"],
    deck: ["scout"],
    discard: ["viper", "scout"],
    tradeRow: ["ram", "scout"],
    trade: 1,
  });
  const cards = allCards(s0).sort();
  const actions: Action[] = [
    { type: "playCard", card: find(s0, "corvette") },
    { type: "playCard", card: find(s0, "warWorld") },
    { type: "playCard", card: find(s0, "cutter") },
    { type: "acquire", card: find(s0, "ram") },
    { type: "endTurn" },
    { type: "endTurn" },
  ];
  let s = s0;
  for (const action of actions) {
    s = act(s, action);
    expect(allCards(s).sort()).toEqual(cards);
  }
});

test("the rules hold for more than two players, and skip the defeated", () => {
  const s = createGame({ mode: "standard", playerIds: ["0", "1", "2"] }, 7);
  const rules = rulesOf("standard");
  s.turn.active = "2";
  expect(rules.nextPlayer(s)).toBe("0");
  expect(rules.attackTargets(s, "2")).toEqual(["0", "1"]);
  const defeat = (seat: number) =>
    s.sides.forEach((side, i) => i === seat && (side.authority = -3));
  defeat(0);
  expect(rules.nextPlayer(s)).toBe("1");
  expect(rules.attackTargets(s, "2")).toEqual(["1"]);
  expect(rules.winners(s)).toBeNull();
  defeat(1);
  expect(rules.winners(s)).toEqual(["2"]);
});
