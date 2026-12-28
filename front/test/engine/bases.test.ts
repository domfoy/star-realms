import { expect, test } from "vitest";
import { needsDecision } from "../../src/engine/abilities";
import { applyAction } from "../../src/engine/actions";
import { CARD_DEFS } from "../../src/engine/cards";
import type { Action } from "../../src/engine/types";
import { act, find, game, player } from "./helpers";

const endTurns: Action[] = [{ type: "endTurn" }, { type: "endTurn" }];

test("a base without a choice gives its primary ability when played, then again at the start of each turn", () => {
  const s0 = game({ hand: ["warWorld"] });
  const card = find(s0, "warWorld");
  const played = act(s0, { type: "playCard", card });
  expect(player(played, "0").combat).toBe(3);
  expect(player(played, "0").inPlay[0]?.abilities.primary).toBe("used");
  const again = applyAction(played, "0", {
    type: "useAbility",
    card,
    ability: "primary",
  });
  expect(again).toEqual({
    ok: false,
    reason: "This ability has already been used",
  });
  const back = act(played, ...endTurns);
  expect(player(back, "0").combat).toBe(3);
  expect(player(back, "0").inPlay).toHaveLength(1);
  expect(player(back, "0").inPlay[0]?.abilities.primary).toBe("used");
  expect(player(act(back, ...endTurns), "0").combat).toBe(3);
});

test("a base with a choice does nothing until it is used", () => {
  const s0 = game({ hand: ["barterWorld"] });
  const s = act(s0, { type: "playCard", card: find(s0, "barterWorld") });
  expect(s.choice).toBeNull();
  expect(player(s, "0").trade).toBe(0);
  expect(player(s, "0").inPlay[0]?.abilities.primary).toBe("available");
});

test("every ability of a base is fresh again at its owner's turn", () => {
  const s0 = game({ bases: ["theHive", "battleStation"] });
  for (const card of player(s0, "0").inPlay) {
    card.abilities.ally = card.abilities.ally === "none" ? "none" : "used";
    card.offered = true;
  }
  const s = act(s0, ...endTurns);
  expect(player(s, "0").inPlay).toMatchObject([
    {
      offered: false,
      abilities: { primary: "used", ally: "waiting", scrap: "none" },
    },
    {
      offered: false,
      abilities: { primary: "none", ally: "none", scrap: "available" },
    },
  ]);
});

test("any base can be played and can start a turn", () => {
  // Central Office is left out: its "next ship on top" effect is not supported
  // yet.
  const bases = CARD_DEFS.filter(
    (d) => d.type === "base" && d.id !== "centralOffice",
  );
  for (const def of bases) {
    const s0 = game({ hand: [def.id] });
    const card = find(s0, def.id);
    const s = act(s0, { type: "playCard", card }, ...endTurns);
    expect(player(s, "0").inPlay.map((c) => c.id)).toEqual([card]);
  }
});

test("a decision is needed by choices, also when they depend on bases", () => {
  expect(needsDecision([{ kind: "gainCombat", amount: 1 }])).toBe(false);
  expect(needsDecision([{ kind: "destroyBase" }])).toBe(true);
  expect(
    needsDecision([
      { kind: "ifBases", atLeast: 2, effects: [{ kind: "copyShip" }] },
    ]),
  ).toBe(true);
  expect(
    needsDecision([
      {
        kind: "ifBases",
        atLeast: 2,
        effects: [{ kind: "draw", amount: 2 }],
      },
    ]),
  ).toBe(false);
});
