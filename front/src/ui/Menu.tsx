import { useId, type ReactNode } from "react";
import type { CardId } from "../engine";
import type { MatchView } from "../match/match";
import { CardFace } from "./CardFace";
import { GameLog } from "./GameLog";
import { useDialog } from "./useDialog";
import "./Menu.css";

export function Menu(props: {
  view: MatchView;
  onEndTurn(): void;
  onNewGame(): void;
  onClose(): void;
}) {
  const { view, onEndTurn, onNewGame, onClose } = props;
  const { legal, scrapHeap } = view.game;
  return (
    <Window title="Menu" onClose={onClose}>
      <div className="menu">
        <section className="menu__part" aria-label="Log">
          <h3>Game log</h3>
          <GameLog view={view} />
        </section>
        <section className="menu__part" aria-label="Scrap heap">
          <h3>Scrap heap ({scrapHeap.length})</h3>
          <CardList cards={scrapHeap} />
        </section>
      </div>
      <div className="menu__buttons">
        <button type="button" className="button" onClick={onNewGame}>
          New game
        </button>
        <button
          type="button"
          className="button"
          disabled={!legal.some((action) => action.type === "endTurn")}
          onClick={onEndTurn}
        >
          End turn now
        </button>
      </div>
    </Window>
  );
}

/** The cards of a pile, the last one first. */
export function PileWindow(props: {
  title: string;
  cards: CardId[];
  onClose(): void;
}) {
  return (
    <Window title={props.title} onClose={props.onClose}>
      <CardList cards={props.cards} />
    </Window>
  );
}

function CardList({ cards }: { cards: CardId[] }) {
  return (
    <div className="card-list" tabIndex={0}>
      {cards.length === 0 && <p>No cards</p>}
      {cards.toReversed().map((card) => (
        <CardFace key={card} card={card} size="medium" sideways />
      ))}
    </div>
  );
}

function Window(props: {
  title: string;
  onClose(): void;
  children: ReactNode;
}) {
  const { title, onClose, children } = props;
  const titleId = useId();
  const dialog = useDialog({ onClose, focus: "first button" });
  return (
    <div
      className="window-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        {...dialog}
        className="window"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="window__header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="button" onClick={onClose}>
            Close
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}
