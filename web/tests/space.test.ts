import { expect, test } from "vitest";
import { SITE, type Site } from "../src/contract";
import { civColors, GRIDS, renderScene } from "../src/features/space-paint";
import {
  MARS,
  MOON,
  orbitAt,
  PLANET,
  passAt,
  RINGS,
  rowsOf,
  SCENE_H,
  SCENE_W,
  shipProgress,
  stageOf,
  starsOf,
  summaryOf,
  upIn,
} from "../src/features/space-logic";
import { CIV_COLORS, LATER, PAPER, rgb, TERRAIN } from "../src/map/palette";
import { paintSprite } from "../src/sprites/paint";

const site = (id: number, kind: number, over: Partial<Site> = {}): Site => ({
  id, kind, name: `N${id}`, civ: 1, region: 1, x: 0, y: 0, points: [], builtYear: 2000, endedYear: null, ...over,
});
const names = (id: number) => (id === 2 ? "Vaelor" : `Realm ${id}`);

test("the stages of a base follow its age", () => {
  expect([0, 9, 10, 39, 40, 99, 100, 500].map(stageOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
});

test("things in orbit stay inside the scene and keep moving", () => {
  for (let id = 1; id <= 40; id++) {
    let inside = 0;
    let moved = false;
    let before = orbitAt(id, 0);
    for (let t = 0; t < 400; t += 0.5) {
      const at = orbitAt(id, t);
      expect(at.x).toBeGreaterThan(-6);
      expect(at.x).toBeLessThan(SCENE_W + 6);
      expect(at.y).toBeGreaterThan(-6);
      expect(at.y).toBeLessThan(SCENE_H + 6);
      if (at.x >= 0 && at.y >= 0 && at.x < SCENE_W && at.y < SCENE_H) inside++;
      if (Math.hypot(at.x - before.x, at.y - before.y) > 0.1) moved = true;
      before = at;
    }
    expect(inside / 800).toBeGreaterThan(0.9);
    expect(moved).toBe(true);
    expect(orbitAt(id, 12.5)).toEqual(orbitAt(id, 12.5));
  }
  expect(RINGS.every((r, i) => i === 0 || r > RINGS[i - 1]!)).toBe(true);
});

test("stars are fixed and stay off the planet", () => {
  expect(starsOf(40)).toEqual(starsOf(40));
  expect(starsOf(40).length).toBe(40);
  expect(starsOf(40).every((s) => Math.hypot(s.x - PLANET.x, s.y - PLANET.y) > PLANET.r)).toBe(true);
});

test("satellites over the map are a pure function of time and id, and wrap around the world", () => {
  expect(passAt(5, 31.4, 960, 540)).toEqual(passAt(5, 31.4, 960, 540));
  expect(passAt(5, 0, 960, 540)).not.toEqual(passAt(6, 0, 960, 540));
  for (let t = 0; t < 600; t += 7) {
    for (const behind of [0, 3, 5]) {
      const at = passAt(9, t, 960, 540, behind);
      expect(at.x).toBeGreaterThanOrEqual(0);
      expect(at.x).toBeLessThan(960);
      expect(at.y).toBeGreaterThan(0);
      expect(at.y).toBeLessThan(540);
    }
  }
  const a = passAt(4, 100, 960, 540);
  const b = passAt(4, 200, 960, 540);
  expect(Math.abs(b.x - a.x) < 1000).toBe(true);
});

test("the list says what is up there, with 0, 1 and many", () => {
  expect(rowsOf([], 2100, names)).toEqual([]);
  expect(summaryOf([])).toMatch(/empty/);
  const one = rowsOf([site(1, SITE.satellite)], 2100, names);
  expect(one.map((row) => row.text)).toEqual(["1 satellite, 1 nation"]);
  const many = Array.from({ length: 12 }, (_, i) => site(i + 1, SITE.satellite, { civ: (i % 4) + 1 }));
  expect(rowsOf(many, 2100, names)[0]!.text).toBe("12 satellites, 4 nations");
  const moon = rowsOf([site(30, SITE.moonBase, { name: "Haven", civ: 2, builtYear: 2121 })], 2200, names);
  expect(moon.map((row) => row.text)).toEqual(["Moon base Haven, Vaelor, since 2,121 CE"]);
  expect(moon[0]!.civ).toBe(2);
  const ship = rowsOf([site(31, SITE.colonyShip, { name: "Far Hope", builtYear: 2300 })], 2343, names);
  expect(ship[0]!.note).toBe("On the way to another sun, 43 years out");
  expect(rowsOf([site(31, SITE.colonyShip, { builtYear: 2300 })], 2301, names)[0]!.note).toBe("On the way to another sun, 1 year out");
  expect(summaryOf(rowsOf([...many, site(30, SITE.moonBase, { name: "Haven", civ: 2, builtYear: 2121 })], 2200, names))).toContain("12 satellites, 4 nations");
});

test("the past shows only what existed then", () => {
  const sites = [
    site(1, SITE.satellite, { builtYear: 2000 }),
    site(2, SITE.satellite, { builtYear: 2050, endedYear: 2070 }),
    site(3, SITE.moonBase, { builtYear: 2100 }),
    site(4, SITE.launchPad, { builtYear: 1990 }),
  ];
  expect(upIn(sites, 1999)).toEqual([]);
  expect(upIn(sites, 2000).map((s) => s.id)).toEqual([1]);
  expect(upIn(sites, 2060).map((s) => s.id)).toEqual([1, 2]);
  expect(upIn(sites, 2070).map((s) => s.id)).toEqual([1]);
  expect(upIn(sites, 2150).map((s) => s.id)).toEqual([1, 3]);
  expect(rowsOf(sites, 1999, names)).toEqual([]);
});

test("the ship crosses the scene and then leaves it", () => {
  expect(shipProgress(0, 0)).toBe(0);
  expect(shipProgress(5, 12)).toBeCloseTo(0.5);
  expect(shipProgress(5, 30)).toBeNull();
  expect(shipProgress(4, null)).toBeCloseTo(0.5);
  expect(shipProgress(9, null)).toBeNull();
});

test("every sprite paints, and the scene uses only palette colors", () => {
  for (const grid of Object.values(GRIDS)) expect(() => paintSprite(grid, "#B8453A", "#813029")).not.toThrow();
  const allowed = new Set<string>();
  const add = (color: readonly number[]) => allowed.add(color.slice(0, 3).join());
  TERRAIN.flat().forEach(add);
  CIV_COLORS.flat().forEach((hex) => add(rgb(hex)));
  Object.values(LATER).forEach((hex) => add(rgb(hex)));
  [PAPER, "#8FAAB0", "#635C53", "#8E8476"].forEach((hex) => add(rgb(hex)));
  const sites = [
    ...Array.from({ length: 20 }, (_, i) => site(i + 1, SITE.satellite, { civ: i % 3 })),
    site(40, SITE.station), site(41, SITE.moonBase, { builtYear: 1800 }), site(42, SITE.marsColony, { builtYear: 1900 }),
    site(43, SITE.colonyShip, { builtYear: 1990 }),
  ];
  const pixels = renderScene({ sites, year: 2000, t: 17, seconds: () => 4, colors: (civ) => civColors(civ) });
  expect(pixels.length).toBe(SCENE_W * SCENE_H * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    expect(pixels[i + 3]).toBe(255);
    expect(allowed.has([pixels[i], pixels[i + 1], pixels[i + 2]].join())).toBe(true);
  }
});

test("a base grows with its age: later stages light more pixels", () => {
  const count = (kind: number, years: number) => {
    const empty = renderScene({ sites: [], year: 2000, t: 0, seconds: () => null, colors: civColors });
    const full = renderScene({ sites: [site(1, kind, { builtYear: 2000 - years })], year: 2000, t: 0, seconds: () => null, colors: civColors });
    let changed = 0;
    for (let i = 0; i < full.length; i += 4) if (full[i] !== empty[i] || full[i + 1] !== empty[i + 1] || full[i + 2] !== empty[i + 2]) changed++;
    return changed;
  };
  for (const kind of [SITE.moonBase, SITE.marsColony]) {
    const sizes = [0, 20, 60, 150].map((years) => count(kind, years));
    expect(sizes[0]).toBeGreaterThan(0);
    for (let i = 1; i < 4; i++) expect(sizes[i]).toBeGreaterThan(sizes[i - 1]!);
  }
  expect(MOON.r).toBeGreaterThan(0);
  expect(MARS.r).toBeGreaterThan(0);
});
