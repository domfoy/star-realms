import { test } from "vitest";
import { playSecretly } from "./secrecyHelpers";

// Every table with a computer. secrecy-people.test.tsx has those without.
test.each([
  ...["hcc", "chc", "cch", "hhc", "hch", "chh"],
  ...["hhcccc", "chchch"],
])("%s: no hand is in the page unless its owner is there", playSecretly);
