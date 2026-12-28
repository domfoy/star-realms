import { describe, expect, test } from "vitest";
import { nextRandom, shuffle } from "../../src/engine/rng";

describe("rng", () => {
  test("the same seed gives the same shuffle", () => {
    expect(shuffle([1, 2, 3, 4, 5], 42)).toEqual(shuffle([1, 2, 3, 4, 5], 42));
  });

  test("a shuffle keeps every item, leaves its input alone and advances the generator", () => {
    const input = [1, 2, 3, 4, 5];
    const result = shuffle(input, 42);
    expect([...result.items].sort()).toEqual([1, 2, 3, 4, 5]);
    expect(input).toEqual([1, 2, 3, 4, 5]);
    expect(result.rng).not.toBe(42);
  });

  // Reference values of mulberry32, so that saved games keep their meaning.
  test("the generator is mulberry32", () => {
    const first = nextRandom(0);
    const second = nextRandom(first.rng);
    expect(first.value).toBeCloseTo(0.26642920868471265, 15);
    expect(second.value).toBeCloseTo(0.0003297457005828619, 15);
  });

  test("values stay in [0, 1) and the state stays a 32-bit unsigned integer", () => {
    let rng = 0xffffffff;
    for (let i = 0; i < 1000; i++) {
      const next = nextRandom(rng);
      expect(next.value).toBeGreaterThanOrEqual(0);
      expect(next.value).toBeLessThan(1);
      expect(next.rng).toBe(next.rng >>> 0);
      rng = next.rng;
    }
  });
});
