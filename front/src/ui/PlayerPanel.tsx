import type { PlayerView } from "../engine";
import { cardCount } from "./describe";
import { Amount, Glyph } from "./icons";

/** A player's name and authority. It never sends an attack by itself. */
export function PlayerPanel(props: {
  name: string;
  player: PlayerView;
  active: boolean;
  attackable: boolean;
}) {
  const { name, player, active, attackable } = props;
  const className = [
    "panel",
    active && "panel--active",
    attackable && "panel--attackable",
  ]
    .filter(Boolean)
    .join(" ");
  const label = `${name}: ${player.authority} authority`;
  return (
    <div
      className={className}
      role="group"
      aria-label={attackable ? `${label}, can be attacked` : label}
    >
      <span className="panel__name">{name}</span>
      <span className="panel__authority">
        <Amount
          kind="authority"
          value={player.authority}
          label={`${player.authority} authority`}
        />
      </span>
      {active && <span className="panel__turn">Playing</span>}
      {player.pendingDiscards > 0 && (
        <span
          className="panel__discards"
          role="img"
          aria-label={`Must discard ${cardCount(player.pendingDiscards)}`}
        >
          <Glyph kind="discard" />
          {player.pendingDiscards}
        </span>
      )}
      {attackable && (
        <span className="panel__badge">
          <Glyph kind="target" />
        </span>
      )}
    </div>
  );
}
