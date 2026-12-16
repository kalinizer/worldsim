import { expect, test } from "vitest";
import {
  DAY_MS, LightPaint, NIGHT_ALPHA, bandCenter, bandPattern, bandShift, bandStep, brightness, cellLit, inkContrast, lightRuns,
  nextSetting, readSetting, regionStep, saveSetting, type RegionLook,
} from "../src/features/night-lights-logic";

const W = 200;
const H = 100;
/** Two regions side by side, 100 cells each, all land. */
function world() {
  const cellRegion = new Uint16Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) cellRegion[y * W + x] = x < 100 ? 0 : 1;
  const land = new Uint8Array(W * H).fill(1);
  const centers = [{ x: 50, y: 50 }, { x: 150, y: 50 }];
  return { cellRegion, land, centers, make: () => new LightPaint(W, H, cellRegion, land, centers) };
}
const look = (step: number, linked = false, ember = -1): RegionLook => ({ step, linked, ember });
const lit = (age: number, development: number) => regionStep(development, age, false);

test("regions get more lights with development, and none before the industrial age or in fallout", () => {
  const counts = [100, 140, 180, 220, 255].map((d) => {
    const w = world().make();
    w.sync([look(lit(4, d)), look(-1)]);
    return w.count();
  });
  for (let i = 1; i < counts.length; i++) expect(counts[i]!).toBeGreaterThan(counts[i - 1]!);
  expect(counts[0]!).toBeGreaterThan(9);
  expect(lit(3, 255)).toBe(-1);
  expect(lit(2, 255)).toBe(-1);
  expect(lit(5, 90)).toBe(-1);
  expect(lit(5, 91)).toBeGreaterThanOrEqual(0);
  expect(regionStep(255, 6, true)).toBe(-1);
  expect(brightness(0)).toBe(0);
  expect(brightness(255)).toBe(7);
});

test("lights are denser near the settlement", () => {
  let near = 0;
  let far = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < 100; x++) {
      if (!cellLit(x, y, W, 5, 50, 50)) continue;
      if (Math.hypot(x - 50, y - 50) < 20) near++;
      else if (Math.hypot(x - 50, y - 50) > 40) far++;
    }
  const area = (lo: number, hi: number) => Math.PI * (hi * hi - lo * lo);
  expect(near / area(0, 20)).toBeGreaterThan((far / (Math.PI * 70 * 70 - area(0, 40) - 0)) * 2);
});

test("the pattern is the same every time", () => {
  const a = world().make();
  const b = world().make();
  a.sync([look(5), look(3)]);
  a.sync([look(-1), look(3)]);
  a.sync([look(5), look(3)]);
  b.sync([look(5), look(3)]);
  expect(a.pixels).toEqual(b.pixels);
});

test("a partial repaint equals a full repaint, also with lines of lights", () => {
  const steps: RegionLook[][] = [
    [look(4, true), look(5, true)],
    [look(6, true), look(5, true)],
    [look(6, true), look(2, true)],
    [look(2, false), look(2, true)],
    [look(7, true), look(7, true, -1)],
    [look(-1), look(7, true, 150 * 1 + 50 * W)],
  ];
  const inc = world().make();
  for (const s of steps) {
    expect(inc.sync(s)).toBeGreaterThanOrEqual(0);
    const fresh = world().make();
    fresh.sync(s);
    expect(inc.pixels).toEqual(fresh.pixels);
  }
});

test("only regions whose step changed are repainted", () => {
  const p = world().make();
  expect(p.sync([look(4), look(4)])).toBe(2);
  expect(p.sync([look(4), look(4)])).toBe(0);
  expect(p.sync([look(4), look(5)])).toBe(1);
});

test("lines of lights join developed neighbours only in the information age", () => {
  const { cellRegion, land } = world();
  const close = () => new LightPaint(W, H, cellRegion, land, [{ x: 82, y: 50 }, { x: 118, y: 50 }]);
  const without = close();
  without.sync([look(5, false), look(5, false)]);
  const withLines = close();
  withLines.sync([look(5, true), look(5, true)]);
  expect(withLines.count()).toBeGreaterThan(without.count() + 8);
  const weak = close();
  weak.sync([look(5, true), look(3, true)]);
  const weakNo = close();
  weakNo.sync([look(5, false), look(3, false)]);
  expect(weak.count()).toBe(weakNo.count());
});

test("a town joins its nearest neighbours, never the whole land", () => {
  const land = new Uint8Array(W * H).fill(1);
  const centers = Array.from({ length: 40 }, (_, i) => ({ x: 10 + (i % 8) * 22, y: 10 + Math.floor(i / 8) * 20 }));
  const cellRegion = Uint16Array.from({ length: W * H }, (_, cell) => {
    const [x, y] = [cell % W, Math.floor(cell / W)];
    let best = 0;
    centers.forEach((c, i) => Math.hypot(c.x - x, c.y - y) < Math.hypot(centers[best]!.x - x, centers[best]!.y - y) && (best = i));
    return best;
  });
  const paint = new LightPaint(W, H, cellRegion, land, centers);
  paint.sync(centers.map(() => look(7, true)));
  expect(paint.count() / (W * H)).toBeLessThan(0.3);
});

test("dark lands keep one ember, fallout none", () => {
  const p = world().make();
  p.sync([look(-1, false, 20 * W + 20), look(-1)]);
  expect(p.count()).toBe(1);
});

test("settings cycle and survive a reload", () => {
  expect(nextSetting("auto")).toBe("always");
  expect(nextSetting("always")).toBe("off");
  expect(nextSetting("off")).toBe("auto");
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  expect(readSetting(storage)).toBe("auto");
  saveSetting("off", storage);
  expect(readSetting(storage)).toBe("off");
  store.set("night-lights", "nonsense");
  expect(readSetting(storage)).toBe("auto");
  const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
  expect(readSetting(blocked)).toBe("auto");
  expect(() => saveSetting("always", blocked)).not.toThrow();
});

test("the band is a pure function of time and runs from east to west", () => {
  const w = 960;
  expect(bandShift(0, w)).toBe(0);
  expect(bandShift(DAY_MS, w)).toBe(0);
  expect(bandShift(DAY_MS / 2, w)).toBe(480);
  expect(bandCenter(0, w)).toBe(480);
  expect(bandCenter(DAY_MS / 4, w)).toBe(240);
  expect(bandCenter(DAY_MS * 0.6, w)).toBeLessThan(bandCenter(DAY_MS * 0.5, w) + w);
  // Moves west, and wraps from the west edge back to the east edge.
  expect(bandCenter(1000, w)).toBeLessThan(bandCenter(0, w));
  expect(bandStep(bandCenter(5000, w), 5000, w)).toBe(4);
  expect(bandStep((bandCenter(5000, w) + 480) % w, 5000, w)).toBe(0);
  // Three to five flat steps, and the edges are whole cells.
  const levels = new Set(bandPattern(w));
  expect(levels.size).toBe(5);
  const runs = lightRuns(5000, w);
  expect(runs.reduce((n, [a, b]) => n + b - a, 0)).toBeGreaterThan(150);
  for (const [a, b] of runs) expect(a).toBeLessThan(b);
});

test("dark map labels stay readable under the night", () => {
  const ink = [0x2a, 0x26, 0x20];
  const night = [0x0e, 0x16, 0x26];
  for (const land of [[0xae, 0xb5, 0x7d], [0xc6, 0xba, 0x84], [0xdc, 0xc7, 0x93]])
    expect(inkContrast(ink, land, night, NIGHT_ALPHA)).toBeGreaterThanOrEqual(3);
});
