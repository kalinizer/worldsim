import { scatter } from "./heights";
import { SHADE } from "./palette-pairs";
import { put, type Things } from "./towns";

const [GRASS, STEPPE, FOREST, JUNGLE, DESERT, TUNDRA, SNOW, MOUNTAIN] = [2, 3, 4, 5, 6, 7, 8, 9] as const;

interface Cells {
  width: number;
  height: number;
  biome: Uint8Array;
  flags: Uint8Array;
}

/** Trees, bushes and rocks of one square of the map. In each list the order is random,
 * so drawing only the first part thins everything out evenly. */
export function plantSquare(cells: Cells, left: number, top: number, side: number): Things {
  const found: { model: string; x: number; y: number; size: number; color: number; order: number }[] = [];
  const cold = (y: number) => Math.abs(y / cells.height - 0.5) > 0.27;
  for (let y = top; y < Math.min(cells.height, top + side); y++) {
    for (let x = left; x < Math.min(cells.width, left + side); x++) {
      const i = y * cells.width + x;
      if (cells.flags[i]! & 1) continue;
      for (let n = 0; n < 2; n++) {
        const chance = scatter(i, 11 + n);
        const kind = scatter(i, 21 + n);
        const add = (model: string, size: number, color: number) =>
          found.push({ model, color, size: size * (0.8 + 0.45 * scatter(i, 31 + n)), x: x + scatter(i, 41 + n), y: y + scatter(i, 51 + n), order: scatter(i, 61 + n) });
        switch (cells.biome[i]) {
          case FOREST:
            if (chance < 0.8) add(cold(y) !== kind < 0.12 ? "fir" : "oak", 1.05, kind < 0.4 ? SHADE.forestLight : SHADE.forest);
            break;
          case JUNGLE:
            if (chance < 0.9) add(kind < 0.25 ? "palm" : "oak", kind < 0.25 ? 1.35 : 1.25, kind < 0.5 ? SHADE.jungleLight : SHADE.jungle);
            break;
          case GRASS:
            if (chance < 0.05) add(kind < 0.5 ? "oak" : "bush", 0.95, SHADE.forestLight);
            break;
          case STEPPE:
            if (chance < 0.05) add(kind < 0.75 ? "bush" : "rock", kind < 0.75 ? 1 : 0.6, kind < 0.75 ? SHADE.grass : SHADE.stone);
            break;
          case DESERT:
            if (chance < 0.018) add(kind < 0.5 ? "cactus" : "rock", 0.8, kind < 0.5 ? SHADE.forest : SHADE.desert);
            break;
          case TUNDRA:
            if (chance < 0.09) add(kind < 0.7 ? "fir" : "rock", 0.8, kind < 0.7 ? SHADE.forest : SHADE.stone);
            break;
          case SNOW:
            if (chance < 0.06) add("fir", 0.8, SHADE.snowy);
            break;
          case MOUNTAIN:
            if (chance < 0.12) add(kind < 0.6 ? "rock" : "fir", kind < 0.6 ? 1.1 : 0.8, kind < 0.6 ? SHADE.stone : SHADE.forest);
            break;
        }
      }
    }
  }
  const things: Things = new Map();
  for (const { model, x, y, size, color, order } of found.sort((a, b) => a.order - b.order)) {
    put(things, model, { x, y, size, color, turn: order * 6.28, seed: scatter(Math.floor(x * 64), Math.floor(y * 64)) });
  }
  return things;
}
