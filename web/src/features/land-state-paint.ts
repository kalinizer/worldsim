import { LAND } from "../contract";
import { rgb, TERRAIN, type Rgb } from "../map/palette";

/** Every color here is listed in docs/art-direction.md. */
const DESERT = TERRAIN[6]!;
const SNOW = TERRAIN[8]!;
const STONE = rgb("#8E8476");
const DARK_STONE = rgb("#635C53");
const SHALLOW = TERRAIN[1]![1];
const FOAM = rgb("#8FAAB0");
const VIOLET = rgb("#7457A8");
const VIOLET_DARK = rgb("#513D76");
const WAR = rgb("#D2573F");
const FALLOUT = rgb("#A8B84A");
const SMOG = rgb("#6B6459");

export const SMOG_FRAMES = 8;
/** The order bits are painted in. Later ones cover earlier ones where both have a speck. Revolt and smog have their own layers. */
export const PAINT_ORDER = [LAND.flooded, LAND.frozen, LAND.drought, LAND.plague, LAND.ash, LAND.fallout] as const;
export const LABELS: readonly (readonly [number, string])[] = [
  [LAND.drought, "Drought"],
  [LAND.plague, "Plague"],
  [LAND.frozen, "Frozen"],
  [LAND.flooded, "Flooded"],
  [LAND.smog, "Smog"],
  [LAND.fallout, "Fallout"],
  [LAND.revolt, "Revolt"],
  [LAND.ash, "Ash"],
];

/** The words for a region's bits. Nothing beyond what the bits say. */
export function describe(bits: number): string {
  const words = LABELS.filter(([bit]) => bits & bit).map(([, name]) => name);
  return words.map((word, i) => (i === 0 ? word : word.toLowerCase())).join(", ");
}

/** The same number for the same cell and salt, always. */
export function hash(i: number, salt: number): number {
  let x = (i ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

/** Pixel art for the land states, as premultiplied RGBA. Only regions whose bits changed are painted again. */
export class LandPaint {
  /** Drought, frost, floods, plague, ash and fallout. */
  readonly ground: Uint8Array<ArrayBuffer>;
  /** Two looks of the revolt fires. */
  readonly fireA: Uint8Array<ArrayBuffer>;
  readonly fireB: Uint8Array<ArrayBuffer>;
  /** Smog drifting over the land, a few shifted copies. Made when the first smog appears. */
  smog: Uint8Array<ArrayBuffer>[] | null = null;
  readonly #cells: Uint32Array[];
  readonly #last: Uint8Array;

  constructor(
    readonly width: number,
    readonly height: number,
    readonly biome: Uint8Array,
    readonly cellRegion: Uint16Array,
    readonly regionCount: number,
  ) {
    const size = width * height * 4;
    this.ground = new Uint8Array(size);
    this.fireA = new Uint8Array(size);
    this.fireB = new Uint8Array(size);
    const counts = new Uint32Array(regionCount + 1);
    for (let i = 0; i < cellRegion.length; i++) {
      const r = cellRegion[i]!;
      if (r < regionCount && biome[i]! >= 2) counts[r + 1]!++;
    }
    for (let r = 0; r < regionCount; r++) counts[r + 1]! += counts[r]!;
    const fill = counts.slice();
    const all = new Uint32Array(counts[regionCount]!);
    for (let i = 0; i < cellRegion.length; i++) {
      const r = cellRegion[i]!;
      if (r < regionCount && biome[i]! >= 2) all[fill[r]!++] = i;
    }
    this.#cells = Array.from({ length: regionCount }, (_, r) => all.subarray(counts[r]!, counts[r + 1]!));
    this.#last = new Uint8Array(regionCount);
  }

  /** Paints the regions whose bits differ from the last call. Returns them. */
  sync(state: Uint8Array): number[] {
    const changed: number[] = [];
    const count = Math.min(this.regionCount, state.length);
    for (let r = 0; r < count; r++) {
      if (state[r] === this.#last[r]) continue;
      this.paintRegion(r, state[r]!);
      this.#last[r] = state[r]!;
      changed.push(r);
    }
    return changed;
  }

  /** Clears one region and paints all its bits. */
  paintRegion(region: number, bits: number): void {
    const cells = this.#cells[region];
    if (!cells) return;
    if (bits & LAND.smog && !this.smog) {
      this.smog = Array.from({ length: SMOG_FRAMES }, () => new Uint8Array(this.ground.length));
    }
    for (const i of cells) {
      const o = i * 4;
      this.ground.fill(0, o, o + 4);
      this.fireA.fill(0, o, o + 4);
      this.fireB.fill(0, o, o + 4);
      if (this.smog) for (const frame of this.smog) frame.fill(0, o, o + 4);
    }
    if (!bits) return;
    for (const bit of PAINT_ORDER) if (bits & bit) this.#paint(bit, cells, region);
    if (bits & LAND.revolt) this.#fires(cells, region);
    if (bits & LAND.smog) this.#smog(cells);
  }

  #near(i: number, region: number, dx: number, dy: number): boolean {
    const x = (i % this.width) + dx;
    const y = Math.floor(i / this.width) + dy;
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
    return this.cellRegion[y * this.width + x] !== region;
  }

  /** 0 on the region's edge, 1 next to it, 2 further in. */
  #depth(i: number, region: number): number {
    if (this.#near(i, region, 1, 0) || this.#near(i, region, -1, 0) || this.#near(i, region, 0, 1) || this.#near(i, region, 0, -1)) return 0;
    if (this.#near(i, region, 2, 0) || this.#near(i, region, -2, 0) || this.#near(i, region, 0, 2) || this.#near(i, region, 0, -2)) return 1;
    return 2;
  }

  #paint(bit: number, cells: Uint32Array, region: number): void {
    const g = this.ground;
    for (const i of cells) {
      const r = hash(i, bit) % 1000;
      const q = hash(i, bit + 1000) % 100;
      const b = this.biome[i]!;
      switch (bit) {
        case LAND.drought: {
          // Cracks: short two-cell lines of dark specks, and pale dust between them.
          const dry = b === 3 || b === 6 || b === 9;
          if (r < 70) {
            put(g, i, dry ? STONE : DESERT[0], 215);
            const next = q < 50 ? i + 1 : i + this.width;
            if (this.cellRegion[next] === region && this.biome[next]! >= 2) put(g, next, dry ? STONE : DESERT[0], 180);
          } else if (r < 260) put(g, i, DESERT[q < 50 ? 1 : 2], 190);
          break;
        }
        case LAND.frozen: {
          const depth = this.#depth(i, region);
          const chance = depth === 0 ? 220 : depth === 1 ? 480 : 880;
          if (r < chance) put(g, i, SNOW[q < 20 ? 0 : q < 60 ? 1 : 2], depth === 0 ? 200 : 235);
          break;
        }
        case LAND.flooded: {
          if (r < 40) put(g, i, FOAM, 230);
          else if (r < 140) break;
          else put(g, i, SHALLOW, q < 25 ? 120 : 165);
          break;
        }
        case LAND.ash: {
          if (r < 260) put(g, i, DARK_STONE, 245);
          else if (r < 860) put(g, i, DARK_STONE, q < 50 ? 185 : 130);
          break;
        }
        case LAND.fallout: {
          put(g, i, DARK_STONE, 70);
          if (r < 150) put(g, i, FALLOUT, 235);
          else if (r < 240) put(g, i, FALLOUT, 130);
          break;
        }
        case LAND.plague: {
          if (r < 55) put(g, i, VIOLET, 225);
          else if (r < 80) put(g, i, VIOLET_DARK, 200);
          break;
        }
      }
    }
  }

  #fires(cells: Uint32Array, region: number): void {
    for (const i of cells) {
      const r = hash(i, 64) % 1000;
      if (r < 110 && r % 4 === 0) {
        // Embers that stay, and flames that flicker between the two looks.
        put(this.fireA, i, WAR, 110);
        put(this.fireB, i, WAR, 110);
      } else if (r < 24) {
        put(this.fireA, i, WAR, 245);
        put(this.fireB, i, WAR, 140);
        const side = (i + 1) % this.width === 0 ? i + 1 - this.width : i + 1;
        if (this.cellRegion[side] === region && this.biome[side]! >= 2) {
          put(this.fireA, side, WAR, 170);
          put(this.fireB, side, WAR, 245);
        }
        const up = i - this.width;
        if (up >= 0 && this.cellRegion[up] === region && this.biome[up]! >= 2) put(this.fireB, up, WAR, 230);
      }
    }
  }

  #smog(cells: Uint32Array): void {
    const frames = this.smog!;
    for (const i of cells) {
      const x = i % this.width;
      const y = Math.floor(i / this.width);
      for (let f = 0; f < SMOG_FRAMES; f++) {
        const big = hash(Math.floor((x + f) / 7) + Math.floor((y + (f >> 1)) / 7) * 4096, 91) % 100 < 36 ? 2 : 0;
        const small = hash(Math.floor((x + f) / 3) + Math.floor((y + (f >> 1)) / 3) * 4096, 92) % 100 < 34 ? 1 : 0;
        const level = big + small;
        if (level) put(frames[f]!, i, SMOG, [0, 26, 52, 84][level]!);
      }
    }
  }
}

/** Writes one cell as premultiplied RGBA. */
export function put(buffer: Uint8Array, cell: number, [r, g, b]: Rgb, alpha: number): void {
  const o = cell * 4;
  buffer[o] = Math.round((r * alpha) / 255);
  buffer[o + 1] = Math.round((g * alpha) / 255);
  buffer[o + 2] = Math.round((b * alpha) / 255);
  buffer[o + 3] = alpha;
}
