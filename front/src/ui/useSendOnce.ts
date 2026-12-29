import { useRef, type MouseEvent } from "react";

/** After this long without a new position, what was sent has been refused. */
const GIVE_UP_AFTER = 500;
/** How long the second click of a double click stays harmless. */
const DOUBLE_CLICK = 300;
/** Longer where the same place now does something else: systems accept this. */
const SLOW_DOUBLE_CLICK = 500;

/**
 * Lets one thing be sent per position of the match: whatever comes next is
 * ignored until `position` changes, or for a short while after a refusal.
 */
export function useSendOnce(position: string) {
  const sentFrom = useRef<{ position: string } | null>(null);
  const lastSent = useRef<object | null>(null);
  const lastPressed = useRef<{ label: string } | null>(null);

  /** Whether it was sent. */
  const trySend = (run: () => void): boolean => {
    if (sentFrom.current?.position === position) return false;
    remember(sentFrom, { position }, GIVE_UP_AFTER);
    run();
    return true;
  };

  /** For a click that sends nothing, but uncovers something else. */
  const guardSecondClick = () => remember(lastSent, {}, SLOW_DOUBLE_CLICK);

  const send = (run: () => void) => {
    if (trySend(run)) remember(lastSent, {}, DOUBLE_CLICK);
  };

  /** For undo and redo: each click of a fast series counts. */
  const sendInSeries = (run: () => void) => {
    trySend(run);
  };

  /**
   * Whether a click on the main button may open something, which sends nothing:
   * not the second one of a double click that sent something else.
   */
  const mayOpen = (event: MouseEvent, label: string): boolean => {
    const before = lastPressed.current;
    return event.detail <= 1 || before === null || before.label === label;
  };

  /** For the main button, whose `label` and action follow the position. */
  const sendFromMainButton = (
    event: MouseEvent,
    label: string,
    run: () => void,
  ) => {
    if (!mayOpen(event, label)) return;
    send(() => {
      remember(lastPressed, { label }, SLOW_DOUBLE_CLICK);
      run();
    });
  };

  /**
   * The position can change between the two clicks of a double click: the
   * second one must not reach what has just appeared under the pointer.
   */
  const dropSecondClick = (event: MouseEvent) => {
    if (event.detail > 1 && lastSent.current) event.stopPropagation();
  };

  return {
    send,
    sendInSeries,
    sendFromMainButton,
    mayOpen,
    guardSecondClick,
    dropSecondClick,
  };
}

/** Holds a value for `ms`, unless another one takes its place. */
function remember<T>(ref: { current: T | null }, value: T, ms: number): void {
  ref.current = value;
  setTimeout(() => {
    if (ref.current === value) ref.current = null;
  }, ms);
}
