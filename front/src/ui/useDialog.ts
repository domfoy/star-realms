import { useEffect, useRef, type KeyboardEvent } from "react";

const FOCUSABLE = 'button:not(:disabled), [tabindex="0"]';

/**
 * What makes an element a dialog: it takes the keyboard, keeps it inside, and
 * gives it back once closed. Without `onClose`, Escape does nothing.
 */
export function useDialog(options: {
  onClose?: () => void;
  /** What has the focus at first: a quick second Enter must not answer. */
  focus: "first button" | "dialog";
}) {
  const { onClose, focus } = options;
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement;
    const button = dialog.current?.querySelector("button");
    (focus === "dialog" ? dialog.current : button)?.focus();
    return () => {
      if (before instanceof HTMLElement) before.focus();
    };
  }, [focus]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") onClose?.();
    if (event.key !== "Tab") return;
    const inside = [
      ...(dialog.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []),
    ];
    const edge = event.shiftKey ? inside.at(0) : inside.at(-1);
    const { activeElement } = document;
    if (activeElement !== edge && activeElement !== dialog.current) return;
    event.preventDefault();
    (event.shiftKey ? inside.at(-1) : inside.at(0))?.focus();
  };

  return { ref: dialog, role: "dialog", tabIndex: -1, onKeyDown };
}
