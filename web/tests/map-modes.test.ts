import { expect, test } from "vitest";
import type { Civ, Faith, Lands, Plate } from "../src/contract";
import { PULL, PUSH, SLIDE, meeting, paintPlates } from "../src/features/plates-paint";
import { blocOfRealm, devStep, familyOf, FERTILITY_COLORS, fertilitySteps, fillPaint, legendFor, populationStep, shares, wealthStep, type Sources } from "../src/features/map-modes-data";
import { makePaint, RegionPainter, type RegionPaint } from "../src/features/map-modes-paint";

/** A strip 12 wide and 6 high: three land regions of 4 columns each. */
const W = 12;
const region = Uint16Array.from({ length: 72 }, (_, i) => Math.floor((i % W) / 4) + 1);
const land = new Uint8Array(72).fill(1);
const painter = () => new RegionPainter(W, land, region, 3);

function paint(group: number[], color: number[], owner = [0, 0, 0, 0]): RegionPaint {
  const p = makePaint(3);
  p.borders = true;
  group.forEach((g, i) => ((p.group[i] = g), (p.color[i] = color[i]!), (p.alpha[i] = g ? 115 : 0), (p.owner[i] = owner[i]!)));
  return p;
}

test("only changed regions repaint, and the picture equals painting from scratch", () => {
  const a = painter();
  expect(a.update(paint([0, 1, 1, 2], [0, 0xff0000, 0xff0000, 0x0000ff]))).toBe(3);
  expect(a.update(paint([0, 1, 1, 2], [0, 0xff0000, 0xff0000, 0x0000ff]))).toBe(0);
  const next = paint([0, 1, 2, 2], [0, 0xff0000, 0x0000ff, 0x0000ff], [0, 1, 1, 2]);
  const repainted = a.update(next);
  expect(repainted).toBeGreaterThan(0);
  const fresh = painter();
  fresh.update(next);
  expect(a.pixels).toEqual(fresh.pixels);
});

test("a border between faiths is solid and premultiplied", () => {
  const a = painter();
  a.update(paint([0, 1, 2, 2], [0, 0xff0000, 0x0000ff, 0x0000ff]));
  const edge = 3; // last column of region 1, row 0
  expect(a.pixels[edge * 4 + 3]).toBe(255);
  const inside = 1;
  expect(a.pixels[inside * 4 + 3]).toBe(115);
  expect(a.pixels[inside * 4]).toBe(Math.round((255 * 115) / 255));
});

test("highlight raises alpha and undoes cleanly", () => {
  const a = painter();
  const p = paint([0, 1, 2, 2], [0, 0xff0000, 0x0000ff, 0x0000ff]);
  a.update(p);
  const before = a.pixels.slice();
  expect(a.highlight(1)).toBe(1);
  expect(a.pixels[1 * 4 + 3]).toBeGreaterThan(115);
  a.highlight(0);
  expect(a.pixels).toEqual(before);
});

test("steps are right at the limits", () => {
  expect([0, 42, 43, 85, 86, 127, 128, 170, 171, 213, 214, 255].map(devStep)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  expect(devStep(0)).toBe(0);
  expect(devStep(255)).toBe(5);
  expect([100, 50, 50.1, 25, 25.1, 12.5, 12.6, 6.25, 6.3, 0, -1].map((w) => wealthStep(w, 100))).toEqual([4, 3, 4, 2, 3, 1, 2, 0, 1, 0, 0]);
  expect(wealthStep(5, 0)).toBe(0);
});

test("shares add up to 100", () => {
  expect(shares([1, 1, 1]).reduce((a, b) => a + b)).toBe(100);
  expect(shares([5, 3, 2, 7, 11, 13]).reduce((a, b) => a + b)).toBe(100);
  expect(shares([0, 0])).toEqual([0, 0]);
});

const faith = (id: number, color: number, parent = 0, holy = 0) => [id, { id, name: `Faith ${id}`, color, parent, holyRegion: holy, foundedYear: 0, endedYear: null } as Faith] as const;
function sources(faithOf: number[], pop: number[]): Sources {
  const lands = {
    owner: Uint16Array.from([0, 1, 1, 1]), population: Uint32Array.from(pop), faith: Uint16Array.from(faithOf),
    folk: new Uint16Array(4), state: new Uint8Array(4), development: Uint8Array.from([0, 0, 128, 255]),
  } as Lands;
  return { lands, civs: new Map([[1, { id: 1, wealth: 10 } as Civ]]), faiths: new Map([faith(1, 1), faith(2, 2, 1, 3)]), folks: new Map(), year: 5 };
}

test("legend lists the biggest faiths with shares that add up, and sects hatch", () => {
  const s = sources([0, 1, 2, 2], [0, 30, 10, 10]);
  const legend = legendFor("religion", s);
  expect(legend.rows.map((r) => r.label)).toEqual(["Faith 1", "Faith 2"]);
  expect(legend.rows.reduce((a, r) => a + (r.share ?? 0), 0)).toBe(100);
  const p = makePaint(3);
  fillPaint("religion", s, p);
  expect(p.hatch[2]).toBe(p.color[1]);
  expect(p.color[2]).not.toBe(p.color[1]);
  expect(p.mark[3]).toBe(1);
});

test("more than eight faiths fold into n more", () => {
  const faiths = new Map(Array.from({ length: 10 }, (_, i) => faith(i + 1, (i % 12) + 1)));
  const n = 11;
  const lands = { owner: new Uint16Array(n), population: Uint32Array.from({ length: n }, (_, i) => i * 10), faith: Uint16Array.from({ length: n }, (_, i) => i), folk: new Uint16Array(n), state: new Uint8Array(n), development: new Uint8Array(n) } as Lands;
  const legend = legendFor("religion", { lands, civs: new Map(), faiths, folks: new Map(), year: 0 });
  expect(legend.rows).toHaveLength(8);
  expect(legend.more?.count).toBe(2);
  expect(legend.rows.reduce((a, r) => a + (r.share ?? 0), legend.more!.share)).toBe(100);
});

test("empty data shows a friendly note", () => {
  const legend = legendFor("religion", sources([0, 0, 0, 0], [0, 30, 10, 10]));
  expect(legend.rows).toEqual([]);
  expect(legend.note).toMatch(/No faith/);
  expect(legendFor("development", sources([0, 0, 0, 0], [0, 0, 0, 0])).rows).toHaveLength(6);
});

test("plates push, pull or slide, around the back of the world too", () => {
  const plate = (id: number, x: number, dx: number, dy = 0): Plate => ({ id, x, y: 10, dx, dy });
  expect(meeting(plate(1, 10, 1), plate(2, 30, 0), 100)).toBe(PUSH);
  expect(meeting(plate(1, 10, -1), plate(2, 30, 0), 100)).toBe(PULL);
  expect(meeting(plate(1, 10, 0, 1), plate(2, 30, 0, -1), 100)).toBe(SLIDE);
  // 95 is only 15 cells west of 10.
  expect(meeting(plate(1, 10, -1), plate(2, 95, 0), 100)).toBe(PUSH);
  expect(meeting(plate(2, 95, 0), plate(1, 10, -1), 100)).toBe(PUSH);
  const cells = Uint8Array.from({ length: 100 * 20 }, (_, i) => (i % 100 < 50 ? 1 : 2));
  const pixels = paintPlates(100, 20, cells, [plate(1, 25, 1), plate(2, 75, 0.5)]);
  const at = (x: number, y: number) => [...pixels.slice((y * 100 + x) * 4, (y * 100 + x) * 4 + 4)];
  expect(at(49, 3)).toEqual([0xd2, 0x57, 0x3f, 255]);
  expect(at(10, 3)[3]).toBe(77);
});

test("government, age and population modes (0552, 0376, 0181)", () => {
  const s = sources([0, 0, 0, 0], [0, 1000, 400, 5]);
  s.civs = new Map([[1, { id: 1, wealth: 10, stage: 2, government: 4, age: 5 } as Civ]]);
  const p = makePaint(3);
  fillPaint("government", s, p);
  expect([...p.group].slice(1)).toEqual([5, 5, 5]);
  expect(legendFor("government", s).rows).toEqual([expect.objectContaining({ label: "Democracy", share: 100 })]);
  fillPaint("age", s, p);
  expect(p.group[1]).toBe(6);
  fillPaint("population", s, p);
  expect([...p.group].slice(1)).toEqual([6, 5, 0]);
  expect(populationStep(0, 10)).toBe(0);
  expect(legendFor("age", s).rows).toHaveLength(8);
});

test("fertility splits the land into five steps by rank and leaves the sea empty", () => {
  const regions = [0, 0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((fertility, i) => ({ id: i + 1, fertility }));
  const steps = fertilitySteps(regions, regions.length);
  expect(steps[0]).toBe(0);
  expect(steps[1]).toBe(0);
  expect([...steps.slice(2)]).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  // Ties share a step.
  const flat = fertilitySteps([1, 2, 3].map((id) => ({ id, fertility: 4 })), 3);
  expect([...flat.slice(1)]).toEqual([1, 1, 1]);
});

test("the fertility mode paints only land that has a step", () => {
  const paint = makePaint(3);
  const lands = { owner: new Uint16Array(4), population: new Uint32Array(4), faith: new Uint16Array(4), folk: new Uint16Array(4), state: new Uint8Array(4), development: new Uint8Array(4) };
  fillPaint("fertility", { lands, civs: new Map(), faiths: new Map(), folks: new Map(), year: 0, fertility: Uint8Array.from([0, 0, 1, 5]) }, paint);
  expect([...paint.group]).toEqual([0, 0, 1, 5]);
  expect(paint.color[3]).toBe(FERTILITY_COLORS[4]);
  expect(legendFor("fertility", { lands, civs: new Map(), faiths: new Map(), folks: new Map(), year: 0 }).rows).toHaveLength(5);
});

test("peoples group into language families by their oldest ancestor, even with a loop", () => {
  const folk = (id: number, parent: number, color: number) => [id, { id, name: `F${id}`, language: `L${id}`, culture: 0, parent, color, foundedYear: 0, endedYear: null }] as const;
  const folks = new Map([folk(1, 0, 1), folk(2, 1, 2), folk(3, 2, 3), folk(4, 0, 4), folk(5, 6, 5), folk(6, 5, 6)]);
  expect([1, 2, 3, 4].map((id) => familyOf(folks, id))).toEqual([1, 1, 1, 4]);
  expect([5, 6]).toContain(familyOf(folks, 5));
  const lands = { owner: new Uint16Array(4), population: Uint32Array.from([0, 10, 30, 20]), faith: new Uint16Array(4), folk: Uint16Array.from([0, 3, 2, 4]), state: new Uint8Array(4), development: new Uint8Array(4) };
  const s = { lands, civs: new Map(), faiths: new Map(), folks, year: 0 };
  const paint = makePaint(3);
  fillPaint("languages", s, paint);
  expect([...paint.group]).toEqual([0, 1, 1, 4]);
  expect(legendFor("languages", s).rows.map((r) => [r.label, r.share])).toEqual([["L1 tongues", 67], ["L4 tongues", 33]]);
});

test("the alliances mode colors realms by their bloc, unions first, and puppets stand with their lord", () => {
  const bloc = (id: number, kind: number, members: number[], foundedYear = 0, endedYear: number | null = null) => [id, { id, name: `B${id}`, kind, members, foundedYear, endedYear }] as const;
  const realm = (id: number, overlord = 0) => [id, { id, color: id, overlord } as Civ] as const;
  const civs = new Map([realm(1), realm(2), realm(3, 2), realm(4), realm(5)]);
  const blocs = new Map([bloc(10, 1, [1, 2]), bloc(11, 2, [2]), bloc(12, 3, [4]), bloc(13, 1, [5], 0, 5)]);
  const sides = blocOfRealm({ civs, blocs, year: 10 });
  expect([...sides].sort((a, b) => a[0] - b[0])).toEqual([[1, 10], [2, 11], [3, 11]]);
  const lands = { owner: Uint16Array.from([0, 1, 3, 4]), population: new Uint32Array(4), faith: new Uint16Array(4), folk: new Uint16Array(4), state: new Uint8Array(4), development: new Uint8Array(4) };
  const paint = makePaint(3);
  fillPaint("alliances", { lands, civs, faiths: new Map(), folks: new Map(), year: 10, blocs }, paint);
  expect([...paint.group]).toEqual([0, 10, 11, 0]);
  expect(paint.hatch[2]).not.toBe(0);
  expect(legendFor("alliances", { lands, civs, faiths: new Map(), folks: new Map(), year: 10, blocs }).rows.map((r) => r.label)).toEqual(["B10", "B11"]);
});
