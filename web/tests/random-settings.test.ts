import { describe, expect, it } from "vitest";
import { LIMITS } from "../src/settings";
import { randomSettings } from "../src/ui/world-settings";
import { seedOfTheDay } from "../src/ui/seed-of-the-day";

describe("random settings (1104) and seed of the day (1108)", () => {
  it("keeps random settings inside their limits, at the ends too", () => {
    for (const r of [0, 0.37, 0.999999]) {
      const s = randomSettings(() => r);
      for (const [name, { min, max }] of Object.entries(LIMITS)) {
        const v = s[name as keyof typeof s];
        expect(v).toBeGreaterThanOrEqual(min);
        expect(v).toBeLessThanOrEqual(max);
      }
    }
    expect(randomSettings(() => 0).continents).toBe(1);
    expect(randomSettings(() => 0.999999).continents).toBe(8);
  });
  it("gives one seed per UTC day", () => {
    const a = seedOfTheDay(new Date(Date.UTC(2026, 11, 21, 1)));
    expect(seedOfTheDay(new Date(Date.UTC(2026, 11, 21, 23)))).toBe(a);
    expect(seedOfTheDay(new Date(Date.UTC(2026, 11, 22, 1)))).not.toBe(a);
    expect(Number.isInteger(a) && a >= 0 && a <= 0xffffffff).toBe(true);
  });
});
