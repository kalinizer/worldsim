import { expect, test } from "vitest";
import { MASCOTS, mascotOf } from "../src/ui/mascots";
import { paintSprite } from "../src/sprites/paint";

test("mascots are 8x8 and paint in a realm's colors", () => {
  for (const mascot of MASCOTS) {
    expect(mascot.grid, mascot.name).toHaveLength(8);
    for (const row of mascot.grid) expect(row, mascot.name).toHaveLength(8);
    expect(() => paintSprite(mascot.grid, "#ff0000", "#880000")).not.toThrow();
  }
});

test("a people keeps its animal, and peoples spread over all of them", () => {
  expect(mascotOf(7)).toBe(mascotOf(7));
  const seen = new Set(Array.from({ length: 64 }, (_, i) => mascotOf(i + 1).name));
  expect(seen.size).toBe(MASCOTS.length);
});
