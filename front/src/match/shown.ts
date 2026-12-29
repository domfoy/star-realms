import type { PlayerId, PlayerView } from "../engine";
import type { MatchView } from "./match";

/**
 * What may be on screen.
 * own: the player's view. table: from their seat, without any hand.
 * pass: "Pass to" them.
 */
export interface Shown {
  kind: "own" | "table" | "pass";
  player: PlayerId;
}

/**
 * The only place that decides whose hand may be seen: only its owner's, once
 * known to be in front of the screen. `present` is the last person who
 * confirmed being there. Every player's view gives the same answer.
 */
export function whatToShow(view: MatchView, present: PlayerId | null): Shown {
  const { players, waitingFor, result } = view.game;
  const people = peopleIn(view);
  const [first, ...others] = people;
  if (!first) throw new Error("Nobody to show this match to");

  if (others.length === 0) {
    const watching = isOut(first) && !result;
    return { kind: watching ? "table" : "own", player: first.id };
  }

  if (people.some(({ id }) => id === waitingFor)) {
    if (present === waitingFor) return { kind: "own", player: waitingFor };
    return result
      ? { kind: "table", player: present ?? waitingFor }
      : { kind: "pass", player: waitingFor };
  }

  const seat = players.findIndex(({ id }) => id === waitingFor);
  const next = [...players.slice(seat + 1), ...players.slice(0, seat)].find(
    (player) => people.includes(player) && !isOut(player),
  );
  return { kind: "table", player: present ?? (next ?? first).id };
}

/** The same view for someone who can only look. */
export function withoutActions(view: MatchView): MatchView {
  return {
    ...view,
    game: { ...view.game, legal: [], choice: null, mainButton: null },
    canUndo: false,
    canRedo: false,
  };
}

/** Every hand hidden, and nothing that can be done. */
export function withoutHands(view: MatchView): MatchView {
  // A choice can name cards of the hand, so it must go with the actions.
  const { game, ...rest } = withoutActions(view);
  const players = game.players.map((player) => ({ ...player, hand: null }));
  return { ...rest, game: { ...game, players } };
}

/** Whether no person is left in a game that goes on. */
export function everyPersonOut(view: MatchView): boolean {
  return view.game.result === null && peopleIn(view).every(isOut);
}

function peopleIn({ setup, game }: MatchView): PlayerView[] {
  return game.players.filter((_, seat) => setup.seats[seat]?.kind === "human");
}

export function isOut(player: PlayerView): boolean {
  return player.authority <= 0;
}
