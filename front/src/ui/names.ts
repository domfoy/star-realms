export const MAX_NAME_LENGTH = 20;

/** The names of the two seats: never blank, too long or twice the same. */
export function seatNames(first: string, second: string): [string, string] {
  const one = cut(first.trim() || "Player 1", MAX_NAME_LENGTH);
  const two = cut(second.trim() || "Player 2", MAX_NAME_LENGTH);
  return one === two ? [numbered(one, 1), numbered(two, 2)] : [one, two];
}

function numbered(name: string, seat: number): string {
  const suffix = ` (${seat})`;
  return cut(name, MAX_NAME_LENGTH - suffix.length) + suffix;
}

/** Never through the middle of an emoji. */
function cut(name: string, length: number): string {
  return [...name].slice(0, length).join("").trimEnd();
}
