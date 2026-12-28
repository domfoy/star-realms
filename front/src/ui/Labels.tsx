import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CardId, GameEvent } from "../engine";
import type { LogEntry, MatchView } from "../match/match";
import { RESOURCE_NAMES } from "./cardText";
import "./Labels.css";

/** Under the 900 ms allowed, and as long as the fade in Labels.css. */
const SHOWN_FOR = 850;

type Gain = Extract<GameEvent, { type: "gained" }>;

interface Label {
  id: number;
  gain: Gain;
  left: number;
  top: number;
  line: number; // under the other labels of the same card
}

/** What was just gained, over the card that gave it. Never takes a click. */
export function Labels({ view }: { view: MatchView }) {
  const { setup, log } = view;
  const seen = useRef({ match: setup.id, log });
  const layer = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const [labels, setLabels] = useState<Label[]>([]);

  // Before the screen is painted, but once the cards are in their new places.
  useLayoutEffect(() => {
    const before = seen.current;
    seen.current = { match: setup.id, log };
    const known =
      before.match === setup.id ? commonLength(before.log, log) : log.length;
    if (known === log.length && known === before.log.length) return;
    const added = placed(gainsIn(log.slice(known)), layer.current).map(
      (label) => ({ ...label, id: nextId.current++ }),
    );
    // After an undo, what was gained is gone.
    const undone = known < before.log.length;
    setLabels((shown) => (undone ? added : [...shown, ...added]));
    if (added.length === 0) return;
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setLabels((shown) => shown.filter((label) => !added.includes(label)));
    }, SHOWN_FOR);
    timers.current.add(timer);
  }, [setup.id, log]);

  useEffect(() => {
    const running = timers.current;
    return () => running.forEach((timer) => clearTimeout(timer));
  }, []);

  return (
    <div ref={layer} className="labels" aria-hidden="true">
      {labels.map(({ id, gain, left, top, line }) => (
        <span
          key={id}
          className={`label label--${gain.resource}`}
          style={{ left, top: `calc(${top}px + ${line * 1.35}em)` }}
        >
          +{gain.amount} {RESOURCE_NAMES[gain.resource]}
        </span>
      ))}
    </div>
  );
}

/** How many entries two logs share: an undo and a new action can both have happened. */
function commonLength(before: LogEntry[], after: LogEntry[]): number {
  const different = after.findIndex(
    (entry, index) => JSON.stringify(entry) !== JSON.stringify(before[index]),
  );
  return different < 0 ? after.length : different;
}

function gainsIn(entries: LogEntry[]): Gain[] {
  return entries.flatMap(({ event }) =>
    event.type === "gained" ? [event] : [],
  );
}

function placed(gains: Gain[], layer: HTMLElement | null): Omit<Label, "id">[] {
  const lines = new Map<CardId, number>();
  return gains.map((gain) => {
    const line = lines.get(gain.source) ?? 0;
    lines.set(gain.source, line + 1);
    const { left, top, width, height } = placeOf(gain.source, layer);
    return { gain, line, left: left + width / 2, top: top + height * 0.3 };
  });
}

const NOWHERE = { left: 0, top: 0, width: 0, height: 0 };

/** Where the card is, or the pools once it has left the table. */
function placeOf(
  card: CardId,
  layer: HTMLElement | null,
): Pick<DOMRect, "left" | "top" | "width" | "height"> {
  const board = layer?.parentElement;
  const element =
    board?.querySelector(`[data-card="${card}"]`) ??
    board?.querySelector(".pools");
  return element?.getBoundingClientRect() ?? NOWHERE;
}
