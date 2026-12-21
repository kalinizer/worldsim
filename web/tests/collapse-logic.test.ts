import { expect, test } from "vitest";
import type { Settlement } from "../src/contract";
import { COLLAPSE, fallenThisYear } from "../src/features/collapse-logic";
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
