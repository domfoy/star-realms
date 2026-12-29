import { Client } from "boardgame.io/client";
import { Local } from "boardgame.io/multiplayer";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { chooseAction } from "../ai/chooseAction";
import type { Action, PlayerId } from "../engine";
import { createMatchGame, isMatchView } from "./game";
import { viewMatch, type MatchState, type MatchView } from "./match";
import type { SaveStore } from "./saves";
import { everyPersonOut, whatToShow, withoutHands, type Shown } from "./shown";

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
 * `shown` says what may be on screen, and `view` is that player's view, without
 * any hand unless it is their own. It stays the same object until the match or
 * `shown` changes.
 */
export function useMatch(
  initial: MatchState,
  saves: SaveStore,
  { computerDelayMs = COMPUTER_DELAY }: { computerDelayMs?: number } = {},
): {
  view: MatchView;
  shown: Shown;
  handlers: BoardHandlers;
  /** A computer is playing. */
  busy: boolean;
  /** Every person is out: the computers wait for `watch`. */
  out: boolean;
  /** The player of `shown` is in front of the screen. */
  confirm(): void;
  watch(): void;
  notSaved: boolean;
  refusal: string | null;
} {
  const latest = useRef(initial);
  const table = useRef<Table | null>(null);
  // One per seat, all of the same position.
  const [views, setViews] = useState(() =>
    initial.setup.seats.map((_, seat) => viewMatch(initial, String(seat))),
  );
  // The last person who confirmed being in front of the screen.
  const [present, setPresent] = useState<PlayerId | null>(null);
  const [watching, setWatching] = useState(false);
  const [notSaved, setNotSaved] = useState(false);
  // An object, so that the same reason twice is shown for longer.
  const [refusal, setRefusal] = useState<{ reason: string } | null>(null);

  useEffect(() => {
    const save = () => setNotSaved(!saves.save(latest.current));
    // A new match is in the list at once.
    if (latest.current.actions.length === 0) save();
    // Views come one seat after the other: they are only used once complete.
    let arrived: MatchView[] = [];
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
        arrived.push(seen);
        if (arrived.length < seen.setup.seats.length) return;
        setViews(arrived);
        arrived = [];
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

  const shown = whatToShow(viewOf(views, "0"), present);
  const { kind, player } = shown;
  const view = useMemo(() => {
    const own = viewOf(views, player);
    return kind === "own" ? own : withoutHands(own);
  }, [views, kind, player]);
  const confirm = useCallback(() => setPresent(player), [player]);
  const watch = useCallback(() => setWatching(true), []);

  const out = !watching && everyPersonOut(view);
  const busy = !out && isComputerNext(view);
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => {
      if (table.current) playComputer(table.current, view.game.waitingFor);
    }, computerDelayMs);
    return () => clearTimeout(timer);
  }, [busy, view, computerDelayMs]);

  const handlers = useMemo<BoardHandlers>(
    () => ({
      act: (action) => void table.current?.send(player, "act", action),
      undo: () => void table.current?.send(player, "undo"),
      redo: () => void table.current?.send(player, "redo"),
    }),
    [player],
  );

  return {
    view,
    shown,
    handlers,
    busy,
    out,
    confirm,
    watch,
    notSaved,
    refusal: refusal?.reason ?? null,
  };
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

function viewOf(views: MatchView[], player: PlayerId): MatchView {
  const view = views.find(({ game }) => game.you === player);
  if (!view) throw new Error(`No view of player ${player}`);
  return view;
}

function isComputerNext({ setup, game }: MatchView): boolean {
  const seat = game.players.findIndex(({ id }) => id === game.waitingFor);
  return game.result === null && setup.seats[seat]?.kind === "computer";
}
