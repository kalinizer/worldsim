import { expect, test } from "vitest";
import { Camera } from "../src/map/camera";

function camera(width = 1920, height = 1080) {
  const made = new Camera(960, 540);
  made.resize(width, height);
  return made;
}

test("the default zoom fills a 1080p view exactly", () => {
  const { zoom, offset } = camera();
  expect(zoom).toBe(2);
  expect(offset.x + 0).toBe(0);
  expect(offset.y + 0).toBe(0);
});

test("zooming keeps the place under the pointer", () => {
  const made = camera();
  const anchor = { x: 1200, y: 640 };
  const before = made.toMap(anchor);
  made.step(1, anchor);
  const after = made.toMap(anchor);
  expect(made.zoom).toBe(4);
  expect(Math.abs(after.x - before.x)).toBeLessThan(0.3);
  expect(Math.abs(after.y - before.y)).toBeLessThan(0.3);
});

test("zoom stops at 1x and 8x", () => {
  const made = camera();
  expect([made.step(1), made.step(1), made.step(1)]).toEqual([true, true, false]);
  expect(made.zoom).toBe(8);
  expect([made.step(-1), made.step(-1), made.step(-1), made.step(-1)]).toEqual([true, true, true, false]);
  expect(made.zoom).toBe(1);
});

test("the view never leaves the map, and the offset is always whole", () => {
  const made = camera(1001, 701);
  made.step(1);
  for (const [dx, dy] of [[9999, 9999], [-9999, -9999], [13.4, -7.7]] as const) {
    made.pan(dx, dy);
    const { x, y } = made.offset;
    expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
    expect(x).toBeLessThanOrEqual(1);
    expect(y).toBeLessThanOrEqual(1);
    expect(x + 960 * made.zoom).toBeGreaterThanOrEqual(1000);
    expect(y + 540 * made.zoom).toBeGreaterThanOrEqual(700);
  }
});

test("a map smaller than the view is centered", () => {
  const made = camera(3000, 2000);
  made.pan(500, 500);
  expect(made.offset).toEqual({ x: 540, y: 460 });
});
