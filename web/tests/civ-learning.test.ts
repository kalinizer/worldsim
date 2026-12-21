import { expect, test } from "vitest";
import type { HistoryEvent } from "../src/contract";
import { learningOf } from "../src/ui/civ-learning";

const event = (id: number, year: number, type: number, civs: number[]): HistoryEvent => ({ id, year, type, civs, region: 1, major: false, epoch: false, text: `e${id}` }) as HistoryEvent;

test("a realm's own discoveries, oldest first", () => {
  const events = [event(3, 200, 3, [5]), event(1, 100, 3, [5]), event(2, 150, 0, [5]), event(4, 120, 3, [6, 5])];
  expect(learningOf(events, 5).map((e) => e.id)).toEqual([1, 3]);
  expect(learningOf(events, 9)).toEqual([]);
});
