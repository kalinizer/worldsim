import { expect, test } from "vitest";
import { ALL_SETTLEMENT_GRIDS, MARKERS, SETTLEMENTS, ageGroup, settlementGrid, variantOf } from "../src/sprites/grids";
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

const KNOWN = /^[.1-9a-g]+$/;

test("every settlement grid is 16 by 16, has an outline and owner color", () => {
  const grids = Object.values(ALL_SETTLEMENT_GRIDS);
  expect(grids.length).toBeGreaterThanOrEqual(14);
  for (const grid of grids) {
    expect(grid.length).toBe(16);
    for (const row of grid) {
      expect(row.length).toBe(16);
      expect(row).toMatch(KNOWN);
    }
    const flat = grid.join("");
    expect(flat.split("5").length - 1).toBeGreaterThanOrEqual(8);
    expect(flat.split("1").length - 1).toBeGreaterThanOrEqual(20);
  }
});

test("every size in every age and variant gives a grid", () => {
  for (let size = 0; size <= 7; size++) {
    for (let age = 0; age <= 7; age++) {
      for (const variant of [0, 1]) {
        const grid = settlementGrid(size, age, variant);
        expect(grid.length).toBe(16);
        expect(Object.values(ALL_SETTLEMENT_GRIDS)).toContain(grid);
      }
    }
  }
  expect(SETTLEMENTS.length).toBe(8);
});

test("later ages change the look, and variants are stable per id", () => {
  expect(settlementGrid(1, 0, 0)).not.toBe(settlementGrid(1, 5, 0));
  expect(settlementGrid(7, 6, 0)).not.toBe(settlementGrid(7, 7, 0));
  expect(settlementGrid(1, 0, 0)).not.toBe(settlementGrid(1, 0, 1));
  expect(ageGroup(0)).toBe(ageGroup(3));
  const ids = Array.from({ length: 200 }, (_, id) => variantOf(id));
  expect(new Set(ids)).toEqual(new Set([0, 1]));
  expect(variantOf(17)).toBe(variantOf(17));
});
