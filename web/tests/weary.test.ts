import { expect, test } from "vitest";
import { wearyWord } from "../src/ui/civ-panel";

test("war weariness reads as a word", () => {
  expect([0, 9, 10, 29, 30, 49, 50, 69, 70, 100].map(wearyWord)).toEqual([
    "Rested", "Rested", "Strained", "Strained", "Tired", "Tired", "Weary", "Weary", "Exhausted", "Exhausted",
  ]);
});
