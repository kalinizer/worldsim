import { describe, expect, it, test } from "vitest";
import type { Folk } from "../src/contract";
import {
  buildLanguageTree,
  isSpokenAt,
  languageFamilies,
  languageOf,
  layoutLanguageTree,
  splitEvents,
  treeAt,
} from "../src/features/language-tree";

const folk = (id: number, over: Partial<Folk> = {}): Folk => ({
  id,
  name: `Folk${id}`,
  language: `Tongue${id}`,
  culture: 0,
  parent: 0,
  color: 1,
  foundedYear: 0,
  endedYear: null,
  ...over,
});

test("the tongue falls back from language to people name to a label", () => {
  expect(languageOf(folk(1, { language: " Old Kesh " }))).toBe("Old Kesh");
  expect(languageOf(folk(2, { language: "  ", name: "River Folk" }))).toBe("River Folk");
  expect(languageOf(folk(3, { language: "", name: "" }))).toBe("Language 3");
});

test("a language is spoken from its founding until, but not including, its end year", () => {
  const living = folk(1, { foundedYear: 10, endedYear: null });
  const dead = folk(2, { foundedYear: 10, endedYear: 50 });
  expect(isSpokenAt(living, 9)).toBe(false);
  expect(isSpokenAt(living, 10)).toBe(true);
  expect(isSpokenAt(living, 1000)).toBe(true);
  expect(isSpokenAt(dead, 49)).toBe(true);
  expect(isSpokenAt(dead, 50)).toBe(false);
});

test("the forest follows parents and orders roots, siblings and depth-first rows by time", () => {
  const peoples = [
    folk(5, { name: "Island Folk", language: "Island Speech", foundedYear: 0 }),
    folk(3, { parent: 1, foundedYear: 10 }),
    folk(4, { parent: 2, foundedYear: 20 }),
    folk(1, { name: "Proto Folk", language: "Proto Tongue", foundedYear: -100 }),
    folk(2, { parent: 1, foundedYear: -50 }),
  ];
  const tree = buildLanguageTree(peoples);
  expect(tree.roots).toEqual([1, 5]);
  expect(tree.order).toEqual([1, 2, 4, 3, 5]);
  const one = tree.nodes.get(1)!;
  expect(one.parent).toBeNull();
  expect(one.depth).toBe(0);
  expect(one.language).toBe("Proto Tongue");
  expect(one.children).toEqual([2, 3]);
  expect(tree.nodes.get(4)!.parent).toBe(2);
  expect(tree.nodes.get(4)!.depth).toBe(2);
  expect(tree.nodes.get(5)!.depth).toBe(0);
});

test("the store's map and a plain list give the same tree", () => {
  const peoples = [folk(1, { foundedYear: 0 }), folk(2, { parent: 1, foundedYear: 10 })];
  const map = new Map(peoples.map((one) => [one.id, one]));
  const fromList = buildLanguageTree(peoples);
  const fromMap = buildLanguageTree(map);
  const fromValues = buildLanguageTree(map.values());
  expect(fromMap).toEqual(fromList);
  expect(fromValues).toEqual(fromList);
});

test("missing, self and cyclic parents become roots without losing order or nodes", () => {
  const peoples = [
    folk(3, { parent: 1, foundedYear: 20 }),
    folk(2, { parent: 3, foundedYear: 10 }),
    folk(1, { parent: 2, foundedYear: 0 }),
    folk(4, { parent: 4, foundedYear: 5 }),
    folk(5, { parent: 99, foundedYear: 6 }),
    folk(6, { parent: 1, foundedYear: 30 }),
  ];
  const tree = buildLanguageTree(peoples);
  expect(tree.nodes.size).toBe(6);
  expect(tree.order.length).toBe(6);
  expect(new Set(tree.order).size).toBe(6);
  expect(tree.roots).toEqual([1, 4, 5]);
  expect(tree.nodes.get(1)!.parent).toBeNull();
  expect(tree.nodes.get(3)!.parent).toBe(1);
  expect(tree.nodes.get(2)!.parent).toBe(3);
  expect(tree.nodes.get(1)!.children).toEqual([3, 6]);
  expect(tree.nodes.get(3)!.children).toEqual([2]);
  expect(tree.nodes.get(6)!.parent).toBe(1);
  expect(tree.nodes.get(4)!.parent).toBeNull();
  expect(tree.nodes.get(5)!.parent).toBeNull();
  expect(tree.nodes.get(2)!.depth).toBe(2);

  const reversed = buildLanguageTree([...peoples].reverse());
  expect(reversed.roots).toEqual(tree.roots);
  expect(reversed.order).toEqual(tree.order);
  expect(reversed.nodes.get(2)!.depth).toBe(2);
});

test("a cycle with a tail is cut deterministically and the tail stays attached", () => {
  const peoples = [
    folk(4, { parent: 3, foundedYear: 40 }),
    folk(2, { parent: 1, foundedYear: 10 }),
    folk(3, { parent: 2, foundedYear: 20 }),
    folk(1, { parent: 3, foundedYear: 0 }),
  ];
  const tree = buildLanguageTree(peoples);
  expect(tree.roots).toEqual([1]);
  expect(tree.order).toEqual([1, 2, 3, 4]);
  expect(tree.nodes.get(1)!.parent).toBeNull();
  expect(tree.nodes.get(4)!.depth).toBe(3);
  expect(() => layoutLanguageTree(tree)).not.toThrow();
});

test("the tree at a year keeps only splits that had happened, with their ancestors", () => {
  const tree = buildLanguageTree([
    folk(1, { foundedYear: -100 }),
    folk(2, { parent: 1, foundedYear: -50, endedYear: 0 }),
    folk(3, { parent: 1, foundedYear: 10 }),
    folk(4, { parent: 2, foundedYear: 20 }),
    folk(5, { foundedYear: 0 }),
  ]);
  const early = treeAt(tree, -60);
  expect(early.order).toEqual([1]);
  expect(early.nodes.get(1)!.children).toEqual([]);

  const middle = treeAt(tree, 5);
  expect(middle.roots).toEqual([1, 5]);
  expect([...middle.nodes.keys()].sort((a, b) => a - b)).toEqual([1, 2, 5]);
  expect(middle.nodes.get(1)!.children).toEqual([2]);
  expect(middle.nodes.get(2)!.children).toEqual([]);
  expect(middle.nodes.has(3)).toBe(false);
  for (const node of middle.nodes.values()) {
    expect(node.parent === null || middle.nodes.has(node.parent)).toBe(true);
  }

  // Dead branches stay in the tree for context; isSpokenAt tells the view how to style them.
  const later = treeAt(tree, 100);
  expect(later.nodes.has(2)).toBe(true);
  expect(later.nodes.has(4)).toBe(true);
  expect(isSpokenAt(later.nodes.get(2)!.folk, 100)).toBe(false);
  expect(later.nodes.get(4)!.depth).toBe(2);
  expect(treeAt(buildLanguageTree([]), 0).order).toEqual([]);
});

test("splits are listed oldest first with the parent's tongue", () => {
  const tree = buildLanguageTree([
    folk(5, { language: "Hill Tongue", foundedYear: 3 }),
    folk(1, { language: "Proto Tongue", foundedYear: -100 }),
    folk(3, { parent: 1, language: "Coast Tongue", foundedYear: 10 }),
    folk(2, { parent: 1, language: "River Tongue", foundedYear: 10 }),
    folk(4, { parent: 2, language: "Delta Tongue", foundedYear: 20 }),
  ]);
  const splits = splitEvents(tree);
  expect(splits.map((one) => one.id)).toEqual([1, 5, 2, 3, 4]);
  expect(splits[0]).toEqual({
    id: 1,
    parent: null,
    year: -100,
    language: "Proto Tongue",
    name: "Folk1",
    parentLanguage: null,
  });
  expect(splits[2]).toMatchObject({ id: 2, parent: 1, year: 10, parentLanguage: "Proto Tongue" });
  expect(splits[4]).toMatchObject({ id: 4, parent: 2, parentLanguage: "River Tongue" });
});

test("families count their languages and the ones living in a given year", () => {
  const tree = buildLanguageTree([
    folk(1, { color: 4, language: "Proto Tongue", foundedYear: 0 }),
    folk(2, { parent: 1, foundedYear: 10, endedYear: 15 }),
    folk(3, { parent: 1, foundedYear: 20 }),
    folk(4, { parent: 2, foundedYear: 25 }),
    folk(5, { color: 9, language: "Island Speech", foundedYear: 5 }),
  ]);
  const families = languageFamilies(tree);
  expect(families).toHaveLength(2);
  expect(families[0]).toEqual({
    root: 1,
    name: "Folk1",
    language: "Proto Tongue",
    color: 4,
    languages: 4,
    living: 3,
    foundedYear: 0,
    lastSplitYear: 25,
  });
  expect(families[1]).toMatchObject({ root: 5, languages: 1, living: 1, color: 9 });

  const atTwelve = languageFamilies(tree, 12);
  expect(atTwelve[0]).toMatchObject({ languages: 4, living: 2 });
  // At year 12 only the root and its first child have been founded; the later split is shown as not yet spoken.
  expect(atTwelve[0]!.living).toBe(2);
  const atTwentyTwo = languageFamilies(tree, 22);
  expect(atTwentyTwo[0]!.living).toBe(2);
});

test("the layout puts time on x, leaves on separate rows and keeps parents centered", () => {
  const tree = buildLanguageTree([
    folk(1, { foundedYear: 0 }),
    folk(2, { parent: 1, foundedYear: 10 }),
    folk(3, { parent: 1, foundedYear: 20 }),
    folk(4, { parent: 2, foundedYear: 30 }),
    folk(5, { foundedYear: 5 }),
  ]);
  const layout = layoutLanguageTree(tree, { width: 320, rowHeight: 24, padding: 12 });
  expect(layout.minYear).toBe(0);
  expect(layout.maxYear).toBe(30);
  expect(layout.width).toBe(320);
  expect(layout.boxes).toHaveLength(5);
  expect(layout.edges).toHaveLength(3);
  expect(layout.height).toBe(72);

  const box = (id: number) => layout.byId.get(id)!;
  expect(box(1).x).toBe(12);
  expect(box(4).x).toBe(308);
  expect(box(2).x).toBeLessThan(box(3).x);
  expect(box(2).x).toBeLessThan(box(4).x);
  expect(box(4).row).toBe(0);
  expect(box(3).row).toBe(1);
  expect(box(5).row).toBe(2);
  expect(box(2).row).toBe(0);
  expect(box(1).row).toBe(0.5);
  expect(box(1).y).toBe(24);
  expect(box(2).y).toBe(12);
  expect(box(3).y).toBe(36);
  expect(box(5).y).toBe(60);
  for (const one of layout.boxes) {
    expect(Number.isFinite(one.x)).toBe(true);
    expect(Number.isFinite(one.y)).toBe(true);
    expect(one.x).toBeGreaterThanOrEqual(12);
    expect(one.x).toBeLessThanOrEqual(308);
    expect(one.depth).toBe(tree.nodes.get(one.id)!.depth);
    expect(one.year).toBe(tree.nodes.get(one.id)!.foundedYear);
  }

  const edge = layout.edges.find((one) => one.parent === 1 && one.child === 2)!;
  expect(edge.from).toEqual({ x: box(1).x, y: box(1).y });
  expect(edge.to).toEqual({ x: box(2).x, y: box(2).y });
  expect(edge.path.startsWith(`M${box(1).x} ${box(1).y} H`)).toBe(true);
  expect(edge.path).toContain(" V12 H");
  expect(edge.path.endsWith(`H${box(2).x}`)).toBe(true);
  expect(layoutLanguageTree(tree, { width: 320, rowHeight: 24, padding: 12 })).toEqual(layout);
});

test("the layout handles fixed years, a single year and an empty tree", () => {
  const tree = buildLanguageTree([folk(1, { foundedYear: 100 })]);
  const fixed = layoutLanguageTree(tree, { width: 200, padding: 10, minYear: 0, maxYear: 200 });
  expect(fixed.minYear).toBe(0);
  expect(fixed.maxYear).toBe(200);
  expect(fixed.byId.get(1)!.x).toBe(100);
  expect(fixed.byId.get(1)!.row).toBe(0);
  expect(fixed.height).toBe(20);
  expect(fixed.edges).toEqual([]);

  const single = layoutLanguageTree(tree);
  expect(single.minYear).toBe(100);
  expect(single.maxYear).toBe(100);
  expect(single.byId.get(1)!.x).toBe(160);
  expect(single.byId.get(1)!.y).toBe(12);

  const empty = layoutLanguageTree(buildLanguageTree([]));
  expect(empty.boxes).toEqual([]);
  expect(empty.edges).toEqual([]);
  expect(empty.byId.size).toBe(0);
  expect(empty.minYear).toBe(0);
  expect(empty.maxYear).toBe(0);
  expect(empty.height).toBe(24);
});

describe("peoples on a time line (0464)", () => {
  it("places a people's life between the world's start and now", async () => {
    const { lifeSpan } = await import("../src/features/language-tree");
    expect(lifeSpan(-2000, -1000, -3000, 0)).toEqual({ left: (1000 / 3000) * 100, width: (1000 / 3000) * 100 });
    expect(lifeSpan(-3500, null, -3000, 0).left).toBe(0);
    expect(lifeSpan(0, null, -3000, 0).width).toBe(0.5);
  });
});
