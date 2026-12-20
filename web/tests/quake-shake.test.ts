import { expect, test } from "vitest";
import type { HistoryEvent } from "../src/contract";
import { shakes } from "../src/features/quake-shake";

const event = (type: number, text: string, importance = 50) => ({ id: 1, year: 0, type, civs: [], region: 1, major: false, epoch: false, text, importance }) as HistoryEvent;

test("only big earthquakes shake the map", () => {
  expect(shakes(event(6, "An earthquake shook Ur, and 300 died in *Ur*."))).toBe(true);
  expect(shakes(event(6, "The Ur quake wrecked the works of *Ur*."))).toBe(true);
  expect(shakes(event(6, "An earthquake shook Ur.", 20))).toBe(false);
  expect(shakes(event(6, "A flood drowned the fields."))).toBe(false);
  expect(shakes(event(0, "The quake of war rolled on."))).toBe(false);
});
