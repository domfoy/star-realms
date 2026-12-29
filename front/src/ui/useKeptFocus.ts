import { useLayoutEffect, useRef } from "react";

/**
 * Keeps the keyboard on the button that `selector` finds inside an element,
 * even when another one takes its place. Put the result on that element.
 */
export function useKeptFocus(selector: string) {
  const ref = useRef<HTMLDivElement>(null);
  const focused = useRef(false);

  // An element that is removed loses the focus without a blur event of React.
  useLayoutEffect(() => {
    if (!focused.current || document.activeElement !== document.body) return;
    const button = ref.current?.querySelector<HTMLElement>(selector);
    if (button) button.focus();
    else focused.current = false;
  });

  return {
    ref,
    onFocus: () => {
      focused.current = true;
    },
    onBlur: () => {
      focused.current = false;
    },
  };
}
