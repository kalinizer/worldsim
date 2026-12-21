import type { Settlement } from "../contract";

/** 0261: three frames of a building falling in, 8x8. 1 ink, 3 stone, 4 sand, 8 dark earth. */
export const COLLAPSE: readonly (readonly string[])[] = [
  ["..1111..", ".133331.", ".131131.", ".133331.", ".131131.", ".133331.", ".133331.", "11111111"],
  ["........", "...11...", ".11331..", ".1331131", ".13.1331", "..13331.", ".133431.", "11111111"],
  ["........", "........", "........", "....3...", "..3.4.3.", ".34343..", "3488843.", "88888888"],
];

/** How long each frame shows, in ms. */
export const COLLAPSE_FRAME_MS = 260;

/** Towns that ended in the year shown: those whose fall the map should play. */
export function fallenThisYear(settlements: readonly Settlement[], year: number): Settlement[] {
  return settlements.filter((town) => town.endedYear !== null && town.endedYear === year);
}
