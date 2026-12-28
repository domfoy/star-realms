import { Client } from "boardgame.io/client";
import { Local } from "boardgame.io/multiplayer";
import { expect, onTestFinished, test, vi } from "vitest";
import type { Action, PlayerId } from "../../src/engine";
import { createMatchGame, isMatchView } from "../../src/match/game";
import {
  createMatch,
  viewMatch,
  type MatchState,
  type Seat,
} from "../../src/match/match";
import { find, game, player } from "../engine/helpers";
import { play, setupOf } from "./helpers";

/** A match run through boardgame.io: a client per seat, and a spectator. */
function start(initial: MatchState = createMatch(setupOf())) {
  const changes: MatchState[] = [];
  const reasons: string[] = [];
  const matchGame = createMatchGame(
    initial,
    (match) => changes.push(match),
    (reason) => reasons.push(reason),
  );
  const multiplayer = Local();
  const matchID = crypto.randomUUID();
  const join = (playerID?: string) => {
    const client = Client({
      game: matchGame,
      numPlayers: initial.setup.seats.length,
      multiplayer,
      matchID,
      playerID,
      debug: false,
    });
    client.start();
    onTestFinished(() => client.stop());
    return client;
  };
  const seats = new Map(
    initial.setup.seats.map((_, seat) => [String(seat), join(String(seat))]),
  );
  const seat = (id: PlayerId) => {
    const client = seats.get(id);
    if (!client) throw new Error(`No seat for player ${id}`);
    return client;
  };
  return { seat, spectator: join(), changes, reasons };
}

type MatchClient = ReturnType<typeof start>["spectator"];

function stateOf(client: MatchClient) {
  const state = client.getState();
  if (!state) throw new Error("Not synchronised");
  return state;
}

function viewOf(client: MatchClient) {
  const { G } = stateOf(client);
  if (!isMatchView(G)) throw new Error("Not a view");
  return G;
}

function move(client: MatchClient, name: string, ...args: unknown[]) {
  const dispatch = client.moves[name];
  if (!dispatch) throw new Error(`No move ${name}`);
  dispatch(...args);
}

/** Catches what boardgame.io logs as errors during this test. */
function loggedErrors(): () => string[] {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  onTestFinished(() => spy.mockRestore());
  return () => spy.mock.calls.map((call) => call.join(" "));
}

/** A new match, with a card its first player can play. */
function opening() {
  const match = createMatch(setupOf());
  const { active } = match.state.turn;
  const other = active === "0" ? "1" : "0";
  const [card] = player(match.state, active).hand;
  if (!card) throw new Error("Empty hand");
  const playFirst: Action = { type: "playCard", card };
  return { match, active, other, card, playFirst };
}

test("a move by one player shows up in both views, and runs once", () => {
  const { match, active, other, card, playFirst } = opening();
  const clients = start(match);
  move(clients.seat(active), "act", playFirst);

  const after = play(match, playFirst);
  expect(viewOf(clients.seat(active))).toEqual(viewMatch(after, active));
  expect(viewOf(clients.seat(other))).toEqual(viewMatch(after, other));
  expect(JSON.stringify(viewOf(clients.seat(other)))).toContain(card);
  expect(clients.changes).toEqual([after]);
  expect(() => structuredClone(clients.changes[0])).not.toThrow();
  expect(clients.reasons).toEqual([]);
});

test("a client never receives another player's hand", () => {
  const { match, active, other, playFirst } = opening();
  const clients = start(match);
  const expectHidden = (client: MatchClient, owner: string) => {
    const received = JSON.stringify(stateOf(client));
    const { state } = clients.changes.at(-1) ?? match;
    for (const card of player(state, owner).hand)
      expect(received).not.toContain(`"${card}"`);
    for (const key of ["seed", "rng", "deck", "past", "future"])
      expect(received).not.toContain(`"${key}":`);
  };
  const expectAllHidden = () => {
    expectHidden(clients.seat(active), other);
    expectHidden(clients.seat(other), active);
    expectHidden(clients.spectator, active);
    expectHidden(clients.spectator, other);
  };

  expectAllHidden();
  move(clients.seat(active), "act", playFirst);
  expect(clients.changes).toHaveLength(1);
  expectAllHidden();
});

test("a spectator sees no hand and can do nothing", () => {
  const view = viewOf(start().spectator);
  expect(view.game.players.map((seat) => seat.hand)).toEqual([null, null]);
  expect(view.game.legal).toEqual([]);
  expect(view).toMatchObject({ canUndo: false, canRedo: false });
});

test("a move by the wrong player changes nothing and is reported once", () => {
  const errors = loggedErrors();
  const { match, other, playFirst } = opening();
  const clients = start(match);
  const before = viewOf(clients.seat(other));
  move(clients.seat(other), "act", playFirst);

  expect(viewOf(clients.seat(other))).toEqual(before);
  expect(clients.changes).toEqual([]);
  expect(clients.reasons).toEqual(["It is not your turn"]);
  expect(errors()).toEqual([expect.stringContaining("invalid move: act")]);
});

test("undo and redo go through their own moves", () => {
  const errors = loggedErrors();
  const { match, active, playFirst } = opening();
  const clients = start(match);
  const client = clients.seat(active);
  move(client, "act", playFirst);
  const played = viewOf(client);

  move(client, "undo");
  expect(viewOf(client).game).toEqual(viewMatch(match, active).game);
  move(client, "redo");
  expect(viewOf(client)).toEqual(played);
  expect(clients.changes).toHaveLength(3);
  expect(errors()).toEqual([]);

  move(client, "redo");
  expect(viewOf(client)).toEqual(played);
  expect(clients.changes).toHaveLength(3);
  expect(clients.reasons).toEqual(["Nothing to redo"]);
  expect(errors()).toEqual([expect.stringContaining("invalid move: redo")]);
});

test("a win ends the boardgame.io game", () => {
  const state = game({ combat: 50 });
  const clients = start({ ...createMatch(setupOf()), state });
  expect(stateOf(clients.seat("0")).ctx.gameover).toBeUndefined();
  move(clients.seat("0"), "act", {
    type: "attackPlayer",
    target: "1",
    amount: 50,
  });
  expect(stateOf(clients.seat("0")).ctx.gameover).toEqual({ winners: ["0"] });
  expect(stateOf(clients.seat("1")).ctx.gameover).toEqual({ winners: ["0"] });
});

test("a game created from a loaded match continues it", () => {
  const state = game({ hand: ["scout", "viper"] });
  const fresh = { ...createMatch(setupOf()), state };
  const loaded = play(fresh, { type: "playCard", card: find(state, "scout") });
  const clients = start(loaded);
  expect(viewOf(clients.seat("0"))).toEqual(viewMatch(loaded, "0"));

  const next: Action = { type: "playCard", card: find(state, "viper") };
  move(clients.seat("0"), "act", next);
  expect(clients.changes).toEqual([play(loaded, next)]);
  move(clients.seat("0"), "undo");
  move(clients.seat("0"), "undo");
  expect(clients.changes.at(-1)?.state).toEqual(state);
});

test("boardgame.io's own events and undo change nothing", () => {
  const errors = loggedErrors();
  const { match, active, playFirst } = opening();
  const clients = start(match);
  const client = clients.seat(active);
  move(client, "act", playFirst);
  const { G, ctx } = stateOf(client);

  expect(client.events).toEqual({});
  client.events.endTurn?.();
  client.events.endGame?.();
  client.undo();
  client.redo();

  expect(stateOf(client)).toMatchObject({ G, ctx });
  expect(stateOf(clients.spectator).ctx).toEqual(ctx);
  expect(clients.changes).toHaveLength(1);
  expect(errors()).toContainEqual(
    expect.stringContaining("Undo is not enabled"),
  );
  expect(errors()).toContainEqual(
    expect.stringContaining("Redo is not enabled"),
  );
});

test("the number of players comes from the match's seats", () => {
  const match = createMatch(setupOf());
  const third: Seat = { name: "Cy", kind: "human" };
  const seats = [...match.setup.seats, third];
  const matchGame = createMatchGame(
    { ...match, setup: { ...match.setup, seats } },
    () => {},
    () => {},
  );
  expect(matchGame).toMatchObject({ minPlayers: 3, maxPlayers: 3 });
});
