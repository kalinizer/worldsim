import { expect, test } from "vitest";
import { hamletCells, hamletCount } from "../src/features/hamlets-logic";

test("more people, more farmsteads, three at most", () => {
  expect(hamletCount(500)).toBe(0);
  expect(hamletCount(2_000)).toBe(1);
  expect(hamletCount(9_000)).toBe(2);
  expect(hamletCount(1_000_000)).toBe(3);
});

test("farmsteads stand on their own region, off the towns, in the same places each time", () => {
  const width = 20;
  const height = 20;
  const cellRegion = new Uint16Array(width * height).fill(7);
  for (let x = 0; x < width; x++) cellRegion[x] = 3; // the top row belongs to another region
  const town = 10 * width + 10;
  const cells = hamletCells(7, { x: 10, y: 10 }, 3, width, height, cellRegion, new Set([town]));
  expect(cells).toHaveLength(3);
  for (const cell of cells) {
    expect(cellRegion[cell]).toBe(7);
    expect(cell).not.toBe(town);
  }
  expect(hamletCells(7, { x: 10, y: 10 }, 3, width, height, cellRegion, new Set([town]))).toEqual(cells);
  expect(new Set(cells).size).toBe(3);
});
