import { FIRST_LAND_BIOME, OCEAN_DEEP, PAPER, rgb } from "../map/palette";

/** 0083, 0930, 0055: the steps of making the world, shown in turn before the first tribe. */
export const GENESIS = [
  { name: "Raising the land", ms: 1100 },
  { name: "Filling the seas", ms: 1000 },
  { name: "Growing the wilds", ms: 900 },
] as const;
export const GENESIS_MS = GENESIS.reduce((sum, step) => sum + step.ms, 0);

/** Which step shows at `ms` since the start, and how far into it (0 to 1), or null once done. */
export function genesisStep(ms: number): { step: number; t: number } | null {
  let start = 0;
  for (let step = 0; step < GENESIS.length; step++) {
    const { ms: length } = GENESIS[step]!;
    if (ms < start + length) return { step, t: Math.max(0, (ms - start) / length) };
    start += length;
  }
  return null;
}

const LIGHT = rgb(PAPER);
const SEA = rgb(OCEAN_DEEP);

/**
 * Paints one frame into `pixels` (RGBA, premultiplied). Step 0: a height map, the land rising out of the dark
 * as `t` grows. Step 1: the sea climbs over the low ground. Step 2: the picture fades so the real map shows.
 */
export function paintGenesis(pixels: Uint8Array, elevation: Uint8Array, biome: Uint8Array, step: number, t: number): void {
  for (let i = 0; i < elevation.length; i++) {
    const height = elevation[i]! / 255;
    const shown = step === 0 ? Math.min(1, Math.max(0, (t * 1.3 - (1 - height)) * 3)) : 1;
    const gray = 0.15 + 0.85 * height * shown;
    let color: readonly number[] = LIGHT.map((c) => c * gray);
    if (step >= 1 && biome[i]! < FIRST_LAND_BIOME) {
      // Deep water first, the shallows last.
      const drown = step === 1 ? Math.min(1, Math.max(0, (t * 1.4 - height) * 4)) : 1;
      color = color.map((c, k) => c * (1 - drown) + SEA[k]! * drown);
    }
    const alpha = step === 2 ? 1 - t : 1;
    const at = i * 4;
    for (let k = 0; k < 3; k++) pixels[at + k] = Math.round(color[k]! * alpha);
    pixels[at + 3] = Math.round(alpha * 255);
  }
}
