import { expect, test } from "vitest";
import { applyAction, defOf, viewFor } from "../../src/engine";
import type { Action, GameState } from "../../src/engine";
import { act, find, game, player } from "./helpers";

const playAll: Action = { type: "playAll" };
const later: Action = { type: "postpone" };
const pick = (...cards: string[]): Action => ({ type: "pickCards", cards });

/** Def ids of the cards in play, in the order they were played. */
function played(state: GameState): string[] {
  return state.turn.played.map(({ card }) => defOf(card).id);
}

test("plays the hand but not the cards drawn on the way", () => {
  const s = act(game({ hand: ["corvette", "scout"], deck: ["viper"] }), {
    type: "playAll",
  });
  expect(player(s, "0")).toMatchObject({ combat: 1, trade: 1 });
  expect(player(s, "0").hand.map((c) => defOf(c).id)).toEqual(["viper"]);
  expect(s.turn.playAll).toBeNull();
  expect(viewFor(s, "0").mainButton).toBe("playAll");
});

test("offers Junkyard before the hand is played, and only once", () => {
  const s1 = act(
    game({ hand: ["scout", "viper"], bases: ["junkyard"] }),
    playAll,
  );
  expect(s1.choice).toMatchObject({ purpose: "scrap", postponable: true });
  expect(player(s1, "0").hand).toHaveLength(2);
  const s2 = act(s1, later);
  expect(player(s2, "0")).toMatchObject({ hand: [], trade: 1, combat: 1 });
  expect(s2.turn.playAll).toBeNull();
  expect(viewFor(s2, "0").mainButton).toBe("attack");
});

test("a base answered with Later can still be used by clicking it", () => {
  const s0 = game({ hand: ["scout"], discard: ["viper"], bases: ["junkyard"] });
  const s = act(
    s0,
    playAll,
    later,
    { type: "useAbility", card: "junkyard#1", ability: "primary" },
    pick("viper#1"),
  );
  expect(s.scrapHeap).toEqual(["viper#1"]);
  expect(viewFor(s, "0").mainButton).toBe("endTurn");
});

test("a card scrapped by an earlier choice is not played", () => {
  const s0 = game({ hand: ["viper", "scout"], bases: ["junkyard"] });
  const s = act(s0, playAll, pick("viper#1"));
  expect(player(s, "0")).toMatchObject({ combat: 0, trade: 1, hand: [] });
  expect(s.scrapHeap).toEqual(["viper#1"]);
});

test("a card discarded then drawn again on the way is not played", () => {
  const s0 = game({ hand: ["viper", "scout"], bases: ["recyclingStation"] });
  const s = act(
    s0,
    playAll,
    { type: "pickOption", index: 1 },
    pick("viper#1", "scout#1"),
  );
  expect([...player(s, "0").hand].sort()).toEqual(["scout#1", "viper#1"]);
  expect(player(s, "0")).toMatchObject({ combat: 0, trade: 0 });
  expect(s.turn.playAll).toBeNull();
});

test("Machine Base asks before drawing", () => {
  const s0 = game({
    hand: ["scout"],
    deck: ["viper", "ram"],
    bases: ["machineBase"],
  });
  const s1 = act(s0, playAll);
  expect(s1.choice).toEqual({
    kind: "confirmAbility",
    ability: "primary",
    player: "0",
    source: "machineBase#1",
    postponable: true,
  });
  expect(player(s1, "0").hand).toEqual(["scout#1"]);
  const s2 = act(s1, { type: "confirm" });
  expect(s2.choice).toMatchObject({
    purpose: "scrap",
    eligible: ["scout#1", "viper#1"],
    postponable: false,
  });
  const s3 = act(s2, pick("scout#1"));
  expect(player(s3, "0")).toMatchObject({ hand: ["viper#1"], trade: 0 });
  expect(player(s3, "0").inPlay[0]?.abilities.primary).toBe("used");
});

test("Machine Base can wait, and then runs without confirmation", () => {
  const s0 = game({
    hand: ["scout"],
    deck: ["viper"],
    bases: ["machineBase"],
  });
  const s1 = act(s0, playAll, later);
  expect(s1).toMatchObject({ choice: null, queue: [] });
  expect(player(s1, "0")).toMatchObject({ hand: [], trade: 1 });
  expect(player(s1, "0").inPlay[0]?.abilities.primary).toBe("available");
  expect(viewFor(s1, "0").mainButton).toBe("endTurn");
  const s2 = act(s1, {
    type: "useAbility",
    card: "machineBase#1",
    ability: "primary",
  });
  expect(s2.choice).toMatchObject({ kind: "pickCards", purpose: "scrap" });
});

test("only the answers of a confirmation are accepted", () => {
  const s = act(game({ deck: ["viper"], bases: ["machineBase"] }), playAll);
  const refused: Action[] = [playAll, pick(), { type: "endTurn" }];
  for (const action of refused)
    expect(applyAction(s, "0", action).ok).toBe(false);
});

test("offers the bases that use the hand in a fixed order", () => {
  let s = act(
    game({
      hand: ["scout"],
      bases: ["recyclingStation", "junkyard", "brainWorld", "machineBase"],
    }),
    playAll,
  );
  const offered: (string | null | undefined)[] = [];
  while (s.choice) {
    expect(player(s, "0").hand).toHaveLength(1);
    offered.push(s.choice.source);
    s = act(s, later);
  }
  expect(offered).toEqual([
    "machineBase#1",
    "brainWorld#1",
    "junkyard#1",
    "recyclingStation#1",
  ]);
  expect(player(s, "0").hand).toEqual([]);
});

test("offers a Junkyard played from the hand before the ships are played", () => {
  const s0 = game({ hand: ["scout", "viper", "junkyard"] });
  const s1 = act(s0, playAll);
  expect(s1.choice).toMatchObject({
    source: "junkyard#1",
    eligible: ["scout#1", "viper#1"],
  });
  const s2 = act(s1, pick("scout#1"));
  expect(player(s2, "0")).toMatchObject({ hand: [], trade: 0, combat: 1 });
});

test("offers Barter World last", () => {
  const s0 = game({ hand: ["scout"], bases: ["barterWorld"] });
  const s1 = act(s0, playAll);
  expect(player(s1, "0")).toMatchObject({ hand: [], trade: 1 });
  expect(s1.choice).toMatchObject({ kind: "option", postponable: true });
  const s2 = act(s1, { type: "pickOption", index: 1 });
  expect(player(s2, "0").trade).toBe(3);
  expect(s2.turn.playAll).toBeNull();
});

test("offers the other bases in play order, once the hand is empty", () => {
  const s0 = game({
    hand: ["corvette"],
    deck: ["scout"],
    bases: ["tradingPost", "barterWorld"],
  });
  const s1 = act(s0, playAll);
  expect(s1.choice).toBeNull();
  expect(viewFor(s1, "0").mainButton).toBe("playAll");
  const s2 = act(s1, playAll);
  expect(s2.choice).toMatchObject({ source: "tradingPost#1" });
  const s3 = act(s2, later);
  expect(s3.choice).toMatchObject({ source: "barterWorld#1" });
  expect(act(s3, later)).toMatchObject({
    choice: null,
    turn: { playAll: null },
  });
});

test("a base used or put off by clicking it is not offered again", () => {
  const click: Action = {
    type: "useAbility",
    card: "barterWorld#1",
    ability: "primary",
  };
  const s0 = act(game({ bases: ["barterWorld"] }), click);
  const answers: Action[] = [later, { type: "pickOption", index: 0 }];
  for (const action of answers)
    expect(viewFor(act(s0, action), "0").mainButton).toBe("endTurn");
});

test("a base is offered again on its owner's next turn", () => {
  const endTurn: Action = { type: "endTurn" };
  const s1 = act(game({ bases: ["barterWorld"] }), playAll, later);
  expect(viewFor(s1, "0").mainButton).toBe("endTurn");
  const s2 = act(s1, endTurn, endTurn);
  expect(viewFor(s2, "0").mainButton).toBe("playAll");
});

test("skips a base that could do nothing", () => {
  for (const base of ["junkyard", "brainWorld", "machineBase"]) {
    const s = game({ bases: [base] });
    expect(viewFor(s, "0").mainButton).toBe("endTurn");
    expect(applyAction(s, "0", playAll)).toEqual({
      ok: false,
      reason: "There is nothing to play",
    });
  }
  const oneToDraw = game({ bases: ["machineBase"], deck: ["scout"] });
  expect(viewFor(oneToDraw, "0").mainButton).toBe("playAll");
  const oneToScrap = game({ bases: ["junkyard"], discard: ["scout"] });
  expect(viewFor(oneToScrap, "0").mainButton).toBe("playAll");
});

test("plays Embassy Yacht after the bases in hand", () => {
  const s0 = game({
    hand: ["embassyYacht", "blobWheel", "warWorld"],
    deck: ["scout", "viper"],
  });
  const s = act(s0, playAll);
  expect(player(s, "0").hand).toEqual(["scout#1", "viper#1"]);
});

test("plays bases, scrapping ships, other ships, Yacht, then Needle", () => {
  const s0 = game({
    hand: [
      "stealthNeedle",
      "embassyYacht",
      "viper",
      "scout",
      "patrolMech",
      "tradeBot",
      "warWorld",
    ],
  });
  let s = act(s0, playAll);
  while (s.choice) {
    const { choice } = s;
    if (choice.kind === "option") s = act(s, { type: "pickOption", index: 0 });
    else if (choice.kind === "pickCards" && choice.min > 0)
      s = act(s, pick(find(s, "viper")));
    else s = act(s, pick());
  }
  expect(played(s)).toEqual([
    "warWorld",
    "patrolMech",
    "tradeBot",
    "viper",
    "scout",
    "embassyYacht",
    "stealthNeedle",
  ]);
  expect(s.turn.playAll).toBeNull();
});
