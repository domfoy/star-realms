import { useState } from "react";
import type { GameView, PlayerId, PlayerView } from "../engine";
import { isOut } from "../match/shown";

/** The opponents people have chosen to keep on display. */
export interface Kept {
  /** On their own turn, by person. */
  byPerson: Record<PlayerId, PlayerId>;
  /** During someone else's turn: it only counts for that turn. */
  watching: { turn: number; player: PlayerId } | null;
}

export const NOTHING_KEPT: Kept = { byPerson: {}, watching: null };

/**
 * Whether the screens are those for several opponents. By the size of the match:
 * they stay when a single opponent is left.
 */
export function hasSeveralOpponents(game: GameView): boolean {
  return game.players.length > 2;
}

/** The other players, in turn order starting after you. */
export function opponentsInOrder(game: GameView): PlayerView[] {
  const { players, you } = game;
  const seat = players.findIndex(({ id }) => id === you);
  return [...players.slice(seat + 1), ...players.slice(0, seat)];
}

/** The opponent whose cards are on the table. */
export function onDisplay(game: GameView, kept: Kept): PlayerId {
  const opponents = opponentsInOrder(game);
  const playing = opponents.filter((player) => !isOut(player));
  const wanted = wantedIn(game, kept).find((id) =>
    playing.some((player) => player.id === id),
  );
  return wanted ?? (playing[0] ?? opponents[0])?.id ?? game.you;
}

/** The best first. */
function wantedIn(game: GameView, kept: Kept): (PlayerId | undefined)[] {
  const { you, active, turnNumber } = game;
  if (active === you) return [kept.byPerson[you]];
  const { watching } = kept;
  return watching?.turn === turnNumber ? [watching.player, active] : [active];
}

export function keep(game: GameView, kept: Kept, player: PlayerId): Kept {
  const { you, active, turnNumber } = game;
  return active === you
    ? { ...kept, byPerson: { ...kept.byPerson, [you]: player } }
    : { ...kept, watching: { turn: turnNumber, player } };
}

/** For the parent of the board, so that it survives "Pass to…". */
export function useDisplay(game: GameView): {
  display: PlayerId;
  onKeep(player: PlayerId): void;
} {
  const [kept, setKept] = useState(NOTHING_KEPT);
  return {
    display: onDisplay(game, kept),
    onKeep: (player) => setKept((before) => keep(game, before, player)),
  };
}
