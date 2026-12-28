import { describe, expect, test } from "vitest";
import allCards from "../../data/cards.json";
import { CARD_DEFS, cardDef, defOf } from "../../src/engine/cards";
import type { AbilityKind, Effect } from "../../src/engine/types";

const core = allCards.filter((c) => c.set === "Core Set");

const abilities: [string, AbilityKind, Effect[]][] = [
  [
    "battlePod",
    "primary",
    [
      { kind: "gainCombat", amount: 4 },
      {
        kind: "scrapCards",
        from: ["tradeRow"],
        max: 1,
        optional: true,
        drawPerCard: false,
      },
    ],
  ],
  [
    "blobDestroyer",
    "ally",
    [
      { kind: "destroyBase" },
      {
        kind: "scrapCards",
        from: ["tradeRow"],
        max: 1,
        optional: true,
        drawPerCard: false,
      },
    ],
  ],
  [
    "blobWorld",
    "primary",
    [
      {
        kind: "chooseOne",
        options: [
          [{ kind: "gainCombat", amount: 5 }],
          [{ kind: "drawPerBlobPlayed" }],
        ],
      },
    ],
  ],
  [
    "brainWorld",
    "primary",
    [
      {
        kind: "scrapCards",
        from: ["hand", "discard"],
        max: 2,
        optional: true,
        drawPerCard: true,
      },
    ],
  ],
  [
    "junkyard",
    "primary",
    [
      {
        kind: "scrapCards",
        from: ["hand", "discard"],
        max: 1,
        optional: false,
        drawPerCard: false,
      },
    ],
  ],
  [
    "machineBase",
    "primary",
    [
      { kind: "draw", amount: 1 },
      {
        kind: "scrapCards",
        from: ["hand"],
        max: 1,
        optional: false,
        drawPerCard: false,
      },
    ],
  ],
  [
    "recyclingStation",
    "primary",
    [
      {
        kind: "chooseOne",
        options: [
          [{ kind: "gainTrade", amount: 1 }],
          [{ kind: "discardThenDraw", max: 2 }],
        ],
      },
    ],
  ],
  [
    "battlecruiser",
    "scrap",
    [{ kind: "draw", amount: 1 }, { kind: "destroyBase" }],
  ],
  [
    "embassyYacht",
    "primary",
    [
      { kind: "gainAuthority", amount: 3 },
      { kind: "gainTrade", amount: 2 },
      {
        kind: "ifBases",
        atLeast: 2,
        effects: [{ kind: "draw", amount: 2 }],
      },
    ],
  ],
];

describe("card data", () => {
  test("there are 49 different cards and 80 trade cards", () => {
    expect(CARD_DEFS).toHaveLength(49);
    expect(new Set(CARD_DEFS.map((c) => c.id)).size).toBe(49);
    const basic = ["scout", "viper", "explorer"];
    expect(
      CARD_DEFS.filter((c) => !basic.includes(c.id)).reduce(
        (n, c) => n + c.quantity,
        0,
      ),
    ).toBe(80);
  });

  test.each(core)("$label matches cards.json", (json) => {
    expect(cardDef(json.name)).toMatchObject({
      name: json.label,
      faction: json.faction,
      type: json.type.toLowerCase(),
      cost: Number(json.cost || 0),
      quantity: Number(json.qty),
      defense: Number.parseInt(json.defense || "0", 10),
      outpost: json.defense.includes("Outpost"),
    });
  });

  test.each(abilities)("%s %s", (id, ability, effects) => {
    expect(cardDef(id)[ability]).toEqual(effects);
  });

  test("a card copy resolves to its definition", () => {
    expect(defOf("blobWorld#1")).toBe(cardDef("blobWorld"));
  });

  test("an unknown card throws", () => {
    expect(() => cardDef("nope")).toThrow("nope");
    expect(() => cardDef("toString")).toThrow("toString");
    expect(() => defOf("nope#1")).toThrow("nope");
    expect(() => defOf("scout")).toThrow("scout");
  });
});
