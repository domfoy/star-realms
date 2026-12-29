import type { Seat } from "../match/match";

export const MAX_NAME_LENGTH = 20;

/**
 * The seats as they will play: a person left blank is named after the seat and
 * a computer after its rank among computers. No name is too long or twice the
 * same.
 */
export function namedSeats(seats: Seat[]): Seat[] {
  let computers = 0;
  let named = seats.map(({ name, kind }, index): Seat => {
    if (kind === "computer") {
      computers += 1;
      return { name: `Computer ${computers}`, kind };
    }
    const typed = name.trim() || `Player ${index + 1}`;
    return { name: cut(typed, MAX_NAME_LENGTH), kind };
  });
  // A numbered name may be one that was typed, hence until all differ. It ends:
  // two seats never get the same numbered name.
  while (new Set(named.map((seat) => seat.name)).size < named.length) {
    const names = named.map((seat) => seat.name);
    named = named.map((seat, index) =>
      names.indexOf(seat.name) === names.lastIndexOf(seat.name)
        ? seat
        : { ...seat, name: numbered(seat.name, index + 1) },
    );
  }
  return named;
}

/** The names of two people, as the forms for a 1v1 give them. */
export function seatNames(first: string, second: string): [string, string] {
  const [one = "", two = ""] = namedSeats([
    { name: first, kind: "human" },
    { name: second, kind: "human" },
  ]).map((seat) => seat.name);
  return [one, two];
}

function numbered(name: string, seat: number): string {
  const suffix = ` (${seat})`;
  return cut(name, MAX_NAME_LENGTH - suffix.length) + suffix;
}

/** Never through the middle of an emoji. */
function cut(name: string, length: number): string {
  return [...name].slice(0, length).join("").trimEnd();
}
