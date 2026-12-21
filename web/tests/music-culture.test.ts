import { describe, expect, it } from "vitest";
import { TRADITIONS } from "../src/map/deep/traditions";
import { CALM, CULTURE_SCALES, composeBar, scaleOf } from "../src/features/music-score";

describe("music in a culture's scale (0439)", () => {
  it("has a scale for every culture, each starting on the tonic and holding the fifth", () => {
    expect(CULTURE_SCALES.length).toBe(TRADITIONS.length);
    for (const steps of CULTURE_SCALES) {
      expect(steps[0]).toBe(0);
      expect(steps).toContain(7);
      expect([...steps].sort((a, b) => a - b)).toEqual([...steps]);
    }
  });
  it("colors calm music from the ancient to the sail age only", () => {
    const steppe = { ...CALM, culture: 15 };
    expect(scaleOf(2, steppe, 9).steps).toEqual([...CULTURE_SCALES[15]!]);
    expect(scaleOf(0, steppe, 9).steps).toEqual(scaleOf(0, CALM, 9).steps);
    expect(scaleOf(6, steppe, 9).steps).toEqual(scaleOf(6, CALM, 9).steps);
    expect(scaleOf(2, { ...steppe, war: 0.9 }, 9).steps).toEqual(scaleOf(2, { ...CALM, war: 0.9 }, 9).steps);
    // Whole bars still come out for every culture.
    for (let c = 0; c < CULTURE_SCALES.length; c++) expect(composeBar(2, { ...CALM, culture: c }, 3, 9).length).toBeGreaterThan(0);
  });
});
