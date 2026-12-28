import { useId } from "react";
import type { Action, Choice, GameView } from "../engine";
import { CardFace } from "./CardFace";
import { effectText } from "./cardText";
import { questionOf } from "./describe";
import { useDialog } from "./useDialog";
import "./OptionChoice.css";

/** Either/or: the card once per option, large, showing only that option. */
export function OptionChoice(props: {
  choice: Extract<Choice, { kind: "option" }>;
  game: GameView;
  act: (action: Action) => void;
}) {
  const { choice, game, act } = props;
  const { source, options, postponable } = choice;
  const later = () => act({ type: "postpone" });
  const dialog = useDialog({
    onClose: postponable ? later : undefined,
    focus: "dialog",
  });
  const titleId = useId();
  return (
    <div {...dialog} className="option-choice" aria-labelledby={titleId}>
      <h2 id={titleId}>{questionOf(choice, game)}</h2>
      <div className="option-choice__options">
        {options.map((effects, index) => {
          const pick = () => act({ type: "pickOption", index });
          return source === null ? (
            <button key={index} type="button" className="button" onClick={pick}>
              {effectText(effects)}
            </button>
          ) : (
            <CardFace
              key={index}
              card={source}
              size="large"
              only={effects}
              onClick={pick}
            />
          );
        })}
      </div>
      {postponable && (
        <button type="button" className="button" onClick={later}>
          Later
        </button>
      )}
    </div>
  );
}
