/** 0033: month names, used only when the camera is close to a town. Made up for looks: the history knows whole years. */
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

/** Zoom from which a town fills enough of the screen for months to mean something. */
export const MONTH_ZOOM = 12;
/** Cells from the middle of the screen within which a town counts as the one looked at. */
export const MONTH_NEAR = 10;

/** The month in the north for a season angle, where spring starts at the angle the seasons call spring (March). */
export function monthAt(angle: number): (typeof MONTHS)[number] {
  // seasonName puts spring from -1/8 to 1/8 of a turn, so March starts at -1/8.
  const part = (((angle / (2 * Math.PI)) % 1) + 1 + 1 / 8) % 1;
  return MONTHS[(Math.floor(part * 12) + 2) % 12]!;
}

/** The nearest living town to (x, y) within `MONTH_NEAR` cells, on a map that wraps east to west, or null. */
export function townInView(towns: Iterable<{ x: number; y: number; size: number }>, x: number, y: number, width: number): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let bestDistance = MONTH_NEAR;
  for (const town of towns) {
    if (town.size < 1) continue;
    const dx = Math.min(Math.abs(town.x - x), width - Math.abs(town.x - x));
    const distance = Math.hypot(dx, town.y - y);
    if (distance <= bestDistance) {
      bestDistance = distance;
      best = town;
    }
  }
  return best;
}
