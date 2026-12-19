/** The time of the year. The page makes it up for looks; the history only knows whole years. */
export interface Season {
  /** 0 is the start of spring in the north, a quarter turn later is midsummer. In radians. */
  angle: number;
  /** Warmer or colder than usual, from the climate of the world. */
  climate: number;
  on: boolean;
}

/** Real seconds for the seasons on the map to go round once. They are for looks only. */
export const SEASON_SECONDS = 96;

/** The season angle the map shows at a moment, in seconds since the page opened. */
export function seasonAngleAt(seconds: number): number {
  return (seconds / SEASON_SECONDS) * 2 * Math.PI + 0.6;
}

/** A quiet summer, for people who turned motion off. */
export const SUMMER = Math.PI * 0.42;

const smooth = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Snow, autumn and spring at a row of the map, each from 0 to 1. The same numbers as `seasonAt` in deep/shaders.ts.
 * `side` is 1 at the top of the map, 0 in the middle and -1 at the bottom. */
export function seasonAt({ angle, climate, on }: Season, side: number, height: number): [snow: number, autumn: number, spring: number] {
  if (!on) return [0, 0, 0];
  const far = Math.abs(side);
  const sun = Math.sin(angle) * Math.sign(side);
  const trend = Math.cos(angle) * Math.sign(side);
  const heat = 0.9 - 1.5 * far ** 1.2 + 0.75 * far * sun + climate - 0.045 * height;
  const felt = smooth(0.12, 0.34, far);
  return [1 - smooth(-0.22, 0.1, heat), smooth(0.25, 0.8, -trend) * felt, smooth(0.25, 0.8, trend) * felt];
}

/** What to call the season in the north. */
export function seasonName(angle: number): string {
  const part = ((angle / (2 * Math.PI)) % 1 + 1 + 1 / 8) % 1;
  return ["Spring", "Summer", "Autumn", "Winter"][Math.floor(part * 4)]!;
}
