import { across, wrap } from "../map/round";
/** Night and city lights, as plain functions and one painter that needs no browser. */

export type Setting = "auto" | "always" | "off";
export const SETTINGS: readonly Setting[] = ["auto", "always", "off"];
export const SETTING_LABEL: Record<Setting, string> = { auto: "Auto", always: "Always", off: "Off" };
const KEY = "night-lights";

export function nextSetting(now: Setting): Setting {
  return SETTINGS[(SETTINGS.indexOf(now) + 1) % SETTINGS.length]!;
}

/** The saved setting. Storage can be missing or blocked, then Auto. */
export function readSetting(storage?: Pick<Storage, "getItem">): Setting {
  try {
    const value = (storage ?? localStorage).getItem(KEY);
    return SETTINGS.find((s) => s === value) ?? "auto";
  } catch {
    return "auto";
  }
}

export function saveSetting(setting: Setting, storage?: Pick<Storage, "setItem">): void {
  try {
    (storage ?? localStorage).setItem(KEY, setting);
  } catch {
    // The setting then lasts until the page closes.
  }
}

// ---- The band of night ----

/** One day and night cycle, in milliseconds of running time. */
export const DAY_MS = 60_000;
/** Darkest the night gets. Lower than the first plan (0.62) so dark map labels stay readable, see the tests. */
export const NIGHT_ALPHA = 0.4;
/** Night steps above day. Four flat steps make the edge of the band. */
export const NIGHT_STEPS = 4;
/** Lights show from this step on. */
export const LIGHT_STEP = 2;
/** Where each step starts, as the distance from the middle of the night, in map widths. */
const EDGES = [0.12, 0.17, 0.22, 0.27] as const;

/** Night step 0 to 4 at a distance from the middle of the night (in map widths, 0 to 0.5). */
export function stepAtDistance(distance: number): number {
  for (let i = 0; i < EDGES.length; i++) if (distance < EDGES[i]!) return NIGHT_STEPS - i;
  return 0;
}

/** How many whole cells the pattern has moved at this time. It runs westward, once round per day. */
export function bandShift(ms: number, width: number): number {
  const part = (((ms % DAY_MS) + DAY_MS) % DAY_MS) / DAY_MS;
  return Math.floor(part * width) % width;
}

/** Column of the middle of the night. */
export function bandCenter(ms: number, width: number): number {
  return (((width >> 1) - bandShift(ms, width)) % width + width) % width;
}

/** The night steps around the circle of the world, the middle of the night at half the width. */
export function bandPattern(width: number): Uint8Array {
  const out = new Uint8Array(width);
  for (let i = 0; i < width; i++) {
    const d = Math.abs(i - (width >> 1)) / width;
    out[i] = stepAtDistance(Math.min(d, 1 - d));
  }
  return out;
}

/** Night step of one column at a time. */
export function bandStep(x: number, ms: number, width: number): number {
  return bandPattern(width)[(x + bandShift(ms, width)) % width]!;
}

/** Column runs [from, to) where the night is deep enough for lights, for this time. */
export function lightRuns(ms: number, width: number): [number, number][] {
  const pattern = bandPattern(width);
  let first = -1;
  let last = -1;
  for (let i = 0; i < width; i++)
    if (pattern[i]! >= LIGHT_STEP) {
      if (first < 0) first = i;
      last = i;
    }
  if (first < 0) return [];
  const start = (((first - bandShift(ms, width)) % width) + width) % width;
  const length = last - first + 1;
  if (start + length <= width) return [[start, start + length]];
  return [[start, width], [0, start + length - width]];
}

// ---- Lights ----

export const LIT_ABOVE = 90;
export const LIT_AGE = 4;
export const LINE_AGE = 6;
export const LINE_FROM_STEP = 4;
/** Lines only join a town to its nearest neighbors, or they would fill the land. */
const LINE_REACH = 40;
const LINES_EACH = 2;
const SCATTER = [0, 0, 0.02, 0.04, 0.06, 0.09, 0.13, 0.18] as const;
const TOWN = [0, 0, 0.1, 0.16, 0.22, 0.3, 0.38, 0.46] as const;
const BLOCK = 10;
export const LIGHT: readonly [number, number, number, number] = [0xff, 0xd9, 0x8a, 255];

export function hash32(n: number): number {
  let h = (n ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
  return (h ^ (h >>> 15)) >>> 0;
}

const unit = (n: number): number => hash32(n) / 4294967296;

/** Brightness step 0 to 7 from development 0 to 255. */
export function brightness(development: number): number {
  return Math.min(7, development >> 5);
}

/** The brightness step of a region, or -1 for dark: tribal and medieval lands, poor regions and fallout. */
export function regionStep(development: number, age: number, fallout: boolean): number {
  return !fallout && age >= LIT_AGE && development > LIT_ABOVE ? brightness(development) : -1;
}

/** Whether this cell of a region with this step is lit. (cx, cy) is the settlement. */
export function cellLit(x: number, y: number, width: number, step: number, cx: number, cy: number): boolean {
  if (step < 0) return false;
  const dx = across(cx, x, width);
  const dy = y - cy;
  if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) return true;
  const near = 1 / (1 + (dx * dx + dy * dy) / (16 + 2 * step) ** 2);
  if (unit(y * width + x) < SCATTER[step]! * near) return true;
  // Small towns on a loose grid: one anchor per block, a dot or a little cross.
  const bx = Math.floor(x / BLOCK);
  const by = Math.floor(y / BLOCK);
  const a = hash32(bx * 7919 + by * 104729 + 17);
  const ax = bx * BLOCK + 1 + (a % 8);
  const ay = by * BLOCK + 1 + ((a >> 8) % 8);
  if (unit(a) >= TOWN[step]! * (0.35 + 0.65 * near)) return false;
  const away = Math.abs(x - ax) + Math.abs(y - ay);
  return away === 0 || (step >= 4 && away === 1);
}

/** What the painter needs to know about each region at one moment. */
export interface RegionLook {
  /** Brightness step, or -1 for dark. */
  step: number;
  /** The owner is old enough for lines of lights between regions. */
  linked: boolean;
  /** Cell of one large settlement in a dark region, or -1. */
  ember: number;
}

const bresenham = (x0: number, y0: number, x1: number, y1: number): number[][] => {
  const out: number[][] = [];
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  let err = dx + dy;
  for (let x = x0, y = y0; ; ) {
    out.push([x, y]);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
  return out;
}

/** The lights texture: RGBA, light cells opaque, everything else clear. Repaints only regions whose look changed. */
export class LightPaint {
  readonly pixels: Uint8Array<ArrayBuffer>;
  readonly #width: number;
  readonly #cellRegion: Uint16Array;
  readonly #land: Uint8Array;
  readonly #starts: Uint32Array;
  readonly #cells: Uint32Array;
  readonly #centers: readonly { x: number; y: number }[];
  readonly #partners: [number, number][][];
  readonly #looks: RegionLook[];
  readonly #counts: Uint8Array;
  readonly #linesOn = new Set<number>();

  constructor(width: number, height: number, cellRegion: Uint16Array, land: Uint8Array, centers: readonly { x: number; y: number }[]) {
    this.#width = width;
    this.#cellRegion = cellRegion;
    this.#land = land;
    this.#centers = centers;
    this.pixels = new Uint8Array(width * height * 4);
    this.#counts = new Uint8Array(width * height);
    const n = centers.length;
    this.#looks = centers.map(() => ({ step: -1, linked: false, ember: -1 }));
    // Cells of each region, land only, by counting.
    const starts = new Uint32Array(n + 1);
    for (let i = 0; i < width * height; i++) if (land[i] && cellRegion[i]! < n) starts[cellRegion[i]! + 1]!++;
    for (let r = 0; r < n; r++) starts[r + 1]! += starts[r]!;
    const fill = starts.slice(0, n);
    this.#cells = new Uint32Array(starts[n]!);
    for (let i = 0; i < width * height; i++) if (land[i] && cellRegion[i]! < n) this.#cells[fill[cellRegion[i]!]!++] = i;
    this.#starts = starts;
    this.#partners = centers.map(() => []);
    const joined = new Set<number>();
    for (let a = 0; a < n; a++) {
      const near: [number, number][] = [];
      for (let b = 0; b < n; b++) {
        const away = Math.hypot(across(centers[a]!.x, centers[b]!.x, width), centers[a]!.y - centers[b]!.y);
        if (b !== a && away <= LINE_REACH) near.push([away, b]);
      }
      near.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      for (const [, b] of near.slice(0, LINES_EACH)) {
        const key = Math.min(a, b) * 65536 + Math.max(a, b);
        if (joined.has(key)) continue;
        joined.add(key);
        this.#partners[a]!.push([b, key]);
        this.#partners[b]!.push([a, key]);
      }
    }
  }

  /** Lit cells now, for tests. */
  count(): number {
    let n = 0;
    for (let i = 3; i < this.pixels.length; i += 4) if (this.pixels[i]) n++;
    return n;
  }

  #own(cell: number): boolean {
    const r = this.#cellRegion[cell]!;
    const look = this.#looks[r];
    if (!look) return false;
    if (look.ember === cell) return true;
    const c = this.#centers[r]!;
    return cellLit(cell % this.#width, Math.floor(cell / this.#width), this.#width, look.step, c.x, c.y);
  }

  #set(cell: number): void {
    const on = this.#counts[cell]! > 0 || this.#own(cell);
    const at = cell * 4;
    for (let k = 0; k < 4; k++) this.pixels[at + k] = on ? LIGHT[k]! : 0;
  }

  #lineCells(key: number): number[] {
    const a = this.#centers[Math.floor(key / 65536)]!;
    const b = this.#centers[key % 65536]!;
    const out: number[] = [];
    bresenham(a.x, a.y, a.x + across(a.x, b.x, this.#width), b.y).forEach(([x, y], i) => {
      const cell = y! * this.#width + wrap(x!, this.#width);
      // Dotted: two of three cells, and a few holes, so it reads as a road of villages.
      if (this.#land[cell] && i % 3 !== 2 && unit(cell + 77) < 0.8) out.push(cell);
    });
    return out;
  }

  /** Paints what changed since the last call and returns how many regions it repainted. */
  sync(looks: readonly RegionLook[]): number {
    const changed: number[] = [];
    for (let r = 0; r < this.#looks.length; r++) {
      const was = this.#looks[r]!;
      const now = looks[r] ?? { step: -1, linked: false, ember: -1 };
      if (was.step === now.step && was.linked === now.linked && was.ember === now.ember) continue;
      this.#looks[r] = { step: now.step, linked: now.linked, ember: now.ember };
      changed.push(r);
    }
    for (const r of changed) for (let i = this.#starts[r]!; i < this.#starts[r + 1]!; i++) this.#set(this.#cells[i]!);
    for (const r of changed)
      for (const [other, key] of this.#partners[r]!) {
        const a = this.#looks[r]!;
        const b = this.#looks[other]!;
        const on = a.linked && b.linked && a.step >= LINE_FROM_STEP && b.step >= LINE_FROM_STEP;
        if (on === this.#linesOn.has(key)) continue;
        if (on) this.#linesOn.add(key);
        else this.#linesOn.delete(key);
        for (const cell of this.#lineCells(key)) {
          this.#counts[cell] = this.#counts[cell]! + (on ? 1 : -1);
          this.#set(cell);
        }
      }
    return changed.length;
  }
}

// ---- Contrast of dark map labels at night ----

const channel = (v: number): number => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = (c: readonly number[]): number => 0.2126 * channel(c[0]!) + 0.7152 * channel(c[1]!) + 0.0722 * channel(c[2]!);

/** Contrast of ink on land after the night color lies over it at this alpha. */
export function inkContrast(ink: readonly number[], land: readonly number[], night: readonly number[], alpha: number): number {
  const under = land.map((v, i) => v * (1 - alpha) + night[i]! * alpha);
  const [a, b] = [luminance(ink), luminance(under)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
