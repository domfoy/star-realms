import { expect, test } from "vitest";
import { seatNames } from "../../src/ui/names";

test("blank names become Player 1 and Player 2", () => {
  expect(seatNames("", " ")).toEqual(["Player 1", "Player 2"]);
});

test("names are trimmed", () => {
  expect(seatNames(" Ana ", "Bob")).toEqual(["Ana", "Bob"]);
});

test("identical names get their seat number", () => {
  expect(seatNames("Ana", "Ana")).toEqual(["Ana (1)", "Ana (2)"]);
  expect(seatNames("Player 2", "")).toEqual(["Player 2 (1)", "Player 2 (2)"]);
});

test("long names are cut at 20 characters, seat number included", () => {
  const long = "abcdefghijklmnopqrstuvwxyz1234";
  expect(seatNames(long, "Bob")).toEqual(["abcdefghijklmnopqrst", "Bob"]);
  expect(seatNames(long, long)).toEqual([
    "abcdefghijklmnop (1)",
    "abcdefghijklmnop (2)",
  ]);
});
