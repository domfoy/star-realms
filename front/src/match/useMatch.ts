import { Client } from "boardgame.io/client";
import { Local } from "boardgame.io/multiplayer";
import { useEffect, useMemo, useRef, useState } from "react";
import { chooseAction } from "../ai/chooseAction";
import type { Action, PlayerId } from "../engine";
import { createMatchGame, isMatchView } from "./game";
import { viewMatch, type MatchState, type MatchView } from "./match";
import type { SaveStore } from "./saves";

/** What a player can do with the match on screen. */
export interface BoardHandlers {
  act(action: Action): void;
  undo(): void;
  redo(): void;
}

/** Time to see each action of the computer. */
const COMPUTER_DELAY = 300;
const REFUSAL_SHOWN_FOR = 3000;

/**
 * Runs a match for one screen, from `initial` on: later values are ignored.
 * `view` belongs to the human playing the computer, otherwise to whoever must
 * act. It stays the same object until the match changes.
 */
export function useMatch(
  initial: MatchState,
  saves: SaveStore,
  { computerDelayMs = COMPUTER_DELAY }: { computerDelayMs?: number } = {},
): {
  view: MatchView;
  handlers: BoardHandlers;
  busy: boolean;
  notSaved: boolean;
  refusal: string | null;
} {
  const latest = useRef(initial);
  const table = useRef<Table | null>(null);
  const [view, setView] = useState(() => firstView(initial));
  const [notSaved, setNotSaved] = useState(false);
  // An object, so that the same reason twice is shown for longer.
  const [refusal, setRefusal] = useState<{ reason: string } | null>(null);

  useEffect(() => {
    const save = () => setNotSaved(!saves.save(latest.current));
    // A new match is in the list at once.
    if (latest.current.actions.length === 0) save();
    const opened = openTable(latest.current, {
      onChange: (match) => {
        latest.current = match;
        save();
      },
      onRefused: (reason) => {
        console.error(`Refused action: ${reason}`);
        setRefusal({ reason });
      },
      onView: (seen) => {
        if (seen.game.you === playerShown(seen)) setView(seen);
      },
    });
    table.current = opened;
    return () => {
      table.current = null;
      opened.close();
    };
  }, [saves]);

  useEffect(() => {
    if (!refusal) return;
    const timer = setTimeout(() => setRefusal(null), REFUSAL_SHOWN_FOR);
    return () => clearTimeout(timer);
  }, [refusal]);

  const busy = isComputerNext(view);
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => {
      if (table.current) playComputer(table.current, view.game.waitingFor);
    }, computerDelayMs);
    return () => clearTimeout(timer);
  }, [busy, view, computerDelayMs]);

  const { you } = view.game;
  const handlers = useMemo<BoardHandlers>(
    () => ({
      act: (action) => void table.current?.send(you, "act", action),
      undo: () => void table.current?.send(you, "undo"),
      redo: () => void table.current?.send(you, "redo"),
    }),
    [you],
  );

  return { view, handlers, busy, notSaved, refusal: refusal?.reason ?? null };
}

/** A match being played through boardgame.io, with a client per seat. */
interface Table {
  /** Whether the match accepted the move. */
  send(
    player: PlayerId,
    move: "act" | "undo" | "redo",
    ...args: Action[]
  ): boolean;
  viewOf(player: PlayerId): MatchView | null;
  close(): void;
}

/** Opens the match for all its seats. No move may be sent from inside `onView`. */
function openTable(
  initial: MatchState,
  on: {
    onChange(match: MatchState): void;
    onRefused(reason: string): void;
    /** Each player's view, after each change. */
    onView(view: MatchView): void;
  },
): Table {
  let changes = 0;
  const game = createMatchGame(
    initial,
    (match) => {
      changes++;
      on.onChange(match);
    },
    on.onRefused,
  );
  const multiplayer = Local();
  const { id, seats } = initial.setup;
  const join = (playerID: PlayerId) => {
    const client = Client({
      game,
      numPlayers: seats.length,
      multiplayer,
      matchID: id,
      playerID,
      debug: false,
    });
    client.start();
    // boardgame.io also notifies when subscribing and after a refusal, with a
    // new but equal state: only the first one after each change is news.
    let reported = changes;
    client.subscribe((state) => {
      if (reported === changes || !state || !isMatchView(state.G)) return;
      reported = changes;
      on.onView(state.G);
    });
    return client;
  };
  const clients = new Map(
    seats.map((_, seat) => [String(seat), join(String(seat))]),
  );

  return {
    // With `Local`, a move has run by the time its dispatch returns.
    send(player, move, ...args) {
      const before = changes;
      clients.get(player)?.moves[move]?.(...args);
      return changes > before;
    },
    viewOf(player) {
      const state = clients.get(player)?.getState();
      return state && isMatchView(state.G) ? state.G : null;
    },
    close() {
      for (const client of clients.values()) client.stop();
    },
  };
}

/**
 * One action of the computer. When it fails, or its action is refused, it ends
 * its turn if it can; otherwise the first legal action is taken.
 */
function playComputer(table: Table, player: PlayerId): void {
  const view = table.viewOf(player);
  if (!view) return;
  try {
    if (table.send(player, "act", chooseAction(view.game))) return;
  } catch (error) {
    console.error(`The computer could not choose: ${error}`);
  }
  const { legal } = view.game;
  const endTurn = legal.filter((action) => action.type === "endTurn");
  // The first is accepted, unless `legal` is wrong: then the next is tried.
  [...endTurn, ...legal].some((action) => table.send(player, "act", action));
}

function firstView(match: MatchState): MatchView {
  const anyone = viewMatch(match, "0");
  return viewMatch(match, playerShown(anyone));
}

/** Whose view is on screen: the only human, or whoever must act. */
function playerShown({ setup, game }: MatchView): PlayerId {
  const humans = game.players.filter(
    (_, seat) => setup.seats[seat]?.kind === "human",
  );
  const [only] = humans;
  return only && humans.length === 1 ? only.id : game.waitingFor;
}

function isComputerNext({ setup, game }: MatchView): boolean {
  const seat = game.players.findIndex(({ id }) => id === game.waitingFor);
  return game.result === null && setup.seats[seat]?.kind === "computer";
}
