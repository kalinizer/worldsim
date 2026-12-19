/**
 * 0267 and 0209: a work under construction in four steps, 12 x 12, palette colors only.
 * 3 stone, 8 dark stone, 4 pale timber, h brown timber, 1 ink. Owner colors are not used,
 * so a building site reads the same for every people.
 */
export const BUILDING_STAGES = {
  /** Footings and a pile of stone. */
  foundation: [
    "............",
    "............",
    "............",
    "............",
    "............",
    "............",
    "............",
    "........33..",
    ".......3833.",
    ".1........1.",
    ".83838383838",
    ".88888888888",
  ],
  /** Walls half up inside scaffolding. */
  frame: [
    "............",
    "............",
    "............",
    ".h........h.",
    ".hhhhhhhhhh.",
    ".h........h.",
    ".h3838383.h.",
    ".hhhhhhhhhh.",
    ".h33333333h.",
    ".h38383838h.",
    ".h33333333h.",
    ".88888888888",
  ],
  /** Timber roof going on, scaffolding still up. */
  roof: [
    "............",
    ".....44.....",
    "....4hh4....",
    "...4hhhh4...",
    "..4hhhhhh4..",
    ".h44444444h.",
    ".h3833383.h.",
    ".hhhhhhhhhh.",
    ".h33313333h.",
    ".h38313838h.",
    ".h33313333h.",
    ".88888888888",
  ],
  /** Done: the scaffolding comes down. The finished work then shows as its own site. */
  done: [
    "............",
    ".....11.....",
    "....1881....",
    "...188881...",
    "..18888881..",
    "..18888881..",
    "..13833381..",
    "..13333331..",
    "..13313331..",
    "..13313831..",
    "..13313331..",
    ".88888888888",
  ],
} as const;

export type BuildingStage = keyof typeof BUILDING_STAGES;

/** Which of the four steps a work is at, from how far along it is. */
export function stageOf(startYear: number, finishYear: number, year: number): BuildingStage {
  if (year >= finishYear) return "done";
  const length = Math.max(1, finishYear - startYear);
  const done = (year - startYear) / length;
  if (done >= 1) return "done";
  if (done >= 2 / 3) return "roof";
  if (done >= 1 / 3) return "frame";
  return "foundation";
}
