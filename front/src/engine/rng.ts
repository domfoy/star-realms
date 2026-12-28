/** mulberry32: `value` is in [0, 1); `rng` is the state for the next draw. */
export function nextRandom(rng: number): { value: number; rng: number } {
  const next = (rng + 0x6d2b79f5) >>> 0;
  let t = Math.imul(next ^ (next >>> 15), next | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, rng: next };
}

/** Fisher-Yates on a copy of `items`. */
export function shuffle<T>(
  items: readonly T[],
  rng: number,
): { items: T[]; rng: number } {
  const remaining = [...items];
  const shuffled: T[] = [];
  let state = rng;
  while (remaining.length > 0) {
    const next = nextRandom(state);
    state = next.rng;
    const index = Math.floor(next.value * remaining.length);
    shuffled.push(...remaining.splice(index, 1));
  }
  return { items: shuffled, rng: state };
}
