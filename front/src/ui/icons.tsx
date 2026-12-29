import type { ReactNode } from "react";
import type { Faction } from "../engine";

/** Every drawing here was made for this project, on a 24 x 24 grid. */
function Drawing({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      {...(label === undefined
        ? { "aria-hidden": true }
        : { role: "img", "aria-label": label })}
    >
      {children}
    </svg>
  );
}

export type AmountKind =
  | "trade"
  | "combat"
  | "authority"
  | "defense"
  | "outpost";

const SHIELD =
  "M12 1.5 21.5 4.5V12c0 5.4-3.9 8.9-9.5 10.5C6.4 20.9 2.5 17.4 2.5 12V4.5Z";

const AMOUNT_SHAPES: Record<AmountKind, ReactNode> = {
  trade: (
    <>
      <circle cx="12" cy="12" r="11" fill="#b27c06" />
      <circle cx="12" cy="12" r="9.3" fill="#ffd23f" />
    </>
  ),
  combat: (
    <>
      <path d="M12 0v24M0 12h24" stroke="#ff6b5e" strokeWidth="2.6" />
      <circle
        cx="12"
        cy="12"
        r="9"
        fill="#a3150f"
        stroke="#ff6b5e"
        strokeWidth="1.7"
      />
    </>
  ),
  authority: (
    <>
      <path
        d="M0 5h5v3H1.5ZM24 5h-5v3h3.5ZM1.8 9.5H5v3H3.3ZM22.2 9.5H19v3h1.7Z"
        fill="#3fbf6f"
      />
      <path
        d="M4.5 2h15v13.5L12 22.5l-7.5-7Z"
        fill="#0c5c2e"
        stroke="#5fe08f"
        strokeWidth="1.5"
      />
    </>
  ),
  defense: (
    <path d={SHIELD} fill="#d5dbe8" stroke="#7d879c" strokeWidth="1.5" />
  ),
  outpost: <path d={SHIELD} fill="#10141f" stroke="#fff" strokeWidth="2" />,
};

const DARK_NUMBERS: ReadonlySet<AmountKind> = new Set<AmountKind>([
  "trade",
  "defense",
]);

/** A number on the icon of what it counts. */
export function Amount(props: {
  kind: AmountKind;
  value: number;
  label: string;
}) {
  const { kind, value, label } = props;
  const text = String(value);
  return (
    <Drawing label={label}>
      {AMOUNT_SHAPES[kind]}
      <text
        x="12"
        y="12"
        dy="0.36em"
        textAnchor="middle"
        fontSize={text.length > 2 ? 9 : text.length > 1 ? 11.5 : 14}
        fontWeight="800"
        fill={DARK_NUMBERS.has(kind) ? "#14100a" : "#fff"}
      >
        {text}
      </text>
    </Drawing>
  );
}

const FACTION_SHAPES: Record<Faction, ReactNode> = {
  // Cells growing into each other, and one that broke away.
  Blob: (
    <>
      <circle cx="9.5" cy="9" r="7.5" />
      <circle cx="16.5" cy="15" r="6" />
      <circle cx="7.5" cy="18" r="4.5" />
      <circle cx="20.5" cy="4.5" r="2.5" />
      <g fill="#0b0f1b">
        <circle cx="9" cy="8.5" r="3" />
        <circle cx="17" cy="15.5" r="2.2" />
        <circle cx="7.3" cy="18.3" r="1.5" />
      </g>
    </>
  ),
  // A cog with a square hole.
  "Machine Cult": (
    <path
      fillRule="evenodd"
      d="M9.8 1h4.4l.6 3 1.9.8 2.6-1.7 3.1 3.1-1.7 2.6.8 1.9 3 .6v4.4l-3 .6-.8 1.9 1.7 2.6-3.1 3.1-2.6-1.7-1.9.8-.6 3H9.8l-.6-3-1.9-.8-2.6 1.7-3.1-3.1 1.7-2.6-.8-1.9-3-.6v-4.4l3-.6.8-1.9-1.7-2.6 3.1-3.1 2.6 1.7 1.9-.8ZM8 8v8h8V8Z"
      transform="translate(1.2 1.3) scale(.9)"
    />
  ),
  // Stacked rank stripes.
  "Star Empire": (
    <path d="M12 1.5 22 9v4.5L12 6 2 13.5V9ZM12 9l10 7.5V21l-10-7.5L2 21v-4.5ZM12 16.5l5 3.8v2.2H7v-2.2Z" />
  ),
  // A world and the route around it.
  "Trade Federation": (
    <>
      <circle cx="12" cy="12" r="6.3" />
      <ellipse
        cx="12"
        cy="12"
        rx="11"
        ry="3.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        transform="rotate(-28 12 12)"
      />
    </>
  ),
  // An empty diamond.
  Unaligned: (
    <path
      fillRule="evenodd"
      d="M12 1.5 22.5 12 12 22.5 1.5 12ZM12 7l-5 5 5 5 5-5Z"
    />
  ),
};

/** Drawn in the current text colour. */
export function FactionSymbol(props: { faction: Faction; label?: string }) {
  return (
    <Drawing label={props.label}>
      <g fill="currentColor">{FACTION_SHAPES[props.faction]}</g>
    </Drawing>
  );
}

export type GlyphKind =
  | "scrap"
  | "draw"
  | "discard"
  | "destroy"
  | "more"
  | "target"
  | "shield"
  | "onDisplay"
  | "check";

const CARD_OUTLINE =
  "M4 2.5h11a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 20V4A1.5 1.5 0 0 1 4 2.5Z";

/** Lines in the current text colour. */
const GLYPH_SHAPES: Record<GlyphKind, ReactNode> = {
  scrap: (
    <path d="M3.5 6h17M9 5.5V2.5h6v3M5.5 6l1.2 15.5h10.6L18.5 6M10 10v7.5M14 10v7.5" />
  ),
  draw: <path d={`${CARD_OUTLINE}M9.5 7.5v9M5.5 12h8M20.5 5v14`} />,
  discard: <path d={`${CARD_OUTLINE}M9.5 6.5v10M5.5 12.5l4 4 4-4M20.5 5v14`} />,
  destroy: (
    <path d="M12 2 21 5v7c0 5-3.6 8.5-9 10-5.4-1.5-9-5-9-10V5ZM13 2.5 9.5 9l5 3.5L11 21.5" />
  ),
  more: <path d="M4 7h16M4 12h16M4 17h10" />,
  target: <path d="M12 1v7M12 16v7M1 12h7M16 12h7M12 4a8 8 0 1 0 .01 0Z" />,
  shield: <path d={SHIELD} />,
  onDisplay: <path d="M6 4v16l13-8Z" fill="currentColor" />,
  check: <path d="m4 12.5 5.5 5.5L20 6.5" />,
};

export function Glyph(props: { kind: GlyphKind; label?: string }) {
  return (
    <Drawing label={props.label}>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {GLYPH_SHAPES[props.kind]}
      </g>
    </Drawing>
  );
}
