import { describe, expect, it } from "vitest";
import { paintSprite } from "../src/sprites/paint";
import { MARK_GRIDS, MARK_YEARS, disasterMarks, markKind } from "../src/features/disaster-marks-logic";

const e = (year: number, region: number, text: string, type = 6) => ({ year, region, text, type });

describe("disaster marks that fade (0771)", () => {
  it("knows quakes, eruptions, floods and storms", () => {
    expect(markKind(e(1, 1, "An earthquake shook Ash."))).toBe("quake");
    expect(markKind(e(1, 1, "The mountain erupted, and ash fell."))).toBe("fire");
    expect(markKind(e(1, 1, "A great wave struck the coast."))).toBe("flood");
    expect(markKind(e(1, 1, "Fire ran through the timber streets of Raloa, killing about 700."))).toBe("fire");
    expect(markKind(e(1, 1, "Raloa burned for three days; Ilari lost about 1000 and half the old town."))).toBe("fire");
    expect(markKind(e(1, 1, "A plague spread."))).toBeNull();
    expect(markKind(e(1, 1, "An earthquake.", 4))).toBeNull();
  });
  it("keeps the newest mark per region and fades it out", () => {
    const events = [e(100, 1, "An earthquake."), e(110, 1, "A flood drowned the lowlands."), e(115, 2, "A quake hit.")];
    const marks = disasterMarks(events, 120);
    expect(marks.map((m) => [m.region, m.kind])).toEqual([[2, "quake"], [1, "flood"]]);
    expect(marks[1]!.alpha).toBeLessThan(marks[0]!.alpha);
    expect(disasterMarks(events, 115 + MARK_YEARS)).toEqual([]);
  });
  it("paints every mark with known colors", () => {
    for (const grid of Object.values(MARK_GRIDS)) expect(() => paintSprite(grid, "#000000", "#000000")).not.toThrow();
  });
});
