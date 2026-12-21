import { describe, expect, it } from "vitest";
import { FOG_ALPHA, FOG_REACH, fogAlpha, shoreCells } from "../src/features/fog-logic";

describe("coastal fog", () => {
  // A 12 x 4 strip: sea on the left half, land on the right.
  const width = 12;
  const height = 4;
  const biome = new Uint8Array(width * height).map((_, i) => (i % width < 6 ? 0 : 3));

  it("covers only cells near a shore, on both sides", () => {
    const cells = shoreCells(biome, width, height);
    const columns = new Set(cells.map(({ cell }) => cell % width));
    // The shore at 5|6 and the wrap-around shore at 11|0.
    for (const x of [4, 5, 6, 7, 0, 1, 10, 11]) expect(columns.has(x)).toBe(true);
    expect(columns.has(3)).toBe(false);
    expect(columns.has(8)).toBe(false);
    for (const { near } of cells) expect(near).toBeGreaterThan(0);
    expect(Math.max(...cells.map(({ near }) => near))).toBe(1);
    expect(FOG_REACH).toBe(2);
  });

  it("stays faint, and comes and goes over time", () => {
    const seen = new Set<boolean>();
    for (let t = 0; t < 400; t += 7) {
      const alpha = fogAlpha(5, 1, width, t);
      expect(alpha).toBeGreaterThanOrEqual(0);
      expect(alpha).toBeLessThanOrEqual(FOG_ALPHA);
      seen.add(alpha > 0.01);
    }
    expect(seen.size).toBe(2);
  });
});
