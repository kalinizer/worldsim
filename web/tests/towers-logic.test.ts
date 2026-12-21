import { expect, test } from "vitest";
import { LONG_BORDER, TOWER_GAP, towerCells } from "../src/features/towers-logic";

test("towers line long borders only, every few cells", () => {
  const width = 4;
  const height = 60;
  // Two realms side by side: columns 0-1 are region 1, columns 2-3 region 2.
  const cellRegion = Array.from({ length: width * height }, (_, c) => (c % width < 2 ? 1 : 2));
  const owners = [0, 10, 20];
  const towers = towerCells(width, height, cellRegion, (r) => owners[r] ?? 0, () => true);
  expect(towers.length).toBeGreaterThan(0);
  expect(towers.length).toBeLessThanOrEqual(Math.ceil((2 * height) / TOWER_GAP));
  expect(towerCells(width, height, cellRegion, (r) => owners[r] ?? 0, () => false)).toEqual([]);
  const short = towerCells(width, Math.floor(LONG_BORDER / 4), cellRegion, (r) => owners[r] ?? 0, () => true);
  expect(short).toEqual([]);
});
