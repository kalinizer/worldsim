import { expect, test } from "vitest";
import { BUILDERS, builderAt } from "../src/features/construction-logic";

test("builders stay close to their site and do not stand on each other", () => {
  const spots = Array.from({ length: BUILDERS }, (_, k) => builderAt(10, 20, k, 3.5));
  for (const spot of spots) {
    expect(Math.abs(spot.x - 10)).toBeLessThanOrEqual(3);
    expect(Math.abs(spot.y - 20)).toBeLessThanOrEqual(1.5);
  }
  expect(new Set(spots.map((s) => `${s.x.toFixed(2)},${s.y.toFixed(2)}`)).size).toBe(BUILDERS);
  expect(builderAt(10, 20, 0, 1)).not.toEqual(builderAt(10, 20, 0, 2));
});
