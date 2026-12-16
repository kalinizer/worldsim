import { expect, test } from "vitest";
import type { Civ } from "../src/contract";
import { CIV_COLORS, rgb } from "../src/map/palette";
import { PoliticalLayer } from "../src/map/political";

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
