import { expect, test } from "vitest";
import { HARVESTS, harvestLine } from "../src/features/pacing-logic";

test("every season names what is gathered, and what comes next", () => {
  for (const season of ["Spring", "Summer", "Autumn", "Winter"] as const) expect(HARVESTS[season].length).toBeGreaterThan(0);
  expect(harvestLine("Autumn")).toBe("Autumn: harvest of grassland grain, forest farms and desert dates. Next, in winter: jungle gardens and desert oases.");
  expect(harvestLine("Winter")).toContain("Next, in spring: jungle gardens.");
});
