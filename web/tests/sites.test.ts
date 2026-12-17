import { expect, test } from "vitest";
import { SITE, type Site } from "../src/contract";
import { LOOKS, VOLCANO_FRAMES, WONDER_LOOKS } from "../src/features/sites-art";
import { anchorOf, chooseShown, isStanding, lineGrid, lookOf, MAP_H, MAP_W } from "../src/features/sites-logic";
import { paintSprite } from "../src/sprites/paint";

const site = (id: number, kind: number, over: Partial<Site> = {}): Site => ({
  id, kind, name: "Somewhere", civ: 1, region: 1, x: 100, y: 100, points: [], builtYear: -300, endedYear: null, ...over,
});

test("every grid is valid, at most 16 x 16, and paints", () => {
  const grids = [...Object.values(LOOKS), ...VOLCANO_FRAMES];
  for (const grid of grids) {
    expect(grid.length).toBeLessThanOrEqual(16);
    expect(grid.every((row) => row.length === grid[0]!.length && row.length <= 16)).toBe(true);
    expect(() => paintSprite(grid, "#B8453A", "#813029")).not.toThrow();
  }
  for (const look of WONDER_LOOKS) expect(LOOKS[look]).toBeDefined();
  expect(WONDER_LOOKS.length).toBeGreaterThanOrEqual(7);
});

test("looks are picked by name, then by id and year, and never change", () => {
  const named = (name: string) => lookOf(site(3, SITE.wonder, { name }));
  expect(named("The Colossus of Ur")).toBe("colossus");
  expect(named("The Great Pyramid of Kesh")).toBe("pyramid");
  expect(named("The Great Lighthouse of Tel")).toBe("lighthouse");
  expect(named("The Great Library of Tel")).toBe("library");
  expect(named("The Cathedral of Aur")).toBe("cathedral");
  expect(named("The Hanging Gardens of Aur")).toBe("gardens");
  expect(named("The Iron Tower of Aur")).toBe("tower");
  expect(named("The Glass Spire of Aur")).toBe("spire");
  expect(named("The Palace of Mirrors at Aur")).toBe("palace");
  const plain = site(9, SITE.wonder, { name: "The Wonder of Nowhere" });
  expect(lookOf(plain)).toBe(lookOf({ ...plain }));
  expect(lookOf(site(4, SITE.ruin))).toBe("ruin1");
  expect(lookOf(site(4, SITE.monument, { name: "The Victory Column" }))).toBe("column");
  expect(lookOf(site(4, SITE.satellite))).toBeNull();
});

test("offsets stay the same and keep the foot of a sprite on the map", () => {
  const land = { biome: new Uint8Array(MAP_W * MAP_H).fill(2) };
  const town = [{ x: 0, y: 0 }];
  for (const [x, y] of [[0, 0], [959, 539], [3, 530], [500, 2]] as const) {
    for (let id = 0; id < 16; id++) {
      const s = site(id, SITE.wonder, { x, y });
      const at = anchorOf(s, { w: 16, h: 16 }, land, [{ x, y }]);
      expect(at).toEqual(anchorOf(s, { w: 16, h: 16 }, land, [{ x, y }]));
      // Near the edge a sprite reaches into the other side of the map.
      expect(at.x).toBeGreaterThanOrEqual(0);
      expect(at.x).toBeLessThan(MAP_W);
      expect(at.y - 16).toBeGreaterThanOrEqual(0);
      expect(at.y).toBeLessThan(MAP_H);
    }
  }
  expect(anchorOf(site(1, SITE.ruin), { w: 16, h: 8 }, land, town)).toEqual({ x: 100, y: 100 });
  const sea = { biome: new Uint8Array(MAP_W * MAP_H).fill(0) };
  sea.biome.fill(2, 0, 90 * MAP_W);
  const moved = anchorOf(site(1, SITE.ruin), { w: 16, h: 8 }, sea, [{ x: 100, y: 100 }]);
  expect(moved).not.toEqual({ x: 100, y: 100 });
});

test("only sites that stand in the shown year appear", () => {
  const ruin = site(1, SITE.ruin, { builtYear: 100, endedYear: 300 });
  expect(isStanding(ruin, 99)).toBe(false);
  expect(isStanding(ruin, 100)).toBe(true);
  expect(isStanding(ruin, 299)).toBe(true);
  expect(isStanding(ruin, 300)).toBe(false);
  expect(isStanding(site(2, SITE.wonder, { builtYear: 50 }), 5000)).toBe(true);
  expect(isStanding(site(3, SITE.satellite), 5000)).toBe(false);
});

test("zoom 1 hides small things, and overlaps hide the lesser site", () => {
  const items = [
    { id: 1, kind: SITE.ruin, x: 50, y: 50 },
    { id: 2, kind: SITE.wonder, x: 200, y: 50 },
    { id: 3, kind: SITE.ruin, x: 204, y: 52 },
    { id: 4, kind: SITE.volcano, x: 300, y: 50 },
  ];
  expect([...chooseShown(items, 1)].sort()).toEqual([2, 4]);
  expect([...chooseShown(items, 2)].sort()).toEqual([1, 2, 4]);
});

test("walls and canals paint inside the map", () => {
  const wall = lineGrid(SITE.wall, [10, 20, 40, 20, 40, 40])!;
  expect(wall.grid.join("")).toContain("5");
  expect(wall.left).toBeGreaterThanOrEqual(0);
  expect(() => paintSprite(wall.grid, "#B8453A", "#813029")).not.toThrow();
  const canal = lineGrid(SITE.canal, [0, 0, 30, 10, 970, 600])!;
  expect(canal.left + canal.grid[0]!.length).toBeLessThanOrEqual(MAP_W);
  expect(canal.top + canal.grid.length).toBeLessThanOrEqual(MAP_H);
  expect(canal.grid.join("")).toContain("e");
  expect(lineGrid(SITE.wall, [])).toBeNull();
});
