import { COAST_FOAM, FIRST_LAND_BIOME, RIVER, TERRAIN, rgb, type Rgb } from "./palette";

export interface TerrainLayers {
  width: number;
  height: number;
  biome: Uint8Array;
  elevation: Uint8Array;
  flags: Uint8Array;
}

const RIVER_FLAG = 1;
/** The desert biome, from the contract. */
const DESERT = 6;
/** Height difference to the cell up and to the left that counts as a slope. */
const SLOPE = 2;
const FOAM = rgb(COAST_FOAM);
const WATER = rgb(RIVER);

/** Paints the land and sea as RGBA, one pixel per cell. `plain` leaves out light and foam, which the 3D view adds itself. */
export function paintTerrain({ width, height, biome, elevation, flags }: TerrainLayers, plain = false): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const isLand = (i: number) => biome[i]! >= FIRST_LAND_BIOME;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      // The world goes once around.
      const west = x > 0 ? i - 1 : i - 1 + width;
      const shades = TERRAIN[biome[i]!]!;
      let color: Rgb = shades[1];
      if (!isLand(i)) {
        const touchesLand =
          isLand(west) ||
          isLand(x + 1 < width ? i + 1 : i + 1 - width) ||
          (y > 0 && isLand(i - width)) ||
          (y + 1 < height && isLand(i + width));
        if (touchesLand && !plain) color = FOAM;
      } else if (flags[i]! & RIVER_FLAG) {
        color = WATER;
      } else if (!plain && y > 0 && isLand(west - width)) {
        const rise = elevation[i]! - elevation[west - width]!;
        if (rise >= SLOPE) color = shades[2];
        else if (rise <= -SLOPE) color = shades[0];
      }
      // 1009: sand dunes: a few cells of each desert row catch the light in long diagonal ridges.
      if (!plain && biome[i] === DESERT && !(flags[i]! & RIVER_FLAG) && (x * 2 + y * 3) % 7 === 0) color = shades[2];
      // 0068: where two land biomes meet, every other cell along the edge takes the neighbor's
      // color, so the border reads as a soft dither in palette colors only.
      if (!plain && isLand(i) && !(flags[i]! & RIVER_FLAG) && (x + y) % 2 === 0) {
        const east = x + 1 < width ? i + 1 : i + 1 - width;
        const other = biome[east]!;
        if (isLand(east) && other !== biome[i]! && !(flags[east]! & RIVER_FLAG)) color = TERRAIN[other]![1];
      }
      pixels[i * 4] = color[0];
      pixels[i * 4 + 1] = color[1];
      pixels[i * 4 + 2] = color[2];
      pixels[i * 4 + 3] = 255;
    }
  }
  // 0062: rivers grow wider downstream: a cell that carries the water of many cells above it
  // paints a second pixel of river beside it.
  if (!plain) {
    const flow = riverFlow(width, height, elevation, flags);
    for (let i = 0; i < flow.length; i++) {
      if (flow[i]! < WIDE_RIVER) continue;
      const x = i % width;
      const side = x + 1 < width ? i + 1 : i + 1 - width;
      const below = i + width < width * height ? i + width : -1;
      for (const next of [side, below]) {
        if (next < 0 || !isLand(next) || flags[next]! & RIVER_FLAG) continue;
        pixels[next * 4] = WATER[0];
        pixels[next * 4 + 1] = WATER[1];
        pixels[next * 4 + 2] = WATER[2];
        break;
      }
    }
  }
  return pixels;
}

/** River cells that carry at least this many cells of water are drawn two pixels wide. */
export const WIDE_RIVER = 24;

/** 0062: how many river cells drain through each river cell, itself included. Water runs from
 * each river cell to its lowest river neighbor that lies lower; cells with none are mouths. */
export function riverFlow(width: number, height: number, elevation: Uint8Array, flags: Uint8Array): Uint32Array {
  const flow = new Uint32Array(width * height);
  const cells: number[] = [];
  for (let i = 0; i < flags.length; i++) if (flags[i]! & RIVER_FLAG) cells.push(i);
  // Highest first, so every cell has all its water before it passes it on.
  cells.sort((a, b) => elevation[b]! - elevation[a]! || a - b);
  for (const i of cells) flow[i] = 1;
  for (const i of cells) {
    const x = i % width;
    const y = Math.floor(i / width);
    let best = -1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const ny = y + dy;
      if (ny < 0 || ny >= height) continue;
      const n = ny * width + ((x + dx + width) % width);
      if (!(flags[n]! & RIVER_FLAG) || elevation[n]! > elevation[i]!) continue;
      if (elevation[n]! === elevation[i]! && n < i) continue;
      if (best < 0 || elevation[n]! < elevation[best]!) best = n;
    }
    if (best >= 0 && best !== i) flow[best]! += flow[i]!;
  }
  return flow;
}
