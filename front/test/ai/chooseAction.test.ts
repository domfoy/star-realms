import { describe, expect, test } from "vitest";
import { chooseAction } from "../../src/ai/chooseAction";
import { viewFor } from "../../src/engine";
import type { Action, GameState } from "../../src/engine";
import { act, find, freeForAll, game, player } from "../engine/helpers";

function choose(state: GameState): Action {
  const view = viewFor(state, state.choice?.player ?? state.turn.active);
  const action = chooseAction(view);
  expect(view.legal).toContainEqual(action);
  return action;
}

/** Plays the whole hand through "Play all", until a choice or the end of it. */
function playAll(state: GameState): GameState {
  return act(state, { type: "playAll" });
}

function setAuthority(state: GameState, seat: number, value: number): void {
  const side = state.sides[seat];
  if (!side) throw new Error(`No side ${seat}`);
  side.authority = value;
}

const picked = (state: GameState, ...defIds: string[]): Action => ({
  type: "pickCards",
  cards: defIds.map((id) => find(state, id)),
});

test("it throws when there is nothing it may do", () => {
  expect(() => chooseAction(viewFor(game(), "1"))).toThrow(/no legal action/);
});

test("the same view gives the same action", () => {
  const view = viewFor(game({ trade: 5 }), "0");
  expect(chooseAction(view)).toEqual(chooseAction(structuredClone(view)));
});

describe("pending choices", () => {
  test("it scraps a Viper before a Scout", () => {
    const state = playAll(
      game({ hand: ["tradeBot"], discard: ["scout", "viper", "cutter"] }),
    );
    expect(choose(state)).toEqual(picked(state, "viper"));
  });

  test("it scraps a Scout when there is no Viper", () => {
    const state = playAll(
      game({ hand: ["tradeBot"], discard: ["cutter", "scout"] }),
    );
    expect(choose(state)).toEqual(picked(state, "scout"));
  });

  test("it scraps nothing rather than a card that is worth keeping", () => {
    const state = playAll(
      game({ hand: ["tradeBot"], discard: ["explorer", "cutter"] }),
    );
    expect(choose(state)).toEqual({ type: "pickCards", cards: [] });
  });

  test("forced to scrap, it gives up its cheapest card", () => {
    const state = playAll(
      game({ bases: ["junkyard"], discard: ["ram", "tradeBot", "cutter"] }),
    );
    expect(choose(state)).toEqual(picked(state, "tradeBot"));
  });

  test("with two scraps, it takes two Vipers or Scouts", () => {
    const state = playAll(
      game({ bases: ["brainWorld"], discard: ["scout", "cutter", "viper"] }),
    );
    const action = choose(state);
    if (action.type !== "pickCards") throw new Error("not a pick");
    expect(action.cards.toSorted()).toEqual(
      [find(state, "scout"), find(state, "viper")].toSorted(),
    );
  });

  test("it leaves the trade row alone", () => {
    const state = playAll(
      game({ hand: ["battlePod"], tradeRow: ["cutter", "ram"] }),
    );
    expect(choose(state)).toEqual({ type: "pickCards", cards: [] });
  });

  test("forced to discard, it gives up its cheapest cards, Vipers first", () => {
    const state = game({ enemyHand: ["cutter", "scout", "viper", "ram"] });
    player(state, "1").pendingDiscards = 2;
    const next = act(state, { type: "endTurn" });
    const action = choose(next);
    if (action.type !== "pickCards") throw new Error("not a pick");
    expect(action.cards.toSorted()).toEqual(
      [find(next, "scout"), find(next, "viper")].toSorted(),
    );
  });

  test("it destroys the most expensive base", () => {
    const state = playAll(
      game({
        hand: ["missileMech"],
        enemyBases: ["blobWheel", "theHive", "barterWorld"],
      }),
    );
    expect(choose(state)).toEqual(picked(state, "theHive"));
  });

  test.each([
    ["trade while it has things to buy", 50, 50, 0],
    ["combat when that wins this turn", 5, 50, 1],
  ])("it picks %s", (_, enemyAuthority, ownAuthority, index) => {
    const state = game({ hand: ["patrolMech"] });
    setAuthority(state, 0, ownAuthority);
    setAuthority(state, 1, enemyAuthority);
    expect(choose(playAll(state))).toEqual({ type: "pickOption", index });
  });

  test.each([
    [14, 0],
    [15, 1],
  ])("at %i authority it picks option %i of Barter World", (value, index) => {
    const state = game({ bases: ["barterWorld"] });
    setAuthority(state, 0, value);
    expect(choose(playAll(state))).toEqual({ type: "pickOption", index });
  });

  test("it picks combat once everything on offer is affordable", () => {
    const state = game({
      hand: ["patrolMech"],
      tradeRow: ["cutter"],
      trade: 9,
    });
    expect(choose(playAll(state))).toEqual({ type: "pickOption", index: 1 });
  });

  test("it takes the most expensive ship for free", () => {
    const state = playAll(
      game({
        hand: ["blobCarrier", "blobFighter"],
        tradeRow: ["cutter", "battleBlob", "blobWorld", "ram"],
      }),
    );
    expect(choose(state)).toEqual(picked(state, "battleBlob"));
  });

  test("it copies the most expensive ship", () => {
    const state = playAll(
      game({ hand: ["cutter", "dreadnaught", "stealthNeedle"] }),
    );
    expect(choose(state)).toEqual(picked(state, "dreadnaught"));
  });

  test("it puts a bought ship on top of its deck", () => {
    const allied = playAll(
      game({ hand: ["freighter", "cutter"], tradeRow: ["ram"] }),
    );
    const bought = act(allied, { type: "acquire", card: find(allied, "ram") });
    expect(choose(bought)).toEqual({ type: "pickDestination", to: "deck" });
  });

  test("it confirms the ability that Play all offers", () => {
    const state = playAll(game({ bases: ["machineBase"], hand: ["scout"] }));
    expect(choose(state)).toEqual({ type: "confirm" });
  });
});

test("it plays all while that is the main button", () => {
  const state = game({ hand: ["scout", "viper"], trade: 8, combat: 3 });
  expect(choose(state)).toEqual({ type: "playAll" });
});

describe("winning", () => {
  test("it attacks a player it can finish, before buying", () => {
    const state = game({ combat: 6, trade: 8, enemyBases: ["blobWheel"] });
    setAuthority(state, 1, 6);
    expect(choose(state)).toEqual({
      type: "attackPlayer",
      target: "1",
      amount: 6,
    });
  });

  test("it scraps for the combat that finishes a player", () => {
    const state = playAll(game({ hand: ["explorer"] }));
    setAuthority(state, 1, 2);
    expect(choose(state)).toEqual({
      type: "useAbility",
      card: find(state, "explorer"),
      ability: "scrap",
    });
  });

  test("it destroys the outpost in the way of the winning attack", () => {
    const state = game({
      combat: 10,
      trade: 8,
      enemyBases: ["battleStation"],
    });
    setAuthority(state, 1, 5);
    expect(choose(state)).toEqual({
      type: "attackBase",
      card: find(state, "battleStation"),
    });
  });

  test("it keeps its scrap abilities when they cannot finish", () => {
    const state = playAll(game({ hand: ["explorer"], tradeRow: [] }));
    state.turn.number = 11;
    expect(choose(state)).toEqual({ type: "endTurn" });
  });
});

describe("buying", () => {
  test("it buys the most expensive card it can afford", () => {
    const state = game({
      trade: 6,
      combat: 4,
      tradeRow: ["cutter", "battleBlob", "blobWorld", "ram"],
    });
    expect(choose(state)).toEqual({
      type: "acquire",
      card: find(state, "battleBlob"),
    });
  });

  test("between equal costs, it takes the faction it owns most of", () => {
    const state = game({
      trade: 2,
      discard: ["blobFighter", "cutter", "tradePod"],
      tradeRow: ["cutter", "battlePod"],
    });
    expect(choose(state)).toEqual({
      type: "acquire",
      card: find(state, "battlePod"),
    });
  });

  test.each([
    [10, "acquire"],
    [11, "endTurn"],
  ])("on turn %i, with only an Explorer to buy: %s", (turn, type) => {
    const state = game({ trade: 2, tradeRow: [] });
    state.turn.number = turn;
    expect(choose(state).type).toBe(type);
  });
});

describe("enemy bases", () => {
  test("it destroys the most expensive outpost it can afford", () => {
    const state = game({
      combat: 5,
      tradeRow: [],
      enemyBases: ["tradingPost", "royalRedoubt", "defenseCenter"],
    });
    expect(choose(state)).toEqual({
      type: "attackBase",
      card: find(state, "defenseCenter"),
    });
  });

  test("it scraps for the combat that destroys an outpost", () => {
    const state = game({
      bases: ["battleStation"],
      tradeRow: [],
      enemyBases: ["spaceStation"],
    });
    expect(choose(state)).toEqual({
      type: "useAbility",
      card: find(state, "battleStation"),
      ability: "scrap",
    });
  });

  test("it destroys a base that is not an outpost before attacking", () => {
    const state = game({
      combat: 6,
      tradeRow: [],
      enemyBases: ["blobWheel", "theHive"],
    });
    expect(choose(state)).toEqual({
      type: "attackBase",
      card: find(state, "theHive"),
    });
  });
});

describe("the end of the turn", () => {
  test("it attacks with all its combat", () => {
    const state = game({ combat: 4, tradeRow: [], enemyBases: ["theHive"] });
    expect(choose(state)).toEqual({
      type: "attackPlayer",
      target: "1",
      amount: 4,
    });
  });

  test("it ends the turn when there is nothing left to do", () => {
    const state = game({ tradeRow: [] });
    expect(choose(state)).toEqual({ type: "endTurn" });
  });
});

describe("scrap abilities that destroy a base", () => {
  const scrapOf = (state: GameState, defId: string): Action => ({
    type: "useAbility",
    card: find(state, defId),
    ability: "scrap",
  });

  test("it destroys an outpost it cannot afford", () => {
    const state = game({
      bases: ["portOfCall"],
      tradeRow: [],
      enemyBases: ["royalRedoubt"],
    });
    expect(choose(state)).toEqual(scrapOf(state, "portOfCall"));
  });

  test.each([
    // Trading Post's 3 combat, with 1 in hand, reaches the defense of 4.
    [["portOfCall", "tradingPost"], 1, "tradingPost", "tradingPost"],
    // Barter World and Battle Station together cost more than Port of Call.
    [
      ["portOfCall", "barterWorld", "battleStation"],
      0,
      "royalRedoubt",
      "portOfCall",
    ],
  ])(
    "with %j and %i combat against %s, it scraps %s",
    (bases, combat, outpost, scrapped) => {
      let state = game({
        bases,
        combat,
        tradeRow: [],
        enemyBases: [outpost],
      });
      state.turn.number = 11; // no Explorer to buy
      // The bases' own choices come first.
      while (["playAll", "pickOption"].includes(choose(state).type))
        state = act(state, choose(state));
      expect(choose(state)).toEqual(scrapOf(state, scrapped));
    },
  );

  test("it reads a copied card, and gives up the cheaper of the two", () => {
    const asked = playAll(
      game({
        hand: ["battlecruiser", "stealthNeedle"],
        tradeRow: [],
        enemyBases: ["royalRedoubt"],
      }),
    );
    const state = act(asked, picked(asked, "battlecruiser"));
    player(state, "0").combat = 0;
    expect(choose(state)).toEqual(scrapOf(state, "stealthNeedle"));
  });

  test("it opens the way to a win rather than pay for the outpost", () => {
    const state = game({
      bases: ["portOfCall"],
      combat: 6,
      tradeRow: [],
      enemyBases: ["royalRedoubt"],
    });
    setAuthority(state, 1, 5);
    expect(choose(state)).toEqual(scrapOf(state, "portOfCall"));
  });

  test("it then destroys the outpost", () => {
    const state = game({
      bases: ["portOfCall"],
      tradeRow: [],
      enemyBases: ["theHive", "royalRedoubt"],
    });
    const asked = act(state, scrapOf(state, "portOfCall"));
    expect(choose(asked)).toEqual(picked(asked, "royalRedoubt"));
  });

  test("it keeps them when no enemy outpost is in play", () => {
    const state = game({
      bases: ["portOfCall"],
      tradeRow: [],
      enemyBases: ["theHive"],
    });
    setAuthority(state, 1, 5);
    expect(choose(state)).toEqual({ type: "endTurn" });
  });
});

/** Plays the computer's turn out, and returns who won. */
function winnersAfterTurn(start: GameState): string[] | undefined {
  let state = start;
  while (!state.result && state.turn.number === start.turn.number)
    state = act(state, choose(state));
  return state.result?.winners;
}

describe("wins that take planning", () => {
  test.each([[["explorer", "patrolMech"]], [["patrolMech", "explorer"]]])(
    "with %j, it picks combat that a scrap completes",
    (hand) => {
      const state = game({ hand });
      setAuthority(state, 1, 7);
      expect(winnersAfterTurn(state)).toEqual(["0"]);
    },
  );

  test("it picks combat that wins once a scrap removes the outpost", () => {
    const state = game({
      bases: ["portOfCall"],
      hand: ["patrolMech"],
      enemyBases: ["royalRedoubt"],
    });
    setAuthority(state, 1, 5);
    expect(winnersAfterTurn(state)).toEqual(["0"]);
  });

  test.each([
    [6, ["royalRedoubt", "defenseCenter"]],
    // The outpost to scrap away is not the most expensive one.
    [5, ["warWorld", "battleStation"]],
  ])("with %i combat, it wins through %j", (combat, enemyBases) => {
    const state = game({
      bases: ["portOfCall"],
      combat,
      tradeRow: [],
      enemyBases,
    });
    setAuthority(state, 1, 1);
    expect(winnersAfterTurn(state)).toEqual(["0"]);
  });

  test("it gives up no more than the outpost needs", () => {
    const state = playAll(
      game({
        hand: ["explorer"],
        bases: ["battleStation"],
        combat: 2,
        tradeRow: [],
        enemyBases: ["spaceStation"],
      }),
    );
    state.turn.number = 11; // no Explorer to buy
    expect(choose(state)).toEqual({
      type: "useAbility",
      card: find(state, "explorer"),
      ability: "scrap",
    });
  });

  test("it gives up no more than the win needs", () => {
    const state = playAll(
      game({ hand: ["explorer"], bases: ["battleStation"], combat: 2 }),
    );
    setAuthority(state, 1, 4);
    expect(choose(state)).toEqual({
      type: "useAbility",
      card: find(state, "explorer"),
      ability: "scrap",
    });
  });
});

describe("several opponents", () => {
  const attack = (target: string, amount: number): Action => ({
    type: "attackPlayer",
    target,
    amount,
  });

  test("it attacks the leader, not the weakest", () => {
    const state = freeForAll(3, {
      combat: 3,
      tradeRow: [],
      authority: { "1": 20, "2": 40 },
    });
    expect(choose(state)).toEqual(attack("2", 3));
  });

  test("a tie goes to the next one in turn order", () => {
    const state = freeForAll(4, { first: "1", combat: 3, tradeRow: [] });
    expect(choose(state)).toEqual(attack("2", 3));
  });

  test("it goes round the table for a tie", () => {
    const state = freeForAll(3, { first: "2", combat: 3, tradeRow: [] });
    expect(choose(state)).toEqual(attack("0", 3));
  });

  test("it knocks out who it can, with no more than needed", () => {
    const state = freeForAll(3, {
      combat: 6,
      tradeRow: [],
      authority: { "1": 4, "2": 40 },
    });
    expect(choose(state)).toEqual(attack("1", 4));
  });

  test("a leader behind an outpost: the next one in the same order", () => {
    const state = freeForAll(4, {
      combat: 3,
      tradeRow: [],
      authority: { "1": 20, "2": 40, "3": 10 },
      basesOf: { "2": ["royalRedoubt"] },
    });
    expect(choose(state)).toEqual(attack("1", 3));
  });

  test.each([
    [20, "2"], // the leader
    [2, "1"], // the Imperial Fighter's 2 combat knocks them out
  ])(
    "a discard goes to the leader, or to who it can knock out (%i)",
    (authority, target) => {
      const state = playAll(
        freeForAll(3, {
          hand: ["imperialFighter"],
          authority: { "1": authority, "2": 40 },
        }),
      );
      expect(choose(state)).toEqual({ type: "pickPlayer", player: target });
    },
  );

  test("it destroys an outpost of the leader before a dearer one elsewhere", () => {
    const state = freeForAll(3, {
      combat: 5,
      tradeRow: [],
      authority: { "1": 20, "2": 40 },
      basesOf: { "1": ["defenseCenter"], "2": ["tradingPost"] },
    });
    expect(choose(state)).toEqual({
      type: "attackBase",
      card: find(state, "tradingPost"),
    });
  });

  test("it destroys an outpost elsewhere before a plain base of the leader", () => {
    const state = freeForAll(3, {
      combat: 5,
      tradeRow: [],
      authority: { "1": 20, "2": 40 },
      basesOf: { "1": ["tradingPost"], "2": ["theHive"] },
    });
    expect(choose(state)).toEqual({
      type: "attackBase",
      card: find(state, "tradingPost"),
    });
  });

  test("it destroys a plain base of the leader before a dearer one elsewhere", () => {
    const state = freeForAll(3, {
      combat: 5,
      tradeRow: [],
      authority: { "1": 20, "2": 40 },
      basesOf: { "1": ["theHive"], "2": ["blobWheel"] },
    });
    expect(choose(state)).toEqual({
      type: "attackBase",
      card: find(state, "blobWheel"),
    });
  });

  test("a leader behind an outpost: the plain base of the next target goes", () => {
    const state = freeForAll(4, {
      combat: 5,
      tradeRow: [],
      authority: { "1": 40, "2": 30, "3": 20 },
      basesOf: {
        "1": ["royalRedoubt"],
        "2": ["blobWheel"],
        "3": ["theHive"],
      },
    });
    expect(choose(state)).toEqual({
      type: "attackBase",
      card: find(state, "blobWheel"),
    });
  });

  test.each([
    // An outpost elsewhere goes before a plain base of the leader.
    [["tradingPost"], ["theHive"], "tradingPost"],
    // The leader's outpost goes before a dearer one elsewhere.
    [["defenseCenter"], ["tradingPost"], "tradingPost"],
  ])(
    "asked to destroy, with %j and the leader's %j, it takes %s",
    (other, leader, destroyed) => {
      const state = playAll(
        freeForAll(3, {
          hand: ["missileMech"],
          authority: { "1": 20, "2": 40 },
          basesOf: { "1": other, "2": leader },
        }),
      );
      expect(choose(state)).toEqual(picked(state, destroyed));
    },
  );

  test("it scraps for the leader's outpost before a weaker one elsewhere", () => {
    const state = freeForAll(3, {
      bases: ["portOfCall"],
      tradeRow: [],
      authority: { "1": 20, "2": 40 },
      basesOf: { "1": ["tradingPost"], "2": ["royalRedoubt"] },
    });
    const scrap = choose(state);
    expect(scrap).toEqual({
      type: "useAbility",
      card: find(state, "portOfCall"),
      ability: "scrap",
    });
    const asked = act(state, scrap);
    expect(choose(asked)).toEqual(picked(asked, "royalRedoubt"));
  });

  test("it destroys a base of the leader before a dearer one elsewhere", () => {
    const state = playAll(
      freeForAll(3, {
        hand: ["missileMech"],
        authority: { "1": 20, "2": 40 },
        basesOf: { "1": ["theHive"], "2": ["blobWheel"] },
      }),
    );
    expect(choose(state)).toEqual(picked(state, "blobWheel"));
  });

  test.each([
    [3, 15, "acquire"],
    [3, 16, "endTurn"],
    [6, 30, "acquire"],
    [6, 31, "endTurn"],
  ])(
    "with %i players on turn %i, with only an Explorer to buy: %s",
    (players, turn, type) => {
      const state = freeForAll(players, { trade: 2, tradeRow: [] });
      state.turn.number = turn;
      expect(choose(state).type).toBe(type);
    },
  );
});
