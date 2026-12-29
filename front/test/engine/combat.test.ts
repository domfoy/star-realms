import { expect, test } from "vitest";
import { applyAction } from "../../src/engine/actions";
import { attackablePlayers, targetableBases } from "../../src/engine/targets";
import { act, find, game, player } from "./helpers";

const outpostRefusal = { ok: false, reason: "An outpost is in the way" };

test("p.5: an outpost protects its owner", () => {
  const s = game({ combat: 9, enemyBases: ["warWorld"] });
  expect(
    applyAction(s, "0", { type: "attackPlayer", target: "1", amount: 9 }),
  ).toEqual(outpostRefusal);
});

test("p.5: an outpost protects the other bases", () => {
  const s = game({ combat: 9, enemyBases: ["warWorld", "blobWheel"] });
  const card = find(s, "blobWheel");
  expect(applyAction(s, "0", { type: "attackBase", card })).toEqual(
    outpostRefusal,
  );
});

test("p.5: only outposts can be targeted while there is one", () => {
  const s = game({ enemyBases: ["warWorld", "blobWheel"] });
  expect(attackablePlayers(s, "0")).toEqual([]);
  expect(targetableBases(s, "0")).toEqual([find(s, "warWorld")]);
});

test("without an outpost, the player and every base can be targeted", () => {
  const s = game({ bases: ["warWorld"], enemyBases: ["blobWheel", "theHive"] });
  expect(attackablePlayers(s, "0")).toEqual(["1"]);
  expect(targetableBases(s, "0")).toEqual([
    find(s, "blobWheel"),
    find(s, "theHive"),
  ]);
});

test("a normal base does not protect its owner", () => {
  const s0 = game({ combat: 5, enemyBases: ["blobWheel"] });
  const s = act(s0, { type: "attackPlayer", target: "1", amount: 5 });
  expect(s.sides[1]?.authority).toBe(45);
  expect(player(s, "0").combat).toBe(0);
  expect(s.result).toBeNull();
});

test("destroying a base costs its defense and sends it to its owner's discard pile", () => {
  const s0 = game({ combat: 7, enemyBases: ["theHive"] });
  const card = find(s0, "theHive");
  const result = applyAction(s0, "0", { type: "attackBase", card });
  expect(result).toMatchObject({
    ok: true,
    events: [{ type: "baseDestroyed", player: "1", card, by: "0" }],
  });
  const s = act(s0, { type: "attackBase", card });
  expect(player(s, "0").combat).toBe(2);
  expect(player(s, "1").inPlay).toEqual([]);
  expect(player(s, "1").discard).toEqual([card]);
});

test("a base cannot be attacked with too little combat", () => {
  const s = game({ combat: 4, enemyBases: ["theHive"] });
  const before = structuredClone(s);
  const card = find(s, "theHive");
  expect(applyAction(s, "0", { type: "attackBase", card })).toEqual({
    ok: false,
    reason: "Not enough combat",
  });
  expect(s).toEqual(before);
});

test("only an enemy base in play can be attacked", () => {
  const s = game({ combat: 9, bases: ["blobWheel"], enemyHand: ["theHive"] });
  for (const card of [find(s, "blobWheel"), find(s, "theHive"), "nonsense"]) {
    expect(applyAction(s, "0", { type: "attackBase", card })).toEqual({
      ok: false,
      reason: "This base cannot be attacked",
    });
  }
});

test("only an opponent can be attacked", () => {
  const s = game({ combat: 9 });
  for (const target of ["0", "nobody"]) {
    expect(
      applyAction(s, "0", { type: "attackPlayer", target, amount: 1 }),
    ).toEqual({ ok: false, reason: "This player cannot be attacked" });
  }
});

test.each([0, -20, 1.5, 11])(
  "attacking for %d with 10 combat is refused",
  (amount) => {
    expect(
      applyAction(game({ combat: 10 }), "0", {
        type: "attackPlayer",
        target: "1",
        amount,
      }).ok,
    ).toBe(false);
  },
);

test("a player at 0 authority loses at once", () => {
  const s = act(game({ combat: 60 }), {
    type: "attackPlayer",
    target: "1",
    amount: 60,
  });
  expect(s.result).toEqual({ winners: ["0"] });
  for (const actor of ["0", "1"]) {
    expect(applyAction(s, actor, { type: "endTurn" })).toEqual({
      ok: false,
      reason: "The game is over",
    });
  }
});

test("the winning attack reports the attack, then the winner", () => {
  const s = game({ combat: 50 });
  expect(
    applyAction(s, "0", { type: "attackPlayer", target: "1", amount: 50 }),
  ).toMatchObject({
    events: [
      { type: "attacked", player: "0", target: "1", amount: 50, after: 0 },
      { type: "won", players: ["0"] },
    ],
  });
});
