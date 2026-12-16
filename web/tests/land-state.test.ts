import { expect, test } from "vitest";
import { LAND } from "../src/contract";

import { describe, LandPaint, hash } from "../src/features/land-state-paint";

const W = 80;
const H = 40;
const REGIONS = 8;

/** Eight regions in a row of blocks, each on its own biome, with a strip of sea at the bottom. */
function world() {
  const biome = new Uint8Array(W * H);
  const cellRegion = new Uint16Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      cellRegion[i] = Math.floor(x / 10);
      biome[i] = y >= H - 4 ? 1 : 2 + (Math.floor(x / 10) % 8);
    }
  return { biome, cellRegion };
}
const make = () => {
  const { biome, cellRegion } = world();
  return new LandPaint(W, H, biome, cellRegion, REGIONS);
};
const snapshot = (p: LandPaint) => [p.ground, p.fireA, p.fireB, ...(p.smog ?? [])].map((b) => b.slice());
const ALL = [LAND.drought, LAND.plague, LAND.frozen, LAND.flooded, LAND.smog, LAND.fallout, LAND.revolt, LAND.ash];
const touched = (p: LandPaint, region: number): number => {
  let n = 0;
  for (let i = 0; i < W * H; i++) {
    if (p.cellRegion[i] !== region) continue;
    for (const b of [p.ground, p.fireA, p.fireB, ...(p.smog ?? [])]) if (b[i * 4 + 3]) n++;
  }
  return n;
};

test("only changed regions are repainted, and the result equals a fresh painting", () => {
  const p = make();
  const state = new Uint8Array([1, 2, 0, 12, 16, 224, 64, 255]);
  expect(p.sync(state)).toEqual([0, 1, 3, 4, 5, 6, 7]);
  const next = state.slice();
  next[3] = 4;
  next[6] = 0;
  expect(p.sync(next)).toEqual([3, 6]);
  expect(p.sync(next)).toEqual([]);
  const fresh = make();
  fresh.sync(next);
  expect(snapshot(p)).toEqual(snapshot(fresh));
});

test("every bit paints something in its region and leaves the others untouched", () => {
  for (const bit of ALL) {
    const p = make();
    const state = new Uint8Array(REGIONS);
    state[2] = bit;
    p.sync(state);
    expect(touched(p, 2), `bit ${bit}`).toBeGreaterThan(0);
    for (let r = 0; r < REGIONS; r++) if (r !== 2) expect(touched(p, r)).toBe(0);
  }
});

test("water cells stay clear", () => {
  const p = make();
  p.sync(new Uint8Array(REGIONS).fill(255));
  for (let i = 0; i < W * H; i++) if (p.biome[i]! < 2) expect(p.ground[i * 4 + 3]).toBe(0);
});

test("colors are premultiplied", () => {
  const p = make();
  p.sync(new Uint8Array(REGIONS).fill(255));
  for (const buffer of [p.ground, p.fireA, p.fireB, ...p.smog!])
    for (let i = 0; i < buffer.length; i += 4) {
      const a = buffer[i + 3]!;
      expect(Math.max(buffer[i]!, buffer[i + 1]!, buffer[i + 2]!)).toBeLessThanOrEqual(a);
    }
});

test("the pattern is the same every time, and repainting a region gives the same pixels", () => {
  const a = make();
  const b = make();
  const state = new Uint8Array([255, 4, 8, 32, 64, 16, 128, 1]);
  a.sync(state);
  b.sync(state);
  expect(snapshot(a)).toEqual(snapshot(b));
  const before = snapshot(a);
  a.paintRegion(0, 255);
  expect(snapshot(a)).toEqual(before);
  expect(hash(12345, 4)).toBe(hash(12345, 4));
});

test("frost is thinner on the edge of its region", () => {
  const p = make();
  const state = new Uint8Array(REGIONS);
  state[2] = LAND.frozen;
  p.sync(state);
  let edge = 0, edgeAll = 0, inner = 0, innerAll = 0;
  for (let y = 0; y < H - 4; y++)
    for (let x = 20; x < 30; x++) {
      const border = x === 20 || x === 29 || y === 0 ;
      const on = p.ground[(y * W + x) * 4 + 3]! > 0 ? 1 : 0;
      if (border) { edge += on; edgeAll++; } else if (x > 22 && x < 27 && y > 2 && y < 30) { inner += on; innerAll++; }
    }
  expect(edge / edgeAll).toBeLessThan(inner / innerAll);
});

test("words only name the bits", () => {
  expect(describe(LAND.drought)).toBe("Drought");
  expect(describe(LAND.fallout | LAND.plague)).toBe("Plague, fallout");
  expect(describe(0)).toBe("");
});
