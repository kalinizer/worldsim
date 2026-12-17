import { expect, test } from "vitest";
import { fromBall, latOf, lonOf, toBall, turnBetween, type Ball } from "../src/map/globe-math";

const map = { width: 960, height: 540 };
const ball: Ball = { x: 800, y: 440, radius: 360, lon: lonOf(300, map), lat: 0.5 };

test("the spot in front is in the middle of the ball", () => {
  const spot = { x: 300, y: (0.5 - 0.5 / Math.PI) * 540 };
  const at = toBall(ball, map, spot);
  expect(at.x).toBeCloseTo(800);
  expect(at.y).toBeCloseTo(440);
  expect(at.front).toBeCloseTo(1);
  expect(toBall(ball, map, { x: 780, y: 540 - spot.y }).front).toBeCloseTo(-1);
});

test("a spot that faces the viewer is found again under its place on screen", () => {
  let seen = 0;
  for (let x = 5; x < 960; x += 47) {
    for (let y = 8; y < 540; y += 31) {
      const at = toBall(ball, map, { x, y });
      if (at.front < 0.05) continue;
      seen++;
      const back = fromBall(ball, map, at)!;
      expect(back.x).toBeCloseTo(x, 4);
      expect(back.y).toBeCloseTo(y, 4);
    }
  }
  expect(seen).toBeGreaterThan(120);
});

test("beside the ball there is nothing, and on it always a real cell", () => {
  expect(fromBall(ball, map, { x: 400, y: 440 })).toBeNull();
  for (let i = 0; i < 400; i++) {
    const turn = i * 2.4;
    const at = fromBall({ ...ball, lon: i * 0.7, lat: (i % 27) / 10 - 1.3 }, map, { x: 800 + Math.cos(turn) * i * 0.89, y: 440 + Math.sin(turn) * i * 0.89 })!;
    expect(at.x).toBeGreaterThanOrEqual(0);
    expect(at.x).toBeLessThan(960);
    expect(at.y).toBeGreaterThanOrEqual(0);
    expect(at.y).toBeLessThan(540);
  }
});

test("north is up and east is right", () => {
  const middle = { x: 300, y: 270 };
  const level = { ...ball, lat: latOf(270, map) };
  expect(toBall(level, map, { ...middle, x: 320 }).x).toBeGreaterThan(800);
  expect(toBall(level, map, { ...middle, y: 200 }).y).toBeLessThan(440);
});

test("turning takes the short way", () => {
  expect(turnBetween(0.1, 2 * Math.PI - 0.1)).toBeCloseTo(-0.2);
  expect(turnBetween(6, 0.2)).toBeCloseTo(0.2 + 2 * Math.PI - 6);
});
