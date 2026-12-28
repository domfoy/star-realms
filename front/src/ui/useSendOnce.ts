import { useRef, type MouseEvent } from "react";

/** After this long without a new position, what was sent has been refused. */
const GIVE_UP_AFTER = 500;
/** Two clicks closer than this, in one place, are a double click. */
const DOUBLE_CLICK = 300;

/**
 * Lets one thing be sent per position of the match: whatever comes next is
 * ignored until `position` changes, or for a short while after a refusal.
 */
export function useSendOnce(position: string) {
  const sentFrom = useRef<{ position: string } | null>(null);
  const lastSent = useRef<object | null>(null);

  const send = (run: () => void) => {
    if (sentFrom.current?.position === position) return;
    const sent = { position };
    sentFrom.current = sent;
    lastSent.current = sent;
    setTimeout(() => {
      if (lastSent.current === sent) lastSent.current = null;
    }, DOUBLE_CLICK);
    setTimeout(() => {
      if (sentFrom.current === sent) sentFrom.current = null;
    }, GIVE_UP_AFTER);
    run();
  };

  /**
   * The position can change between the two clicks of a double click: the
   * second one must not reach what has just appeared under the pointer.
   */
  const dropSecondClick = (event: MouseEvent) => {
    if (event.detail > 1 && lastSent.current) event.stopPropagation();
  };

  return { send, dropSecondClick };
}
