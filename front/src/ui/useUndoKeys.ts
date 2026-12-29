import { useEffect } from "react";

/** Ctrl+Z undoes and Ctrl+Shift+Z redoes, Cmd on a Mac. */
export function useUndoKeys({
  enabled,
  canUndo,
  canRedo,
  undo,
  redo,
}: {
  enabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  undo(): void;
  redo(): void;
}): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      if (event.key.toLowerCase() !== "z" || !enabled) return;
      if (isTextField(event.target)) return;
      event.preventDefault();
      if (event.shiftKey ? canRedo : canUndo) (event.shiftKey ? redo : undo)();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });
}

/** Where Ctrl+Z belongs to the text being typed. */
function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest("input, textarea, select, [contenteditable]") !== null
  );
}
