import { expect, test } from "vitest";
import type { Route } from "../src/contract";
import { bresenham, isOpen, lineKey, nearest, openRoutes, paintLines, SPEED, trace, travel, vehicleCount } from "../src/features/routes-paths";
import { LOOKS, facing, vehicleLooks } from "../src/features/routes-sprites";
import { paintSprite } from "../src/sprites/paint";

const route = (id: number, kind: number, points: number[], openedYear = 0, closedYear: number | null = null): Route => ({
  id, kind, from: 1, to: 2, points, traffic: 3, openedYear, closedYear,
});

const touching = (a: readonly [number, number], b: readonly [number, number]) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) === 1;

test("lines hit both ends and have no gaps", () => {
  for (const [x1, y1] of [[10, 3], [-7, 9], [0, -12], [5, 5], [3, 0]] as const) {
    const cells = bresenham(0, 0, x1, y1);
    expect(cells[0]).toEqual([0, 0]);
    expect(cells.at(-1)).toEqual([x1, y1]);
    for (let i = 1; i < cells.length; i++) expect(touching(cells[i - 1]!, cells[i]!)).toBe(true);
  }
  const path = trace([2, 2, 12, 5, 12, 20, 0, 20]);
  expect(path[0]).toEqual([2, 2]);
  expect(path.at(-1)).toEqual([0, 20]);
  expect(path.some(([x, y]) => x === 12 && y === 5)).toBe(true);
  for (let i = 1; i < path.length; i++) expect(touching(path[i - 1]!, path[i]!)).toBe(true);
});

test("each kind paints in its own style, and shared stretches do not get darker", () => {
  const rail = route(1, 2, [1, 1, 8, 1]);
  const pixels = paintLines([rail], new Map([[1, trace(rail.points)]]), 10, 4);
  const at = (x: number, y: number) => [...pixels.slice((y * 10 + x) * 4, (y * 10 + x) * 4 + 4)];
  expect(at(1, 1)).toEqual([0x63, 0x5c, 0x53, 255]);
  expect(at(2, 1)).toEqual([0x8e, 0x84, 0x76, 255]);
  expect(at(0, 1)[3]).toBe(0);
  const twice = [route(1, 2, [1, 1, 8, 1]), route(2, 2, [1, 1, 8, 1])];
  const both = paintLines(twice, new Map(twice.map((r) => [r.id, trace(r.points)])), 10, 4);
  expect(both).toEqual(pixels);
  const road = route(3, 3, [1, 1, 8, 1]);
  const wide = paintLines([road], new Map([[3, trace(road.points)]]), 10, 4);
  expect(wide[(2 * 10 + 4) * 4 + 3]).toBe(255);
  const sky = route(4, 4, [1, 1, 8, 1]);
  expect(paintLines([sky], new Map([[4, trace(sky.points)]]), 10, 4).every((value) => value === 0)).toBe(true);
});

test("a vehicle is at the start, middle and end of its path at the right moments, and stays on it", () => {
  const steps = 40;
  const oneWay = steps / SPEED[2];
  expect(travel(steps, 2, 0, 0, 0, 1)).toEqual({ at: 0, exact: 0, forward: true });
  expect(travel(steps, 2, oneWay / 2, 0, 0, 1).at).toBe(20);
  expect(travel(steps, 2, oneWay, 0, 0, 1).at).toBe(40);
  expect(travel(steps, 2, oneWay * 1.5, 0, 0, 1)).toEqual({ at: 20, exact: 20, forward: false });
  expect(travel(steps, 2, oneWay * 2, 0, 0, 1).at).toBe(0);
  let before = travel(steps, 2, 0, 7, 1, 3).at;
  for (let t = 0; t < 60; t += 0.05) {
    const { at } = travel(steps, 2, t, 7, 1, 3);
    expect(at).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThanOrEqual(steps);
    expect(Math.abs(at - before)).toBeLessThanOrEqual(1 + Math.ceil(SPEED[2] * 0.05));
    before = at;
  }
  expect(travel(0, 0, 5, 1, 0, 1).at).toBe(0);
});

test("one to three vehicles by traffic, spread along the route", () => {
  expect([1, 2, 3, 4, 5].map(vehicleCount)).toEqual([1, 1, 2, 2, 3]);
  const starts = new Set([0, 1, 2].map((index) => travel(100, 0, 0, 4, index, 3).at));
  expect(starts.size).toBe(3);
});

test("routes appear and disappear with the year, and partial changes are noticed", () => {
  const routes = [route(1, 0, [0, 0, 5, 5], -500, 100), route(2, 2, [0, 0, 5, 5], 1800), route(3, 1, [0, 0, 5, 5], -2000)];
  expect(openRoutes(routes, -1000).map((r) => r.id)).toEqual([3]);
  expect(openRoutes(routes, 0).map((r) => r.id)).toEqual([1, 3]);
  expect(openRoutes(routes, 100).map((r) => r.id)).toEqual([3]);
  expect(openRoutes(routes, 1800).map((r) => r.id)).toEqual([2, 3]);
  expect(isOpen(routes[0]!, -500)).toBe(true);
  const before = lineKey(openRoutes(routes, 0));
  expect(lineKey(openRoutes(routes, 50))).toBe(before);
  expect(lineKey(openRoutes(routes, 100))).not.toBe(before);
});

test("hovering picks the nearest line where several overlap", () => {
  const paths = new Map([[1, trace([0, 10, 20, 10])], [2, trace([0, 12, 20, 12])]]);
  expect(nearest(paths, 5, 10.5, 3, 960)).toBe(1);
  expect(nearest(paths, 5, 12.6, 3, 960)).toBe(2);
  expect(nearest(paths, 5, 30, 3, 960)).toBeNull();
});

test("vehicle sprites paint with the palette and fit in 8 by 8", () => {
  for (const [name, look] of Object.entries(LOOKS)) {
    for (const direction of [0, 1, 2, 3]) {
      const grid = facing(look, direction);
      expect(grid.length, name).toBeLessThanOrEqual(8);
      expect(grid.every((row) => row.length === grid[0]!.length && row.length <= 8), name).toBe(true);
      expect(() => paintSprite(grid, "#B8453A", "#813029")).not.toThrow();
    }
  }
  for (const kind of [0, 1, 2, 3, 4]) for (const age of [0, 3, 4, 5, 7]) for (const name of vehicleLooks(kind, age)) expect(LOOKS[name]).toBeDefined();
  expect(vehicleLooks(1, 2)).toEqual(["galley"]);
  expect(vehicleLooks(1, 5)).toEqual(["containerShip"]);
});

test("moving 150 vehicles along 120 routes takes well under a millisecond", () => {
  const paths = Array.from({ length: 120 }, (_, i) => trace([0, i, 300, i + 20, 600, i]));
  const began = performance.now();
  let sum = 0;
  for (let round = 0; round < 50; round++) {
    for (let i = 0; i < 150; i++) sum += travel(paths[i % 120]!.length - 1, i % 5, round * 0.07, i, 0, 1).at;
  }
  expect((performance.now() - began) / 50).toBeLessThan(1);
  expect(sum).toBeGreaterThan(0);
});
