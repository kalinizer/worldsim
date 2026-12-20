import type { Civ } from "../contract";
import { CANVAS, CIV_COLORS, FIRST_LAND_BIOME, PAPER, rgb } from "./palette";

const TINT = 0.28;
const SELECTED_TINT = 0.45;
/** 0896: how dark the rest of the land goes when one realm is in the spotlight. */
const DIM = 0.6;
const [DR, DG, DB] = rgb(CANVAS);
/** 0985: how long a new border glows, and how close to paper white it starts. */
export const GLOW_MS = 2500;
const GLOW = 0.6;
const [PR, PG, PB] = rgb(PAPER);

/** A region changing hands: the color it had, and when its new color started to show. */
interface Fade {
  from: readonly [number, number, number];
  owned: boolean;
  /** Set on the first frame that draws it, so a slow frame does not skip the start. */
  start: number;
  ms: number;
}

/** How long a border change takes to show, by years per second: about a third of a year, at most
 * a second and a half. Fast enough speeds, and a still screen, change at once. */
export function fadeFor(yearsPerSecond: number, still = false): number {
  if (still || yearsPerSecond <= 0) return 0;
  const ms = Math.min(1500, 350 / yearsPerSecond);
  return ms < 60 ? 0 : Math.round(ms);
}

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
  #spotlight = false;
  readonly #fades = new Map<number, Fade>();
  /** Regions whose borders glow, and when the glow started (-1 until the first frame draws it). */
  readonly #glows = new Map<number, number>();
  #now = 0;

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

  /** Takes in new owners. Returns the civs whose land changed. With `fadeMs`, regions that
   * changed hands blend from their old color to the new one as `fade` is called. */
  update(owner: Uint16Array, civs: ReadonlyMap<number, Civ>, fadeMs = 0): Set<number> {
    const touched = new Set<number>();
    const dirty = new Set<number>();
    for (let region = 1; region < owner.length; region++) {
      const [before, now] = [this.#owner[region]!, owner[region]!];
      if (before === now) continue;
      if (before) touched.add(before);
      if (now) touched.add(now);
      dirty.add(region);
      for (const n of this.#neighbors[region]!) dirty.add(n);
      if (fadeMs > 0) {
        const from = rgb(CIV_COLORS[this.#color[before] ?? 0]![0]);
        this.#fades.set(region, { from, owned: before !== 0, start: -1, ms: fadeMs });
        // Only while watching slowly: at full speed borders move every frame and would all glow.
        if (now) this.#glows.set(region, -1);
      } else {
        this.#fades.delete(region);
        this.#glows.delete(region);
      }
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

  /** Whether some region is still blending to its new color. */
  get fading(): boolean {
    return this.#fades.size > 0 || this.#glows.size > 0;
  }

  /** Repaints regions that are changing hands, as of `now` in milliseconds. Returns whether
   * anything was repainted. */
  fade(now: number): boolean {
    if (this.#fades.size === 0 && this.#glows.size === 0) return false;
    this.#now = now;
    const repaint = new Set<number>();
    for (const [region, fade] of this.#fades) {
      if (fade.start < 0) fade.start = now;
      if (now - fade.start >= fade.ms) this.#fades.delete(region);
      repaint.add(region);
    }
    for (const [region, start] of this.#glows) {
      if (start < 0) this.#glows.set(region, now);
      else if (now - start >= GLOW_MS) this.#glows.delete(region);
      repaint.add(region);
    }
    for (const region of repaint) this.#paint(region);
    return true;
  }

  /** Highlights one civ, or none with 0. Returns whether anything changed. */
  select(civ: number): boolean {
    if (civ === this.#selected) return false;
    const before = this.#selected;
    this.#selected = civ;
    if (this.#spotlight) {
      for (let region = 1; region < this.#owner.length; region++) this.#paint(region);
      return true;
    }
    for (const region of [...(before ? this.regionsOf(before) : []), ...(civ ? this.regionsOf(civ) : [])]) {
      this.#paint(region);
    }
    return true;
  }

  /** 0896: dims all land but the selected realm's. Returns whether anything changed. */
  spotlight(on: boolean): boolean {
    if (on === this.#spotlight) return false;
    this.#spotlight = on;
    for (let region = 1; region < this.#owner.length; region++) this.#paint(region);
    return true;
  }

  get spotlit(): boolean {
    return this.#spotlight;
  }

  #paint(region: number): void {
    const owner = this.#owner[region]!;
    const selected = owner !== 0 && owner === this.#selected;
    if (this.#spotlight && this.#selected && !selected) return this.#dim(region);
    const [r, g, b] = rgb(CIV_COLORS[this.#color[owner] ?? 0]![0]);
    const fade = this.#fades.get(region);
    // How much of the new color shows, and the old color under it as a plain tint.
    const t = fade && fade.start >= 0 ? Math.min(1, (this.#now - fade.start) / fade.ms) : fade ? 0 : 1;
    const old = fade?.owned ? TINT * (1 - t) : 0;
    const [or, og, ob] = fade?.from ?? [0, 0, 0];
    const began = this.#glows.get(region);
    const glow = began === undefined ? 0 : began < 0 ? GLOW : GLOW * Math.max(0, 1 - (this.#now - began) / GLOW_MS);
    for (let at = this.#start[region]!; at < this.#start[region + 1]!; at++) {
      const i = this.#cells[at]!;
      const border = owner !== 0 && this.#isBorder(i, owner, selected);
      const alpha = (owner === 0 ? 0 : border ? 1 : selected ? SELECTED_TINT : TINT) * t;
      const lift = border ? glow : 0;
      const [cr, cg, cb] = [r + (PR - r) * lift, g + (PG - g) * lift, b + (PB - b) * lift];
      this.pixels[i * 4] = Math.round(cr * alpha + or * old);
      this.pixels[i * 4 + 1] = Math.round(cg * alpha + og * old);
      this.pixels[i * 4 + 2] = Math.round(cb * alpha + ob * old);
      this.pixels[i * 4 + 3] = Math.round(255 * (alpha + old));
    }
  }

  #dim(region: number): void {
    for (let at = this.#start[region]!; at < this.#start[region + 1]!; at++) {
      const i = this.#cells[at]!;
      const alpha = this.#land[i] ? DIM : 0;
      this.pixels[i * 4] = Math.round(DR * alpha);
      this.pixels[i * 4 + 1] = Math.round(DG * alpha);
      this.pixels[i * 4 + 2] = Math.round(DB * alpha);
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
