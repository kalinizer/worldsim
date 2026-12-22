// 0017: when the camera is close on a battle, its dust plays slower so the eye can follow it.

/** Zoom, in screen pixels per cell, from which a battle near the middle plays slower. */
export const SLOW_ZOOM = 4;
/** How much slower. */
export const SLOW_FACTOR = 3;

/** How many times longer each frame of a battle's dust lasts: 1, or SLOW_FACTOR when the camera is close on it. */
export function battleSlowdown(zoom: number, at: { x: number; y: number }, width: number, height: number): number {
  if (zoom < SLOW_ZOOM || width <= 0 || height <= 0) return 1;
  const dx = Math.abs(at.x - width / 2) / width;
  const dy = Math.abs(at.y - height / 2) / height;
  return dx <= 0.3 && dy <= 0.3 ? SLOW_FACTOR : 1;
}
