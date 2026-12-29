import { Fragment, useLayoutEffect, useMemo, useRef } from "react";
import { defOf } from "../engine";
import type { MatchView } from "../match/match";
import { namesOf } from "./describe";
import {
  historyOf,
  sentenceOf,
  type Gain,
  type HistoryTurn,
  type Part,
} from "./historyOf";
import { Amount } from "./icons";
import { useDialog } from "./useDialog";
import "./History.css";

/** How far from its end the list still counts as read to the end, in px. */
const NEAR_END = 4;

/**
 * What has happened, over the left of the board, which can still be read. Oldest
 * first, opened where it becomes news. The board closes it on a click outside.
 */
export function History(props: { view: MatchView; onClose(): void }) {
  const { view, onClose } = props;
  const turns = useMemo(() => historyOf(view), [view]);
  const names = namesOf(view);
  const dialog = useDialog({ onClose, focus: "first button" });
  const list = useRef<HTMLDivElement>(null);
  const news = useRef<HTMLHeadingElement>(null);
  const atEnd = useRef(true);

  const look = () => {
    if (!list.current) return;
    const { scrollHeight, clientHeight, scrollTop } = list.current;
    atEnd.current = scrollHeight - clientHeight - scrollTop <= NEAR_END;
  };

  // While the computer plays, only a reader who is at the end is moved.
  useLayoutEffect(() => {
    if (list.current && atEnd.current)
      list.current.scrollTop = list.current.scrollHeight;
  }, [turns]);

  // Once, after the effect above: before the first paint.
  useLayoutEffect(() => {
    if (list.current && news.current)
      list.current.scrollTop = news.current.offsetTop;
    look();
  }, []);

  return (
    <div {...dialog} className="history" aria-modal="true" aria-label="History">
      <header className="history__header">
        <h2>History</h2>
        <button type="button" className="button" onClick={onClose}>
          Close
        </button>
      </header>
      <div
        ref={list}
        className="history__list"
        role="log"
        aria-label="History"
        tabIndex={0}
        onScroll={look}
      >
        {turns.map((turn) => (
          <Fragment key={turn.turn}>
            {turn.isNews && (
              <h3 ref={news} className="history__news">
                Since your last turn
              </h3>
            )}
            <Turn turn={turn} names={names} />
          </Fragment>
        ))}
      </div>
    </div>
  );
}

function Turn(props: { turn: HistoryTurn; names: Record<string, string> }) {
  const { turn, names } = props;
  return (
    <section>
      <h3 className="history__turn">
        <span className="history__name">{names[turn.player]}</span>{" "}
        <span className="history__number">Turn {turn.turn}</span>
      </h3>
      {turn.lines.map((line, index) => (
        <p key={index} className={`history__${line.event.type}`}>
          {sentenceOf(line, turn.player, names).map((part, position) => (
            <Words key={position} part={part} />
          ))}
          {line.gains.map((gain, position) => (
            <Gained key={position} gain={gain} />
          ))}
        </p>
      ))}
    </section>
  );
}

function Words({ part }: { part: Part }) {
  if (typeof part === "string") return part;
  if ("before" in part) return <AuthorityChange {...part} />;
  // Copies are numbered from 1. Number 0 is enough to enlarge the card, and
  // nothing can take this name for a card on the table or in a hand.
  const card = `${part.card}#0`;
  return (
    <b className="history__card" data-card={card}>
      {defOf(card).name}
    </b>
  );
}

function Gained({ gain }: { gain: Gain }) {
  const { resource, amount, authority } = gain;
  return (
    <span className="history__gain">
      <Amount kind={resource} value={amount} label={`${amount} ${resource}`} />
      {authority && <AuthorityChange {...authority} />}
    </span>
  );
}

function AuthorityChange(props: { before: number; after: number }) {
  const { before, after } = props;
  return (
    <span
      className="history__change"
      role="img"
      aria-label={`from ${before} to ${after} authority`}
    >
      {before} → {after}
    </span>
  );
}
