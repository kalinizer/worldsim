import { expect, test } from "vitest";
import type { Civ, Settlement, Stat } from "../src/contract";
import { areaPath, ageRuns, centuryStart, keyFigures, linePath, logScale, logTicks, nearest, niceTicks, Rivals, spread, useLog, warsPerCentury, windowOf, ageGapText } from "../src/features/graphs-math";
import { describe } from "../src/features/graphs";
import { centuryOf } from "../src/year";

const stat = (year: number, extra: Partial<Stat> = {}): Stat => ({ year, population: 100, civs: 1, settlements: 1, wars: 0, richest: 2, poorest: 1, temperature: 0, furthestAge: 0, laggingAge: 0, plagueDead: 0, ...extra });

test("nice ticks use round numbers and cover the data", () => {
  expect(niceTicks(0, 97).ticks).toEqual([0, 50, 100]);
  expect(niceTicks(0, 8200).ticks).toEqual([0, 5000, 10000]);
  const t = niceTicks(-1.3, 2.2, 4);
  expect(t.min).toBeLessThanOrEqual(-1.3);
  expect(t.max).toBeGreaterThanOrEqual(2.2);
  expect(t.ticks).toContain(0);
  expect(niceTicks(5, 5).ticks[0]).toBe(0);
  expect(niceTicks(0, 0).ticks).toEqual([0, 0.5, 1]);
  expect(niceTicks(Number.NaN, Number.NaN).ticks.length).toBeGreaterThan(1);
});

test("the log scale is chosen only past 50 times", () => {
  expect(useLog(10, 500)).toBe(false);
  expect(useLog(10, 501)).toBe(true);
  expect(useLog(0, 1e9)).toBe(false);
  const t = logTicks(120, 8_000_000);
  expect(t.ticks[0]).toBe(100);
  expect(t.ticks.length).toBeLessThanOrEqual(5);
  expect(t.max).toBeGreaterThanOrEqual(8_000_000);
  const y = logScale(1, 1000, 100, 0);
  expect(y(1)).toBeCloseTo(100);
  expect(y(10)).toBeCloseTo(66.67, 1);
  expect(y(1000)).toBeCloseTo(0);
});

test("paths for empty, one and many points", () => {
  const x = (i: number) => i * 10;
  expect(linePath(0, x, () => 0)).toBe("");
  expect(linePath(1, x, () => 5)).toBe("M0 5h0");
  expect(linePath(3, x, (i) => i)).toBe("M0 0L10 1L20 2");
  expect(linePath(3, x, (i) => (i === 1 ? Number.NaN : 1))).toBe("M0 1h0M20 1h0");
  expect(areaPath(0, x, () => 0, () => 0)).toBe("");
  expect(areaPath(2, x, () => 1, () => 4)).toBe("M0 1L10 1L10 4L0 4Z");
});

test("550 decades make their paths quickly", () => {
  const n = 550;
  const run = (): number => {
    const start = performance.now();
    linePath(n, (i) => i * 0.7, (i) => Math.sin(i / 9) * 40 + 50);
    return performance.now() - start;
  };
  run();
  expect(Math.min(run(), run(), run())).toBeLessThan(8);
});

test("wars add up per century across the BCE and CE change", () => {
  expect(centuryOf(0)).toBe(-1);
  expect(centuryOf(1)).toBe(1);
  expect(centuryStart(1)).toBe(1);
  expect(centuryStart(-1)).toBe(-99);
  expect(centuryStart(-2)).toBe(-199);
  const stats = [-110, -100, -90, -10, 0, 10, 90, 100, 110].map((y) => stat(y, { wars: 1 }));
  const out = warsPerCentury(stats);
  expect(out.map((c) => [c.century, c.total])).toEqual([[-2, 2], [-1, 3], [1, 3], [2, 1]].map(([c, t]) => [c, t]));
  expect(out.find((c) => c.century === -1)).toMatchObject({ start: -99, end: 0 });
  expect(warsPerCentury([])).toEqual([]);
});

test("a century with no readings still has a bar slot, and age runs split where the age changes", () => {
  const out = warsPerCentury([stat(-110, { wars: 2 }), stat(90, { wars: 1 })]);
  expect(out.map((c) => c.century)).toEqual([-2, -1, 1]);
  expect(out[1]!.total).toBe(0);
  const runs = ageRuns([stat(0), stat(10), stat(20, { furthestAge: 1 }), stat(30, { furthestAge: 1 })]);
  expect(runs).toEqual([{ age: 0, from: 0, to: 20 }, { age: 1, from: 20, to: 30 }]);
});

test("windows and nearest decade", () => {
  const stats = [0, 10, 20, 30, 40].map((y) => stat(y));
  expect(windowOf(stats, 20).map((s) => s.year)).toEqual([20, 30, 40]);
  expect(windowOf(stats, null)).toHaveLength(5);
  expect(windowOf([], 20)).toEqual([]);
  expect(nearest(stats, 14)).toBe(1);
  expect(nearest(stats, 16)).toBe(2);
  expect(nearest(stats, 999)).toBe(4);
  expect(nearest([], 1)).toBe(-1);
});

test("labels are pushed apart but stay in order", () => {
  const out = spread([50, 51, 52], 12, 0, 100);
  expect(out[1]! - out[0]!).toBeGreaterThanOrEqual(12);
  expect(out[2]! - out[1]!).toBeGreaterThanOrEqual(12);
  const low = spread([99, 100], 12, 0, 100);
  expect(Math.max(...low)).toBeLessThanOrEqual(100);
});

const civ = (id: number, extra: Partial<Civ> = {}): Civ => ({ id, name: `Civ ${id}`, stage: 1, foundedYear: 0, endedYear: null, population: 10, ...extra }) as Civ;
const town = (id: number, population: number): Settlement => ({ id, name: `Town ${id}`, population }) as Settlement;

test("key figures with no data and with little data", () => {
  expect(keyFigures([], [], [], 0)).toEqual({ people: null, ever: 0, longest: null, biggest: null, deadliest: null });
  const f = keyFigures([stat(0, { population: 400 })], [civ(1, { stage: 0 }), civ(2, { foundedYear: -50 })], [town(1, 5), town(2, 9)], 100);
  expect(f.people).toBe(400);
  expect(f.ever).toBe(1);
  expect(f.longest?.civ.id).toBe(2);
  expect(f.longest?.years).toBe(150);
  expect(f.biggest?.id).toBe(2);
  expect(f.deadliest).toBeNull();
});

test("the longest-lived civ counts dead ones, and ties go to the older id", () => {
  const f = keyFigures([stat(0, { wars: 3 })], [civ(5, { foundedYear: 0, endedYear: 300 }), civ(3, { foundedYear: 0, endedYear: 300 }), civ(9, { foundedYear: 0 })], [], 200);
  expect(f.longest?.civ.id).toBe(3);
  expect(f.deadliest?.total).toBe(3);
});

test("rivals keep the five biggest by peak and break at gaps", () => {
  const r = new Rivals(5);
  for (let i = 0; i < 8; i++) r.record(i * 10, [1, 2, 3, 4, 5, 6, 7].map((id) => ({ id, population: id * 10 + (id === 1 && i === 6 ? 500 : 0) })));
  expect(r.length).toBe(5);
  const out = r.series(1000);
  expect(out.ids).toHaveLength(5);
  expect(out.ids[0]).toBe(1);
  expect(out.values[0]).toHaveLength(5);
  r.record(70, [{ id: 2, population: 1 }]);
  expect(r.series(1000).years.at(-1)).toBe(70);
  expect(r.series(5).years).toEqual([70]);
  expect(new Rivals().series(10)).toEqual({ years: [], ids: [], values: [] });
});

test("text alternatives give first, highest and latest", () => {
  expect(describe([], [], String)).toBe("No data yet.");
  expect(describe([-100, 0, 100], [1, 9, 4], String)).toMatch(/^First 1 in 101 BCE\. Highest 9 in 1 BCE\. Latest 4 in 100 CE\.$/);
});

test("the age figure says how far the world's leader is ahead of the realm furthest behind", () => {
  const names = ["Tribal", "Ancient", "Medieval"];
  expect(ageGapText(2, 2, names)).toBe("Medieval");
  expect(ageGapText(2, 1, names)).toBe("Medieval, 1 age ahead of the furthest behind");
  expect(ageGapText(2, 0, names)).toBe("Medieval, 2 ages ahead of the furthest behind");
});
