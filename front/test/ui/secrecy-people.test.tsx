import { test } from "vitest";
import { playSecretly } from "./secrecyHelpers";

// The tables of people only. secrecy.test.tsx has those with a computer.
test.each(["hhh", "hhhhhh"])(
  "%s: no hand is in the page unless its owner is there",
  playSecretly,
);
