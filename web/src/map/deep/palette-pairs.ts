import { CIV_COLORS, EVENT_COLORS, LABEL_INK, TERRAIN, rgb, type Rgb } from "../palette";

/** Main and dark color of each civ, then pairs of land shades for plants, stones and fields. */
export const PAIRS: readonly (readonly [Rgb, Rgb])[] = [
  ...CIV_COLORS.map(([main, dark]) => [rgb(main), rgb(dark)] as const),
  [TERRAIN[4]![1], TERRAIN[4]![0]], // forest
  [TERRAIN[4]![2], TERRAIN[4]![1]],
  [TERRAIN[5]![1], TERRAIN[5]![0]], // jungle
  [TERRAIN[5]![2], TERRAIN[5]![1]],
  [TERRAIN[9]![2], TERRAIN[9]![0]], // mountain
  [TERRAIN[2]![2], TERRAIN[2]![0]], // grassland
  [TERRAIN[3]![2], TERRAIN[3]![0]], // steppe
  [TERRAIN[6]![1], TERRAIN[3]![0]], // desert
  [TERRAIN[4]![2], TERRAIN[2]![1]], // young crops
  [TERRAIN[8]![1], TERRAIN[5]![2]], // snowy trees
  [rgb("#8E8476"), rgb("#635C53")], // paving
  [TERRAIN[3]![0], TERRAIN[9]![2]], // trodden earth
  ...EVENT_COLORS.map((color) => [rgb(color), rgb(LABEL_INK)] as const),
];

const first = CIV_COLORS.length;
export const SHADE = {
  forest: first, forestLight: first + 1, jungle: first + 2, jungleLight: first + 3, stone: first + 4, grass: first + 5,
  steppe: first + 6, desert: first + 7, crops: first + 8, snowy: first + 9, paving: first + 10, earth: first + 11,
  /** The color of event type 0. The others follow. */
  event: first + 12,
} as const;
