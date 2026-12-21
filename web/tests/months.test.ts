import { describe, expect, it } from "vitest";
import { seasonName } from "../src/map/season";
import { MONTHS, monthAt, townInView } from "../src/features/months-logic";

describe("months near a town (0033)", () => {
  it("names a month that agrees with the season", () => {
    const spring = ["March", "April", "May"];
    const summer = ["June", "July", "August"];
    const autumn = ["September", "October", "November"];
    for (let i = 0; i < 240; i++) {
      const angle = (i / 240) * 2 * Math.PI;
      const month = monthAt(angle);
      const season = seasonName(angle);
      const group = season === "Spring" ? spring : season === "Summer" ? summer : season === "Autumn" ? autumn : ["December", "January", "February"];
      expect(group).toContain(month);
    }
    const seen = new Set(Array.from({ length: 1200 }, (_, i) => monthAt((i / 1200) * 2 * Math.PI)));
    expect(seen.size).toBe(MONTHS.length);
  });

  it("finds the nearest town, across the date line, and nothing far away", () => {
    const towns = [{ x: 2, y: 50, size: 3 }, { x: 60, y: 50, size: 3 }, { x: 98, y: 51, size: 0 }];
    expect(townInView(towns, 99, 50, 100)).toEqual(towns[0]);
    expect(townInView(towns, 30, 50, 100)).toBeNull();
  });
});
