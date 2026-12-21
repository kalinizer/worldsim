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

/** 0265: a ghost town, a grey husk of empty houses, 8x8. 3 stone, 8 dark earth, 1 ink. */
export const GHOST_TOWN: readonly string[] = ["........", "..3..3..", ".383.383", ".3.3.3.3", "33333333", "3.83.8.3", "3.33.333", "88888888"];

/** Years a ghost town stands before the land swallows it. */
export const GHOST_YEARS = 120;

/** The `state` bit for sickness in a region, from the contract's land states. */
export const PLAGUE = 2;

/** Towns that ended this year in a sick region: they stand on as ghost towns. */
export function plagueGhosts(fallen: readonly Settlement[], state: ArrayLike<number>): Settlement[] {
  return fallen.filter((town) => ((state[town.region] ?? 0) & PLAGUE) !== 0);
}
