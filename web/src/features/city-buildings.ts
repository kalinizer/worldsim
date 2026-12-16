import type { Kind } from "./city-plan";
import { SIZE_OF } from "./city-plan";

/**
 * Buildings as color-index grids, light from the top left. Characters follow sprites/paint.ts:
 * 1 ink, 2 paper, 3 stone, 4 sand, 5 owner, 6 owner dark, 7 forest, 8 dark stone, 9 brick, a steel, b glass, c light, d war, e water.
 */
class Grid {
  readonly rows: string[][];
  constructor(readonly w: number, readonly h: number) {
    this.rows = Array.from({ length: h }, () => Array<string>(w).fill("."));
  }
  px(x: number, y: number, c: string): void {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.rows[y]![x] = c;
  }
  rect(x: number, y: number, w: number, h: number, c: string): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
  }
  /** A lit left half and a shaded right half. */
  split(x: number, y: number, w: number, h: number, left: string, right: string): void {
    const half = Math.ceil(w / 2);
    this.rect(x, y, half, h, left);
    this.rect(x + half, y, w - half, h, right);
  }
  /** A roof that widens downward. */
  roof(x: number, y: number, w: number, rows: number, left: string, right: string, ridge?: string): void {
    for (let j = 0; j < rows; j++) {
      const inset = Math.min(Math.floor(w / 2) - 1, rows - 1 - j);
      this.split(x + inset, y + j, w - inset * 2, 1, left, right);
    }
    if (ridge) this.rect(x + Math.floor(w / 2) - 1, y, 2, 1, ridge);
  }
  done(): string[] {
    const mark = this.rows.map((row, y) =>
      row.map((c, x) => {
        if (c === ".") return false;
        const near = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]];
        return near.some(([i, j]) => i! < 0 || j! < 0 || i! >= this.w || j! >= this.h || this.rows[j!]![i!] === ".");
      }),
    );
    return this.rows.map((row, y) => row.map((c, x) => (mark[y]![x] ? "1" : c)).join(""));
  }
}

function tent(): string[] {
  const g = new Grid(9, 8);
  g.roof(0, 0, 9, 5, "2", "3");
  g.split(0, 5, 9, 3, "2", "3");
  g.rect(4, 5, 2, 3, "1");
  g.px(4, 0, "1");
  return g.done();
}

function hut(variant: number): string[] {
  const g = new Grid(9, 8);
  g.roof(0, 0, 9, 4, "4", "3");
  g.split(1, 4, 7, 4, "4", "3");
  g.rect(variant % 2 ? 3 : 4, 5, 2, 3, "1");
  return g.done();
}

function house(variant: number): string[] {
  const g = new Grid(11, 8);
  g.roof(0, 0, 11, 4, "5", "6");
  g.split(1, 4, 9, 4, "2", "3");
  for (const x of [1, 5, 9]) g.rect(x, 4, 1, 4, "6");
  g.rect(4 + (variant % 2), 5, 2, 3, "1");
  g.px(2, 5, "1");
  g.px(8, 5, "1");
  return g.done();
}

function stone(variant: number): string[] {
  const g = new Grid(11, 8);
  g.roof(0, 0, 11, 4, "6", "8");
  g.split(1, 4, 9, 4, "3", "8");
  for (let x = 1; x < 10; x += 3) g.px(x + (variant % 2), 5, "8");
  g.rect(4, 5, 2, 3, "1");
  g.px(8, 5, "c");
  g.px(2, 5, "c");
  return g.done();
}

function brick(variant: number): string[] {
  const g = new Grid(11, 8);
  g.roof(0, 0, 11, 3, "3", "8");
  g.split(1, 3, 9, 5, "9", "8");
  g.rect(1, 5, 9, 1, "8");
  g.px(3, 4, "c");
  g.px(7, 4, "c");
  g.rect(4 + (variant % 2), 6, 2, 2, "1");
  return g.done();
}

function factory(): string[] {
  const g = new Grid(11, 8);
  g.rect(1, 3, 9, 5, "9");
  g.rect(7, 3, 3, 5, "8");
  for (const x of [1, 4]) {
    g.rect(x, 2, 3, 1, "a");
    g.px(x, 3, "a");
  }
  g.rect(8, 0, 2, 4, "9");
  g.px(8, 0, "3");
  g.px(2, 5, "c");
  g.px(5, 5, "c");
  g.rect(4, 6, 2, 2, "1");
  return g.done();
}

function dome(): string[] {
  const g = new Grid(11, 8);
  g.rect(1, 5, 9, 3, "2");
  g.rect(6, 5, 4, 3, "3");
  g.rect(4, 6, 2, 2, "1");
  const rows = [[4, 3], [3, 5], [2, 7], [2, 7], [2, 7]];
  rows.forEach(([x, w], j) => g.split(x!, j + 1, w!, 1, "b", "a"));
  g.px(3, 2, "2");
  g.px(5, 0, "c");
  return g.done();
}

function flat(variant: number): string[] {
  const g = new Grid(11, 16);
  g.split(0, 2, 11, 14, "a", "8");
  g.rect(0, 1, 11, 1, "3");
  for (let y = 4; y < 15; y += 3) for (let x = 2; x < 10; x += 3) g.px(x, y, (x + y + variant) % 4 ? "b" : "c");
  g.rect(4, 14, 3, 2, "1");
  return g.done();
}

function tower(variant: number): string[] {
  const g = new Grid(9, 16);
  g.split(0, 2, 9, 14, "b", "a");
  g.px(4, 0, "1");
  g.px(4, 1, "3");
  for (let y = 4; y < 14; y += 2) g.rect(1, y, 7, 1, (y + variant) % 6 === 0 ? "c" : "2");
  g.rect(3, 14, 3, 2, "1");
  return g.done();
}

function park(variant: number): string[] {
  const g = new Grid(11, 16);
  g.rect(0, 2, 11, 14, "7");
  g.rect(5, 2, 1, 14, "4");
  g.rect(1, 12, 3, 2, "e");
  for (const [x, y] of [[1, 3], [7, 4], [2, 8], [8, 9], [7, 13]] as const) {
    g.rect(x, y, 3, 2, "7");
    g.px(x + 1, y + 2, "8");
    g.px(x, y, (variant + x) % 2 ? "7" : "7");
  }
  const rows = g.rows.map((row) => row.join(""));
  // Tree crowns get an ink edge by being drawn from forest on a dark ground.
  return rows.map((row) => row.replaceAll("7", "7"));
}

function tree(variant: number, kind: "forest" | "pine" | "rock" | "cactus"): string[] {
  const g = new Grid(5, 6);
  if (kind === "rock") {
    g.rect(0, 3, 5, 3, "3");
    g.rect(1, 2, 3, 1, "3");
    g.rect(3, 4, 2, 2, "8");
    return g.done();
  }
  if (kind === "cactus") {
    g.rect(2, 0, 1, 6, "7");
    g.rect(0, 2, 1, 2, "7");
    g.rect(4, 1, 1, 3, "7");
    g.rect(0, 3, 3, 1, "7");
    g.rect(2, 3, 3, 1, "7");
    return g.done();
  }
  if (kind === "pine") {
    g.roof(0, 0, 5, 4, variant % 2 ? "7" : "2", "7");
    g.rect(2, 4, 1, 2, "8");
    return g.done();
  }
  g.rect(0, 1, 5, 3, "7");
  g.rect(1, 0, 3, 1, "7");
  g.rect(2, 4, 1, 2, "8");
  g.px(1, 1, "7");
  return g.done();
}

function ship(age: number, variant: number): string[] {
  const g = new Grid(12, 7);
  if (age >= 4) {
    g.rect(0, 4, 12, 3, "a");
    g.rect(0, 4, 12, 1, "2");
    g.rect(2, 2, 5, 2, "2");
    g.rect(8, 0, 2, 4, "9");
    return g.done();
  }
  g.rect(1, 5, 10, 2, "8");
  g.px(0, 4, "8");
  g.px(11, 4, "8");
  g.rect(6, 0, 1, 5, "8");
  g.rect(2, 1, 4, 4, variant % 2 ? "5" : "2");
  g.rect(7, 2, 3, 3, "3");
  return g.done();
}

function temple(variant: number): string[] {
  const g = new Grid(20, 14);
  g.split(1, 7, 18, 7, "2", "3");
  g.rect(9, 10, 3, 4, "1");
  for (const x of [3, 6, 14, 17]) g.px(x, 9, "1");
  if (variant === 0) {
    g.rect(3, 6, 14, 1, "6");
    [[6, 8], [5, 10], [4, 12], [4, 12]].forEach(([x, w], j) => g.split(x!, 2 + j, w!, 1, "5", "6"));
    g.px(9, 0, "c");
    g.rect(10, 1, 1, 1, "c");
  } else if (variant === 1) {
    g.rect(1, 6, 18, 1, "6");
    g.roof(7, 0, 6, 3, "5", "6");
    g.split(8, 3, 4, 4, "2", "3");
    g.px(9, 1, "c");
  } else {
    g.roof(1, 2, 18, 5, "5", "6");
    g.rect(1, 7, 18, 1, "6");
    for (const x of [3, 7, 12, 16]) g.rect(x, 8, 1, 6, "2");
  }
  return g.done();
}

function shrine(): string[] {
  const g = new Grid(9, 7);
  g.roof(0, 0, 9, 3, "5", "6");
  g.rect(1, 3, 1, 4, "8");
  g.rect(7, 3, 1, 4, "8");
  g.rect(3, 3, 3, 4, "2");
  g.rect(4, 4, 1, 3, "c");
  return g.done();
}

function hall(variant: number): string[] {
  const g = new Grid(20, 14);
  g.roof(0, 0, 20, 6, "5", "6");
  g.split(1, 6, 18, 8, "2", "3");
  for (const x of [1, 5, 9, 14, 18]) g.rect(x, 6, 1, 8, "6");
  g.rect(9, 9, 3, 5, "1");
  for (const x of [3, 6, 14, 16]) g.rect(x, 8, 1, 2, "1");
  g.rect(10, 0, 1, 2, "8");
  g.rect(11, 0, 3, 2, variant % 2 ? "d" : "5");
  return g.done();
}

function castle(): string[] {
  const g = new Grid(20, 14);
  g.split(0, 4, 6, 10, "3", "8");
  g.split(14, 4, 6, 10, "3", "8");
  g.split(5, 6, 10, 8, "3", "8");
  for (const x of [0, 2, 4, 14, 16, 18]) g.rect(x, 2, 2, 2, "3");
  for (const x of [5, 7, 9, 11, 13]) g.rect(x, 5, 1, 1, "3");
  g.split(7, 1, 6, 5, "3", "8");
  g.rect(9, 9, 3, 5, "1");
  for (const [x, y] of [[2, 7], [16, 7], [8, 8], [12, 8]] as const) g.px(x, y, "1");
  g.rect(10, 0, 1, 2, "8");
  g.rect(11, 0, 3, 2, "5");
  return g.done();
}

function civic(): string[] {
  const g = new Grid(20, 14);
  g.rect(1, 4, 18, 1, "a");
  g.split(1, 5, 18, 9, "2", "3");
  for (const x of [3, 6, 9, 12, 15]) g.rect(x, 5, 1, 9, "2");
  for (const x of [4, 7, 10, 13, 16]) g.rect(x, 6, 1, 7, "8");
  g.rect(8, 10, 4, 4, "1");
  g.roof(6, 1, 8, 3, "a", "8");
  g.rect(9, 0, 2, 1, "c");
  return g.done();
}

export function kindGrid(kind: Kind, variant: number, tier: number, biome: number): string[] {
  switch (kind) {
    case "tent": return tent();
    case "hut": return hut(variant);
    case "house": return house(variant);
    case "stone": return stone(variant);
    case "brick": return brick(variant);
    case "factory": return factory();
    case "dome": return dome();
    case "flat": return flat(variant);
    case "tower": return tower(variant);
    case "park": return park(variant);
    case "temple": return temple(variant);
    case "shrine": return shrine();
    case "hall": return hall(variant);
    case "castle": return castle();
    case "civic": return civic();
    case "ship": return ship(tier, variant);
    case "tree": return tree(variant, biome === 8 || biome === 7 ? "pine" : biome === 9 ? "rock" : biome === 6 ? (variant === 0 ? "cactus" : "rock") : biome === 3 && variant === 2 ? "rock" : "forest");
    default: throw new Error(`No grid for ${kind}`);
  }
}

export function gridSize(kind: Kind): [number, number] {
  return SIZE_OF[kind];
}
