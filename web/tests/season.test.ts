import { expect, it } from "vitest";
import { SeasonPaint } from "../src/features/weather-paint";
import { addLife, stroll } from "../src/map/deep/life";
import type { Things } from "../src/map/deep/towns";
import { seasonAt, seasonName, type Season } from "../src/map/season";

const at = (part: number): Season => ({ angle: part * 2 * Math.PI, climate: 0, on: true });
const [SPRING, SUMMER, AUTUMN, WINTER] = [0, 0.25, 0.5, 0.75] as const;

it("has winter in the north while the south has summer", () => {
  expect(seasonAt(at(WINTER), 0.7, 0)[0]).toBeGreaterThan(0.9);
  expect(seasonAt(at(WINTER), -0.7, 0)[0]).toBe(0);
  expect(seasonAt(at(SUMMER), -0.7, 0)[0]).toBeGreaterThan(0.9);
  expect(seasonAt(at(AUTUMN), 0.6, 0)[1]).toBe(1);
  expect(seasonAt(at(AUTUMN), -0.6, 0)[2]).toBe(1);
  expect(seasonAt(at(SPRING), 0.6, 0)[2]).toBe(1);
});

it("has no seasons at the equator or when they are off, and more snow on mountains and in cold times", () => {
  for (const part of [SPRING, SUMMER, AUTUMN, WINTER]) {
    expect(seasonAt(at(part), 0.02, 0)).toEqual([0, 0, 0]);
    expect(seasonAt({ ...at(part), on: false }, 0.8, 12)).toEqual([0, 0, 0]);
  }
  expect(seasonAt(at(WINTER), 0.45, 12)[0]).toBeGreaterThan(seasonAt(at(WINTER), 0.45, 0)[0]);
  expect(seasonAt({ ...at(WINTER), climate: -0.2 }, 0.45, 0)[0]).toBeGreaterThan(seasonAt(at(WINTER), 0.45, 0)[0]);
});

it("names the four seasons", () => {
  expect([SPRING, SUMMER, AUTUMN, WINTER].map((part) => seasonName(part * 2 * Math.PI))).toEqual(["Spring", "Summer", "Autumn", "Winter"]);
  expect(seasonName(0.95 * 2 * Math.PI)).toBe("Spring");
});

it("paints snow on the flat map only where it is cold, and never on water or deserts", () => {
  const [w, h] = [12, 40];
  const biome = Uint8Array.from({ length: w * h }, (_, cell) => [2, 4, 0, 6][cell % 4]!);
  const paint = new SeasonPaint(w, h, biome, new Uint8Array(w * h).fill(110));
  const painted = (row: number) => Array.from({ length: w }, (_, x) => paint.pixels[(row * w + x) * 4 + 3]!);
  paint.paint(at(WINTER));
  expect(painted(3).map((alpha) => alpha > 0)).toEqual(Array.from({ length: w }, (_, x) => x % 4 < 2));
  expect(painted(20).every((alpha) => alpha === 0)).toBe(true);
  paint.paint({ ...at(WINTER), on: false });
  expect(paint.pixels.every((value) => value === 0)).toBe(true);
});

it("walks there and back", () => {
  for (let time = 0; time < 60; time += 0.7) {
    const [part] = stroll(time, 3, 0.4, 0.3);
    expect(part).toBeGreaterThanOrEqual(0);
    expect(part).toBeLessThanOrEqual(1);
  }
  expect(stroll(0, 4, 1, 0)).toEqual([0, true]);
  expect(stroll(6, 4, 1, 0)).toEqual([0.5, false]);
});

it("keeps animals on dry land, the same ones at the same moment, and none when far away", () => {
  const [width, height] = [200, 120];
  const biome = Uint8Array.from({ length: width * height }, (_, cell) => (cell % width < 100 ? 2 : 0));
  const dry = (x: number) => x < 100;
  const live = (scale: number, time: number): Things => {
    const things: Things = new Map();
    addLife(things, [], { cells: { width, height, biome }, dry, bounds: { left: 0, top: 0, right: width, bottom: height }, scale, time });
    return things;
  };
  const near = live(16, 12);
  expect(near).toEqual(live(16, 12));
  const herds = [...near].filter(([model]) => ["deer", "horse", "ox"].includes(model));
  expect(herds.length).toBeGreaterThan(0);
  for (const [, values] of herds) for (let i = 0; i < values.length; i += 8) expect(values[i]).toBeLessThan(100);
  expect(live(4, 12).size).toBe(0);
});
