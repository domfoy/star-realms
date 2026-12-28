import { Fragment, useEffect, useRef } from "react";
import type { PlayerId } from "../engine";
import type { LogEntry, MatchView } from "../match/match";
import { describeEvent, namesOf } from "./describe";
import "./GameLog.css";

/** Every action so far, oldest first, opened where it becomes news. */
export function GameLog({ view }: { view: MatchView }) {
  const names = namesOf(view);
  const news = startOfNews(view.log, view.game.you);
  const list = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!list.current) return;
    list.current.scrollTop = heading.current
      ? heading.current.offsetTop
      : list.current.scrollHeight;
  }, []);

  return (
    <div
      ref={list}
      className="game-log"
      role="log"
      aria-label="Game log"
      tabIndex={0}
    >
      {view.log.length === 0 && <p>Nothing has happened yet</p>}
      {view.log.map(({ event }, index) => (
        <Fragment key={index}>
          {index === news && <h3 ref={heading}>Since your last turn</h3>}
          <p className={`game-log__${event.type}`}>
            {describeEvent(event, names)}
          </p>
        </Fragment>
      ))}
    </div>
  );
}

/** The index of the first entry after the player's last turn, or -1. */
function startOfNews(log: LogEntry[], you: PlayerId): number {
  // The first turn has no "turnStarted"; its first event is its player's.
  const [first] = log;
  let active = first && "player" in first.event ? first.event.player : null;
  let news = -1;
  log.forEach(({ event }, index) => {
    if (event.type !== "turnStarted") return;
    if (active === you) news = index;
    active = event.player;
  });
  return news;
}
