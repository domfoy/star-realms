import { useId, useState } from "react";
import { playersAllowed } from "../engine";
import type { Seat } from "../match/match";
import { MAX_NAME_LENGTH, namedSeats } from "./names";
import "./FreeForAllForm.css";

const PLAYERS = playersAllowed("freeForAll");
const OPENING_COUNT = 4;
const KINDS: [Seat["kind"], string][] = [
  ["human", "Person"],
  ["computer", "Computer"],
];

/** One person to begin with, the computer everywhere else. */
function emptySeats(): Seat[] {
  return Array.from({ length: PLAYERS.max }, (_, index) => ({
    name: "",
    kind: index === 0 ? "human" : "computer",
  }));
}

/**
 * Sets up a free-for-all: how many play, and who is at each seat. It only ever
 * gives a number of seats that the mode allows, with at least one person.
 */
export function FreeForAllForm(props: { onStart(seats: Seat[]): void }) {
  // All the seats, so that one which is removed comes back as it was.
  const [seats, setSeats] = useState(emptySeats);
  const [count, setCount] = useState(OPENING_COUNT);
  const titleId = useId();
  const shown = seats.slice(0, count);
  const named = namedSeats(shown);
  const people = shown.filter((seat) => seat.kind === "human").length;

  const change = (index: number, patch: Partial<Seat>) =>
    setSeats((before) =>
      before.map((seat, at) => (at === index ? { ...seat, ...patch } : seat)),
    );
  const resize = (next: number) => {
    setCount(next);
    if (!seats.slice(0, next).some((seat) => seat.kind === "human"))
      change(0, { kind: "human" });
  };

  return (
    <form
      className="ffa"
      role="group"
      aria-labelledby={titleId}
      onSubmit={(event) => {
        event.preventDefault();
        props.onStart(named);
      }}
    >
      <div className="ffa__header">
        <h2 id={titleId}>Free-for-all</h2>
        <button
          type="button"
          className="button ffa__step"
          aria-label="Fewer players"
          disabled={count <= PLAYERS.min}
          onClick={() => resize(count - 1)}
        >
          −
        </button>
        <span aria-live="polite">{`${count} players`}</span>
        <button
          type="button"
          className="button ffa__step"
          aria-label="More players"
          disabled={count >= PLAYERS.max}
          onClick={() => resize(count + 1)}
        >
          +
        </button>
      </div>
      <div className="ffa__seats">
        {shown.map((seat, index) => (
          <div key={index} className="ffa__seat">
            <span aria-hidden="true">{index + 1}</span>
            <div
              className="ffa__kind"
              role="group"
              aria-label={`Seat ${index + 1}`}
            >
              {KINDS.map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  className="button"
                  aria-pressed={seat.kind === kind}
                  // Someone has to play against the computers.
                  disabled={
                    kind === "computer" && seat.kind === "human" && people === 1
                  }
                  onClick={() => change(index, { kind })}
                >
                  {label}
                </button>
              ))}
            </div>
            {seat.kind === "human" ? (
              <input
                className="ffa__name"
                aria-label={`Name of player ${index + 1}`}
                placeholder={`Player ${index + 1}`}
                value={seat.name}
                maxLength={MAX_NAME_LENGTH}
                autoComplete="off"
                onChange={(event) =>
                  change(index, { name: event.target.value })
                }
              />
            ) : (
              <span className="ffa__computer">{named[index]?.name}</span>
            )}
          </div>
        ))}
      </div>
      <button type="submit" className="button button--main ffa__start">
        Start
      </button>
    </form>
  );
}
