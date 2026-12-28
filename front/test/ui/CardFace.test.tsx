import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import type { CardDef, Effect } from "../../src/engine";
import { CARD_DEFS } from "../../src/engine/cards";
import { CardFace } from "../../src/ui/CardFace";
import { effectText } from "../../src/ui/cardText";

const kindOf = (def: CardDef) => (def.outpost ? "outpost" : def.type);

/** What must be readable for an effect: icons are named by their amount. */
function expected(effect: Effect): string[] {
  switch (effect.kind) {
    case "gainTrade":
      return [`${effect.amount} Trade`];
    case "gainCombat":
      return [`${effect.amount} Combat`];
    case "gainAuthority":
      return [`${effect.amount} Authority`];
    case "chooseOne":
      return effect.options.flat().flatMap(expected);
    default:
      return [effectText([effect])];
  }
}

/** The card's text, with each icon replaced by its name. */
function readable(element: Element): string {
  return [...element.childNodes]
    .map((node) => {
      if (!(node instanceof Element)) return node.textContent ?? "";
      if (node.getAttribute("aria-hidden") === "true") return "";
      return node.getAttribute("role") === "img"
        ? ` ${node.getAttribute("aria-label")} `
        : readable(node);
    })
    .join("");
}

test("there are 49 cards", () => {
  expect(CARD_DEFS).toHaveLength(49);
});

test.each(CARD_DEFS.map((def) => ({ def, name: def.name })))(
  "$name shows its name, cost, faction and abilities",
  ({ def }) => {
    render(<CardFace card={`${def.id}#1`} size="medium" />);
    const card = screen.getByRole("group", {
      name: `${def.name}, ${def.faction} ${kindOf(def)}, cost ${def.cost}`,
    });
    const inside = within(card);
    expect(inside.getByText(def.name)).toBeTruthy();
    expect(inside.getByText(`${def.faction} ${def.type}`)).toBeTruthy();
    expect(inside.getByRole("img", { name: `Cost ${def.cost}` })).toBeTruthy();
    const text = readable(card).toLowerCase();
    for (const effect of [...def.primary, ...def.ally, ...def.scrap])
      for (const part of expected(effect))
        expect(text).toContain(part.toLowerCase());
    expect(inside.queryAllByRole("img", { name: "Ally" })).toHaveLength(
      def.ally.length > 0 ? 1 : 0,
    );
    expect(inside.queryAllByRole("img", { name: "Scrap" })).toHaveLength(
      def.scrap.length > 0 ? 1 : 0,
    );
    const defense = inside.queryByRole("img", { name: /^Defense/ });
    expect(defense?.getAttribute("aria-label")).toBe(
      def.type === "base" ? `Defense ${def.defense}` : undefined,
    );
    expect(inside.queryAllByText("Outpost")).toHaveLength(def.outpost ? 1 : 0);
  },
);

test("bases without effects say what they do", () => {
  render(
    <>
      <CardFace card="mechWorld#1" size="medium" />
      <CardFace card="fleetHq#1" size="medium" />
    </>,
  );
  expect(screen.getByText("Counts as an ally for all factions.")).toBeTruthy();
  const fleetHq = screen.getByRole("group", { name: /^Fleet HQ/ });
  expect(readable(fleetHq)).toContain("Each ship you play adds  1 Combat ");
});

test("either/or shows 'or' between the options", () => {
  render(<CardFace card="tradingPost#1" size="medium" />);
  const card = screen.getByRole("group", { name: /^Trading Post/ });
  expect(readable(card)).toMatch(/1 Authority\s+or\s+1 Trade/);
});

test("a small card names what its icons stand for", () => {
  render(<CardFace card="commandShip#1" size="small" />);
  const icons = screen
    .getAllByRole("img")
    .map((icon) => icon.getAttribute("aria-label"));
  expect(icons).toEqual(
    expect.arrayContaining([
      "4 Authority",
      "5 Combat",
      "Draw two cards.",
      "Ally",
      "You may destroy target base.",
    ]),
  );
});

test.each([
  ["pick", ", can be picked"],
  ["attack", ", can be attacked"],
  ["scrap", ", scrap ability unused"],
  ["none", ""],
] satisfies ["pick" | "attack" | "scrap" | "none", string][])(
  "the %s glow is part of the name",
  (glow, suffix) => {
    render(<CardFace card="blobWheel#1" size="small" glow={glow} />);
    const name = `Blob Wheel, Blob base, cost 3${suffix}`;
    expect(screen.getByRole("group", { name })).toBeTruthy();
  },
);

test("only a card with something to do is a button", async () => {
  const onClick = vi.fn();
  render(
    <>
      <CardFace card="scout#1" size="medium" onClick={onClick} selected />
      <CardFace card="viper#1" size="medium" />
    </>,
  );
  const button = screen.getByRole("button", { name: /^Scout/ });
  expect(button.getAttribute("aria-pressed")).toBe("true");
  await userEvent.click(button);
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("button", { name: /^Viper/ })).toBeNull();
});
