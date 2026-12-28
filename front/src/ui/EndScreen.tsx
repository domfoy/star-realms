import { useId } from "react";
import { useDialog } from "./useDialog";
import "./Screen.css";
import "./EndScreen.css";

/** Who won, in front of the board as the game left it. */
export function EndScreen(props: { winners: string[]; onNewGame(): void }) {
  const { winners, onNewGame } = props;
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
        <h1 id={titleId}>
          {winners.join(" and ")} {winners.length === 1 ? "wins" : "win"}
        </h1>
        <button
          type="button"
          className="button button--main"
          onClick={onNewGame}
        >
          New game
        </button>
      </div>
    </div>
  );
}
