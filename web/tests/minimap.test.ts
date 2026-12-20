import { expect, test } from "vitest";
import { MINI_H, MINI_W, miniToCells, viewBoxes } from "../src/features/minimap-logic";

test("minimap pixels map onto the world", () => {
  expect(miniToCells(0, 0, 1920, 1080)).toEqual({ x: 0, y: 0 });
  expect(miniToCells(MINI_W / 2, MINI_H / 2, 1920, 1080)).toEqual({ x: 960, y: 540 });
});

test("the view box wraps round the east and west edge", () => {
  expect(viewBoxes({ left: 480, top: 270, right: 960, bottom: 540 }, 1920, 1080)).toEqual([{ x: 48, y: 27, w: 48, h: 27 }]);
  const split = viewBoxes({ left: 1800, top: 0, right: 2040, bottom: 1080 }, 1920, 1080);
  expect(split).toEqual([
    { x: 180, y: 0, w: 12, h: 108 },
    { x: 0, y: 0, w: 12, h: 108 },
  ]);
  expect(viewBoxes({ left: -120, top: 0, right: 120, bottom: 1080 }, 1920, 1080)).toHaveLength(2);
});
