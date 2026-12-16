import { expect, test } from "vitest";
import type { Speed } from "../src/contract";
import { Pacer } from "../src/pacer";

/** Runs the pacer on a fake clock, with one beat every 33 ms. */
function simulate(speed: Speed, seconds: number, msPerYear = 0): number {
  let now = 1_000;
  let years = 0;
  const pacer = new Pacer();
  pacer.setSpeed(speed, now);
  const end = now + seconds * 1_000;
  while (now < end) {
    now = Math.max(now, Math.min(now + 33, end));
    pacer.run(() => now, 25, () => {
      years += 1;
      now += msPerYear;
    });
  }
  return years;
}

test.each([
  [0, 0],
  [1, 10],
  [5, 50],
  [25, 250],
] as [Speed, number][])("%i years per second gives %i years in 10 seconds", (speed, expected) => {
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
  let years = 0;
  pacer.setSpeed(0, 0);
  pacer.run(() => 60_000, 25, () => (years += 1));
  pacer.setSpeed(25, 60_000);
  pacer.run(() => 60_010, 25, () => (years += 1));
  expect(years).toBe(0);
});
