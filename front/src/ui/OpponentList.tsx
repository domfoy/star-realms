import {
  defOf,
  type GameView,
  type PlayerId,
  type PlayerView,
} from "../engine";
import { isOut } from "../match/shown";
import { cardCount } from "./describe";
import { Amount, Glyph } from "./icons";
import { isBase } from "./offers";
import "./OpponentList.css";

/**
 * Every opponent of a free-for-all. A click keeps one on display, a mouse over
 * a row only previews that one: null once it has left the list.
 */
export function OpponentList(props: {
  opponents: PlayerView[];
  game: GameView;
  names: Record<PlayerId, string>;
  display: PlayerId;
  onPreview(player: PlayerId | null): void;
  onKeep(player: PlayerId): void;
}) {
  const { opponents, game, names, display, onPreview, onKeep } = props;
  return (
    <section
      className="opponents"
      aria-label="Opponents"
      onPointerLeave={() => onPreview(null)}
    >
      {opponents.map((player) => (
        <OpponentRow
          key={player.id}
          player={player}
          name={names[player.id] ?? ""}
          active={player.id === game.active}
          onDisplay={player.id === display}
          attackable={canBeAttacked(player, game)}
          onHover={() => onPreview(player.id)}
          onClick={() => {
            onPreview(null);
            onKeep(player.id);
          }}
        />
      ))}
    </section>
  );
}

function OpponentRow(props: {
  player: PlayerView;
  name: string;
  active: boolean;
  onDisplay: boolean;
  attackable: boolean;
  onHover(): void;
  onClick(): void;
}) {
  const { player, name, active, onDisplay, attackable } = props;
  const { authority, pendingDiscards } = player;
  const out = isOut(player);
  const bases = player.inPlay.filter(isBase);
  const baseCount = `${bases.length} ${bases.length === 1 ? "base" : "bases"}`;
  const isProtected = bases.some((base) => defOf(base.id).outpost);
  const facts = out
    ? ["out"]
    : [
        `${authority} authority`,
        active && "playing",
        bases.length > 0 && baseCount,
        isProtected && "protected by an outpost",
        pendingDiscards > 0 && `must discard ${cardCount(pendingDiscards)}`,
      ];
  const label = [
    ...facts,
    onDisplay && "on display",
    attackable && "can be attacked",
  ]
    .filter(Boolean)
    .join(", ");
  const className = [
    "opponent",
    onDisplay && "opponent--on-display",
    attackable && "opponent--attackable",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type="button"
      className={className}
      aria-label={`${name}: ${label}`}
      disabled={out}
      // A finger also "enters", but it has no way to leave.
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") props.onHover();
      }}
      onClick={props.onClick}
    >
      <span className="opponent__name">
        {onDisplay && <Glyph kind="onDisplay" />}
        {name}
      </span>
      <span className="opponent__facts">
        {out && "Out"}
        {active && <span>Playing</span>}
        {isProtected && <Glyph kind="shield" />}
        {bases.length > 0 && baseCount}
        {pendingDiscards > 0 && (
          <span className="opponent__discards">
            <Glyph kind="discard" />
            {pendingDiscards}
          </span>
        )}
      </span>
      {!out && (
        <span className="opponent__authority">
          <Amount
            kind="authority"
            value={authority}
            label={`${authority} authority`}
          />
        </span>
      )}
    </button>
  );
}

/** The player, or one of their bases. */
function canBeAttacked(player: PlayerView, { legal }: GameView): boolean {
  return legal.some(
    (action) =>
      (action.type === "attackPlayer" && action.target === player.id) ||
      (action.type === "attackBase" &&
        player.inPlay.some((card) => card.id === action.card)),
  );
}
