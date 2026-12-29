import type { MouseEvent } from "react";
import type { Action, GameView, MainButton as Kind } from "../engine";

const MAIN_BUTTONS: Record<Kind, { label: string; action: Action["type"] }> = {
  playAll: { label: "Play all", action: "playAll" },
  attack: { label: "Attack", action: "attackPlayer" },
  endTurn: { label: "End turn", action: "endTurn" },
};

/** The one button for what comes next, if anything does. */
export function MainButton({
  game,
  onPress,
}: {
  game: GameView;
  onPress(event: MouseEvent, label: string, action: Action): void;
}) {
  const button = game.mainButton && MAIN_BUTTONS[game.mainButton];
  const action = button && game.legal.find((a) => a.type === button.action);
  if (!button || !action) return null;
  return (
    <button
      type="button"
      className={`main-button main-button--${game.mainButton}`}
      onClick={(event) => onPress(event, button.label, action)}
    >
      {button.label}
    </button>
  );
}
