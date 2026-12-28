import { expect, test } from "vitest";
import {
  abilityEffects,
  factionsOf,
  triggerAllies,
} from "../../src/engine/abilities";
import { applyAction } from "../../src/engine/actions";
import { cardDef } from "../../src/engine/cards";
import type { Action, InPlayCard } from "../../src/engine/types";
import { act, find, game, player } from "./helpers";

test("p.4: ally abilities trigger in either order", () => {
  for (const hand of [
    ["ram", "tradePod"],
    ["tradePod", "ram"],
  ]) {
    const s0 = game({ hand });
    const s = player(s0, "0").hand.reduce(
      (state, card) => act(state, { type: "playCard", card }),
      s0,
    );
    // ram 5+2, trade pod ally 2
    expect(player(s, "0")).toMatchObject({ combat: 9, trade: 3 });
  }
});

test("an ally ability triggers once per turn", () => {
  const s0 = game({
    hand: ["ram", "tradePod", "blobFighter"],
    deck: ["scout"],
  });
  const s = act(
    s0,
    { type: "playCard", card: find(s0, "ram") },
    { type: "playCard", card: find(s0, "tradePod") },
    { type: "playCard", card: find(s0, "blobFighter") },
  );
  expect(player(s, "0").combat).toBe(12);
  expect(player(s, "0").hand).toEqual(["scout#1"]);
  expect(player(s, "0").inPlay.map((c) => c.abilities.ally)).toEqual([
    "used",
    "used",
    "used",
  ]);
});

test("Unaligned cards are not allies", () => {
  const s0 = game({ hand: ["scout", "explorer"] });
  const s = act(
    s0,
    { type: "playCard", card: find(s0, "scout") },
    { type: "playCard", card: find(s0, "explorer") },
  );
  expect(player(s, "0")).toMatchObject({ trade: 3, combat: 0 });
  // Neither has an ally ability: pretend they do, to see that no ally is found.
  for (const card of player(s, "0").inPlay) card.abilities.ally = "waiting";
  triggerAllies(s);
  expect(player(s, "0").inPlay.map((c) => c.abilities.ally)).toEqual([
    "waiting",
    "waiting",
  ]);
});

test("a base in play is an ally for a ship", () => {
  const s0 = game({ bases: ["blobWheel"], hand: ["ram"] });
  const s = act(s0, { type: "playCard", card: find(s0, "ram") });
  expect(player(s, "0").combat).toBe(7);
});

test("bases that are allies trigger each other at the start of the turn", () => {
  const s0 = game({
    bases: ["blobWheel", "theHive"],
    deck: ["scout", "scout", "scout", "scout", "scout", "scout"],
  });
  const s = act(s0, { type: "endTurn" }, { type: "endTurn" });
  expect(player(s, "0").combat).toBe(4);
  // five cards at the end of turn 1, one more for The Hive's ally ability
  expect(player(s, "0").hand).toHaveLength(6);
  expect(player(s, "0").inPlay[1]?.abilities.ally).toBe("used");
});

test("Mech World makes every faction's ally abilities trigger", () => {
  const s0 = game({ bases: ["mechWorld"], hand: ["cutter"] });
  const s = act(s0, { type: "playCard", card: find(s0, "cutter") });
  expect(player(s, "0").combat).toBe(4);
});

test("Mech World is an ally, but adds no faction to other cards", () => {
  const s0 = game({ bases: ["mechWorld"], hand: ["cutter"] });
  const s = act(s0, { type: "playCard", card: find(s0, "cutter") });
  expect(player(s, "0").inPlay.map(factionsOf)).toEqual([
    ["Machine Cult"],
    ["Trade Federation"],
  ]);
});

test("a triggered ally ability stays when the other card leaves play", () => {
  const s0 = game({ bases: ["blobWheel"], hand: ["ram"] });
  const wheel = find(s0, "blobWheel");
  const s = act(
    s0,
    { type: "playCard", card: find(s0, "ram") },
    { type: "useAbility", card: wheel, ability: "scrap" },
  );
  expect(player(s, "0")).toMatchObject({ combat: 7, trade: 3 });
  expect(player(s, "0").inPlay[0]?.abilities.ally).toBe("used");
});

test("p.4: a scrap ability can be used after playing, and removes the card", () => {
  const s0 = game({ hand: ["ram"] });
  const ram = find(s0, "ram");
  const s = act(
    s0,
    { type: "playCard", card: ram },
    { type: "useAbility", card: ram, ability: "scrap" },
  );
  expect(player(s, "0")).toMatchObject({ combat: 5, trade: 3, inPlay: [] });
  expect(s.scrapHeap).toEqual([ram]);
});

test("a scrap ability cannot be used from the hand", () => {
  const s0 = game({ hand: ["ram"] });
  const action: Action = {
    type: "useAbility",
    card: find(s0, "ram"),
    ability: "scrap",
  };
  expect(applyAction(s0, "0", action)).toEqual({
    ok: false,
    reason: "This card is not in play",
  });
});

test("p.4: a scrapped Explorer returns to the Explorer pile", () => {
  const s0 = game({ hand: ["explorer"] });
  const explorer = find(s0, "explorer");
  const s = act(
    s0,
    { type: "playCard", card: explorer },
    { type: "useAbility", card: explorer, ability: "scrap" },
  );
  expect(player(s, "0")).toMatchObject({ combat: 2, trade: 2, inPlay: [] });
  expect(s.explorers).toHaveLength(s0.explorers.length + 1);
  expect(s.explorers).toContain(explorer);
  expect(s.scrapHeap).toEqual([]);
});

test("an ability that is not available is refused with a reason", () => {
  const s0 = game({ hand: ["ram", "warWorld"] });
  const ram = find(s0, "ram");
  const base = find(s0, "warWorld");
  const s = act(
    s0,
    { type: "playCard", card: ram },
    { type: "playCard", card: base },
  );
  const refusal = (action: Action) => {
    const result = applyAction(s, "0", action);
    return result.ok ? null : result.reason;
  };
  expect(refusal({ type: "useAbility", card: ram, ability: "ally" })).toBe(
    "This ability is waiting for an ally",
  );
  expect(refusal({ type: "useAbility", card: base, ability: "scrap" })).toBe(
    "This card has no such ability",
  );
  expect(refusal({ type: "useAbility", card: base, ability: "primary" })).toBe(
    "This ability has already been used",
  );
});

test("an ally ability left available can be used once", () => {
  const s0 = game({ hand: ["ram"] });
  const ram = find(s0, "ram");
  const played = act(s0, { type: "playCard", card: ram });
  for (const card of player(played, "0").inPlay)
    card.abilities.ally = "available";
  const s = act(played, { type: "useAbility", card: ram, ability: "ally" });
  expect(player(s, "0").combat).toBe(7);
  expect(player(s, "0").inPlay[0]?.abilities.ally).toBe("used");
});

test("a copying card has both factions and the copied abilities", () => {
  const needle: InPlayCard = {
    id: "stealthNeedle#1",
    copyOf: "ram",
    abilities: { primary: "used", ally: "waiting", scrap: "available" },
    offered: false,
  };
  expect(factionsOf(needle)).toEqual(["Machine Cult", "Blob"]);
  expect(abilityEffects(needle, "scrap")).toEqual(cardDef("ram").scrap);
});

test("Fleet HQ gives +1 combat only for ships played after it", () => {
  const s0 = game({ hand: ["scout", "fleetHq", "viper"] });
  const s = act(
    s0,
    { type: "playCard", card: find(s0, "scout") },
    { type: "playCard", card: find(s0, "fleetHq") },
    { type: "playCard", card: find(s0, "viper") },
  );
  // viper 1 + Fleet HQ 1, nothing for the scout
  expect(player(s, "0").combat).toBe(2);
});

test("Fleet HQ gives nothing for a base", () => {
  const s0 = game({ bases: ["fleetHq"], hand: ["battleStation"] });
  const s = act(s0, { type: "playCard", card: find(s0, "battleStation") });
  expect(player(s, "0").combat).toBe(0);
});

test("an opponent's Mech World and Fleet HQ give you nothing", () => {
  const s0 = game({ enemyBases: ["mechWorld", "fleetHq"], hand: ["cutter"] });
  const s = act(s0, { type: "playCard", card: find(s0, "cutter") });
  expect(player(s, "0").combat).toBe(0);
  expect(player(s, "0").inPlay[0]?.abilities.ally).toBe("waiting");
  expect(player(s, "1").combat).toBe(0);
});
