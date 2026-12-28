import { expect, test } from "vitest";
import {
  applyAction,
  createGame,
  defOf,
  legalActions,
  viewFor,
} from "../../src/engine";
import type {
  Action,
  GameEvent,
  GameState,
  GameView,
  PlayerId,
} from "../../src/engine";
import { nextRandom } from "../../src/engine/rng";
import { act, game, player } from "./helpers";

interface Step {
  before: GameState;
  action: Action;
  after: GameState;
  events: GameEvent[];
}

/** Plays random legal actions, the same ones for the same seed. */
function randomGame(seed: number, steps: number): Step[] {
  let state = createGame({ mode: "standard", playerIds: ["0", "1"] }, seed);
  let rng = seed;
  const history: Step[] = [];
  while (history.length < steps && !state.result) {
    const actor = viewFor(state, "0").waitingFor;
    const legal = legalActions(state, actor);
    // Turns last longer when ending them is rarely picked early.
    const roll = nextRandom(rng);
    rng = roll.rng;
    const busy = legal.filter((a) => a.type !== "endTurn");
    const options = busy.length > 0 && roll.value < 0.9 ? busy : legal;
    const draw = nextRandom(rng);
    rng = draw.rng;
    const action = options[Math.floor(draw.value * options.length)];
    if (!action) throw new Error("Nobody can act");
    const result = applyAction(state, actor, action);
    if (!result.ok) throw new Error(result.reason);
    const { state: after, events } = result;
    history.push({ before: state, action, after, events });
    state = after;
  }
  return history;
}

function seat(view: GameView, id: PlayerId) {
  const found = view.players.find((p) => p.id === id);
  if (!found) throw new Error(`Unknown player: ${id}`);
  return found;
}

test("the button goes Play all, Attack, End turn", () => {
  let s = game({ hand: ["viper"] });
  expect(viewFor(s, "0").mainButton).toBe("playAll");
  s = act(s, { type: "playAll" });
  expect(viewFor(s, "0").mainButton).toBe("attack");
  s = act(s, { type: "attackPlayer", target: "1", amount: 1 });
  expect(viewFor(s, "0").mainButton).toBe("endTurn");
});

test("the button skips Attack behind an outpost", () => {
  const s = game({ combat: 3, enemyBases: ["warWorld"] });
  expect(viewFor(s, "0").mainButton).toBe("endTurn");
});

test("there is no button for a player who has to wait or to answer", () => {
  const s0 = game({ hand: ["scout"], bases: ["junkyard"] });
  expect(viewFor(s0, "1").mainButton).toBeNull();
  const s1 = act(s0, { type: "playAll" });
  expect(viewFor(s1, "0").mainButton).toBeNull();
  const s2 = act(game({ combat: 50 }), {
    type: "attackPlayer",
    target: "1",
    amount: 50,
  });
  expect(viewFor(s2, "0")).toMatchObject({
    mainButton: null,
    legal: [],
    result: { winners: ["0"] },
  });
});

test("a view hides the opponent's hand, all decks and the random generator", () => {
  const s = createGame({ mode: "standard", playerIds: ["0", "1"] }, 3);
  const text = JSON.stringify(viewFor(s, "0"));
  const hidden = [
    ...player(s, "1").hand,
    ...player(s, "1").deck,
    ...player(s, "0").deck,
    ...s.tradeDeck,
  ];
  for (const card of hidden) expect(text).not.toContain(`"${card}"`);
  expect(text).not.toContain("rng");
});

test("a view shows what is public, and counts the rest", () => {
  const s = game({
    hand: ["scout"],
    deck: ["viper", "viper"],
    discard: ["ram"],
    trade: 2,
    combat: 1,
    enemyHand: ["scout", "scout"],
    enemyBases: ["warWorld"],
  });
  const view = viewFor(s, "1");
  expect(view).toMatchObject({
    you: "1",
    active: "0",
    waitingFor: "0",
    turnNumber: 1,
    phase: "main",
    tradeRow: s.tradeRow,
    tradeDeckCount: s.tradeDeck.length,
    explorer: "explorer#1",
    explorerCount: 10,
    scrapHeap: [],
    choice: null,
    result: null,
  });
  expect(seat(view, "0")).toEqual({
    id: "0",
    side: 0,
    authority: 50,
    trade: 2,
    combat: 1,
    hand: null,
    handCount: 1,
    deckCount: 2,
    discard: ["ram#1"],
    inPlay: [],
    pendingDiscards: 0,
  });
  expect(seat(view, "1")).toMatchObject({
    side: 1,
    hand: ["scout#2", "scout#3"],
    handCount: 2,
    inPlay: [{ id: "warWorld#1" }],
  });
});

test("only the player who must answer sees the choice", () => {
  const s = act(game({ hand: ["scout"], bases: ["junkyard"] }), {
    type: "playAll",
  });
  expect(viewFor(s, "0").choice).toEqual(s.choice);
  expect(viewFor(s, "1")).toMatchObject({
    choice: null,
    waitingFor: "0",
    legal: [],
  });
});

test("changing a view does not change the state", () => {
  const s = act(
    game({
      hand: ["scout", "viper"],
      discard: ["ram"],
      bases: ["junkyard"],
      enemyBases: ["warWorld"],
    }),
    { type: "playAll" },
  );
  const saved = structuredClone(s);
  const view = viewFor(s, "0");
  view.tradeRow.pop();
  view.scrapHeap.push("viper#4");
  for (const seen of view.players) {
    seen.hand?.pop();
    seen.discard.pop();
    for (const card of seen.inPlay) card.abilities.primary = "none";
  }
  if (view.choice?.kind !== "pickCards") throw new Error("No cards to pick");
  view.choice.eligible.pop();
  for (const action of view.legal)
    if (action.type === "pickCards") action.cards.pop();
  expect(s).toEqual(saved);
});

test("legal actions list what the active player can do", () => {
  const s = game({
    hand: ["scout"],
    bases: ["barterWorld"],
    tradeRow: ["ram", "flagship"],
    trade: 3,
    combat: 6,
    enemyBases: ["blobWheel", "blobWorld"],
  });
  expect(legalActions(s, "0")).toEqual([
    { type: "playCard", card: "scout#1" },
    { type: "playAll" },
    { type: "useAbility", card: "barterWorld#1", ability: "primary" },
    { type: "useAbility", card: "barterWorld#1", ability: "scrap" },
    { type: "acquire", card: "ram#1" },
    { type: "acquire", card: "explorer#1" },
    { type: "attackBase", card: "blobWheel#1" },
    { type: "attackPlayer", target: "1", amount: 6 },
    { type: "endTurn" },
  ]);
  expect(legalActions(s, "1")).toEqual([]);
  const less: Action = { type: "attackPlayer", target: "1", amount: 2 };
  expect(applyAction(s, "0", less).ok).toBe(true);
});

test("legal answers list every combination of cards, and Later", () => {
  const s = act(game({ hand: ["scout", "viper"], bases: ["brainWorld"] }), {
    type: "playAll",
  });
  expect(legalActions(s, "0")).toEqual([
    { type: "pickCards", cards: [] },
    { type: "pickCards", cards: ["scout#1"] },
    { type: "pickCards", cards: ["viper#1"] },
    { type: "pickCards", cards: ["scout#1", "viper#1"] },
    { type: "postpone" },
  ]);
});

test("legal answers cover options, confirmations and destinations", () => {
  const playAll: Action = { type: "playAll" };
  const option = act(game({ bases: ["barterWorld"] }), playAll);
  expect(legalActions(option, "0")).toEqual([
    { type: "pickOption", index: 0 },
    { type: "pickOption", index: 1 },
    { type: "postpone" },
  ]);
  const confirm = act(
    game({ bases: ["machineBase"], deck: ["scout"] }),
    playAll,
  );
  expect(legalActions(confirm, "0")).toEqual([
    { type: "confirm" },
    { type: "postpone" },
  ]);
  const bought = act(
    game({ hand: ["cutter", "freighter"], tradeRow: ["ram"] }),
    playAll,
    { type: "acquire", card: "ram#1" },
  );
  expect(legalActions(bought, "0")).toEqual([
    { type: "pickDestination", to: "deck" },
    { type: "pickDestination", to: "discard" },
  ]);
});

test("every legal action is accepted, and the waiting player has none", () => {
  for (const seed of [1, 2, 3]) {
    for (const { before } of randomGame(seed, 250)) {
      for (const { id } of before.players) {
        const legal = legalActions(before, id);
        const { waitingFor } = viewFor(before, id);
        expect(legal.length > 0).toBe(id === waitingFor);
        for (const action of legal)
          expect(applyAction(before, id, action)).toMatchObject({ ok: true });
      }
    }
  }
});

test("Play all is over whenever no choice is pending", () => {
  for (const { after } of randomGame(4, 400))
    if (!after.choice) expect(after.turn.playAll).toBeNull();
});

test("no event names a card that the other player cannot see", () => {
  for (const seed of [5, 6, 7]) {
    for (const { before, after, events } of randomGame(seed, 400)) {
      const shuffled = events.some((e) => e.type === "shuffled");
      for (const event of events) {
        if (event.type === "drew")
          expect(Object.keys(event).sort()).toEqual([
            "count",
            "player",
            "type",
          ]);
        if (!("card" in event)) continue;
        // These two are shown face up, then go under a pile.
        if (event.type === "discarded" && shuffled) continue;
        if (event.type === "scrapped" && defOf(event.card).id === "explorer")
          continue;
        const seen = before.players
          .filter((p) => p.id !== event.player)
          .flatMap((p) => [viewFor(before, p.id), viewFor(after, p.id)]);
        expect(JSON.stringify(seen)).toContain(`"${event.card}"`);
      }
    }
  }
});
