import { expect, test } from "vitest";
import type { Seat } from "../../src/match/match";
import { namedSeats, seatNames } from "../../src/ui/names";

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

/** A person per typed name, a computer per "*". */
const named = (...typed: string[]) =>
  namedSeats(
    typed.map(
      (name): Seat =>
        name === "*" ? { name: "", kind: "computer" } : { name, kind: "human" },
    ),
  ).map((seat) => seat.name);

test("blank people are named by seat, computers counted among computers", () => {
  expect(named("", "*", " ", "*")).toEqual([
    "Player 1",
    "Computer 1",
    "Player 3",
    "Computer 2",
  ]);
});

test("equal names get their seat number, whoever is between them", () => {
  expect(named("Ana", "*", "Ana")).toEqual([
    "Ana (1)",
    "Computer 1",
    "Ana (3)",
  ]);
});

test.each([
  [["Computer 1", "*", "Bob"]],
  [["Ana", "Ana", "Ana (1)"]],
  [["Player 2", "", "*"]],
  [
    [
      "abcdefghijklmnopqrstuvwxyz",
      "abcdefghijklmnopqrstuvwxyz",
      "abcdefghijklmnop (1)",
    ],
  ],
])("all names differ and fit: %j", (typed) => {
  const names = named(...typed);
  expect(new Set(names).size).toBe(typed.length);
  for (const name of names) expect(name.length).toBeLessThanOrEqual(20);
});

test("a seat keeps its kind", () => {
  const seats: Seat[] = [
    { name: "Ana", kind: "human" },
    { name: "", kind: "computer" },
  ];
  expect(namedSeats(seats).map((seat) => seat.kind)).toEqual([
    "human",
    "computer",
  ]);
});
