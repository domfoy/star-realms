import { Fragment, useId, type ReactNode } from "react";
import {
  defOf,
  type AbilityKind,
  type CardDef,
  type CardId,
  type Effect,
  type Faction,
} from "../engine";
import {
  ABILITY_NAMES,
  ALLY_FOR_ALL_TEXT,
  RESOURCE_NAMES,
  effectText,
  effectTextAfterOr,
  gainOf,
  kindOfCard,
} from "./cardText";
import { Amount, FactionSymbol, Glyph, type GlyphKind } from "./icons";
import "./CardFace.css";

export type Glow = "none" | "pick" | "attack" | "scrap";

const GLOW_NAMES: Record<Glow, string> = {
  none: "",
  pick: ", can be picked",
  attack: ", can be attacked",
  scrap: ", scrap ability unused",
};

const FACTION_CLASSES: Record<Faction, string> = {
  Blob: "blob",
  "Machine Cult": "machine-cult",
  "Star Empire": "star-empire",
  "Trade Federation": "trade-federation",
  Unaligned: "unaligned",
};

const MARKED: AbilityKind[] = ["ally", "scrap"];

/**
 * A card, face up. Its size comes from the CSS variable `--card-w`, the length
 * of its short side. A base is wider than high; `sideways` turns it so that it
 * takes the space of a ship. `only`: shows these effects instead of all.
 */
export function CardFace(props: {
  card: CardId;
  size: "small" | "medium" | "large";
  sideways?: boolean;
  glow?: Glow;
  selected?: boolean;
  dimmed?: boolean;
  only?: Effect[];
  /** Said with the name, where two players can have the same card. */
  owner?: string;
  onClick?: () => void;
}) {
  const { card, size, sideways, glow = "none", selected, onClick } = props;
  const { only, owner } = props;
  const def = defOf(card);
  const small = size === "small";
  const textId = useId();
  const name = only
    ? `${def.name}: ${effectText(only)}`
    : `${def.name}, ${def.faction} ${kindOfCard(def)}, cost ${def.cost}${GLOW_NAMES[glow]}${owner === undefined ? "" : `, owned by ${owner}`}`;
  const className = [
    "card",
    `card--${size}`,
    `card--${def.type}`,
    `card--${FACTION_CLASSES[def.faction]}`,
    glow !== "none" && `card--glow-${glow}`,
    sideways && def.type === "base" && "card--sideways",
    selected && "card--selected",
    props.dimmed && "card--dimmed",
    only && "card--only",
  ]
    .filter(Boolean)
    .join(" ");
  const cost = (
    <span className="card__cost">
      <Amount kind="trade" value={def.cost} label={`Cost ${def.cost}`} />
    </span>
  );

  const content = (
    <>
      <span className="card__face">
        <span className="card__header">
          {!small && (
            <span className="card__symbol">
              <FactionSymbol faction={def.faction} />
            </span>
          )}
          <span className="card__title">
            <span className="card__name">{def.name}</span>
            {!small && (
              <span className="card__type">
                {def.faction} {def.type}
              </span>
            )}
          </span>
          {!small && cost}
        </span>
        <span className="card__art">
          <span className="card__emblem">
            <FactionSymbol faction={def.faction} />
          </span>
          {small && cost}
          {def.type === "base" && <Defense def={def} />}
        </span>
        <span className="card__text" id={textId}>
          {only ? (
            <span className="ability ability--primary">
              <Effects effects={only} small={false} />
            </span>
          ) : (
            <Abilities def={def} small={small} />
          )}
        </span>
      </span>
      <Badge glow={glow} selected={selected} />
    </>
  );

  // Large cards are already as readable as can be: no zoom.
  const zoomable = size === "large" ? undefined : card;
  if (!onClick)
    return (
      <span
        className={className}
        role="group"
        aria-label={name}
        data-card={zoomable}
      >
        {content}
      </span>
    );
  return (
    <button
      type="button"
      className={className}
      aria-label={name}
      aria-describedby={textId}
      aria-pressed={selected}
      data-card={zoomable}
      onClick={onClick}
    >
      {content}
    </button>
  );
}

function Defense({ def }: { def: CardDef }) {
  return (
    <span className="card__defense">
      <Amount
        kind={def.outpost ? "outpost" : "defense"}
        value={def.defense}
        label={`Defense ${def.defense}`}
      />
      {def.outpost && <span className="card__outpost">Outpost</span>}
    </span>
  );
}

/** Says what the glow means without relying on its colour. */
function Badge({ glow, selected }: { glow: Glow; selected?: boolean }) {
  const kinds: Record<Glow, GlyphKind | null> = {
    none: null,
    pick: null,
    attack: "target",
    scrap: "scrap",
  };
  const kind = selected ? "check" : kinds[glow];
  if (kind === null) return null;
  return (
    <span className={`card__badge card__badge--${kind}`}>
      <Glyph kind={kind} />
    </span>
  );
}

function Abilities({ def, small }: { def: CardDef; small: boolean }) {
  return (
    <>
      {def.primary.length > 0 && (
        <span className="ability ability--primary">
          <Effects effects={def.primary} small={small} />
        </span>
      )}
      {def.passive !== "none" && (
        <span className="ability ability--primary">
          <Passive def={def} small={small} />
        </span>
      )}
      {MARKED.filter((kind) => def[kind].length > 0).map((kind) => (
        <span key={kind} className={`ability ability--${kind}`}>
          <span className="ability__mark">
            {kind === "ally" ? (
              <FactionSymbol faction={def.faction} label={ABILITY_NAMES.ally} />
            ) : (
              <Glyph kind="scrap" label={ABILITY_NAMES.scrap} />
            )}
          </span>
          <span className="ability__effects">
            <Effects effects={def[kind]} small={small} />
          </span>
        </span>
      ))}
    </>
  );
}

function Passive({ def, small }: { def: CardDef; small: boolean }) {
  if (def.passive === "combatPerShip")
    return (
      <>
        {small ? "Per ship " : "Each ship you play adds "}
        <Amount kind="combat" value={1} label="1 Combat" />
      </>
    );
  return small ? "Ally for all" : ALLY_FOR_ALL_TEXT;
}

function Effects({ effects, small }: { effects: Effect[]; small: boolean }) {
  return effects.map((effect, index) => (
    <Fragment key={index}>
      {index > 0 && " "}
      <EffectFace effect={effect} small={small} />
    </Fragment>
  ));
}

function EffectFace({ effect, small }: { effect: Effect; small: boolean }) {
  const gain = gainOf(effect);
  if (gain) {
    const label = `${gain.amount} ${RESOURCE_NAMES[gain.resource]}`;
    return <Amount kind={gain.resource} value={gain.amount} label={label} />;
  }
  if (effect.kind === "chooseOne")
    return effect.options.map((option, index) => (
      <Fragment key={index}>
        {index > 0 && <span className="card__or"> or </span>}
        <Option effects={option} first={index === 0} small={small} />
      </Fragment>
    ));
  const text = effectText([effect]);
  if (small) {
    const { kind, count = 1 } = glyphOf(effect);
    return (
      <>
        <Glyph kind={kind} label={text} />
        {count > 1 && (
          <span className="ability__count" aria-hidden="true">
            ×{count}
          </span>
        )}
      </>
    );
  }
  return <span className="card__sentence">{text}</span>;
}

/** One side of an either/or: an amount, or text that continues the sentence. */
function Option(props: { effects: Effect[]; first: boolean; small: boolean }) {
  const { effects, first, small } = props;
  return effects.map((effect, index): ReactNode => {
    if (small || first || gainOf(effect))
      return <EffectFace key={index} effect={effect} small={small} />;
    return <span key={index}>{effectTextAfterOr([effect])}</span>;
  });
}

/** The icon that stands for an effect without room for its text, and how many cards it is about. */
function glyphOf(effect: Effect): { kind: GlyphKind; count?: number } {
  switch (effect.kind) {
    case "draw":
      return { kind: "draw", count: effect.amount };
    case "discardThenDraw":
      return { kind: "draw", count: effect.max };
    case "drawPerBlobPlayed":
      return { kind: "draw" };
    case "opponentDiscards":
      return { kind: "discard" };
    case "scrapCards":
      return { kind: "scrap", count: effect.max };
    case "destroyBase":
      return { kind: "destroy" };
    default:
      return { kind: "more" };
  }
}
