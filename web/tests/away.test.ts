import { expect, test } from "vitest";
import type { Civ, HistoryEvent } from "../src/contract";
import { AWAY_MS, awaySummary, realmsLine } from "../src/features/away-logic";

const event = (id: number, year: number, importance: number, major = false) =>
  ({ id, year, type: 0, civs: [], region: 1, major, epoch: false, text: `e${id}`, importance }) as HistoryEvent;
const civ = (id: number, name: string, foundedYear: number, endedYear: number | null) =>
  ({ id, name, stage: 1, foundedYear, endedYear }) as Civ;

test("a short absence or a few years gives no summary", () => {
  expect(awaySummary([], new Map(), 100, 200, AWAY_MS - 1)).toBeNull();
  expect(awaySummary([], new Map(), 100, 103, AWAY_MS)).toBeNull();
});

test("the summary lists the biggest events of the years away and the realms that rose and fell", () => {
  const events = [event(1, 100, 99), event(2, 120, 40, true), event(3, 130, 80, true), event(4, 150, 80), event(5, 160, 10), event(6, 170, 60), event(7, 201, 99)];
  const civs = new Map([
    [1, civ(1, "Old", 10, 150)],
    [2, civ(2, "New", 140, null)],
    [3, civ(3, "Brief", 140, 180)],
    [4, civ(4, "Still", 10, null)],
  ]);
  const s = awaySummary(events, civs, 100, 200, AWAY_MS)!;
  expect(s.years).toBe(100);
  expect(s.top.map((e) => e.id)).toEqual([3, 4, 6, 2]);
  expect(s.major).toBe(2);
  expect(s.risen).toEqual(["New"]);
  expect(s.fallen).toEqual(["Old"]);
  expect(realmsLine(s)).toBe("1 realm rose and 1 realm fell.");
  expect(realmsLine({ ...s, risen: [], fallen: [] })).toBe("");
});
