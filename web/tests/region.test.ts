import { describe, expect, it } from "vitest";
import type { HistoryEvent } from "../src/contract";
import { BIOME_NAMES, droughtIndex, regionBiome, regionEvents, stateWords } from "../src/features/region-logic";

const ev = (id: number, year: number, region: number, text: string, why?: string) => ({ id, year, region, text, why, type: 6, civs: [], major: false, epoch: false, importance: 10 }) as HistoryEvent;

describe("region panel (0937, 0116)", () => {
  it("finds the main biome of a region", () => {
    const cellRegion = Uint16Array.from([1, 1, 1, 2, 2]);
    const biome = Uint8Array.from([3, 4, 4, 2, 2]);
    expect(BIOME_NAMES[regionBiome(cellRegion, biome, 1)]).toBe("Forest");
    expect(BIOME_NAMES[regionBiome(cellRegion, biome, 2)]).toBe("Grassland");
  });

  it("counts recent droughts in the region only", () => {
    const events = [ev(1, 100, 5, "Drought struck the hills."), ev(2, 500, 5, "A drought withered Ash."), ev(3, 600, 5, "The wells ran dry."), ev(4, 650, 6, "Drought in Varrow.")];
    expect(droughtIndex(events, 5, 700)).toEqual({ count: 2, word: "2 droughts in 300 years" });
    expect(droughtIndex(events, 7, 700).count).toBe(0);
  });

  it("names this year's troubles and lists what happened here", () => {
    expect(stateWords(0)).toBeNull();
    expect(stateWords(1 | 2)).toBe("Drought and plague");
    const events = [ev(1, 10, 5, "a"), ev(2, 20, 6, "b"), ev(3, 30, 5, "c"), ev(4, 40, 5, "d")];
    expect(regionEvents(events, 5, 35).map((e) => e.id)).toEqual([3, 1]);
  });
});

describe("weather history per region (0102)", () => {
  it("counts weather troubles per century, oldest first", async () => {
    const { weatherByCentury } = await import("../src/features/region-logic");
    const events = [ev(1, 150, 5, "A drought."), ev(2, 950, 5, "A hard frost."), ev(3, 990, 5, "A flood."), ev(4, 990, 6, "A flood."), ev(5, 990, 5, "A king died.")];
    expect(weatherByCentury(events, 5, 1000)).toEqual([0, 1, 0, 0, 0, 0, 0, 0, 0, 2]);
  });
});
