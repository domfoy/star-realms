import { useRef, useState, type MouseEvent } from "react";
import { createMatch, type MatchState } from "../match/match";
import type { SaveStore } from "../match/saves";
import { useMatch } from "../match/useMatch";
import { Board } from "./Board";
import { namesOf } from "./describe";
import { useDisplay } from "./display";
import { EndScreen } from "./EndScreen";
import { ignoreHeldKey } from "./heldKeys";
import { OutScreen } from "./OutScreen";
import { PassScreen } from "./PassScreen";
import { StartScreen } from "./StartScreen";
import "./App.css";

/** The whole game: the start screen, or the match being played. */
export function App(props: {
  saves: SaveStore;
  newSeed: () => number;
  computerDelayMs?: number;
}) {
  const { saves, newSeed, computerDelayMs } = props;
  const [match, setMatch] = useState<MatchState | null>(null);
  const dropSecondClick = useScreenGuard();
  return (
    <div onClickCapture={dropSecondClick} onKeyDown={ignoreHeldKey}>
      {match ? (
        <MatchScreen
          key={match.setup.id}
          initial={match}
          onNewGame={() => setMatch(null)}
          {...{ saves, computerDelayMs }}
        />
      ) : (
        <StartScreen
          saves={saves}
          onStart={(seats) =>
            setMatch(
              createMatch({
                id: newMatchId(),
                mode: "standard",
                seed: newSeed(),
                seats,
                undo: "turn",
              }),
            )
          }
          onContinue={setMatch}
        />
      )}
    </div>
  );
}

/** `crypto.randomUUID` is missing on plain http, as on a home network. */
function newMatchId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

/**
 * The second click of a double click must not reach the screen that the first
 * one has just opened: it could show a hand, or play a card.
 */
function useScreenGuard() {
  const clicked = useRef<Element | null>(null);
  return (event: MouseEvent) => {
    if (event.detail > 1 && clicked.current?.isConnected === false) {
      event.preventDefault();
      event.stopPropagation();
    } else if (event.target instanceof Element)
      clicked.current = event.target.closest(".screen");
  };
}

function MatchScreen(props: {
  initial: MatchState;
  saves: SaveStore;
  computerDelayMs?: number;
  onNewGame(): void;
}) {
  const { initial, saves, computerDelayMs, onNewGame } = props;
  const match = useMatch(initial, saves, { computerDelayMs });
  const { view, shown, handlers, busy, notSaved, refusal } = match;
  const display = useDisplay(view.game);
  const names = namesOf(view);
  const { result } = view.game;
  const people = view.setup.seats.filter((seat) => seat.kind === "human");

  return (
    <>
      {shown.kind === "pass" ? (
        <PassScreen name={names[shown.player] ?? ""} onReady={match.confirm} />
      ) : (
        // A board that showed a hand is not reused without it: nothing opened
        // from that hand, such as an enlarged card, may stay for a moment more.
        <Board
          key={shown.kind}
          {...{ view, handlers, busy, onNewGame }}
          {...display}
        />
      )}
      {match.out && (
        <OutScreen
          alone={people.length === 1}
          onWatch={match.watch}
          onNewGame={onNewGame}
        />
      )}
      {result && (
        <EndScreen
          winners={result.winners.map((winner) => names[winner] ?? "")}
          onNewGame={onNewGame}
        />
      )}
      <div className="notices" role="status">
        {notSaved && <p>This game is not being saved</p>}
        {refusal !== null && <p>{refusal}</p>}
      </div>
    </>
  );
}
