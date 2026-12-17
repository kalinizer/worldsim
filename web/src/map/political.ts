import type { Civ } from "../contract";
import { CIV_COLORS, FIRST_LAND_BIOME, rgb } from "./palette";

const TINT = 0.28;
const SELECTED_TINT = 0.45;

/** Paints who owns what as a see-through layer, and only repaints regions that changed. */
export class PoliticalLayer {
  /** RGBA with the alpha already multiplied in, which is what the graphics card expects. */
  readonly pixels: Uint8Array<ArrayBuffer>;
  readonly #width: number;
  readonly #region: Uint16Array;
  readonly #land: Uint8Array;
  /** Cells sorted by region: those of region r are cells[start[r]] up to cells[start[r + 1]]. */
  readonly #cells: Uint32Array;
  readonly #start: Uint32Array;
  readonly #neighbors: Set<number>[];
  #owner: Uint16Array;
  #color: Uint8Array = new Uint8Array(1);
  #selected = 0;

  constructor(width: number, biome: Uint8Array, cellRegion: Uint16Array, regionCount: number) {
    this.#width = width;
    this.#region = cellRegion;
    this.#land = Uint8Array.from(biome, (kind) => (kind >= FIRST_LAND_BIOME ? 1 : 0));
    this.pixels = new Uint8Array(cellRegion.length * 4);
    this.#owner = new Uint16Array(regionCount + 1);

    this.#start = new Uint32Array(regionCount + 2);
    for (const region of cellRegion) this.#start[region + 1]!++;
    for (let r = 1; r < this.#start.length; r++) this.#start[r]! += this.#start[r - 1]!;
    const next = this.#start.slice();
    this.#cells = new Uint32Array(cellRegion.length);
    this.#neighbors = Array.from({ length: regionCount + 1 }, () => new Set<number>());
    cellRegion.forEach((region, i) => {
      this.#cells[next[region]!++] = i;
      for (const n of [(i + 1) % width === 0 ? i + 1 - width : i + 1, i + width]) {
        const other = cellRegion[n];
        if (region && other && other !== region) {
          this.#neighbors[region]!.add(other);
          this.#neighbors[other]!.add(region);
        }
      }
    });
  }

  ownerOf(region: number): number {
    return this.#owner[region] ?? 0;
  }

  /** Regions owned by a civ. */
  regionsOf(civ: number): number[] {
    const found: number[] = [];
    this.#owner.forEach((owner, region) => owner === civ && region && found.push(region));
    return found;
  }

  sizeOf(region: number): number {
    return this.#start[region + 1]! - this.#start[region]!;
  }

  /** Takes in new owners. Returns the civs whose land changed. */
  update(owner: Uint16Array, civs: ReadonlyMap<number, Civ>): Set<number> {
    const touched = new Set<number>();
    const dirty = new Set<number>();
    for (let region = 1; region < owner.length; region++) {
      const [before, now] = [this.#owner[region]!, owner[region]!];
      if (before === now) continue;
      if (before) touched.add(before);
      if (now) touched.add(now);
      dirty.add(region);
      for (const n of this.#neighbors[region]!) dirty.add(n);
    }
    if (dirty.size === 0) return touched;
    this.#owner = owner;
    const most = Math.max(...touched);
    if (most >= this.#color.length) {
      const grown = new Uint8Array(most * 2);
      grown.set(this.#color);
      this.#color = grown;
    }
    for (const id of touched) this.#color[id] = civs.get(id)?.color ?? 0;
    for (const region of dirty) this.#paint(region);
    return touched;
  }

  /** Highlights one civ, or none with 0. Returns whether anything changed. */
  select(civ: number): boolean {
    if (civ === this.#selected) return false;
    const before = this.#selected;
    this.#selected = civ;
    for (const region of [...(before ? this.regionsOf(before) : []), ...(civ ? this.regionsOf(civ) : [])]) {
      this.#paint(region);
    }
    return true;
  }

  #paint(region: number): void {
    const owner = this.#owner[region]!;
    const selected = owner !== 0 && owner === this.#selected;
    const [r, g, b] = rgb(CIV_COLORS[this.#color[owner] ?? 0]![0]);
    for (let at = this.#start[region]!; at < this.#start[region + 1]!; at++) {
      const i = this.#cells[at]!;
      const alpha = owner === 0 ? 0 : this.#isBorder(i, owner, selected) ? 1 : selected ? SELECTED_TINT : TINT;
      this.pixels[i * 4] = Math.round(r * alpha);
      this.pixels[i * 4 + 1] = Math.round(g * alpha);
      this.pixels[i * 4 + 2] = Math.round(b * alpha);
      this.pixels[i * 4 + 3] = Math.round(255 * alpha);
    }
  }

  /** Borders run along other land. A selected civ also gets an outline along its coast. */
  #isBorder(i: number, owner: number, withCoast: boolean): boolean {
    const x = i % this.#width;
    const differs = (n: number) =>
      this.#land[n] ? this.#owner[this.#region[n]!] !== owner : withCoast;
    return (
      differs(x > 0 ? i - 1 : i - 1 + this.#width) ||
      differs(x + 1 < this.#width ? i + 1 : i + 1 - this.#width) ||
      (i >= this.#width && differs(i - this.#width)) ||
      (i + this.#width < this.#region.length && differs(i + this.#width))
    );
  }
}
