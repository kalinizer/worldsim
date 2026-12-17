import { FIRST_LAND_BIOME } from "../palette";

/** Height of the highest peaks, in cells. */
export const TOP = 13;
const MOUNTAIN = 9;
const RIVER_FLAG = 1;
/** Land rises from the beach over this many cells. */
const BEACH = [0.12, 0.4, 0.7, 0.9] as const;
const COARSE = 12;
/** The steepest climb from one cell to the next. Anything steeper turns into a black wall that hides towns. */
const STEEPEST = 0.85;

/** A number from 0 to 1 that depends only on the two whole numbers. For looks, never for history. */
export function scatter(a: number, b: number): number {
  let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x5bd1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Smooth ups and downs between 0 and 1. */
export function swirl(x: number, y: number): number {
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [fx, fy] = [ease(x - x0), ease(y - y0)];
  const row = (gy: number) => scatter(x0 * 7919 + gy, 3) * (1 - fx) + scatter((x0 + 1) * 7919 + gy, 3) * fx;
  return row(y0) * (1 - fy) + row(y0 + 1) * fy;
}

interface Cells {
  width: number;
  height: number;
  biome: Uint8Array;
  elevation: Uint8Array;
  flags: Uint8Array;
}

/** How high the land is, measured in cells. The sea is at 0. */
export class Heights {
  /** One height per cell corner: (width + 1) x (height + 1). */
  readonly corners: Float32Array<ArrayBuffer>;
  readonly width: number;
  readonly height: number;
  readonly #coarse: Float32Array;
  readonly #across: number;

  constructor({ width, height, biome, elevation, flags }: Cells) {
    this.width = width;
    this.height = height;
    const size = width * height;
    const land = (i: number) => biome[i]! >= FIRST_LAND_BIOME;
    const shore = stepsFromSea(width, height, land);
    const raw = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      if (!land(i)) continue;
      const part = Math.max(0, elevation[i]! - 100) / 155;
      let rise = 0.5 + TOP * part ** 1.6;
      if (biome[i] === MOUNTAIN) rise *= 0.62 + 0.7 * swirl((i % width) / 5, Math.floor(i / width) / 5) + 0.22 * scatter(i, 7);
      raw[i] = rise * (BEACH[shore[i]! - 1] ?? 1);
    }
    wearDown(raw, width, height);
    const row = width + 1;
    this.corners = new Float32Array(row * (height + 1));
    for (let y = 0; y <= height; y++) {
      for (let x = 0; x <= width; x++) {
        let [sum, wet, river] = [0, false, false];
        for (const [cx, cy] of [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]] as const) {
          const i = Math.min(height - 1, Math.max(0, cy)) * width + Math.min(width - 1, Math.max(0, cx));
          if (!land(i)) wet = true;
          if (flags[i]! & RIVER_FLAG) river = true;
          sum += raw[i]!;
        }
        this.corners[y * row + x] = wet ? 0 : Math.max(0.1, sum / 4 - (river ? 0.2 : 0));
      }
    }

    // A smooth version for the camera, so it does not bob over every hill.
    this.#across = Math.ceil(width / COARSE) + 1;
    const down = Math.ceil(height / COARSE) + 1;
    this.#coarse = new Float32Array(this.#across * down);
    for (let gy = 0; gy < down; gy++) {
      for (let gx = 0; gx < this.#across; gx++) {
        let [sum, count] = [0, 0];
        for (let y = (gy - 1) * COARSE; y < (gy + 1) * COARSE; y += 3) {
          for (let x = (gx - 1) * COARSE; x < (gx + 1) * COARSE; x += 3) {
            if (x < 0 || y < 0 || x >= width || y >= height) continue;
            sum += raw[y * width + x]!;
            count++;
          }
        }
        this.#coarse[gy * this.#across + gx] = count ? sum / count : 0;
      }
    }
  }

  at(x: number, y: number): number {
    return bilinear(this.corners, this.width + 1, x, y);
  }

  /** The height of the country around a spot. */
  swell(x: number, y: number): number {
    return bilinear(this.#coarse, this.#across, x / COARSE, y / COARSE);
  }
}

/** Lowers peaks until no slope is steeper than allowed: once from the top left, once from the bottom right. */
function wearDown(raw: Float32Array, width: number, height: number): void {
  const slant = STEEPEST * Math.SQRT2;
  const lower = (i: number, n: number, climb: number) => {
    if (raw[i]! > raw[n]! + climb) raw[i] = raw[n]! + climb;
  };
  for (const way of [1, -1]) {
    const [first, last] = way > 0 ? [0, raw.length] : [raw.length - 1, -1];
    for (let i = first; i !== last; i += way) {
      const [x, y] = [i % width, Math.floor(i / width)];
      const [left, right] = [x > 0, x + 1 < width];
      const behind = y - way;
      if (way > 0 ? left : right) lower(i, i - way, STEEPEST);
      if (behind < 0 || behind >= height) continue;
      lower(i, behind * width + x, STEEPEST);
      if (left) lower(i, behind * width + x - 1, slant);
      if (right) lower(i, behind * width + x + 1, slant);
    }
  }
}

function bilinear(values: Float32Array, row: number, x: number, y: number): number {
  const rows = values.length / row;
  const cx = Math.min(row - 1.001, Math.max(0, x));
  const cy = Math.min(rows - 1.001, Math.max(0, y));
  const [x0, y0] = [Math.floor(cx), Math.floor(cy)];
  const [fx, fy] = [cx - x0, cy - y0];
  const i = y0 * row + x0;
  return (values[i]! * (1 - fx) + values[i + 1]! * fx) * (1 - fy) + (values[i + row]! * (1 - fx) + values[i + row + 1]! * fx) * fy;
}

/** 0 in the sea, 1 on the beach, and so on up to 5. */
function stepsFromSea(width: number, height: number, land: (i: number) => boolean): Uint8Array {
  const far = BEACH.length + 1;
  const steps = Uint8Array.from({ length: width * height }, (_, i) => (land(i) ? far : 0));
  for (let round = 1; round < far; round++) {
    for (let i = 0; i < steps.length; i++) {
      if (steps[i] !== far) continue;
      const x = i % width;
      const near = (x > 0 && steps[i - 1] === round - 1) || (x + 1 < width && steps[i + 1] === round - 1) ||
        (i >= width && steps[i - width] === round - 1) || (i + width < steps.length && steps[i + width] === round - 1);
      if (near) steps[i] = round;
    }
  }
  return steps;
}
