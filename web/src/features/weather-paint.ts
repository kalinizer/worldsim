import { scatter, swirl } from "../map/deep/heights";
import { CIV_COLORS, FIRST_LAND_BIOME, TERRAIN, rgb } from "../map/palette";
import { seasonAt, type Season } from "../map/season";

const [GRASS, FOREST, JUNGLE, DESERT, SNOW] = [2, 4, 5, 6, 8] as const;
const WHITE = TERRAIN[SNOW]![1];
const AUTUMN = [CIV_COLORS[2], CIV_COLORS[3], CIV_COLORS[1]].map(([color]) => rgb(color));
const FRESH = TERRAIN[FOREST]![2];
/** How strongly snow, autumn and spring cover a pixel. */
const ALPHA = { snow: 0.82, autumn: 0.5, spring: 0.3 } as const;

/** Snow and leaves on the flat map, one whole map pixel at a time. */
export class SeasonPaint {
  readonly pixels: Uint8Array<ArrayBuffer>;
  readonly #height: number;
  /** Land pixels that have seasons, with their biome, height and a number from 0 to 255. */
  readonly #cells: { cell: number; biome: number; rise: number; order: number }[][] = [];

  constructor(width: number, height: number, biome: Uint8Array, elevation: Uint8Array) {
    this.#height = height;
    this.pixels = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
      const row: { cell: number; biome: number; rise: number; order: number }[] = [];
      for (let x = 0; x < width; x++) {
        const cell = y * width + x;
        const kind = biome[cell]!;
        if (kind < FIRST_LAND_BIOME || kind === JUNGLE || kind === DESERT || kind === SNOW) continue;
        // Neighbors in groups of 3 x 3 change at about the same time, so snow lies in patches.
        const order = 0.55 * swirl(x / 16, y / 16, width / 16) + 0.25 * swirl(x / 3 + 900, y / 3, width / 3) + 0.2 * scatter(cell, 5);
        row.push({ cell, biome: kind, rise: 13 * (Math.max(0, elevation[cell]! - 100) / 155) ** 1.6, order });
      }
      this.#cells.push(row);
    }
  }

  paint(season: Season): void {
    const { pixels } = this;
    pixels.fill(0);
    const set = (cell: number, color: readonly [number, number, number], alpha: number) => {
      const at = cell * 4;
      for (let k = 0; k < 3; k++) pixels[at + k] = Math.round(color[k]! * alpha);
      pixels[at + 3] = Math.round(alpha * 255);
    };
    for (let y = 0; y < this.#height; y++) {
      const side = 1 - (2 * (y + 0.5)) / this.#height;
      const high = seasonAt(season, side, 13);
      if (high[0] === 0 && high[1] === 0 && high[2] === 0) continue;
      const steps = Array.from({ length: 14 }, (_, rise) => seasonAt(season, side, rise));
      for (const { cell, biome, rise, order } of this.#cells[y]!) {
        const [snow, autumn, spring] = steps[Math.min(13, Math.round(rise))]!;
        if (snow > order * 0.94 + 0.04) set(cell, WHITE, ALPHA.snow);
        else if (biome !== FOREST && biome !== GRASS) continue;
        else if (autumn > order) set(cell, AUTUMN[Math.floor(scatter(cell, 6) * 3)]!, biome === FOREST ? ALPHA.autumn : ALPHA.autumn * 0.4);
        else if (spring > order) set(cell, FRESH, ALPHA.spring);
      }
    }
  }
}
