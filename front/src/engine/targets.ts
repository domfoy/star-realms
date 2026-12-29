import { defOf } from "./cards";
import { rulesOf } from "./modes";
import type { CardId, GameState, PlayerId } from "./types";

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
