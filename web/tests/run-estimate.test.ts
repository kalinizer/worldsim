import { expect, test } from "vitest";
import { runEstimate, TYPICAL_YEARS, watchTime } from "../src/ui/run-estimate";

test("typical ages come in order", () => {
  for (let i = 1; i < TYPICAL_YEARS.length; i++) expect(TYPICAL_YEARS[i]!.years).toBeGreaterThan(TYPICAL_YEARS[i - 1]!.years);
});

test("watch time reads in plain words", () => {
  expect(watchTime(30)).toBe("about 30 seconds");
  expect(watchTime(656)).toBe("about 11 minutes");
  expect(watchTime(3 * 3600)).toBe("about 3 hours");
  expect(watchTime(9_000)).toBe("about 2.5 hours");
});

test("an estimate per speed", () => {
  expect(runEstimate(5, "Chronicle")).toBe("At Chronicle speed a typical world reaches the Medieval Age in about 11 minutes and the Space Age in about 17 minutes.");
  expect(runEstimate(0, "Paused")).toBe("");
});
