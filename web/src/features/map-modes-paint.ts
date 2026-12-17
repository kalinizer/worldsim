import { across } from "../map/round";
/** One value per region for each thing the painter shows. Index 0 is the sea and stays empty. */
export interface RegionPaint {
  /** What the region belongs to: a faith, a folk or a step. 0 is none. Highlight and borders go by it. */
  group: Uint16Array;
  /** Packed 0xRRGGBB, 0 for none. */
  color: Uint32Array;
  /** A second color drawn as thin diagonal stripes, 0 for none: the parent's. */
  hatch: Uint32Array;
  alpha: Uint8Array;
  /** 1 draws a small diamond. */
  mark: Uint8Array;
  /** Civ id, for the thin dark lines between civs. */
  owner: Uint16Array;
  /** Solid borders between different groups. */
  borders: boolean;
}

export function makePaint(regionCount: number): RegionPaint {
  const n = regionCount + 1;
  return {
    group: new Uint16Array(n), color: new Uint32Array(n), hatch: new Uint32Array(n),
    alpha: new Uint8Array(n), mark: new Uint8Array(n), owner: new Uint16Array(n), borders: false,
  };
}

const INK = 0x11100e;
const PAPER = 0xf3ecdd;
const CIV_LINE = 150;
const HIGHLIGHT = 1.6;

const FIELDS = ["group", "color", "hatch", "alpha", "mark", "owner"] as const;

/** Paints per-region colors as a see-through layer and repaints only the regions that changed. */
export class RegionPainter {
  /** RGBA with the alpha already multiplied in. */
  readonly pixels: Uint8Array<ArrayBuffer>;
  readonly #width: number;
  readonly #region: Uint16Array;
  readonly #land: Uint8Array;
  readonly #cells: Uint32Array;
  readonly #start: Uint32Array;
  readonly #neighbors: Set<number>[];
  readonly #anchor: Int32Array;
  readonly #prev: RegionPaint;
  #highlight = 0;

  constructor(width: number, land: Uint8Array, cellRegion: Uint16Array, regionCount: number) {
    this.#width = width;
    this.#region = cellRegion;
    this.#land = land;
    this.pixels = new Uint8Array(cellRegion.length * 4);
    this.#prev = makePaint(regionCount);
    this.#start = new Uint32Array(regionCount + 2);
    for (const region of cellRegion) this.#start[region + 1]!++;
    for (let r = 1; r < this.#start.length; r++) this.#start[r]! += this.#start[r - 1]!;
    const next = this.#start.slice();
    this.#cells = new Uint32Array(cellRegion.length);
    this.#neighbors = Array.from({ length: regionCount + 1 }, () => new Set<number>());
    const sum = new Float64Array((regionCount + 1) * 2);
    const first = new Uint16Array(regionCount + 1);
    cellRegion.forEach((region, i) => {
      this.#cells[next[region]!++] = i;
      first[region] ||= (i % width) + 1;
      // A region across the edge of the map is measured from its first cell.
      sum[region * 2]! += across(first[region]! - 1, i % width, width);
      sum[region * 2 + 1]! += Math.floor(i / width);
      for (const n of [(i + 1) % width === 0 ? i + 1 - width : i + 1, i + width]) {
        const other = cellRegion[n];
        if (region && other && other !== region) {
          this.#neighbors[region]!.add(other);
          this.#neighbors[other]!.add(region);
        }
      }
    });
    // The anchor of a region is its cell closest to the middle, where a mark goes.
    this.#anchor = new Int32Array(regionCount + 1).fill(-1);
    for (let r = 1; r <= regionCount; r++) {
      const count = this.sizeOf(r);
      if (count === 0) continue;
      const [cx, cy] = [first[r]! - 1 + sum[r * 2]! / count, sum[r * 2 + 1]! / count];
      let best = Infinity;
      for (let at = this.#start[r]!; at < this.#start[r + 1]!; at++) {
        const i = this.#cells[at]!;
        const d = across(cx, i % width, width) ** 2 + (Math.floor(i / width) - cy) ** 2;
        if (d < best) [best, this.#anchor[r]] = [d, i];
      }
    }
  }

  sizeOf(region: number): number {
    return this.#start[region + 1]! - this.#start[region]!;
  }

  /** Takes in new values and repaints what changed, with the neighbors that share a border. Returns how many regions it repainted. */
  update(next: RegionPaint): number {
    const prev = this.#prev;
    const dirty = new Set<number>();
    const borderChanged = prev.borders !== next.borders;
    for (let r = 1; r < prev.group.length; r++) {
      if (!borderChanged && FIELDS.every((f) => prev[f][r] === next[f][r])) continue;
      dirty.add(r);
      for (const n of this.#neighbors[r]!) dirty.add(n);
    }
    if (borderChanged) for (let r = 1; r < prev.group.length; r++) dirty.add(r);
    for (const f of FIELDS) (prev[f] as Uint8Array).set(next[f] as Uint8Array);
    prev.borders = next.borders;
    for (const r of dirty) this.#paint(r);
    return dirty.size;
  }

  /** Raises one group's alpha, or none with 0. Returns how many regions it repainted. */
  highlight(group: number): number {
    if (group === this.#highlight) return 0;
    const before = this.#highlight;
    this.#highlight = group;
    let count = 0;
    for (let r = 1; r < this.#prev.group.length; r++) {
      const g = this.#prev.group[r]!;
      if (g !== 0 && (g === before || g === group)) (this.#paint(r), count++);
    }
    return count;
  }

  #paint(region: number): void {
    const p = this.#prev;
    const [g, base, hat, owner] = [p.group[region]!, p.color[region]!, p.hatch[region]!, p.owner[region]!];
    let alpha = p.alpha[region]!;
    if (this.#highlight && g === this.#highlight) alpha = Math.min(255, Math.round(alpha * HIGHLIGHT));
    const anchor = this.#anchor[region]!;
    const [ax, ay] = [anchor % this.#width, Math.floor(anchor / this.#width)];
    for (let at = this.#start[region]!; at < this.#start[region + 1]!; at++) {
      const i = this.#cells[at]!;
      const [x, y] = [i % this.#width, Math.floor(i / this.#width)];
      let [color, a] = [0, 0];
      if (this.#land[i]) {
        if (base) [color, a] = [hat && (x + y) % 6 === 0 ? hat : base, alpha];
        if (p.borders && g && this.#differs(i, x, (n) => p.group[this.#region[n]!] !== g)) [color, a] = [base, 255];
        else if (owner && this.#differs(i, x, (n) => p.owner[this.#region[n]!] !== owner)) [color, a] = [INK, CIV_LINE];
        if (p.mark[region]) {
          const d = Math.abs(across(ax, x, this.#width)) + Math.abs(y - ay);
          if (d <= 2) [color, a] = [d === 0 ? INK : PAPER, 255];
        }
      }
      const o = i * 4;
      this.pixels[o] = Math.round(((color >> 16) & 255) * a / 255);
      this.pixels[o + 1] = Math.round(((color >> 8) & 255) * a / 255);
      this.pixels[o + 2] = Math.round((color & 255) * a / 255);
      this.pixels[o + 3] = a;
    }
  }

  /** Whether a land neighbor of the cell fails the test: the cell lies on a border. */
  #differs(i: number, x: number, other: (n: number) => boolean): boolean {
    const w = this.#width;
    const near = (n: number) => this.#land[n] === 1 && other(n);
    return near(x > 0 ? i - 1 : i - 1 + w) || near(x + 1 < w ? i + 1 : i + 1 - w) || (i >= w && near(i - w)) || (i + w < this.#region.length && near(i + w));
  }
}
