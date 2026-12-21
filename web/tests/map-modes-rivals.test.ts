import { expect, test } from "vitest";
import { RIVAL_GROUP, rivalsOf } from "../src/features/map-modes-data";

test("rivals come from rival pairs above the tension line", () => {
  const rivals = rivalsOf([
    { civ: 1, other: 2, level: 0.5 },
    { civ: 3, other: 0, level: 0.9 },
    { civ: 4, other: 5, level: 0.2 },
  ]);
  expect([...rivals].sort()).toEqual([1, 2]);
  expect(RIVAL_GROUP).toBeGreaterThan(60_000);
});
