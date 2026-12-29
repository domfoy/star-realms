import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type RefObject,
} from "react";
import type { Action, GameView, PlayerId } from "../engine";
import { isOut } from "../match/shown";
import { REPEATS } from "./heldKeys";
import "./AttackButton.css";

/**
 * The main button when there is combat to send, with several opponents: it acts
 * on the one on display. The first click only shows the amount, all of it, and
 * the second one sends it.
 */
export function AttackButton(props: {
  game: GameView;
  names: Record<PlayerId, string>;
  display: PlayerId;
  position: string;
  mayOpen(event: MouseEvent, label: string): boolean;
  onPress(event: MouseEvent, label: string, action: Action): void;
}) {
  const { game, names, display, position, mayOpen, onPress } = props;
  const name = names[display] ?? "";
  const attack = game.legal.find(
    (a) => a.type === "attackPlayer" && a.target === display,
  );
  const most = attack?.type === "attackPlayer" ? attack.amount : 0;
  const opponents = game.players.filter((p) => p.id !== game.you && !isOut(p));

  const [open, setOpen] = useState<{
    position: string;
    display: PlayerId;
    amount: number;
  } | null>(null);
  // Forgotten at once, or coming back to this player would open it again.
  if (open && (open.position !== position || open.display !== display))
    setOpen(null);
  const amount = open?.amount ?? null;

  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useClosing(amount !== null, root, () => {
    // The buttons beside the amount go away: the keyboard must not.
    if (root.current?.contains(document.activeElement)) button.current?.focus();
    setOpen(null);
  });

  if (most === 0)
    return (
      <div className="attack">
        <button
          type="button"
          className="button attack__end-turn"
          onClick={(event) => onPress(event, "End turn", { type: "endTurn" })}
        >
          End turn
        </button>
        <button
          type="button"
          className="main-button main-button--pick"
          // Not `disabled`: the keyboard would lose its place.
          aria-disabled
        >
          Pick a target
        </button>
      </div>
    );

  // Held to the limits here: the buttons stay clickable there.
  const change = (by: number) =>
    setOpen(
      (now) =>
        now && {
          ...now,
          amount: Math.min(most, Math.max(1, now.amount + by)),
        },
    );
  const label =
    amount === null ? `Attack ${name}` : `Send ${amount} to ${name}`;
  const press = (event: MouseEvent) => {
    if (amount !== null || opponents.length === 1)
      onPress(event, label, {
        type: "attackPlayer",
        target: display,
        amount: amount ?? most,
      });
    else if (mayOpen(event, label))
      setOpen({ position, display, amount: most });
  };

  return (
    <div className="attack" ref={root}>
      {amount !== null && (
        <div
          className="attack__amount"
          role="group"
          aria-label="Amount"
          {...REPEATS}
        >
          <button
            type="button"
            className="button"
            aria-label="Less"
            // Not `disabled`: the keyboard would lose its place.
            aria-disabled={amount <= 1}
            onClick={() => change(-1)}
          >
            −
          </button>
          <output>{amount}</output>
          <button
            type="button"
            className="button"
            aria-label="More"
            aria-disabled={amount >= most}
            onClick={() => change(1)}
          >
            +
          </button>
        </div>
      )}
      <button
        ref={button}
        type="button"
        className={`main-button main-button--attack${amount === null ? "" : " main-button--send"}`}
        onClick={press}
      >
        {amount === null ? "Attack" : `Send ${amount} to`}{" "}
        <span className="attack__name">{name}</span>
      </button>
    </div>
  );
}

/** Calls `close` on Escape, or when anything outside `root` is used. */
function useClosing(
  enabled: boolean,
  root: RefObject<HTMLElement>,
  close: () => void,
): void {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") latest.current();
    };
    const onUse = ({ target }: Event) => {
      if (target instanceof Node && !root.current?.contains(target))
        latest.current();
    };
    document.addEventListener("keydown", onKeyDown);
    // The click is for the keyboard, which presses no pointer. Both on their
    // way down: the board stops some clicks.
    document.addEventListener("pointerdown", onUse, true);
    document.addEventListener("click", onUse, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onUse, true);
      document.removeEventListener("click", onUse, true);
    };
  }, [enabled, root]);
}
