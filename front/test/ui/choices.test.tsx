import { screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import type { Action, Choice, GameState } from "../../src/engine";
import {
  act,
  freeForAll,
  game,
  player,
  type GamePatch,
} from "../engine/helpers";
import {
  area,
  clickable,
  matchOf,
  nameOf,
  names,
  playBoard,
  showBoard,
  showTable,
} from "./helpers";

const play = (card: string): Action => ({ type: "playCard", card });
const use = (card: string): Action => ({
  type: "useAbility",
  card,
  ability: "primary",
});

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const panel = (question: string) => area(question);
const cardButton = (parent: ReturnType<typeof within>, name: RegExp) =>
  parent.getByRole("button", { name });

const OWN_CARDS = "Scrap a card from your hand or discard pile";

/** Trade Bot asks for a card to scrap; Scout and Viper in hand, Cutter discarded. */
const scrapping = () =>
  act(
    game({
      hand: ["tradeBot", "scout", "viper"],
      discard: ["cutter"],
      tradeRow: ["ram"],
      trade: 5,
    }),
    play("tradeBot#1"),
  );

/** Brain World asks for up to two cards. */
const scrappingTwo = (patch: GamePatch = {}) =>
  act(
    game({ hand: ["scout", "viper", "ram"], bases: ["brainWorld"], ...patch }),
    use("brainWorld#1"),
  );

test("only eligible cards glow and can be picked", () => {
  showBoard(scrapping());
  const cards = clickable()
    .map(nameOf)
    .filter((name) => name.includes("cost"));
  expect(cards).toEqual([
    "Scout, Unaligned ship, cost 0, can be picked",
    "Viper, Unaligned ship, cost 0, can be picked",
    "Cutter, Trade Federation ship, cost 2, can be picked",
  ]);
});

test("a click selects, a second one deselects, and confirm names the card", async () => {
  const { act, user } = showBoard(scrapping());
  const viper = cardButton(area("Your hand"), /^Viper/);
  expect(button("Select a card")).toHaveProperty("disabled", true);
  await user.click(viper);
  expect(viper.getAttribute("aria-pressed")).toBe("true");
  expect(button("Viper")).toHaveProperty("disabled", false);
  await user.click(viper);
  expect(viper.getAttribute("aria-pressed")).toBe("false");
  expect(button("Select a card")).toHaveProperty("disabled", true);
  await user.click(viper);
  expect(act).not.toHaveBeenCalled();
  await user.click(button("Viper"));
  expect(act.mock.calls).toEqual([[{ type: "pickCards", cards: ["viper#1"] }]]);
});

test("when one card is asked, another click changes the card", async () => {
  const { user } = showBoard(scrapping());
  await user.click(cardButton(area("Your hand"), /^Viper/));
  await user.click(cardButton(area("Your hand"), /^Scout/));
  expect(button("Scout")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Viper" })).toBeNull();
});

test("several cards are sent in the order of the choice, so that they are legal", async () => {
  const state = scrappingTwo();
  const { act, user, view } = showBoard(state);
  await user.click(cardButton(area("Your hand"), /^Viper/));
  await user.click(cardButton(area("Your hand"), /^Scout/));
  await user.click(button("Scout, Viper"));
  const [action] = act.mock.calls[0] ?? [];
  expect(action).toEqual({ type: "pickCards", cards: ["scout#1", "viper#1"] });
  expect(view.game.legal).toContainEqual(action);
});

test("Brain World can take one card from the hand and one from the discard pile", async () => {
  const state = scrappingTwo({ hand: ["scout", "viper"], discard: ["cutter"] });
  const { act: sent, user, view } = showBoard(state);
  const inside = panel("Scrap up to 2 cards from your hand or discard pile");
  await user.click(cardButton(inside, /^Cutter/));
  await user.click(cardButton(area("Your hand"), /^Viper/));
  await user.click(button("Viper, Cutter"));
  const action = { type: "pickCards", cards: ["viper#1", "cutter#1"] };
  expect(sent.mock.calls).toEqual([[action]]);
  expect(view.game.legal).toContainEqual(action);
});

test("never more cards than the choice allows", async () => {
  const { user } = showBoard(scrappingTwo());
  for (const name of [/^Scout/, /^Viper/, /^Ram/])
    await user.click(cardButton(area("Your hand"), name));
  expect(button("Viper, Ram")).toBeTruthy();
});

test("asks for no more cards than there are", () => {
  const state = scrappingTwo({ hand: ["scout"] });
  expect(state.choice).toMatchObject({ max: 2, eligible: ["scout#1"] });
  showBoard(state);
  expect(panel("Scrap a card from your hand")).toBeTruthy();
});

test("discarded cards are picked in the panel", async () => {
  const { act, user } = showBoard(scrapping());
  const inside = panel(OWN_CARDS);
  expect(inside.queryByLabelText(/^(Scout|Viper)/)).toBeNull();
  await user.click(cardButton(inside, /^Cutter/));
  await user.click(inside.getByRole("button", { name: "Cutter" }));
  expect(act.mock.calls).toEqual([
    [{ type: "pickCards", cards: ["cutter#1"] }],
  ]);
});

test('"None" sends an empty pick, only when nothing has to be picked', async () => {
  const { act, user } = showBoard(scrapping());
  await user.click(button("None"));
  expect(act.mock.calls).toEqual([[{ type: "pickCards", cards: [] }]]);
});

test('a mandatory pick has no "None", and "Later" when it can wait', async () => {
  const state = act(
    game({ hand: ["scout"], bases: ["junkyard"] }),
    use("junkyard#1"),
  );
  const { act: sent, user } = showBoard(state);
  expect(screen.queryByRole("button", { name: "None" })).toBeNull();
  await user.click(button("Later"));
  expect(sent.mock.calls).toEqual([[{ type: "postpone" }]]);
});

test('a ship\'s primary choice has no "Later"', () => {
  showBoard(scrapping());
  expect(screen.queryByRole("button", { name: "Later" })).toBeNull();
});

/** At the start of Ann's turn, `count` discards are due. */
function discarding(count: number): GameState {
  const state = game({
    first: "1",
    hand: ["scout"],
    enemyHand: ["scout", "viper", "ram"],
  });
  player(state, "0").pendingDiscards = count;
  return act(state, { type: "endTurn" });
}

test("forced discards wait for the exact number of cards", async () => {
  const { act, user } = showBoard(discarding(2));
  expect(panel("Discard 2 cards")).toBeTruthy();
  await user.click(cardButton(area("Your hand"), /^Ram/));
  expect(button("Ram")).toHaveProperty("disabled", true);
  await user.click(cardButton(area("Your hand"), /^Scout/));
  await user.click(button("Scout, Ram"));
  expect(act.mock.calls).toEqual([
    [{ type: "pickCards", cards: ["scout#2", "ram#1"] }],
  ]);
});

test("one forced discard", () => {
  showBoard(discarding(1));
  expect(panel("Discard a card")).toBeTruthy();
});

test("Recycling Station's discard is up to two cards", () => {
  const state = act(
    game({ hand: ["scout", "viper"], bases: ["recyclingStation"] }),
    use("recyclingStation#1"),
    { type: "pickOption", index: 1 },
  );
  showBoard(state);
  expect(panel("Discard up to 2 cards")).toBeTruthy();
});

test("scrapping in the trade row", async () => {
  const state = act(
    game({ hand: ["battlePod", "scout"], tradeRow: ["cutter", "ram"] }),
    play("battlePod#1"),
  );
  const { act: sent, user } = showBoard(state);
  expect(panel("Scrap a card in the trade row")).toBeTruthy();
  await user.click(cardButton(area("Trade row"), /^Ram/));
  await user.click(button("Ram"));
  expect(sent.mock.calls).toEqual([[{ type: "pickCards", cards: ["ram#1"] }]]);
});

test("destroying a base: only the outposts can be picked", async () => {
  const state = act(
    game({
      hand: ["missileMech"],
      enemyBases: ["theHive", "warWorld"],
    }),
    play("missileMech#1"),
  );
  const { act: sent, user } = showBoard(state);
  expect(panel("Destroy target base")).toBeTruthy();
  expect(names("button", area("Bob's bases"))).toEqual([
    "War World, Star Empire outpost, cost 5, can be picked",
  ]);
  await user.click(cardButton(area("Bob's bases"), /^War World/));
  await user.click(button("War World"));
  expect(sent.mock.calls).toEqual([
    [{ type: "pickCards", cards: ["warWorld#1"] }],
  ]);
});

test("a free ship is taken from the trade row or the Explorer pile", async () => {
  const state = act(
    game({
      hand: ["blobFighter", "blobCarrier"],
      tradeRow: ["cutter", "warWorld"],
      deck: ["scout"],
    }),
    play("blobFighter#1"),
    play("blobCarrier#1"),
  );
  const { act: sent, user } = showBoard(state);
  expect(panel("Take a ship for free")).toBeTruthy();
  await user.click(button(/^Explorer, .*can be picked$/));
  await user.click(button("Explorer"));
  expect(sent.mock.calls).toEqual([
    [{ type: "pickCards", cards: [state.explorers[0]] }],
  ]);
});

test("copying a ship: it is picked among the played cards", async () => {
  const state = act(
    game({ hand: ["ram", "stealthNeedle"] }),
    play("ram#1"),
    play("stealthNeedle#1"),
  );
  const { act: sent, user } = showBoard(state);
  expect(panel("Copy a ship you played")).toBeTruthy();
  await user.click(cardButton(area("Played cards"), /^Ram/));
  await user.click(button("Ram"));
  expect(sent.mock.calls).toEqual([[{ type: "pickCards", cards: ["ram#1"] }]]);
});

const position = (question: string) =>
  screen.getByRole("region", { name: question }).className;

test("the panel leaves the eligible cards visible, and can be moved", async () => {
  const { user } = showBoard(scrapping());
  expect(position(OWN_CARDS)).toContain("choice-panel--top");
  await user.click(button("Move to the bottom"));
  expect(position(OWN_CARDS)).toContain("choice-panel--bottom");
  await user.click(button("Move to the top"));
  expect(position(OWN_CARDS)).toContain("choice-panel--top");
});

test("the panel is at the bottom when the cards to pick are above", () => {
  const state = act(
    game({ hand: ["battlePod"], tradeRow: ["ram"] }),
    play("battlePod#1"),
  );
  showBoard(state);
  expect(position("Scrap a card in the trade row")).toContain(
    "choice-panel--bottom",
  );
});

test("either/or shows one card per option", async () => {
  const state = act(game({ bases: ["tradingPost"] }), use("tradingPost#1"));
  const { act: sent, user } = showBoard(state);
  const dialog = within(screen.getByRole("dialog", { name: "Choose one" }));
  const first = dialog.getByRole("button", {
    name: "Trading Post: Add 1 Authority.",
  });
  const second = dialog.getByRole("button", {
    name: "Trading Post: Add 1 Trade.",
  });
  expect(within(first).getByRole("img", { name: "1 Authority" })).toBeTruthy();
  expect(within(first).queryByRole("img", { name: "1 Trade" })).toBeNull();
  await user.click(second);
  expect(sent.mock.calls).toEqual([[{ type: "pickOption", index: 1 }]]);
});

test("Escape closes an either/or only when it can wait", async () => {
  const base = act(game({ bases: ["tradingPost"] }), use("tradingPost#1"));
  const { act: sent, user } = showBoard(base);
  expect(button("Later")).toBeTruthy();
  await user.keyboard("{Escape}");
  expect(sent.mock.calls).toEqual([[{ type: "postpone" }]]);
});

test("Escape does nothing for a ship's either/or", async () => {
  const ship = act(game({ hand: ["patrolMech"] }), play("patrolMech#1"));
  const { act: sent, user } = showBoard(ship);
  await user.keyboard("{Escape}");
  expect(sent).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog")).toBeTruthy();
});

test("asks before using Machine Base", async () => {
  const state = act(
    game({ hand: ["scout"], bases: ["machineBase"], deck: ["viper"] }),
    { type: "playAll" },
  );
  const { act: sent, user } = showBoard(state);
  const inside = panel("Use Machine Base?");
  expect(inside.getByRole("button", { name: "Later" })).toBeTruthy();
  await user.click(inside.getByRole("button", { name: "Use" }));
  expect(sent.mock.calls).toEqual([[{ type: "confirm" }]]);
});

test.each([
  ["Top of deck", "deck"],
  ["Discard pile", "discard"],
] satisfies [string, "deck" | "discard"][])(
  "a ship just bought can go to: %s",
  async (label, to) => {
    const state = act(
      game({
        hand: ["cutter", "freighter"],
        tradeRow: ["ram"],
        trade: 3,
      }),
      play("cutter#1"),
      play("freighter#1"),
      { type: "acquire", card: "ram#1" },
    );
    const { act: sent, user } = showBoard(state);
    const inside = panel("Put it on top of your deck?");
    expect(inside.getByLabelText(/^Ram/)).toBeTruthy();
    await user.click(inside.getByRole("button", { name: label }));
    expect(sent.mock.calls).toEqual([[{ type: "pickDestination", to }]]);
  },
);

test("picking a player: one button per name", async () => {
  const state = game({ hand: ["scout"] });
  const choice: Choice = {
    kind: "pickPlayer",
    player: "0",
    source: "viper#1",
    postponable: false,
    eligible: ["1"],
  };
  const { act: sent, user } = showBoard({ ...state, choice });
  await user.click(
    panel("Choose who discards a card").getByRole("button", { name: "Bob" }),
  );
  expect(sent.mock.calls).toEqual([[{ type: "pickPlayer", player: "1" }]]);
});

test("a whole choice on a real match, and a fresh selection for the next one", async () => {
  const { sent, user } = playBoard(
    matchOf(game({ hand: ["tradeBot", "supplyBot", "scout", "viper"] })),
  );
  await user.click(cardButton(area("Your hand"), /^Trade Bot/));
  await user.click(cardButton(area("Your hand"), /^Viper/));
  await user.click(button("Viper"));
  expect(area("Your hand").queryByLabelText(/^Viper/)).toBeNull();
  await user.click(cardButton(area("Your hand"), /^Supply Bot/));
  expect(button("Select a card")).toHaveProperty("disabled", true);
  expect(sent.mock.calls.flat()).toEqual([
    play("tradeBot#1"),
    { type: "pickCards", cards: ["viper#1"] },
    play("supplyBot#1"),
  ]);
});

/** Ann plays Missile Mech against these bases, by player. */
const destroying = (basesOf: Record<string, string[]>, first = "0") =>
  act(
    freeForAll(Object.keys(basesOf).length + 1, {
      first,
      hand: ["missileMech"],
      basesOf,
    }),
    play("missileMech#1"),
  );

const DESTROY = "Destroy target base";
const BASES = "Bases you can destroy";
const laidOut = () =>
  within(panel(DESTROY).getByRole("group", { name: BASES }));

test("several opponents: the panel lays out every base that can be destroyed, with its owner", async () => {
  const state = destroying({ "1": ["blobWheel"], "2": ["blobWheel"] });
  const { act: sent, user, view } = showTable(state, "hhh");
  expect(names("button", laidOut())).toEqual([
    "Blob Wheel, Blob base, cost 3, can be picked, owned by Bob",
    "Blob Wheel, Blob base, cost 3, can be picked, owned by Cy",
  ]);
  expect(laidOut().getByText("Bob")).toBeTruthy();
  expect(laidOut().getByText("Cy")).toBeTruthy();
  await user.click(cardButton(laidOut(), /owned by Cy$/));
  await user.click(button("Blob Wheel"));
  const action = { type: "pickCards", cards: ["blobWheel#2"] };
  expect(sent.mock.calls).toEqual([[action]]);
  expect(view.game.legal).toContainEqual(action);
});

test("the bases are in turn order starting after you", () => {
  const state = destroying(
    { "0": ["blobWheel"], "2": ["barterWorld"], "3": ["theHive"] },
    "1",
  );
  showTable(state, "hhhh", "1");
  const owners = names("button", laidOut()).map((n) => n?.split(" by ")[1]);
  expect(owners).toEqual(["Cy", "Dee", "Ann"]);
});

test("a base on display can still be picked on the table", async () => {
  const state = destroying({ "1": ["blobWheel"], "2": ["blobWheel"] });
  const { user } = showTable(state, "hhh");
  const onTable = cardButton(area("Bob's bases"), /^Blob Wheel/);
  await user.click(onTable);
  expect(onTable.getAttribute("aria-pressed")).toBe("true");
  const inPanel = cardButton(laidOut(), /owned by Bob$/);
  expect(inPanel.getAttribute("aria-pressed")).toBe("true");
  expect(
    cardButton(laidOut(), /owned by Cy$/).getAttribute("aria-pressed"),
  ).toBe("false");
});

test("to destroy a base among several opponents, the panel opens at the bottom", async () => {
  const state = destroying({ "1": ["blobWheel"], "2": [] });
  const { user } = showTable(state, "hhh");
  expect(position(DESTROY)).toContain("choice-panel--bottom");
  await user.click(button("Move to the top"));
  expect(position(DESTROY)).toContain("choice-panel--top");
});

test("laid out bases are upright, as on the table", () => {
  showTable(destroying({ "1": ["blobWheel"], "2": ["theHive"] }), "hhh");
  for (const card of laidOut().getAllByRole("button")) {
    expect(card.classList.contains("card--small")).toBe(true);
    expect(card.classList.contains("card--sideways")).toBe(false);
  }
});

test("with a single opponent left in a free-for-all, bases and authority stay", () => {
  const state = freeForAll(3, {
    hand: ["missileMech"],
    authority: { "2": 0 },
    basesOf: { "1": ["blobWheel"] },
  });
  const { unmount } = showTable(act(state, play("missileMech#1")), "hhh");
  expect(names("button", laidOut())).toEqual([
    "Blob Wheel, Blob base, cost 3, can be picked, owned by Bob",
  ]);
  unmount();
  const choice: Choice = {
    kind: "pickPlayer",
    player: "0",
    source: "viper#1",
    postponable: false,
    eligible: ["1"],
  };
  showTable({ ...state, choice }, "hhh");
  expect(button("Bob (50)")).toBeTruthy();
});

test("many bases stay inside the panel", () => {
  const four = ["blobWheel", "barterWorld", "theHive", "blobWorld"];
  const state = destroying({ "1": four, "2": four, "3": four });
  showTable(state, "hhhh");
  const cards = laidOut().getAllByRole("button");
  expect(cards).toHaveLength(12);
  expect(cards.every((c) => c.classList.contains("card--small"))).toBe(true);
});

test("in 1v1 bases are picked on the board only", () => {
  const state = act(
    game({ hand: ["missileMech"], enemyBases: ["blobWheel"] }),
    play("missileMech#1"),
  );
  showBoard(state);
  expect(screen.queryByRole("group", { name: BASES })).toBeNull();
  expect(panel(DESTROY).queryByLabelText(/^Blob Wheel/)).toBeNull();
});

test("choosing who discards names each opponent and their authority", async () => {
  const state = freeForAll(3, { authority: { "2": 32 } });
  const choice: Choice = {
    kind: "pickPlayer",
    player: "0",
    source: "viper#1",
    postponable: false,
    eligible: ["1", "2"],
  };
  const { act: sent, user } = showTable({ ...state, choice }, "hhh");
  const inside = panel("Choose who discards a card");
  expect(inside.getByRole("button", { name: "Bob (50)" })).toBeTruthy();
  await user.click(inside.getByRole("button", { name: "Cy (32)" }));
  expect(sent.mock.calls).toEqual([[{ type: "pickPlayer", player: "2" }]]);
});
