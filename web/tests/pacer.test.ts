import { expect, test } from "vitest";
import type { Speed } from "../src/contract";
import { Pacer, RAMP_MS, yearsPerFrame } from "../src/pacer";

/** Runs the pacer on a fake clock, with one beat every 33 ms. */
function simulate(speed: Speed, seconds: number, msPerYear = 0): number {
  let now = 1_000;
  let years = 0;
  const pacer = new Pacer();
  pacer.setSpeed(speed, now);
  const end = now + seconds * 1_000;
  while (now < end) {
    now = Math.max(now, Math.min(now + 33, end));
    const due = pacer.due(now);
    if (due > 0) {
      years += due;
      now += msPerYear;
    }
  }
  return years;
}

test.each([
  [0, 0],
  [1, 10],
  [5, 50],
  [25, 250],
  [0.1, 1],
  [0.5, 5],
  [10, 100],
  [100, 1000],
] as [Speed, number][])("%d years per second gives %i years in 10 seconds", (speed, expected) => {
  const years = simulate(speed, 10);
  expect(years).toBeGreaterThanOrEqual(expected - 1);
  expect(years).toBeLessThanOrEqual(expected);
});

test("slow ticks lower the speed instead of building up a backlog", () => {
  const years = simulate(25, 10, 100);
  expect(years).toBeGreaterThan(50);
  expect(years).toBeLessThan(110);
});

test("time spent paused is not caught up later", () => {
  const pacer = new Pacer();
  pacer.setSpeed(0, 0);
  expect(pacer.due(60_000)).toBe(0);
  pacer.setSpeed(25, 60_000);
  expect(pacer.due(60_010)).toBe(0);
});

test("one year per frame up to 25 a second, a few at 100", () => {
  expect(yearsPerFrame(25)).toBe(1);
  expect(yearsPerFrame(0.1)).toBe(1);
  expect(yearsPerFrame(100)).toBe(4);
});

test("a change between running speeds ramps instead of snapping", () => {
  const pacer = new Pacer();
  pacer.setSpeed(1, 0);
  pacer.setSpeed(100, 1_000);
  expect(pacer.rate(1_000)).toBeCloseTo(1);
  const middle = pacer.rate(1_000 + RAMP_MS / 2);
  expect(middle).toBeGreaterThan(5);
  expect(middle).toBeLessThan(20);
  expect(pacer.rate(1_000 + RAMP_MS)).toBe(100);
  pacer.setSpeed(1, 5_000);
  expect(pacer.rate(5_000)).toBe(100);
  expect(pacer.rate(5_000 + RAMP_MS)).toBe(1);
});

test("pausing is at once, and so is starting from a pause", () => {
  const pacer = new Pacer();
  pacer.setSpeed(25, 0);
  pacer.setSpeed(0, 1_000);
  expect(pacer.rate(1_000)).toBe(0);
  pacer.setSpeed(5, 2_000);
  expect(pacer.rate(2_000)).toBe(5);
});
