import {
  act as flush,
  fireEvent,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import {
  viewMatch,
  type MatchState,
  type MatchView,
} from "../../src/match/match";
import { act, game } from "../engine/helpers";
import { play } from "../match/helpers";
import { area, matchOf, showBoard, showView, threeTurns } from "./helpers";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const inHand = (name: RegExp) =>
  area("Your hand").getByRole("button", { name });
const viewOf = (match: MatchState) => viewMatch(match, "0");
const panel = () => screen.queryByRole("dialog", { name: "History" });
const list = () => screen.getByRole("log", { name: "History" });

/** The line of the history that starts with this text. */
function line(text: string): HTMLElement {
  const found = [...list().querySelectorAll("p")].find((each) =>
    each.textContent?.startsWith(text),
  );
  if (!found) throw new Error(`No line starts with ${text}`);
  return found;
}

const open = () => fireEvent.click(button("History"), { detail: 1 });

test("the History button opens the panel, by turn, with what is new", async () => {
  const { user } = showView(viewOf(threeTurns()));
  expect(panel()).toBeNull();
  await user.click(button("History"));
  const headings = within(list()).getAllByRole("heading");
  expect(headings.map((heading) => heading.textContent)).toEqual([
    "Ann Turn 1",
    "Since your last turn",
    "Bob Turn 2",
    "Ann Turn 3",
  ]);
});

test("a line says what a card gave", () => {
  showView(viewOf(threeTurns()));
  open();
  const images = within(line("Played Cutter")).getAllByRole("img");
  expect(images.map((image) => image.getAttribute("aria-label"))).toEqual([
    "4 authority",
    "from 50 to 54 authority",
    "2 trade",
  ]);
});

test("an empty history has the heading of the first turn", () => {
  showBoard(game());
  open();
  expect(within(list()).getByRole("heading").textContent).toBe("Ann Turn 1");
});

test("Close and Escape close it, and give the keyboard back", async () => {
  const { user } = showView(viewOf(threeTurns()));
  await user.click(button("History"));
  await user.click(button("Close"));
  expect(panel()).toBeNull();
  expect(document.activeElement).toBe(button("History"));
  await user.keyboard("{Enter}");
  expect(panel()).toBeTruthy();
  await user.keyboard("{Escape}");
  expect(panel()).toBeNull();
  expect(document.activeElement).toBe(button("History"));
});

test("a click on the board only closes it", () => {
  vi.useFakeTimers();
  const { act: sent } = showBoard(game({ hand: ["scout"] }));
  open();
  fireEvent.click(inHand(/^Scout/), { detail: 1 });
  expect(panel()).toBeNull();
  expect(sent).not.toHaveBeenCalled();
  flush(() => vi.advanceTimersByTime(1000));
  fireEvent.click(inHand(/^Scout/), { detail: 1 });
  expect(sent).toHaveBeenCalledTimes(1);
});

test("a click inside the panel does not close it", () => {
  showView(viewOf(threeTurns()));
  open();
  fireEvent.click(line("Played Cutter"), { detail: 1 });
  expect(panel()).toBeTruthy();
});

test.each(["the board", "Close"])(
  "a double click on %s plays nothing",
  (where) => {
    const { act: sent } = showBoard(game({ hand: ["scout"] }));
    open();
    const card = inHand(/^Scout/);
    fireEvent.click(where === "Close" ? button("Close") : card, { detail: 1 });
    expect(panel()).toBeNull();
    // What is now under the pointer.
    fireEvent.click(card, { detail: 2 });
    expect(sent).not.toHaveBeenCalled();
  },
);

test.each(["Close", "End turn"])(
  "nor does a slow double click on %s end the turn",
  (where) => {
    vi.useFakeTimers();
    const { act: sent } = showBoard(game({ hand: [] }));
    open();
    fireEvent.click(button(where), { detail: 1 });
    expect(panel()).toBeNull();
    // Slower than most, but still a double click for the system.
    flush(() => vi.advanceTimersByTime(450));
    fireEvent.click(button("End turn"), { detail: 2 });
    expect(sent).not.toHaveBeenCalled();
    fireEvent.click(button("End turn"), { detail: 1 });
    expect(sent).toHaveBeenCalledTimes(1);
  },
);

test("a double click on History leaves it open", () => {
  showBoard(game({ hand: ["scout"] }));
  open();
  fireEvent.click(button("History"), { detail: 2 });
  expect(panel()).toBeTruthy();
});

test("the panel keeps the keyboard inside", async () => {
  const { user } = showView(viewOf(threeTurns()));
  await user.click(button("History"));
  for (let step = 0; step < 6; step += 1) {
    expect(panel()?.contains(document.activeElement)).toBe(true);
    await user.tab({ shift: step > 2 });
  }
});

test("the undo keys do nothing while it is open", async () => {
  const view = viewOf(threeTurns());
  expect(view.canUndo).toBe(true);
  const { undo, user } = showView(view);
  await user.click(button("History"));
  await user.keyboard("{Control>}z{/Control}");
  expect(undo).not.toHaveBeenCalled();
  await user.keyboard("{Escape}{Control>}z{/Control}");
  expect(undo).toHaveBeenCalledTimes(1);
});

test("it opens during a choice, which is still there after", async () => {
  const state = act(game({ hand: ["tradeBot", "scout"] }), {
    type: "playCard",
    card: "tradeBot#1",
  });
  const { act: sent, user } = showBoard(state);
  const question = "Scrap a card from your hand";
  await user.click(button("History"));
  expect(panel()).toBeTruthy();
  await user.click(button("Close"));
  expect(screen.getByText(question)).toBeTruthy();
  expect(sent).not.toHaveBeenCalled();
});

test("hovering a card name for 300 ms enlarges the card", async () => {
  vi.useFakeTimers();
  // Testing Library only moves fake timers on when it finds Jest.
  vi.stubGlobal("jest", {
    advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms),
  });
  const user = userEvent.setup({ delay: null });
  showView(viewOf(threeTurns()));
  open();
  await user.hover(within(line("Played Cutter")).getByText("Cutter"));
  flush(() => vi.advanceTimersByTime(300));
  const enlarged = within(screen.getByRole("tooltip"));
  expect(enlarged.getByLabelText(/^Cutter, Trade Federation/)).toBeTruthy();
});

test("the panel never passes for a card on the table", () => {
  const before = play(matchOf(game({ hand: ["explorer"] })), {
    type: "playCard",
    card: "explorer#1",
  });
  const { update } = showView(viewOf(before));
  open();
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      return new DOMRect(this.matches(".pools") ? 700 : 5, 0, 0, 0);
    },
  );
  // Its last ability takes the card off the table: the label goes to the pools.
  update(
    viewOf(
      play(before, {
        type: "useAbility",
        card: "explorer#1",
        ability: "scrap",
      }),
    ),
  );
  expect(line("Scrapped Explorer from play")).toBeTruthy();
  const label = document.querySelector<HTMLElement>(".label");
  expect(label?.textContent).toBe("+2 Combat");
  expect(label?.style.left).toBe("700px");
});

test("new events are followed only from the end", () => {
  let height = 500;
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockImplementation(
    () => height,
  );
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(200);
  let match = matchOf(game({ hand: ["scout", "viper"] }));
  const { update } = showView(viewOf(match));
  open();
  expect(list().scrollTop).toBe(500);

  const playNext = (card: string, newHeight: number): MatchView => {
    match = play(match, { type: "playCard", card });
    height = newHeight;
    return viewOf(match);
  };
  update(playNext("scout#1", 600));
  expect(list().scrollTop).toBe(600);

  list().scrollTop = 100;
  fireEvent.scroll(list());
  update(playNext("viper#1", 700));
  expect(list().scrollTop).toBe(100);
});

test("it opens where the news start", () => {
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(
    function (this: HTMLElement) {
      return this.textContent === "Since your last turn" ? 340 : 0;
    },
  );
  showView(viewOf(threeTurns()));
  open();
  expect(list().scrollTop).toBe(340);
});
