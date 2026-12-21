import { swirl } from "../map/deep/heights";
import { FIRST_LAND_BIOME } from "../map/palette";

/** How far fog reaches from the shore, in cells, on land and out to sea. */
export const FOG_REACH = 2;
/** Strongest fog, as alpha from 0 to 1. */
export const FOG_ALPHA = 0.34;

/** Cells within `FOG_REACH` of a shore, with how near they are (1 at the shore, falling outward). */
export function shoreCells(biome: Uint8Array, width: number, height: number): { cell: number; near: number }[] {
  const land = (x: number, y: number) => biome[y * width + (((x % width) + width) % width)]! >= FIRST_LAND_BIOME;
  const out: { cell: number; near: number }[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const here = land(x, y);
      let best = Infinity;
      for (let dy = -FOG_REACH; dy <= FOG_REACH; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -FOG_REACH; dx <= FOG_REACH; dx++) {
          if (land(x + dx, yy) !== here) best = Math.min(best, Math.max(Math.abs(dx), Math.abs(dy)));
        }
      }
      if (best <= FOG_REACH) out.push({ cell: y * width + x, near: 1 - (best - 1) / (FOG_REACH + 1) });
    }
  }
  return out;
}

/** Fog alpha for one shore cell at a time in seconds: banks roll in and burn off, drifting with the wind. */
export function fogAlpha(cell: number, near: number, width: number, time: number): number {
  const x = cell % width;
  const y = Math.floor(cell / width);
  const bank = swirl((x + time * 0.4) / 14, y / 10 + 300, width / 14);
  // Each stretch of coast has fog for part of the time only.
  const thick = Math.max(0, bank - 0.52) / 0.48;
  return Math.min(1, thick * 1.8) * near * FOG_ALPHA;
}
