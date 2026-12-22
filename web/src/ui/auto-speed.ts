// 0009: an optional speed that follows the age: slow while the first tribes settle, faster once
// the map is busy with realms. It never overrides a speed the watcher picked.

import type { Speed } from "../contract";

/** The speed that suits the most advanced living realm and how many realms there are. */
export function suggestedSpeed(civs: Iterable<{ readonly age: number; readonly endedYear: number | null }>): Speed {
  let top = 0;
  let alive = 0;
  for (const civ of civs) {
    if (civ.endedYear !== null) continue;
    alive += 1;
    top = Math.max(top, civ.age);
  }
  if (top === 0) return alive >= 12 ? 5 : 1;
  if (top <= 2) return alive >= 12 ? 10 : 5;
  return 25;
}

/**
 * What to do this frame: the speed to set, or null to leave the clock alone. `last` is the speed
 * auto speed set last, or null before it set any. Once the watcher picks another speed, auto speed
 * stands down (`off` true) until it is switched on again.
 */
export function autoSpeedStep(
  on: boolean,
  current: number,
  want: Speed,
  last: number | null,
): { speed: Speed | null; last: number | null; off: boolean } {
  if (!on || current === 0) return { speed: null, last, off: false };
  if (last !== null && current !== last) return { speed: null, last: null, off: true };
  if (current === want) return { speed: null, last: want, off: false };
  return { speed: want, last: want, off: false };
}
