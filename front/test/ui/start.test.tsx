import { screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { createMatch } from "../../src/match/match";
import type { SaveStore } from "../../src/match/saves";
import { seatsOf, setupOf } from "../match/helpers";
import { button, openApp, storageWith } from "./appHelpers";

/** The application on its start screen, and what its third form offers. */
function openForm() {
  const app = openApp({ computerDelayMs: 60_000 });
  const form = within(screen.getByRole("group", { name: "Free-for-all" }));
  const inForm = (name: string) => form.getByRole("button", { name });
  const seat = (n: number) =>
    within(form.getByRole("group", { name: `Seat ${n}` }));
  const nameField = (n: number) =>
    form.queryByRole<HTMLInputElement>("textbox", {
      name: `Name of player ${n}`,
    });
  const choose = (n: number, kind: "Person" | "Computer") =>
    app.user.click(seat(n).getByRole("button", { name: kind }));
  const type = async (n: number, name: string) => {
    const field = nameField(n);
    if (!field) throw new Error(`Seat ${n} has no name field`);
    await app.user.type(field, name);
  };
  const seatCount = () => form.queryAllByRole("group").length;
  return { ...app, form, inForm, seat, nameField, choose, type, seatCount };
}

/** The one game that has been saved. */
function savedGame(saves: SaveStore) {
  const [entry, ...others] = saves.list();
  expect(others).toEqual([]);
  if (!entry?.usable) throw new Error("No game has been saved");
  return { mode: entry.mode, seats: entry.seats };
}

test("it opens with one person and three computers, and starts that game", async () => {
  const { user, saves, inForm, seatCount } = openForm();
  expect(seatCount()).toBe(4);
  await user.click(inForm("Start"));
  expect(savedGame(saves)).toEqual({
    mode: "freeForAll",
    seats: [
      { name: "Player 1", kind: "human" },
      { name: "Computer 1", kind: "computer" },
      { name: "Computer 2", kind: "computer" },
      { name: "Computer 3", kind: "computer" },
    ],
  });
});

test("3 to 6 players", async () => {
  const { user, form, inForm, seat, seatCount } = openForm();
  const fewer = () => inForm("Fewer players");
  const more = () => inForm("More players");
  await user.click(fewer());
  expect(seatCount()).toBe(3);
  expect(form.getByText("3 players")).toBeTruthy();
  expect(fewer()).toHaveProperty("disabled", true);
  for (let count = 4; count <= 6; count++) await user.click(more());
  expect(seatCount()).toBe(6);
  expect(more()).toHaveProperty("disabled", true);
  const added = seat(6).getByRole("button", { name: "Computer" });
  expect(added.getAttribute("aria-pressed")).toBe("true");
});

test("each seat can be a person or a computer, with a name", async () => {
  const { user, saves, form, inForm, nameField, choose, type } = openForm();
  expect(nameField(2)).toBeNull();
  expect(form.getByText("Computer 1")).toBeTruthy();
  await choose(2, "Person");
  await type(2, "Bea");
  // Computers are counted among computers: seat 3 is now the first.
  expect(form.getByText("Computer 2")).toBeTruthy();
  expect(form.queryByText("Computer 3")).toBeNull();
  await choose(1, "Computer");
  expect(nameField(1)).toBeNull();
  await user.click(inForm("Start"));
  expect(savedGame(saves).seats).toEqual([
    { name: "Computer 1", kind: "computer" },
    { name: "Bea", kind: "human" },
    { name: "Computer 2", kind: "computer" },
    { name: "Computer 3", kind: "computer" },
  ]);
});

test("the last person cannot become a computer", async () => {
  const { seat, choose } = openForm();
  const computer = (n: number) =>
    seat(n).getByRole("button", { name: "Computer" });
  expect(computer(1)).toHaveProperty("disabled", true);
  await choose(3, "Person");
  expect(computer(1)).toHaveProperty("disabled", false);
  await choose(1, "Computer");
  expect(computer(3)).toHaveProperty("disabled", true);
});

test("removing the only person's seat makes seat 1 a person", async () => {
  const { user, saves, inForm, nameField, choose } = openForm();
  await choose(4, "Person");
  await choose(1, "Computer");
  await user.click(inForm("Fewer players"));
  expect(nameField(1)).not.toBeNull();
  await user.click(inForm("Start"));
  expect(savedGame(saves).seats.map((seat) => seat.kind)).toEqual([
    "human",
    "computer",
    "computer",
  ]);
});

test("a name comes back with its seat", async () => {
  const { user, inForm, nameField, choose, type } = openForm();
  await user.click(inForm("More players"));
  await choose(5, "Person");
  await type(5, "Eve");
  await user.click(inForm("Fewer players"));
  expect(nameField(5)).toBeNull();
  await user.click(inForm("More players"));
  expect(nameField(5)?.value).toBe("Eve");
});

test("Enter in a name starts the game", async () => {
  const { saves, type } = openForm();
  await type(1, "Ana{Enter}");
  expect(savedGame(saves).mode).toBe("freeForAll");
  expect(savedGame(saves).seats[0]).toEqual({ name: "Ana", kind: "human" });
});

test("the two other forms still start a 1v1", async () => {
  const { user, saves } = openApp({ computerDelayMs: 60_000 });
  await user.click(button("Against the computer"));
  expect(savedGame(saves)).toEqual({
    mode: "standard",
    seats: [
      { name: "Player 1", kind: "human" },
      { name: "Computer", kind: "computer" },
    ],
  });
});

test("the list shows the mode and every name", () => {
  openApp({
    storage: storageWith(
      createMatch(
        setupOf({ id: "ffa", mode: "freeForAll", seats: seatsOf("hcc") }),
      ),
      createMatch(setupOf({ id: "duel" })),
    ),
  });
  const list = within(screen.getByRole("region", { name: "Unfinished games" }));
  expect(
    list.getByText("Free-for-all: Ann, Computer 1, Computer 2"),
  ).toBeTruthy();
  expect(list.getByText("Ann and Bob")).toBeTruthy();
});
