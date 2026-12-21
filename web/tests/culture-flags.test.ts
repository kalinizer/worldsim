import { describe, expect, it } from "vitest";
import { TRADITIONS } from "../src/map/deep/traditions";
import { CULTURE_PATTERNS, bannerPattern } from "../src/ui/culture-flags";

describe("banners from culture (0430)", () => {
  it("has one patterned banner per culture and keeps the realm's own for unknown ones", () => {
    expect(CULTURE_PATTERNS.length).toBe(TRADITIONS.length);
    for (const p of CULTURE_PATTERNS) expect(p >= 1 && p <= 5).toBe(true);
    expect(bannerPattern(0, 3)).toBe(CULTURE_PATTERNS[0]);
    expect(bannerPattern(undefined, 3)).toBe(3);
    expect(bannerPattern(99, 2)).toBe(2);
  });
});
