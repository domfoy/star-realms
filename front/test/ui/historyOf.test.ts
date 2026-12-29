import { expect, test } from "vitest";
import { cardDef, type Action, type GameEvent } from "../../src/engine";
import { undo, viewMatch, type MatchView } from "../../src/match/match";
import {
  historyOf,
  sentenceOf,
  type HistoryLine,
  type LineEvent,
  type Part,
} from "../../src/ui/historyOf";
import { game } from "../engine/helpers";
import { accepted, play } from "../match/helpers";
import { matchOf, threeTurns } from "./helpers";

const NAMES = { "0": "Ann", "1": "Bob", "2": "Cy" };

/** What a player reads, such as "Attacked Bob for 5 50 → 45". */
const textOf = (parts: Part[]) =>
  parts
    .map((part) => {
      if (typeof part === "string") return part;
      return "card" in part
        ? cardDef(part.card).name
        : `${part.before} → ${part.after}`;
    })
    .join("");

const textOfLine = (line: HistoryLine) => textOf(sentenceOf(line, "0", NAMES));

/** The lines of Ann's first turn, once she has played these cards. */
function linesOf(hand: string[], bases: string[] = []): HistoryLine[] {
  const state = game({ hand, bases });
  const cards = state.players[0]?.hand ?? [];
  const match = play(
    matchOf(state),
    ...cards.map((card): Action => ({ type: "playCard", card })),
  );
  return historyOf(viewMatch(match, "0"))[0]?.lines ?? [];
}

/** A view whose log holds these events, all of turn 1. */
function viewWith(...events: GameEvent[]): MatchView {
  const view = viewMatch(matchOf(game()), "0");
  return { ...view, log: events.map((event) => ({ turn: 1, event })) };
}

const gain = (resource: "trade" | "combat", amount: number) => ({
  resource,
  amount,
  authority: null,
});

test("an empty log has the heading of the first turn", () => {
  const view = viewMatch(matchOf(game({ first: "1" })), "0");
  expect(historyOf(view)).toEqual([
    { turn: 1, player: "1", isNews: false, lines: [] },
  ]);
});

test("each turn has its player, and the news start after your last one", () => {
  const turns = historyOf(viewMatch(threeTurns(), "0"));
  expect(
    turns.map(({ turn, player, isNews }) => [turn, player, isNews]),
  ).toEqual([
    [1, "0", false],
    [2, "1", true],
    [3, "0", false],
  ]);
});

test("the news are not the same for the other player", () => {
  const turns = historyOf(viewMatch(threeTurns(), "1"));
  expect(turns.map(({ isNews }) => isNews)).toEqual([false, false, true]);
});

test("no news before your first turn has ended", () => {
  const match = play(matchOf(game({ hand: ["scout"] })), {
    type: "playCard",
    card: "scout#1",
  });
  expect(historyOf(viewMatch(match, "0"))).toMatchObject([{ isNews: false }]);
});

test("a card's line has what it gave", () => {
  expect(linesOf(["cutter"])).toEqual([
    {
      event: { type: "played", player: "0", card: "cutter#1" },
      times: 1,
      gains: [
        {
          resource: "authority",
          amount: 4,
          authority: { before: 50, after: 54 },
        },
        gain("trade", 2),
      ],
    },
  ]);
});

test("a late ally ability adds to the line of its card", () => {
  const lines = linesOf(["ram", "scout", "blobFighter"]);
  expect(lines.map(textOfLine)).toEqual([
    "Played Ram",
    "Played Scout",
    "Played Blob Fighter",
  ]);
  expect(lines[0]?.gains).toEqual([gain("combat", 7)]);
});

test("a base played on an earlier turn gets a line of its own", () => {
  const state = game({ hand: ["blobWheel"] });
  const match = play(
    matchOf(state),
    { type: "playCard", card: "blobWheel#1" },
    { type: "endTurn" },
    { type: "endTurn" },
  );
  expect(historyOf(viewMatch(match, "0"))[2]?.lines).toEqual([
    {
      event: { type: "gave", player: "0", card: "blobWheel#1" },
      times: 1,
      gains: [gain("combat", 1)],
    },
  ]);
});

test("a card that scraps itself gives on the line of the scrap", () => {
  const match = play(
    matchOf(game({ hand: ["explorer"] })),
    { type: "playCard", card: "explorer#1" },
    { type: "useAbility", card: "explorer#1", ability: "scrap" },
  );
  expect(historyOf(viewMatch(match, "0"))[0]?.lines).toMatchObject([
    { event: { type: "played" }, gains: [gain("trade", 2)] },
    { event: { type: "scrapped" }, gains: [gain("combat", 2)] },
  ]);
});

test("the same plays in a row merge", () => {
  expect(linesOf(["scout", "scout", "scout"])).toMatchObject([
    { times: 3, gains: [gain("trade", 3)] },
  ]);
  expect(linesOf(["scout", "viper", "scout"])).toHaveLength(3);
});

test("plays that change authority do not merge", () => {
  expect(linesOf(["cutter", "cutter"])).toHaveLength(2);
});

test("authority gained around another card's gain stays apart", () => {
  const authority = (
    source: string,
    before: number,
    after: number,
  ): GameEvent => ({
    type: "gained",
    player: "0",
    source,
    resource: "authority",
    amount: after - before,
    before,
    after,
  });
  const [first, second] =
    historyOf(
      viewWith(
        { type: "played", player: "0", card: "cutter#1" },
        authority("cutter#1", 40, 43),
        { type: "played", player: "0", card: "cutter#2" },
        authority("cutter#2", 43, 47),
        authority("cutter#1", 47, 51),
        authority("cutter#1", 51, 52),
      ),
    )[0]?.lines ?? [];
  expect(first?.gains.map((each) => each.authority)).toEqual([
    { before: 40, after: 43 },
    { before: 47, after: 52 },
  ]);
  expect(first?.gains.map((each) => each.amount)).toEqual([3, 5]);
  expect(second?.gains).toHaveLength(1);
});

test("an undo takes its lines back", () => {
  const before = matchOf(game({ hand: ["cutter"] }));
  const after = play(before, { type: "playCard", card: "cutter#1" });
  const history = historyOf(viewMatch(accepted(undo(after, "0")), "0"));
  expect(history).toEqual(historyOf(viewMatch(before, "0")));
});

test.each([
  [{ type: "played", player: "0", card: "cutter#1" }, "Played Cutter"],
  [{ type: "gave", player: "0", card: "blobWheel#1" }, "Blob Wheel"],
  [{ type: "drew", player: "0", count: 1 }, "Drew a card"],
  [{ type: "drew", player: "0", count: 5 }, "Drew 5 cards"],
  [{ type: "drew", player: "1", count: 1 }, "Bob drew a card"],
  [
    { type: "shuffled", player: "0" },
    "Shuffled the discard pile into a new deck",
  ],
  [
    { type: "acquired", player: "0", card: "ram#1", terms: { paid: 3 } },
    "Bought Ram for 3 trade",
  ],
  [
    {
      type: "acquired",
      player: "0",
      card: "ram#1",
      terms: { freeWith: "blobCarrier#1" },
    },
    "Took Ram for free, with Blob Carrier",
  ],
  [
    {
      type: "scrapped",
      player: "0",
      card: "viper#1",
      from: "hand",
      source: "tradeBot#1",
    },
    "Scrapped Viper from hand, with Trade Bot",
  ],
  [
    {
      type: "scrapped",
      player: "0",
      card: "viper#1",
      from: "discard",
      source: "tradeBot#1",
    },
    "Scrapped Viper from the discard pile, with Trade Bot",
  ],
  [
    {
      type: "scrapped",
      player: "0",
      card: "ram#1",
      from: "tradeRow",
      source: "battlePod#1",
    },
    "Scrapped Ram from the trade row, with Battle Pod",
  ],
  [
    {
      type: "scrapped",
      player: "0",
      card: "explorer#1",
      from: "inPlay",
      source: null,
    },
    "Scrapped Explorer from play",
  ],
  [{ type: "discarded", player: "0", card: "scout#1" }, "Discarded Scout"],
  [
    {
      type: "baseDestroyed",
      player: "1",
      card: "theHive#1",
      by: "0",
      using: { combat: 5 },
    },
    "Destroyed Bob's The Hive with 5 combat",
  ],
  [
    {
      type: "baseDestroyed",
      player: "1",
      card: "theHive#1",
      by: "0",
      using: { card: "missileMech#1" },
    },
    "Destroyed Bob's The Hive, with Missile Mech",
  ],
  [
    { type: "movedToDeck", player: "0", card: "ram#1" },
    "Put Ram on top of the deck",
  ],
  [
    { type: "copied", player: "0", card: "stealthNeedle#1", copyOf: "ram" },
    "Stealth Needle copied Ram",
  ],
  [
    {
      type: "attacked",
      player: "0",
      target: "1",
      amount: 11,
      before: 42,
      after: 31,
    },
    "Attacked Bob for 11 42 → 31",
  ],
  [
    { type: "mustDiscard", player: "1", by: "0", source: "battlecruiser#1" },
    "Bob must discard a card, because of Battlecruiser",
  ],
  [{ type: "eliminated", player: "1" }, "Bob is out"],
  [{ type: "won", players: ["0"] }, "Ann won the game"],
  [{ type: "won", players: ["0", "2"] }, "Ann and Cy won the game"],
] satisfies [LineEvent, string][])("%j reads: %s", (event, text) => {
  expect(textOfLine({ event, times: 1, gains: [] })).toBe(text);
});

test("merged plays say how many", () => {
  const [line] = linesOf(["scout", "scout", "scout"]);
  expect(line && textOfLine(line)).toBe("Played Scout ×3");
});
