import { expect, test } from "vitest";
import { edgeCells, ghostRealms, PeakLands } from "../src/features/ghost-borders-logic";

test("a realm's peak is the most land it held", () => {
  const peaks = new PeakLands();
  peaks.record([0, 5, 5, 6], 100);
  peaks.record([0, 5, 5, 5], 110);
  peaks.record([0, 6, 5, 6], 120);
  expect(peaks.peak(5)).toEqual({ year: 110, regions: [1, 2, 3] });
  expect(peaks.peak(6)!.regions).toEqual([1, 3]);
});

test("only great realms fallen in the last centuries get ghost borders", () => {
  const peaks = new PeakLands();
  const owner = [0, ...Array.from({ length: 30 }, () => 5), ...Array.from({ length: 5 }, () => 6)];
  peaks.record(owner, 100);
  const civs = [
    { id: 5, endedYear: 400 },
    { id: 6, endedYear: 410 },
  ];
  expect(ghostRealms(civs, peaks, 500)).toEqual([5]);
  expect(ghostRealms(civs, peaks, 800)).toEqual([]);
});

test("edge cells lie inside the land, next to the outside", () => {
  const width = 6;
  const height = 6;
  const cellRegion = Array.from({ length: 36 }, (_, c) => (c % width >= 1 && c % width <= 4 && c >= width && c < 5 * width ? 1 : 2));
  const edges = edgeCells(new Set([1]), cellRegion, width, height);
  expect(edges.length).toBeGreaterThan(0);
  for (const cell of edges) expect(cellRegion[cell]).toBe(1);
  // The middle of the block has no outside neighbor.
  expect(edges).not.toContain(2 * width + 2);
});
