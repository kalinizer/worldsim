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

test("copies of the map always fill the view, and the offset is always whole", () => {
  const made = camera(1001, 701);
  made.step(1);
  for (const [dx, dy] of [[9999, 9999], [-9999, -9999], [13.4, -7.7]] as const) {
    made.pan(dx, dy);
    const { x, y } = made.offset;
    expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
    const copies = made.copies();
    expect(copies[0]).toBeLessThanOrEqual(0);
    expect(copies.at(-1)! + 960 * made.zoom).toBeGreaterThanOrEqual(1001);
    expect(y).toBeLessThanOrEqual(1);
    expect(y + 540 * made.zoom).toBeGreaterThanOrEqual(700);
  }
});

test("a map lower than the view is centered from top to bottom", () => {
  const made = camera(3000, 2000);
  made.pan(500, 500);
  expect(made.offset.y).toBe(460);
  expect(made.copies()).toEqual([-880, 1040, 2960]);
});

test("the map has no end in the east and west", () => {
  const made = camera();
  made.pan(300, 0);
  // 150 cells back from the middle of the map.
  expect(made.center.x).toBe(330);
  expect(made.copies()).toEqual([-1620 + 1920, 300 - 1920].sort((a, b) => a - b));
  // The left edge of the window shows the far side of the same world.
  expect(made.toMap({ x: 0, y: 0 }).x).toBe(810);
  expect(made.toScreen({ x: 810, y: 0 }).x).toBe(0);
  for (let i = 0; i < 7; i++) made.pan(1000, 0);
  expect(made.center.x).toBeGreaterThanOrEqual(0);
  expect(made.center.x).toBeLessThan(960);
  for (const x of [0, 400, 1000, 1919]) expect(made.toScreen(made.toMap({ x, y: 500 })).x).toBeCloseTo(x, 5);
});

test("zooming beside the edge keeps the place under the pointer", () => {
  const made = camera();
  made.lookAt({ x: 5, y: 270 });
  const anchor = { x: 700, y: 500 };
  const before = made.toMap(anchor);
  made.step(1, anchor);
  expect(before.x).toBeGreaterThan(800);
  expect(Math.abs(made.toMap(anchor).x - before.x)).toBeLessThan(0.3);
});
