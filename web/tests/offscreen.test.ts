import { expect, test } from "vitest";
import { edgeArrow } from "../src/features/offscreen-logic";

const view = { left: 100, top: 100, right: 300, bottom: 200 };

test("no arrow for what is on the screen", () => {
  expect(edgeArrow({ x: 150, y: 150 }, view, 960)).toBeNull();
});

test("an arrow on the right edge for something to the east", () => {
  const at = edgeArrow({ x: 500, y: 150 }, view, 960)!;
  expect(at.fx).toBeCloseTo(0.96);
  expect(at.fy).toBeCloseTo(0.5);
  expect(at.angle).toBeCloseTo(0);
});

test("the world wraps, so far east can be just west", () => {
  const at = edgeArrow({ x: 900, y: 150 }, view, 960)!;
  expect(at.fx).toBeCloseTo(0.04);
});
