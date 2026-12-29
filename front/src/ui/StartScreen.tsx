import { useId, useState } from "react";
import type { GameMode } from "../engine";
import type { MatchSetup, MatchState, Seat } from "../match/match";
import type { SaveEntry, SaveStore } from "../match/saves";
import { FreeForAllForm } from "./FreeForAllForm";
import { MAX_NAME_LENGTH, seatNames } from "./names";
import "./Screen.css";
import "./StartScreen.css";

/** Starts a game, or takes up one that is not finished. */
export function StartScreen(props: {
  saves: SaveStore;
  onStart(setup: Pick<MatchSetup, "mode" | "seats">): void;
  onContinue(match: MatchState): void;
}) {
  const { saves, onStart, onContinue } = props;
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [solo, setSolo] = useState("");
  const [entries, setEntries] = useState(() => saves.list());
  // Listed as usable, but their actions could not be played again.
  const [broken, setBroken] = useState<string[]>([]);

  const start = (names: [string, string], opponent: Seat["kind"]) => {
    const [one, two] = seatNames(...names);
    onStart({
      mode: "standard",
      seats: [
        { name: one, kind: "human" },
        { name: two, kind: opponent },
      ],
    });
  };
  const resume = (id: string) => {
    const match = saves.load(id);
    if (match) onContinue(match);
    else setBroken([...broken, id]);
  };

  return (
    <main className="screen start-screen">
      <h1>Star Realms</h1>
      <div className="start-screen__columns">
        <div className="start-screen__new">
          <form
            className="start-screen__form"
            onSubmit={(event) => {
              event.preventDefault();
              start([first, second], "human");
            }}
          >
            <NameField label="Player 1" value={first} onChange={setFirst} />
            <NameField label="Player 2" value={second} onChange={setSecond} />
            <button type="submit" className="button button--main">
              Two players
            </button>
          </form>
          <form
            className="start-screen__form"
            onSubmit={(event) => {
              event.preventDefault();
              start([solo, "Computer"], "computer");
            }}
          >
            <NameField label="Your name" value={solo} onChange={setSolo} />
            <button type="submit" className="button button--main">
              Against the computer
            </button>
          </form>
        </div>
        <FreeForAllForm
          onStart={(seats) => onStart({ mode: "freeForAll", seats })}
        />
        {entries.length > 0 && (
          <section
            className="start-screen__saves"
            aria-label="Unfinished games"
          >
            <h2>Unfinished games</h2>
            <ul>
              {entries.map((entry) => (
                <SavedGame
                  key={entry.id}
                  entry={entry}
                  broken={!entry.usable || broken.includes(entry.id)}
                  onContinue={() => resume(entry.id)}
                  onDelete={() => {
                    saves.remove(entry.id);
                    setEntries(saves.list());
                  }}
                />
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}

function NameField(props: {
  label: string;
  value: string;
  onChange(value: string): void;
}) {
  const { label, value, onChange } = props;
  return (
    <label className="name-field">
      {label}
      <input
        value={value}
        maxLength={MAX_NAME_LENGTH}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function SavedGame(props: {
  entry: SaveEntry;
  broken: boolean;
  onContinue(): void;
  onDelete(): void;
}) {
  const { entry, broken, onContinue, onDelete } = props;
  const [sure, setSure] = useState(false);
  const aboutId = useId();
  return (
    <li className="saved-game">
      <div id={aboutId} className="saved-game__about">
        {entry.usable && <Players mode={entry.mode} seats={entry.seats} />}
        <span>
          {broken || !entry.usable
            ? "Can't be opened"
            : `Turn ${entry.turn}, saved ${readableDate(entry.savedAt)}`}
        </span>
      </div>
      {!broken && (
        <button
          type="button"
          className="button button--main"
          aria-describedby={aboutId}
          onClick={onContinue}
        >
          Continue
        </button>
      )}
      <button
        type="button"
        className={`button saved-game__delete${sure ? " saved-game__delete--sure" : ""}`}
        aria-describedby={aboutId}
        onBlur={() => setSure(false)}
        onClick={(event) => {
          // It cannot be undone: a double click is not an answer.
          if (!sure) setSure(true);
          else if (event.detail < 2) onDelete();
        }}
      >
        {sure ? "Sure?" : "Delete"}
      </button>
    </li>
  );
}

/** A free-for-all says so, and its many names take the lines they need. */
function Players(props: { mode: GameMode; seats: Seat[] }) {
  const names = props.seats.map((seat) => seat.name);
  return props.mode === "freeForAll" ? (
    <strong className="saved-game__all">
      {`Free-for-all: ${names.join(", ")}`}
    </strong>
  ) : (
    <strong>{names.join(" and ")}</strong>
  );
}

function readableDate(isoDate: string): string {
  return new Date(isoDate).toLocaleString("en", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
