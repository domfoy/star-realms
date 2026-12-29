import { useId } from "react";
import { useDialog } from "./useDialog";
import "./Screen.css";
import "./EndScreen.css";

/**
 * No person is left in the game, and the computers wait for an answer. `alone`:
 * there was only one person.
 */
export function OutScreen(props: {
  alone: boolean;
  onWatch(): void;
  onNewGame(): void;
}) {
  const { alone, onWatch, onNewGame } = props;
  const dialog = useDialog({ focus: "dialog" });
  const titleId = useId();
  return (
    <div className="screen end-screen">
      <div
        {...dialog}
        className="end-screen__panel"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h1 id={titleId}>{alone ? "You are out" : "Everyone is out"}</h1>
        <button type="button" className="button button--main" onClick={onWatch}>
          Watch
        </button>
        <button type="button" className="button" onClick={onNewGame}>
          New game
        </button>
      </div>
    </div>
  );
}
