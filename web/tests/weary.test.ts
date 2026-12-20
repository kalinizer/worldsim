import { expect, test } from "vitest";
import { purseText, stabilityWord, wearyWord } from "../src/ui/civ-panel";

test("war weariness reads as a word", () => {
  expect([0, 9, 10, 29, 30, 49, 50, 69, 70, 100].map(wearyWord)).toEqual([
    "Rested", "Rested", "Strained", "Strained", "Tired", "Tired", "Weary", "Weary", "Exhausted", "Exhausted",
  ]);
});

test("stability reads as a word", () => {
  expect([0, 0.19, 0.2, 0.34, 0.35, 0.54, 0.55, 0.74, 0.75, 1].map(stabilityWord)).toEqual([
    "Breaking apart", "Breaking apart", "Shaky", "Shaky", "Uneasy", "Uneasy", "Steady", "Steady", "Firm", "Firm",
  ]);
});

test("a treasury reads in years of income", () => {
  expect(purseText(2.5)).toBe("2.5 years of income saved");
  expect(purseText(-1)).toBe("1 year of income owed");
  expect(purseText(0)).toBe("nothing saved");
  expect(purseText(3)).toBe("3 years of income saved");
});
