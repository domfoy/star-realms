import { expect, test } from "vitest";
import { chooseAction } from "../../src/ai/chooseAction";
import { randomLegal, simulate } from "../engine/simulate";

const GAMES = 100;

test("it wins at least 90 of 100 games against random legal actions", () => {
  let wins = 0;
  for (let seed = 1; seed <= GAMES; seed += 1) {
    // Seats alternate.
    const seat = seed % 2 === 0 ? "1" : "0";
    const { state } = simulate(seed, {
      "0": seat === "0" ? chooseAction : randomLegal,
      "1": seat === "1" ? chooseAction : randomLegal,
    });
    if (state.result?.winners.includes(seat)) wins += 1;
  }
  expect(wins).toBeGreaterThanOrEqual(90);
});

test("it wins at least 75 of 100 games against three random players", () => {
  let wins = 0;
  for (let seed = 1; seed <= GAMES; seed += 1) {
    const seat = String(seed % 4);
    const { state } = simulate(
      seed,
      Object.fromEntries(
        ["0", "1", "2", "3"].map((id) => [
          id,
          id === seat ? chooseAction : randomLegal,
        ]),
      ),
    );
    if (state.result?.winners.includes(seat)) wins += 1;
  }
  expect(wins).toBeGreaterThanOrEqual(75);
}, 120_000);
