import { useEffect, useRef } from "react";
import "./Screen.css";
import "./PassScreen.css";

/** Stands between two hands: it replaces the board until `name` is there. */
export function PassScreen(props: { name: string; onReady(): void }) {
  const { name, onReady } = props;
  // Takes the keyboard, but not on the button: a quick second Enter after
  // "End turn" must not show the next hand.
  const screen = useRef<HTMLElement>(null);
  useEffect(() => screen.current?.focus(), []);
  return (
    <main ref={screen} tabIndex={-1} className="screen pass-screen">
      <h1>Pass to {name}</h1>
      <button type="button" className="button button--main" onClick={onReady}>
        Show my hand
      </button>
    </main>
  );
}
