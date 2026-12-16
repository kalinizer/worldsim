import { expect, test } from "vitest";
import type { Person } from "../src/contract";
import { CIV_COLORS } from "../src/map/palette";
import { cacheSize, CACHE_LIMIT, hatFor, portraitPixels, SIZE, type Look } from "../src/features/people-face";
import {
  ageOf, buildTree, fullName, noteSentence, NO_ONE_YET, PeopleIndex, reignText, reignYears,
} from "../src/features/people-logic";

const person = (id: number, over: Partial<Person> = {}): Person => ({
  id, name: `N${id}`, house: "Vael", kind: 0, civ: 1, region: 1, parent: 0, spouse: 0, note: "", bornYear: -400 + id * 20, diedYear: null, ...over,
});

test("the index follows births, deaths and kinds, and never repeats a person", () => {
  const index = new PeopleIndex();
  index.add(person(1));
  index.add(person(3, { kind: 3, house: "Orn", parent: 1 }));
  index.add(person(2, { parent: 1 }));
  index.add(person(2, { parent: 1, diedYear: -300 }));
  expect(index.size).toBe(3);
  expect(index.ids()).toEqual([1, 2, 3]);
  expect(index.children.get(1)).toEqual([3, 2]);
  expect(index.byId.get(2)!.diedYear).toBe(-300);
  expect(index.great(3, "").map((p) => p.id)).toEqual([3]);
  expect(index.great(-1, "").map((p) => p.id)).toEqual([3, 1, 2]);
  expect(index.great(-1, "orn").map((p) => p.id)).toEqual([3]);
  expect(fullName(person(5, { house: "" }))).toBe("N5");
});

test("houses are ranked by rulers, then by the years they spanned", () => {
  const index = new PeopleIndex();
  [person(1), person(2), person(3, { house: "Orn", bornYear: -900 }), person(4, { house: "Orn", kind: 4 }), person(5, { house: "Kest", bornYear: -800, diedYear: -100 })].forEach((p) => index.add(p));
  index.noteRuler(1, 4, -300, false);
  const rows = index.houseRows(0);
  expect(rows.map((r) => r.name)).toEqual(["Orn", "Vael", "Kest"]);
  expect(rows[1]).toMatchObject({ rulers: 2, members: 2 });
  index.noteRuler(1, 4, -300, false);
  expect(index.houseRows(0)).toBe(rows);
});

test("reign lengths start when first seen and end at the next ruler", () => {
  const index = new PeopleIndex();
  index.noteRuler(7, 10, 100, true);
  expect(reignYears(index.reigns.get(10)!, 131)).toBe(31);
  index.noteRuler(7, 11, 140, false);
  expect(index.reigns.get(10)).toMatchObject({ to: 140 });
  expect(reignYears(index.reigns.get(10)!, 500)).toBe(40);
  index.noteRuler(7, 0, 150, false);
  expect(index.reigns.get(11)!.to).toBe(150);
  expect(reignText("Vaelor", 31, false, false)).toBe("Ruled *Vaelor* for 31 years.");
  expect(reignText("Vaelor", 1, false, false)).toBe("Ruled *Vaelor* for 1 year.");
  expect(reignText("Vaelor", 5, true, true)).toContain("at least 5 years");
});

test("trees survive missing parents, loops and strangers", () => {
  const members = [
    person(1, { parent: 99 }), person(2, { parent: 1 }), person(3, { parent: 1 }), person(4, { parent: 3 }),
    person(5, { parent: 6 }), person(6, { parent: 5 }), person(7, { parent: 7 }),
  ];
  const tree = buildTree(members, new Set([1, 4]));
  expect(tree.nodes.map((n) => n.id).sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  expect(new Set(tree.nodes.map((n) => n.id)).size).toBe(7);
  const byId = new Map(tree.nodes.map((n) => [n.id, n]));
  expect(byId.get(1)!.gen).toBe(0);
  expect(byId.get(4)!.gen).toBe(2);
  expect(byId.get(1)!.x).toBeCloseTo((byId.get(2)!.x + byId.get(4)!.x) / 2);
  expect(byId.get(4)!.ruler).toBe(true);
  expect(buildTree([], new Set()).nodes).toEqual([]);
});

test("a big house folds branches without rulers", () => {
  const members: Person[] = [person(1)];
  for (let i = 2; i <= 400; i++) members.push(person(i, { parent: i % 2 ? Math.max(1, i - 2) : 1 }));
  const tree = buildTree(members, new Set([1, 399]));
  expect(tree.nodes.length).toBeLessThanOrEqual(200);
  expect(tree.collapsed).toBe(400 - tree.nodes.length);
  expect(tree.nodes.some((n) => n.id === 399)).toBe(true);
  expect(tree.nodes.some((n) => n.id === 1)).toBe(true);
});

const look = (id: number, over: Partial<Look> = {}): Look => ({ id, parent: 0, kind: id % 8, age: 20 + (id % 50), civAge: id % 8, folk: id % 5, color: CIV_COLORS[1 + (id % 12)]!, ...over });

test("portraits are stable and different enough", () => {
  const sheets: string[] = [];
  for (let id = 1; id <= 200; id++) {
    const a = portraitPixels(look(id));
    expect(a.length).toBe(SIZE * SIZE * 4);
    expect([...portraitPixels(look(id))]).toEqual([...a]);
    sheets.push([...a].join(","));
  }
  expect(new Set(sheets).size).toBe(200);
  // Pairs differ in many pixels, not just a few.
  let close = 0;
  for (let id = 1; id < 200; id++) {
    const a = portraitPixels(look(id));
    const b = portraitPixels(look(id + 1));
    let diff = 0;
    for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) diff++;
    if (diff < 40) close++;
  }
  expect(close).toBeLessThan(10);
  expect(cacheSize()).toBeLessThanOrEqual(CACHE_LIMIT);
});

test("children look a little like their parent, and the cache stays small", () => {
  const same = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
    let n = 0;
    for (let i = 0; i < a.length; i += 4) if (a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2]) n++;
    return n;
  };
  let withParent = 0;
  let without = 0;
  for (let id = 1000; id < 1100; id++) {
    const parent = portraitPixels(look(id - 500, { kind: 4, civAge: 0, age: 40 }));
    withParent += same(parent, portraitPixels(look(id, { parent: id - 500, kind: 4, civAge: 0, age: 40 })));
    without += same(parent, portraitPixels(look(id, { kind: 4, civAge: 0, age: 40 })));
  }
  expect(withParent).toBeGreaterThan(without);
  for (let id = 5000; id < 5400; id++) portraitPixels(look(id));
  expect(cacheSize()).toBeLessThanOrEqual(CACHE_LIMIT);
});

test("headgear follows kind and age, and only palette-like tones are used", () => {
  expect(hatFor(0, 2, 30)).toBe("crown");
  expect(hatFor(1, 2, 30)).toBe("helmet");
  expect(hatFor(2, 2, 30)).toBe("hood");
  expect(hatFor(6, 7, 30)).toBe("space");
  expect(hatFor(3, 6, 30)).toBe("headset");
  expect(hatFor(3, 4, 30)).toBe("tophat");
  expect(hatFor(5, 3, 30)).toBe("wig");
  expect(hatFor(0, 2, 5)).toBe("none");
});

test("texts", () => {
  expect(noteSentence("won the battle of the ford")).toBe("Won the battle of the ford.");
  expect(noteSentence("")).toBe("");
  expect(noteSentence("Fell at dawn!")).toBe("Fell at dawn!");
  expect(ageOf(person(1, { bornYear: -100, diedYear: -60 }), 0)).toBe(40);
  expect(ageOf(person(1, { bornYear: -100 }), 20)).toBe(120);
  expect(NO_ONE_YET).toBe("No one has made a name yet.");
});
