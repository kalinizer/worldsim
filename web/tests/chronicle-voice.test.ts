import { expect, test } from "vitest";
import { centuryOf } from "../src/year";
import { centuryStart, voiceOf, VOICES } from "../src/ui/chronicle-voice";

test("a century's first year matches its number", () => {
  for (const year of [1, 100, 101, -99, 0, -100, -2999]) expect(centuryOf(centuryStart(centuryOf(year)))).toBe(centuryOf(year));
  expect(centuryStart(1)).toBe(1);
  expect(centuryStart(-1)).toBe(-99);
});

test("the voice follows the furthest age reached", () => {
  const stats = [
    { year: -2990, furthestAge: 0 },
    { year: -1500, furthestAge: 1 },
    { year: 1750, furthestAge: 4 },
  ];
  expect(voiceOf(stats, -2900)).toBe(VOICES[0]);
  expect(voiceOf(stats, -1400)).toBe(VOICES[1]);
  expect(voiceOf(stats, 1801)).toBe("from the newspapers");
});
