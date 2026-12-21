import { expect, test } from "vitest";
import type { Settlement } from "../src/contract";
import { COLLAPSE, fallenThisYear, GHOST_TOWN, plagueGhosts } from "../src/features/collapse-logic";
import { paintSprite } from "../src/sprites/paint";

test("three 8x8 frames that paint", () => {
  expect(COLLAPSE).toHaveLength(3);
  for (const grid of COLLAPSE) {
    expect(grid).toHaveLength(8);
    for (const row of grid) expect(row).toHaveLength(8);
    expect(() => paintSprite(grid, "#ff0000", "#880000")).not.toThrow();
  }
});

test("only towns that ended this year fall", () => {
  const town = (id: number, endedYear: number | null) => ({ id, endedYear }) as Settlement;
  expect(fallenThisYear([town(1, 500), town(2, null), town(3, 499)], 500).map((t) => t.id)).toEqual([1]);
});

test("only towns that fell in a sick region become ghost towns", () => {
  const town = (id: number, region: number) => ({ id, region, endedYear: 500 }) as Settlement;
  const state = new Uint8Array([0, 2, 1, 3]);
  expect(plagueGhosts([town(1, 1), town(2, 2), town(3, 3)], state).map((t) => t.id)).toEqual([1, 3]);
  expect(GHOST_TOWN).toHaveLength(8);
  for (const row of GHOST_TOWN) expect(row).toHaveLength(8);
  expect(() => paintSprite(GHOST_TOWN, "#ff0000", "#880000")).not.toThrow();
});
