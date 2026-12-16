import { expect, test } from "vitest";
import { MARKERS, SETTLEMENTS } from "../src/sprites/grids";
import { paintSprite } from "../src/sprites/paint";

test("sprites follow the art rules", () => {
  for (const grid of SETTLEMENTS) {
    expect(grid.length).toBe(16);
    expect(grid.every((row) => row.length === 16)).toBe(true);
    expect(grid.join("").split("5").length - 1).toBeGreaterThanOrEqual(8);
    expect(() => paintSprite(grid, "#B8453A", "#813029")).not.toThrow();
  }
  for (const grid of Object.values(MARKERS)) {
    expect(grid.length).toBe(8);
    expect(grid.every((row) => row.length === 8)).toBe(true);
  }
});

test("owner colors replace characters 5 and 6, and dots stay clear", () => {
  expect([...paintSprite([".56"], "#010203", "#040506")]).toEqual([0, 0, 0, 0, 1, 2, 3, 255, 4, 5, 6, 255]);
});
