/** 0927: one turn of the camera round a city takes this long. */
export const ORBIT_MS = 40_000;
/** How far from the city the camera circles, in map cells. */
export const ORBIT_RADIUS = 5;

/** Where the camera looks `ms` into the orbit: a slow circle round the city, starting east of it. */
export function orbitPoint(x: number, y: number, ms: number, radius = ORBIT_RADIUS, period = ORBIT_MS): { x: number; y: number } {
  const angle = (2 * Math.PI * ms) / period;
  return { x: x + radius * Math.cos(angle), y: y + radius * Math.sin(angle) };
}
