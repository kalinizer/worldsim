import { expect, test } from "vitest";
import { ORBIT_MS, ORBIT_RADIUS, orbitPoint } from "../src/features/orbit-logic";

test("the camera circles the city at a fixed distance, once per turn", () => {
  const start = orbitPoint(100, 50, 0);
  expect(start.x).toBeCloseTo(100 + ORBIT_RADIUS);
  expect(start.y).toBeCloseTo(50);
  const quarter = orbitPoint(100, 50, ORBIT_MS / 4);
  expect(quarter.x).toBeCloseTo(100);
  expect(quarter.y).toBeCloseTo(50 + ORBIT_RADIUS);
  const round = orbitPoint(100, 50, ORBIT_MS);
  expect(round.x).toBeCloseTo(start.x);
  for (const ms of [1234, 9999, 31000]) {
    const at = orbitPoint(100, 50, ms);
    expect(Math.hypot(at.x - 100, at.y - 50)).toBeCloseTo(ORBIT_RADIUS);
  }
});
