import { expect, test } from "vitest";
import type { Civ } from "../src/contract";
import { CIV_COLORS, rgb } from "../src/map/palette";
import { GLOW_MS, PoliticalLayer, fadeFor } from "../src/map/political";

const civ = (id: number, color: number) => [id, { id, color } as Civ] as const;
const civs = new Map([civ(1, 1), civ(2, 8)]);

/** A strip of land, 6 wide and 3 high: region 1, region 2, then one column of sea. */
function strip() {
  const row = <T>(...cells: T[]) => [...cells, ...cells, ...cells];
  const biome = Uint8Array.from(row(2, 2, 2, 2, 2, 0));
  const region = Uint16Array.from(row(1, 1, 1, 2, 2, 0));
  return new PoliticalLayer(6, biome, region, 2);
}
const alpha = (layer: PoliticalLayer, x: number) => layer.pixels[(6 + x) * 4 + 3];

test("owned land is tinted, and only borders with other land are solid", () => {
  const layer = strip();
  expect(layer.update(Uint16Array.from([0, 1, 2]), civs)).toEqual(new Set([1, 2]));
  expect([0, 1, 2, 3, 4, 5].map((x) => alpha(layer, x))).toEqual([71, 71, 255, 255, 71, 0]);
  expect([...layer.pixels.slice((6 + 2) * 4, (6 + 2) * 4 + 3)]).toEqual([...rgb(CIV_COLORS[1][0])]);
});

test("losing land clears it and gives the neighbor a new border", () => {
  const layer = strip();
  layer.update(Uint16Array.from([0, 1, 1]), civs);
  expect(alpha(layer, 2)).toBe(71);
  expect(layer.update(Uint16Array.from([0, 1, 0]), civs)).toEqual(new Set([1]));
  expect([2, 3, 4].map((x) => alpha(layer, x))).toEqual([255, 0, 0]);
  expect(layer.regionsOf(1)).toEqual([1]);
});

test("a selected civ stands out and gets a coastline", () => {
  const layer = strip();
  layer.update(Uint16Array.from([0, 1, 2]), civs);
  expect(layer.select(2)).toBe(true);
  expect([3, 4].map((x) => alpha(layer, x))).toEqual([255, 255]);
  expect(layer.select(0)).toBe(true);
  expect(alpha(layer, 4)).toBe(71);
});

test("land that changes hands fades from the old color to the new one", () => {
  const layer = strip();
  layer.update(Uint16Array.from([0, 1, 1]), civs);
  layer.update(Uint16Array.from([0, 1, 2]), civs, 1000);
  expect(layer.fading).toBe(true);
  // Before the first frame the old owner's tint still shows.
  expect(alpha(layer, 4)).toBe(71);
  const old = rgb(CIV_COLORS[1][0]);
  expect(layer.pixels[(6 + 4) * 4]).toBe(Math.round(old[0] * 0.28));
  layer.fade(5000);
  layer.fade(5500);
  const half = alpha(layer, 4);
  expect(half).toBeGreaterThan(30);
  expect(half).toBeLessThan(110);
  expect(layer.fade(6000)).toBe(true);
  expect(alpha(layer, 4)).toBe(71);
  expect([...layer.pixels.slice((6 + 4) * 4, (6 + 4) * 4 + 3)]).toEqual(rgb(CIV_COLORS[8][0]).map((c) => Math.round(c * 0.28)));
  // The new border still glows for a moment after the colors settle.
  expect(layer.fading).toBe(true);
  expect(layer.fade(5000 + GLOW_MS)).toBe(true);
  expect(layer.fading).toBe(false);
  expect(layer.fade(9000)).toBe(false);
});

test("a new border starts near paper white and settles to the realm's color", () => {
  const layer = strip();
  layer.update(Uint16Array.from([0, 1, 1]), civs);
  layer.update(Uint16Array.from([0, 1, 2]), civs, 1000);
  layer.fade(0);
  layer.fade(1000);
  const red = () => layer.pixels[(6 + 3) * 4]!;
  const glowing = red();
  layer.fade(GLOW_MS);
  expect(red()).toBe(rgb(CIV_COLORS[8][0])[0]);
  expect(glowing).toBeGreaterThan(red());
});

test("without a fade time, land changes at once", () => {
  const layer = strip();
  layer.update(Uint16Array.from([0, 1, 1]), civs);
  layer.update(Uint16Array.from([0, 1, 0]), civs);
  expect(layer.fading).toBe(false);
  expect(alpha(layer, 4)).toBe(0);
});

test("fade times follow the speed, and fast or still screens do not fade", () => {
  expect(fadeFor(0.1)).toBe(1500);
  expect(fadeFor(1)).toBe(350);
  expect(fadeFor(5)).toBe(70);
  expect(fadeFor(10)).toBe(0);
  expect(fadeFor(100)).toBe(0);
  expect(fadeFor(0)).toBe(0);
  expect(fadeFor(1, true)).toBe(0);
});

test("the spotlight dims all land but the selected realm's, and only while one is selected", () => {
  const layer = strip();
  layer.update(Uint16Array.from([0, 1, 2]), civs);
  expect(layer.spotlight(true)).toBe(true);
  expect(alpha(layer, 0)).toBe(71);
  layer.select(2);
  expect([0, 1, 2, 3, 4, 5].map((x) => alpha(layer, x))).toEqual([153, 153, 153, 255, 255, 0]);
  expect(layer.spotlight(false)).toBe(true);
  expect(alpha(layer, 0)).toBe(71);
  expect(layer.spotlight(false)).toBe(false);
});
