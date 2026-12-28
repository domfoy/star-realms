import { defOf } from "../cards";
import type { CardId, GameState, ModeRules, PlayerId } from "../types";

const STARTING_AUTHORITY = 50;

function isDefeated(state: GameState, player: PlayerId): boolean {
  return state.sides.some(
    (side) => side.players.includes(player) && side.authority <= 0,
  );
}

/** Every player for themselves; the last side with authority left wins. */
const standard: ModeRules = {
  setup(playerIds, first) {
    return {
      sides: playerIds.map((id) => ({
        players: [id],
        authority: STARTING_AUTHORITY,
      })),
      handSizes: Object.fromEntries(
        playerIds.map((id) => [id, id === first ? 3 : 5]),
      ),
    };
  },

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

const MODES: Record<GameState["mode"], ModeRules> = { standard };

export function rulesOf(mode: GameState["mode"]): ModeRules {
  return MODES[mode];
}

/** The bases a player has in play. */
function basesOf(state: GameState, player: PlayerId): CardId[] {
  return state.players
    .filter((p) => p.id === player)
    .flatMap((p) => p.inPlay.map((c) => c.id))
    .filter((card) => defOf(card).type === "base");
}

function isOutpost(card: CardId): boolean {
  return defOf(card).outpost;
}

/** Opponents the attacker can send combat at: an outpost protects its owner. */
export function attackablePlayers(
  state: GameState,
  attacker: PlayerId,
): PlayerId[] {
  return rulesOf(state.mode)
    .attackTargets(state, attacker)
    .filter((player) => !basesOf(state, player).some(isOutpost));
}

/** Enemy bases that can be attacked or destroyed: outposts come first. */
export function targetableBases(
  state: GameState,
  attacker: PlayerId,
): CardId[] {
  return rulesOf(state.mode)
    .attackTargets(state, attacker)
    .flatMap((player) => {
      const bases = basesOf(state, player);
      const outposts = bases.filter(isOutpost);
      return outposts.length > 0 ? outposts : bases;
    });
}
