import { expect, test } from "vitest";
import { nearest, paintLines, trace } from "../src/features/routes-paths";
import { lineGrid, traceCells } from "../src/features/sites-logic";
import { ROUTE, type Route } from "../src/contract";
import { fitBoxes, overlap } from "../src/map/labels";
import { Heights, swirl } from "../src/map/deep/heights";
import { PoliticalLayer } from "../src/map/political";
import { across, unrolled, within, wrap } from "../src/map/round";
import { paintTerrain } from "../src/map/terrain";

test("distances go the short way around the world", () => {
  expect([across(950, 10, 960), across(10, 950, 960), across(100, 200, 960)]).toEqual([20, -20, 100]);
  expect([wrap(-1, 960), wrap(960, 960), wrap(5, 960)]).toEqual([959, 0, 5]);
  expect(unrolled([950, 3, 5, 4, 955, 5], 960)).toEqual([950, 3, 965, 4, 955, 5]);
  expect([within(950, -20, 30, 960), within(5, 940, 980, 960), within(500, -20, 30, 960)]).toEqual([true, true, false]);
});

test("a route across the edge is short, painted on both sides and found from both", () => {
  const points = [956, 5, 3, 5];
  const path = trace(points, 960);
  expect(path).toHaveLength(8);
  const route = { id: 1, kind: ROUTE.rail, points } as unknown as Route;
  const pixels = paintLines([route], new Map([[1, path]]), 960, 10);
  const row = Array.from({ length: 960 }, (_, x) => pixels[(5 * 960 + x) * 4 + 3]! > 0);
  expect(row.filter(Boolean)).toHaveLength(8);
  expect(row[959] && row[0]).toBe(true);
  expect([nearest(new Map([[1, path]]), 1, 5, 2, 960), nearest(new Map([[1, path]]), 958, 5, 2, 960)]).toEqual([1, 1]);
});

test("a wall across the edge is one piece", () => {
  expect(traceCells([955, 100, 4, 100])).toHaveLength(10);
  expect(lineGrid(0, [955, 100, 4, 100])!.grid[0]!.length).toBeLessThan(30);
});

test("borders, coasts and hills meet at the edge", () => {
  // Two regions that only touch across the edge.
  const width = 8;
  const biome = Uint8Array.from([2, 2, 0, 0, 0, 0, 2, 2]);
  const region = Uint16Array.from([1, 1, 0, 0, 0, 0, 2, 2]);
  const layer = new PoliticalLayer(width, biome, region, 2);
  const civs = new Map([[1, { color: 1 }], [2, { color: 2 }]]) as never;
  layer.update(Uint16Array.from([0, 1, 2]), civs);
  const alpha = (x: number) => layer.pixels[x * 4 + 3]!;
  expect(alpha(0)).toBe(255);
  expect(alpha(7)).toBe(255);
  expect(alpha(1)).toBeLessThan(255);

  const layers = { width, height: 3, biome: new Uint8Array(24).fill(0), elevation: new Uint8Array(24).fill(200), flags: new Uint8Array(24) };
  for (let y = 0; y < 3; y++) layers.biome[y * width] = 2;
  const land = paintTerrain(layers);
  expect([...land.slice((width + 7) * 4, (width + 7) * 4 + 3)]).not.toEqual([...land.slice((width + 4) * 4, (width + 4) * 4 + 3)]);

  const hills = new Heights({ ...layers, biome: new Uint8Array(24).fill(9) });
  for (let y = 0; y <= 3; y++) expect(hills.corners[y * 9 + 8]).toBe(hills.corners[y * 9]);
  expect(swirl(59.999, 3, 60)).toBeCloseTo(swirl(0, 3, 60), 2);
});

test("names meet across the edge too", () => {
  const boxes = [{ x: 1900, y: 0, width: 60, height: 10 }, { x: 10, y: 0, width: 60, height: 10 }, { x: 100, y: 0, width: 60, height: 10 }];
  expect(fitBoxes(boxes, 3, 1920)).toEqual([true, false, true]);
  expect(fitBoxes(boxes)).toEqual([true, true, true]);
  expect(overlap(boxes[0]!, boxes[1]!, 1920)).toBe(300);
});
