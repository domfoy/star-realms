import type { KeyboardEvent } from "react";

/** For the parent of buttons that a held key may press again and again. */
export const REPEATS = { "data-repeats": true };

/**
 * One press of a key clicks a button once. Browsers click again and again while
 * Enter is held, and the button may do something else each time: play the hand,
 * attack, end the turn. Put it on an element around the buttons.
 */
export function ignoreHeldKey(event: KeyboardEvent): void {
  if (!event.repeat || (event.key !== "Enter" && event.key !== " ")) return;
  const { target } = event;
  if (!(target instanceof Element) || !target.closest("button")) return;
  if (!target.closest("[data-repeats]")) event.preventDefault();
}
