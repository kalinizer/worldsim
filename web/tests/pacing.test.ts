import { expect, test } from "vitest";
import { budgetText, generationSince, milestonePassed, PRESETS, roman, SPEED_KEYS, yearsPerMinute } from "../src/features/pacing-logic";

test("number keys and presets map to speeds on the ladder", () => {
  expect(Object.values(SPEED_KEYS)).toEqual([0.5, 1, 5, 25, 100]);
  expect(PRESETS.map((p) => p.speed)).toEqual([0.1, 5, 100]);
});

test("the time budget says how many years a minute gives (0014)", () => {
  expect(yearsPerMinute(0.1)).toBe(6);
  expect(budgetText(25)).toBe("1.5k years a minute");
  expect(budgetText(1)).toBe("60 years a minute");
  expect(budgetText(0)).toBe("");
});

test("roman numerals for an ancient clock (0030)", () => {
  expect(roman(2999)).toBe("MMCMXCIX");
  expect(roman(-44)).toBe("XLIV");
  expect(roman(0)).toBe("N");
});

test("generations since the first city and watch milestones", () => {
  expect(generationSince(null, 100)).toBeNull();
  expect(generationSince(-2000, -2000)).toBe(1);
  expect(generationSince(-2000, -1950)).toBe(3);
  expect(milestonePassed(990, 1_005)).toBe(1_000);
  expect(milestonePassed(1_005, 1_010)).toBeNull();
});
