import { readFileSync } from "node:fs";
import { screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { act, find, game, player } from "../engine/helpers";
import { viewMatch } from "../../src/match/match";
import { area, clickable, matchOf, names, showBoard } from "./helpers";

test("shows every part of the table", () => {
  const state = game({
    hand: ["scout", "viper"],
    deck: ["scout", "scout", "scout"],
    discard: ["cutter", "ram"],
    bases: ["blobWheel"],
    enemyHand: ["dreadnaught", "mothership", "flagship"],
    enemyBases: ["warWorld"],
    tradeRow: ["tradeBot", "freighter", "theHive", "corvette"],
    trade: 1,
    combat: 2,
  });
  player(state, "1").discard = ["patrolMech#1"];
  const played = act(state, { type: "playCard", card: find(state, "viper") });
  showBoard(played);

  expect(area("Your hand").getAllByRole("button")).toHaveLength(1);
  expect(area("Your bases").getByLabelText(/^Blob Wheel/)).toBeTruthy();
  expect(area("Bob's bases").getByLabelText(/^War World/)).toBeTruthy();
  expect(area("Played cards").getByLabelText(/^Viper/)).toBeTruthy();
  const row = area("Trade row");
  for (const name of [/^Trade Bot/, /^Freighter/, /^The Hive/, /^Corvette/])
    expect(row.getByLabelText(name)).toBeTruthy();
  expect(row.getAllByText("Empty")).toHaveLength(1);

  expect(names("group")).toEqual(
    expect.arrayContaining([
      "Bob's hand: 3 cards",
      "Explorer pile: 10 cards",
      `Trade deck: ${state.tradeDeck.length} cards`,
      "Your deck: 3 cards",
      "Your discard pile: 2 cards",
      "Bob's deck: 0 cards",
      "Bob's discard pile: 1 card",
      "Ann: 50 authority",
      "Bob: 50 authority",
    ]),
  );
  expect(names("img")).toEqual(
    expect.arrayContaining(["1 trade to spend", "3 combat to spend"]),
  );
  // The last card discarded is on top.
  const discard = screen.getByRole("group", { name: /^Your discard pile/ });
  expect(within(discard).getByLabelText(/^Ram/)).toBeTruthy();
  expect(within(discard).queryByLabelText(/^Cutter/)).toBeNull();
});

test("never names the cards in the opponent's hand", () => {
  showBoard(
    game({
      hand: ["scout"],
      enemyHand: ["dreadnaught", "mothership", "flagship"],
      tradeRow: ["tradeBot"],
    }),
  );
  expect(document.body.innerHTML).not.toMatch(
    /dreadnaught|mothership|flagship/i,
  );
});

test("clicking a card in hand plays it", async () => {
  const state = game({ hand: ["scout", "viper"] });
  const { act, user } = showBoard(state);
  await user.click(
    screen.getByRole("button", {
      name: "Viper, Unaligned ship, cost 0, can be picked",
    }),
  );
  expect(act.mock.calls).toEqual([[{ type: "playCard", card: "viper#1" }]]);
});

test("only affordable cards of the trade row can be clicked", () => {
  showBoard(game({ tradeRow: ["tradeBot", "freighter"], trade: 2 }));
  expect(names("button", area("Trade row"))).toEqual([
    "Trade Bot, Machine Cult ship, cost 1, can be picked",
  ]);
});

test.each([
  ["Trade Bot", /^tradeBot#/],
  ["Explorer", /^explorer#/],
])("clicking an affordable %s acquires it", async (name, id) => {
  const { act, user } = showBoard(
    game({ tradeRow: ["tradeBot", "freighter"], trade: 2 }),
  );
  await user.click(
    screen.getByRole("button", { name: new RegExp(`^${name}, `) }),
  );
  expect(act.mock.calls).toEqual([
    [{ type: "acquire", card: expect.stringMatching(id) }],
  ]);
});

test("clicking an enemy base that can be destroyed attacks it", async () => {
  const { act, user } = showBoard(
    game({ enemyBases: ["warWorld", "blobWheel", "brainWorld"], combat: 5 }),
  );
  // The outposts protect Blob Wheel; Brain World's defense is 6.
  const bases = area("Bob's bases");
  expect(names("button", bases)).toEqual([
    "War World, Star Empire outpost, cost 5, can be attacked",
  ]);
  await user.click(bases.getByRole("button"));
  expect(act.mock.calls).toEqual([
    [{ type: "attackBase", card: "warWorld#1" }],
  ]);
});

test("the opponent's panel glows when it can be attacked, and sends nothing", async () => {
  const { act, user } = showBoard(game({ combat: 3 }));
  const name = "Bob: 50 authority, can be attacked";
  const panel = screen.getByRole("group", { name });
  await user.click(panel);
  await user.click(within(panel).getByText("Bob"));
  await user.click(within(panel).getByRole("img", { name: "50 authority" }));
  expect(act).not.toHaveBeenCalled();
});

test("an outpost keeps the opponent's panel from glowing", () => {
  showBoard(game({ combat: 3, enemyBases: ["warWorld"] }));
  expect(screen.getByRole("group", { name: "Bob: 50 authority" })).toBeTruthy();
});

test("clicking a base with a choice uses its ability", async () => {
  const { act, user } = showBoard(
    game({ hand: ["scout"], bases: ["recyclingStation"] }),
  );
  await user.click(screen.getByRole("button", { name: /^Recycling Station/ }));
  expect(act.mock.calls).toEqual([
    [{ type: "useAbility", card: "recyclingStation#1", ability: "primary" }],
  ]);
});

test("clicking a card uses the ally ability that was postponed", async () => {
  const start = game({ hand: ["patrolMech", "tradeBot"], discard: ["scout"] });
  const state = act(
    start,
    { type: "playCard", card: "patrolMech#1" },
    { type: "pickOption", index: 0 },
    { type: "playCard", card: "tradeBot#1" },
    { type: "pickCards", cards: [] },
    { type: "postpone" },
  );
  const { act: sent, user } = showBoard(state);
  await user.click(
    screen.getByRole("button", {
      name: "Patrol Mech, Machine Cult ship, cost 4, can be picked",
    }),
  );
  expect(sent.mock.calls).toEqual([
    [{ type: "useAbility", card: "patrolMech#1", ability: "ally" }],
  ]);
});

test("a menu names each ability when one of them is a scrap", async () => {
  const { act, user } = showBoard(game({ bases: ["tradingPost"] }));
  await user.click(screen.getByRole("button", { name: /^Trading Post/ }));
  expect(act).not.toHaveBeenCalled();
  const menu = screen.getByRole("dialog", { name: "Trading Post abilities" });
  const items = within(menu)
    .getAllByRole("button")
    .map((item) => item.textContent);
  expect(items).toEqual([
    "Use: Add 1 Authority or add 1 Trade.",
    "Scrap: Add 3 Combat.",
  ]);
  await user.click(within(menu).getByRole("button", { name: /^Use/ }));
  expect(act.mock.calls).toEqual([
    [{ type: "useAbility", card: "tradingPost#1", ability: "primary" }],
  ]);
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("a lone scrap ability also asks through the menu", async () => {
  const { act, user } = showBoard(game({ bases: ["battleStation"] }));
  const card = screen.getByRole("button", { name: /^Battle Station/ });
  await user.click(card);
  expect(act).not.toHaveBeenCalled();
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(card);
  await user.click(card);
  await user.click(screen.getByRole("button", { name: /^Scrap:/ }));
  expect(act.mock.calls).toEqual([
    [{ type: "useAbility", card: "battleStation#1", ability: "scrap" }],
  ]);
});

test("the menu survives a new view with the same actions, not other ones", async () => {
  const state = game({ hand: ["scout"], bases: ["tradingPost"] });
  const { user, update } = showBoard(state);
  await user.click(screen.getByRole("button", { name: /^Trading Post/ }));
  update(viewMatch(matchOf(structuredClone(state)), "0"));
  expect(screen.getByRole("dialog")).toBeTruthy();
  const next = act(state, { type: "playCard", card: "scout#1" });
  update(viewMatch(matchOf(next), "0"));
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("the menu keeps the keyboard inside", async () => {
  const { user } = showBoard(game({ bases: ["tradingPost"] }));
  await user.click(screen.getByRole("button", { name: /^Trading Post/ }));
  const [first, last] = within(screen.getByRole("dialog")).getAllByRole(
    "button",
  );
  expect(document.activeElement).toBe(first);
  await user.tab({ shift: true });
  expect(document.activeElement).toBe(last);
  await user.tab();
  expect(document.activeElement).toBe(first);
});

test("Stealth Needle shows and offers what it copied", async () => {
  const state = act(
    game({ hand: ["ram", "stealthNeedle"] }),
    { type: "playCard", card: "ram#1" },
    { type: "playCard", card: "stealthNeedle#1" },
    { type: "pickCards", cards: ["ram#1"] },
  );
  const { user } = showBoard(state);
  expect(screen.getByText("Copies Ram")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: /^Stealth Needle/ }));
  expect(
    screen.getByRole("button", { name: "Scrap: Add 3 Trade." }),
  ).toBeTruthy();
});

test("the main button plays all the cards", async () => {
  const { act, user } = showBoard(game({ hand: ["scout"], combat: 3 }));
  await user.click(screen.getByRole("button", { name: "Play all" }));
  expect(act.mock.calls).toEqual([[{ type: "playAll" }]]);
});

test("the main button attacks with all the combat", async () => {
  const { act, user } = showBoard(game({ combat: 3 }));
  await user.click(screen.getByRole("button", { name: "Attack" }));
  expect(act.mock.calls).toEqual([
    [{ type: "attackPlayer", target: "1", amount: 3 }],
  ]);
});

test("the main button ends the turn", async () => {
  const { act, user } = showBoard(game({ trade: 3 }));
  await user.click(screen.getByRole("button", { name: "End turn" }));
  expect(act.mock.calls).toEqual([[{ type: "endTurn" }]]);
});

test("unused scrap abilities do not glow while there is an attack to make", () => {
  const base = "Battle Station, Machine Cult outpost, cost 3";
  showBoard(game({ bases: ["battleStation"], combat: 1 }));
  expect(names("button", area("Your bases"))).toEqual([base]);
});

test("unused scrap abilities glow when the button says End turn", () => {
  const base = "Battle Station, Machine Cult outpost, cost 3";
  showBoard(game({ bases: ["battleStation"] }));
  expect(names("button", area("Your bases"))).toEqual([
    `${base}, scrap ability unused`,
  ]);
});

test("no card can be played while an either/or choice is pending", () => {
  const start = game({ hand: ["patrolMech", "scout"], bases: ["blobWheel"] });
  const state = act(start, { type: "playCard", card: "patrolMech#1" });
  expect(state.choice).not.toBeNull();
  showBoard(state);
  expect(
    clickable().map((button) => button.getAttribute("aria-label")),
  ).toEqual(["Patrol Mech: Add 3 Trade.", "Patrol Mech: Add 5 Combat."]);
  expect(document.body.innerHTML).not.toContain("can be");
});

test("nothing can be clicked while the computer plays", () => {
  showBoard(game({ hand: ["scout"], trade: 9, combat: 9 }), { busy: true });
  expect(clickable()).toEqual([]);
  expect(document.body.innerHTML).not.toContain("can be");
});

test("during the opponent's turn, shows the cards and pools they use", () => {
  const start = game({ first: "1", hand: ["cutter"], enemyHand: ["viper"] });
  const state = act(start, { type: "playCard", card: "cutter#1" });
  showBoard(state);
  expect(area("Played cards").getByLabelText(/^Cutter/)).toBeTruthy();
  expect(names("img")).toContain("2 trade to spend");
  expect(names("group")).toContain("Bob: 54 authority");
  expect(area("Your hand").getByLabelText(/^Viper/)).toBeTruthy();
  expect(clickable()).toEqual([]);
});

test("an ally ability with nothing to scrap is lit once there is a card", async () => {
  const s0 = game({
    bases: ["battleStation"],
    hand: ["patrolMech"],
    tradeRow: ["tradeBot"],
  });
  const card = find(s0, "patrolMech");
  const before = act(
    s0,
    { type: "playCard", card },
    { type: "pickOption", index: 0 },
  );
  const board = showBoard(before);
  expect(names("group", area("Played cards"))).toEqual([
    "Patrol Mech, Machine Cult ship, cost 4",
  ]);
  const after = act(before, { type: "acquire", card: "tradeBot#1" });
  board.update(viewMatch(matchOf(after), "0"));
  await board.user.click(
    area("Played cards").getByRole("button", {
      name: "Patrol Mech, Machine Cult ship, cost 4, can be picked",
    }),
  );
  expect(board.act).toHaveBeenCalledWith({
    type: "useAbility",
    card,
    ability: "ally",
  });
});

// jsdom has no layout: the style sheet is read.
test("held upright, a phone is asked to turn, over a board that stays", () => {
  showBoard(game({ hand: ["scout"] }));
  const message = screen.getByText("Turn your phone");
  expect(message.closest(".board")).not.toBeNull();
  expect(area("Your hand").getAllByRole("button")).toHaveLength(1);
  const css = readFileSync("src/ui/Board.css", "utf8");
  const [always, upright] = css.split(
    "@media (orientation: portrait) and (max-width: 600px) {",
  );
  expect(always).toMatch(/\.board__turn-phone \{\s*display: none;/);
  expect(upright).toMatch(/\.board__turn-phone \{[^}]*display: grid;/);
});
