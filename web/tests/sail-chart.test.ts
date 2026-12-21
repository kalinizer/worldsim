import { expect, test } from "vitest";
import { CHART_STEP, chartLines } from "../src/features/sail-chart-logic";

test("chart lines run every few dozen cells, dotted", () => {
  const width = CHART_STEP * 2;
  const cells = new Set(chartLines(width, CHART_STEP + 1));
  expect(cells.has(0)).toBe(true);
  expect(cells.has(CHART_STEP)).toBe(true);
  expect(cells.has(2 * width)).toBe(true);
  expect(cells.has(width)).toBe(false); // the dots skip every other row
  expect(cells.has(width + 5)).toBe(false);
});
