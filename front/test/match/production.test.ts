import { Client } from "boardgame.io/client";
import { Local } from "boardgame.io/multiplayer";
import { expect, onTestFinished, test, vi } from "vitest";
import { createMatchGame } from "../../src/match/game";
import { createMatch, type MatchState } from "../../src/match/match";
import { play, setupOf } from "./helpers";

// Browsers get the minified immer of boardgame.io, whose drafts the project's
// own immer cannot read. In Node, only production loads it, so this must be
// set before the imports: hence a file of its own.
vi.hoisted(() => {
  process.env.NODE_ENV = "production";
});

test("a move works with the libraries that browsers get", () => {
  const start = createMatch(setupOf());
  const changes: MatchState[] = [];
  const client = Client({
    game: createMatchGame(
      start,
      (match) => changes.push(match),
      (reason) => {
        throw new Error(reason);
      },
    ),
    numPlayers: 2,
    multiplayer: Local(),
    playerID: start.state.turn.active,
    debug: false,
  });
  client.start();
  onTestFinished(() => client.stop());
  client.moves.act?.({ type: "playAll" });
  client.moves.undo?.();
  const played = play(start, { type: "playAll" });
  expect(changes).toEqual([
    played,
    {
      ...start,
      future: [
        { player: start.state.turn.active, action: { type: "playAll" } },
      ],
    },
  ]);
});
