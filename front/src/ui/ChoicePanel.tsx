import { useEffect, useId, useRef, useState } from "react";
import {
  defOf,
  type Action,
  type CardId,
  type Choice,
  type GameView,
  type PlayerId,
} from "../engine";
import { CardFace } from "./CardFace";
import { cardCount, mostToPick, questionOf } from "./describe";
import type { Picking } from "./usePicking";
import "./ChoicePanel.css";

/** Every choice made with buttons, or by clicking cards on the table. */
export type PanelChoice = Exclude<Choice, { kind: "option" }>;

/** More cards than this are shown small, on several lines. */
const LARGE_CARDS = 6;

/**
 * Asks the player something at the top or bottom of the board, wherever it
 * hides none of the cards to pick. Needs a `key` per choice.
 */
export function ChoicePanel(props: {
  choice: PanelChoice;
  game: GameView;
  names: Record<PlayerId, string>;
  picking: Picking;
  /** Something is open in front of the board: the keyboard is not ours yet. */
  covered: boolean;
  act: (action: Action) => void;
}) {
  const { choice, game, names, picking, covered, act } = props;
  const [moved, setMoved] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const questionId = useId();
  const you = game.players.find((player) => player.id === game.you);
  const discard = you?.discard ?? [];
  const eligible = choice.kind === "pickCards" ? choice.eligible : [];
  const isAbove = (card: CardId) =>
    !you?.hand?.includes(card) && !discard.includes(card);
  const atTop = eligible.some(isAbove) === moved;
  const discarded = eligible.filter((card) => discard.includes(card));
  const shown = shownCard(choice);

  // Once per choice, as soon as nothing is in front. A closing window has given
  // the keyboard back by then: React cleans up before it runs new effects.
  const tookFocus = useRef(false);
  useEffect(() => {
    if (covered || tookFocus.current) return;
    tookFocus.current = true;
    panel.current?.focus();
  }, [covered]);

  return (
    <section
      ref={panel}
      tabIndex={-1}
      className={`choice-panel choice-panel--${atTop ? "top" : "bottom"}`}
      aria-labelledby={questionId}
    >
      <div className="choice-panel__question">
        {choice.source !== null && choice.kind !== "confirmAbility" && (
          <p className="choice-panel__source">{defOf(choice.source).name}</p>
        )}
        <h2 id={questionId}>{questionOf(choice, game)}</h2>
      </div>
      {discarded.length > 0 && (
        <div
          className={`choice-panel__cards choice-panel__cards--${discarded.length > LARGE_CARDS ? "small" : "medium"}`}
          role="group"
          aria-label="From your discard pile"
        >
          {discarded.map((card) => (
            <CardFace
              key={card}
              card={card}
              size={discarded.length > LARGE_CARDS ? "small" : "medium"}
              sideways
              {...picking.propsFor(card)}
            />
          ))}
        </div>
      )}
      {shown !== null && (
        <div className="choice-panel__cards choice-panel__cards--medium">
          <CardFace card={shown} size="medium" />
        </div>
      )}
      <div className="choice-panel__buttons">
        <button
          type="button"
          className="button choice-panel__move"
          aria-label={atTop ? "Move to the bottom" : "Move to the top"}
          onClick={() => setMoved(!moved)}
        >
          {atTop ? "▼" : "▲"}
        </button>
        {choice.postponable && (
          <button
            type="button"
            className="button"
            onClick={() => act({ type: "postpone" })}
          >
            Later
          </button>
        )}
        <Answers {...{ choice, names, act }} selected={picking.selected} />
      </div>
    </section>
  );
}

/** The card the question is about, when it is not on the table to see. */
function shownCard(choice: PanelChoice): CardId | null {
  if (choice.kind === "destination") return choice.card;
  return choice.kind === "confirmAbility" ? choice.source : null;
}

function Answers(props: {
  choice: PanelChoice;
  names: Record<PlayerId, string>;
  selected: CardId[];
  act: (action: Action) => void;
}) {
  const { choice, names, selected, act } = props;
  const answer = (label: string, action: Action, main = false) => (
    <button
      key={label}
      type="button"
      className={main ? "button button--main" : "button"}
      onClick={() => act(action)}
    >
      {label}
    </button>
  );
  switch (choice.kind) {
    case "confirmAbility":
      return answer("Use", { type: "confirm" }, true);
    case "destination":
      return (
        <>
          {answer("Discard pile", { type: "pickDestination", to: "discard" })}
          {answer("Top of deck", { type: "pickDestination", to: "deck" }, true)}
        </>
      );
    case "pickPlayer":
      return choice.eligible.map((player) => (
        <button
          key={player}
          type="button"
          className="button"
          onClick={() => act({ type: "pickPlayer", player })}
        >
          {names[player]}
        </button>
      ));
    case "pickCards": {
      const most = mostToPick(choice);
      return (
        <>
          {choice.min === 0 && answer("None", { type: "pickCards", cards: [] })}
          <button
            type="button"
            className="button button--main choice-panel__confirm"
            disabled={selected.length < Math.max(1, choice.min)}
            onClick={() => act({ type: "pickCards", cards: selected })}
          >
            {selected.length > 0
              ? selected.map((card) => defOf(card).name).join(", ")
              : `Select ${choice.min < most && most > 1 ? "cards" : cardCount(most)}`}
          </button>
        </>
      );
    }
  }
}
