import { expect, test } from "vitest";
import { CALM_YEARS, DEFAULT_DIRECTOR, Director, loadDirector, SKIP, SLOW_GAP, stepUp, WATCH, type Seen } from "../src/features/director-logic";

const seen = (id: number, importance: number, over: Partial<Seen> = {}): Seen => ({ id, importance, moment: false, pinned: false, near: false, climax: false, ...over });

test("a big event on screen slows to watch speed for its year, then the old speed returns", () => {
  const director = new Director();
  director.choose(25, 0);
  expect(director.year(1, [seen(1, 85, { near: true })], false)).toEqual({ speed: WATCH, reason: "A big event", cutTo: 1 });
  expect(director.year(2, [], false).speed).toBe(WATCH);
  expect(director.year(3, [], false).speed).toBe(25);
});

test("slow-downs outside the pins are rationed, pins always count", () => {
  const director = new Director();
  director.choose(25, 0);
  director.year(1, [seen(1, 95)], false);
  expect(director.year(5, [seen(2, 95)], false).speed).toBe(25);
  expect(director.year(5 + SLOW_GAP, [seen(3, 95)], false).speed).toBe(WATCH);
  expect(director.year(6 + SLOW_GAP, [seen(4, 55, { pinned: true })], false).speed).toBe(WATCH);
});

test("watch moments slow playback only when switched on", () => {
  const off = new Director();
  off.choose(5, 0);
  expect(off.year(1, [seen(1, 70, { moment: true })], false).speed).toBe(5);
  const on = new Director({ ...DEFAULT_DIRECTOR, moments: true });
  on.choose(5, 0);
  expect(on.year(1, [seen(1, 70, { moment: true })], false)).toMatchObject({ speed: WATCH, reason: "A watch moment" });
});

test("a new age runs at watch speed", () => {
  const director = new Director();
  director.choose(10, 0);
  expect(director.year(1, [], true)).toMatchObject({ speed: WATCH, reason: "A new age begins" });
});

test("fifty quiet years speed up one step until something happens", () => {
  const director = new Director();
  director.choose(5, 0);
  expect(director.year(CALM_YEARS - 1, [seen(1, 20)], false).speed).toBe(5);
  expect(director.year(CALM_YEARS, [], false)).toMatchObject({ speed: 10, reason: "Quiet years, faster" });
  expect(director.year(CALM_YEARS + 1, [seen(2, 65)], false).speed).toBe(5);
});

test("a skip runs at top speed until an event that matters, then watches it", () => {
  const director = new Director();
  director.choose(1, 0);
  director.skip();
  expect(director.year(1, [seen(1, 40)], false).speed).toBe(SKIP);
  expect(director.year(2, [seen(2, 80), seen(3, 90)], false)).toEqual({ speed: WATCH, reason: "Found something", cutTo: 3 });
  expect(director.skipping).toBe(false);
});

test("pausing beats every rule, and the watcher's choice ends an override", () => {
  const director = new Director();
  director.choose(0, 0);
  expect(director.year(1, [seen(1, 99, { near: true })], true).speed).toBe(0);
  director.choose(25, 1);
  expect(director.year(2, [], false).speed).toBe(25);
});

test("at watch speed the camera cuts without changing speed", () => {
  const director = new Director();
  director.choose(1, 0);
  expect(director.year(1, [seen(7, 92)], false)).toMatchObject({ speed: WATCH, cutTo: 7 });
  const slow = new Director();
  slow.choose(WATCH, 0);
  expect(slow.year(1, [seen(8, 92)], false)).toEqual({ speed: WATCH, reason: "", cutTo: 8 });
});

test("the ladder and saved settings", () => {
  expect(stepUp(25)).toBe(100);
  expect(stepUp(100)).toBe(100);
  expect(stepUp(0.1)).toBe(0.5);
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null };
  expect(loadDirector(storage)).toEqual(DEFAULT_DIRECTOR);
  store.set("worldsim.director", JSON.stringify({ calm: false, threshold: 10 }));
  expect(loadDirector(storage)).toEqual({ ...DEFAULT_DIRECTOR, calm: false, threshold: 50 });
});
