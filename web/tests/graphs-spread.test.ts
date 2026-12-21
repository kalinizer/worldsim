import { expect, test } from "vitest";
import { spreadTimes } from "../src/features/graphs-math";

const disc = (year: number, text: string) => ({ year, type: 3, text });

test("years from the first realm to the third, oldest idea first", () => {
  const rows = spreadTimes([
    disc(100, "*Ura* was the first to smelt iron."),
    disc(130, "*Kel* learned to smelt iron."),
    disc(-500, "*Om* was the first to keep written records."),
    disc(160, "*Om* learned to smelt iron."),
    disc(-450, "*Kel* learned to keep written records."),
    { year: 170, type: 0, text: "*Ura* learned to smelt iron." },
  ]);
  expect(rows).toEqual([
    { skill: "keep written records", first: -500, years: null },
    { skill: "smelt iron", first: 100, years: 60 },
  ]);
});
