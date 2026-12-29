import type { GameState, ModeRules, PlayerId, SideState } from "../types";

const STARTING_AUTHORITY = 50;

export function sidesOfOne(playerIds: PlayerId[]): SideState[] {
  return playerIds.map((id) => ({
    players: [id],
    authority: STARTING_AUTHORITY,
  }));
}

function isDefeated(state: GameState, player: PlayerId): boolean {
  return state.sides.some(
    (side) => side.players.includes(player) && side.authority <= 0,
  );
}

/** Every player for themselves; the last side with authority left wins. */
export const everyoneForThemselves: Pick<
  ModeRules,
  "attackTargets" | "nextPlayer" | "winners"
> = {
  attackTargets(state, attacker) {
    return state.sides
      .filter((side) => side.authority > 0 && !side.players.includes(attacker))
      .flatMap((side) => side.players);
  },

  nextPlayer(state) {
    const seats = state.players.map((p) => p.id);
    const current = seats.indexOf(state.turn.active);
    const following = [
      ...seats.slice(current + 1),
      ...seats.slice(0, current + 1),
    ];
    const next = following.find((id) => !isDefeated(state, id));
    if (next === undefined) throw new Error("Every player is defeated");
    return next;
  },

  winners(state) {
    const [winner, ...others] = state.sides.filter((s) => s.authority > 0);
    return winner && others.length === 0 ? [...winner.players] : null;
  },
};
