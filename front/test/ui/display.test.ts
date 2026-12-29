import { expect, test } from "vitest";
import { viewFor, type GameView, type PlayerId } from "../../src/engine";
import {
  keep,
  NOTHING_KEPT,
  onDisplay,
  opponentsInOrder,
} from "../../src/ui/display";
import { freeForAll } from "../engine/helpers";

/** What `you` sees of a free-for-all; those named in `out` have lost. */
function tableOf(options: {
  players?: number;
  you?: PlayerId;
  active?: PlayerId;
  turn?: number;
  out?: PlayerId[];
}): GameView {
  const { players = 4, you = "0", active = you, turn = 1, out = [] } = options;
  const state = freeForAll(players, {
    first: active,
    authority: Object.fromEntries(out.map((id) => [id, 0])),
  });
  state.turn.number = turn;
  return viewFor(state, you);
}

test("the opponents come in turn order, starting after you", () => {
  const order = opponentsInOrder(tableOf({ players: 3, you: "1" }));
  expect(order.map((player) => player.id)).toEqual(["2", "0"]);
});

test("without a choice, the next opponent in turn order", () => {
  expect(onDisplay(tableOf({ you: "1" }), NOTHING_KEPT)).toBe("2");
  expect(onDisplay(tableOf({ you: "3" }), NOTHING_KEPT)).toBe("0");
});

test("on your turn, the one you kept", () => {
  const game = tableOf({});
  expect(onDisplay(game, keep(game, NOTHING_KEPT, "3"))).toBe("3");
});

test("while a computer plays, that computer", () => {
  const kept = keep(tableOf({}), NOTHING_KEPT, "3");
  expect(onDisplay(tableOf({ active: "2", turn: 2 }), kept)).toBe("2");
});

test("a choice made while a computer plays lasts until the next turn", () => {
  const during = tableOf({ active: "1", turn: 2 });
  const kept = keep(during, NOTHING_KEPT, "3");
  expect(onDisplay(during, kept)).toBe("3");
  expect(onDisplay(tableOf({ active: "2", turn: 3 }), kept)).toBe("2");
});

test("a choice made on your turn is still there on your next one", () => {
  const before = tableOf({ players: 3 });
  const during = tableOf({ players: 3, active: "1", turn: 2 });
  // What is chosen in between does not replace it.
  const kept = keep(during, keep(before, NOTHING_KEPT, "2"), "1");
  expect(onDisplay(tableOf({ players: 3, turn: 3 }), kept)).toBe("2");
});

test("each person has their own", () => {
  const ann = tableOf({ you: "0" });
  const bob = tableOf({ you: "1", turn: 2 });
  const kept = keep(bob, keep(ann, NOTHING_KEPT, "2"), "3");
  expect(onDisplay(ann, kept)).toBe("2");
  expect(onDisplay(bob, kept)).toBe("3");
});

test("when the one kept is out, the next opponent in turn order", () => {
  const kept = keep(tableOf({}), NOTHING_KEPT, "3");
  expect(onDisplay(tableOf({ out: ["3"] }), kept)).toBe("1");
  expect(onDisplay(tableOf({ out: ["1", "3"] }), kept)).toBe("2");
});

test("when the one chosen during a computer's turn is out, that computer", () => {
  const during = { active: "2", turn: 2 };
  const kept = keep(tableOf(during), NOTHING_KEPT, "3");
  expect(onDisplay(tableOf({ ...during, out: ["3"] }), kept)).toBe("2");
});

test("when every opponent is out, the first of them", () => {
  const out = ["0", "2", "3"];
  expect(onDisplay(tableOf({ you: "1", out }), NOTHING_KEPT)).toBe("2");
});
