import { COAST_FOAM, FIRST_LAND_BIOME, RIVER, TERRAIN, rgb, type Rgb } from "./palette";

export interface TerrainLayers {
  width: number;
  height: number;
  biome: Uint8Array;
  elevation: Uint8Array;
  flags: Uint8Array;
}

const RIVER_FLAG = 1;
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
      const shades = TERRAIN[biome[i]!]!;
      let color: Rgb = shades[1];
      if (!isLand(i)) {
        const touchesLand =
          (x > 0 && isLand(i - 1)) ||
          (x + 1 < width && isLand(i + 1)) ||
          (y > 0 && isLand(i - width)) ||
          (y + 1 < height && isLand(i + width));
        if (touchesLand && !plain) color = FOAM;
      } else if (flags[i]! & RIVER_FLAG) {
        color = WATER;
      } else if (!plain && x > 0 && y > 0 && isLand(i - width - 1)) {
        const rise = elevation[i]! - elevation[i - width - 1]!;
        if (rise >= SLOPE) color = shades[2];
        else if (rise <= -SLOPE) color = shades[0];
      }
      pixels[i * 4] = color[0];
      pixels[i * 4 + 1] = color[1];
      pixels[i * 4 + 2] = color[2];
      pixels[i * 4 + 3] = 255;
    }
  }
  return pixels;
}
