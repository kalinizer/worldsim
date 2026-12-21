import { expect, test } from "vitest";
import { LAND } from "../src/contract";
import { legendFor, MODES, weatherStep, WEATHER } from "../src/features/map-modes-data";

test("weather mode shows the worst weather on each region", () => {
  expect(MODES).toContain("weather");
  expect(weatherStep(0)).toBe(0);
  expect(weatherStep(LAND.plague)).toBe(0);
  expect(WEATHER[weatherStep(LAND.drought) - 1]!.label).toBe("Drought");
  expect(WEATHER[weatherStep(LAND.drought | LAND.ash) - 1]!.label).toBe("Ash fall");
});

test("the legend counts regions and says when the weather is fair", () => {
  const lands = (state: number[]) => ({ owner: new Uint16Array(state.length), state: Uint8Array.from(state) });
  const base = { civs: new Map(), faiths: new Map(), folks: new Map(), year: 0 };
  expect(legendFor("weather", { ...base, lands: lands([0, 0, 0]) } as never).note).toBe("Fair weather everywhere this year.");
  const dry = legendFor("weather", { ...base, lands: lands([0, LAND.drought, LAND.drought]) } as never);
  expect(dry.rows.find((r) => r.label === "Drought")!.detail).toBe("2 regions");
});
