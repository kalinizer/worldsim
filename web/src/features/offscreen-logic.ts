/** 0916: where an arrow for an event off the screen goes: the point on the screen's edge in the
 * direction of the event, as fractions of the width and height, with the angle to point along.
 * Null when the event is on the screen. The world wraps east to west, so the short way is used. */
export function edgeArrow(
  target: { x: number; y: number },
  view: { left: number; top: number; right: number; bottom: number },
  worldWidth: number,
  margin = 0.04,
): { fx: number; fy: number; angle: number } | null {
  const cx = (view.left + view.right) / 2;
  const cy = (view.top + view.bottom) / 2;
  let dx = target.x - cx;
  dx -= Math.round(dx / worldWidth) * worldWidth;
  const dy = target.y - cy;
  const halfW = (view.right - view.left) / 2;
  const halfH = (view.bottom - view.top) / 2;
  if (Math.abs(dx) <= halfW && Math.abs(dy) <= halfH) return null;
  const scale = Math.max(Math.abs(dx) / halfW, Math.abs(dy) / halfH);
  const clamp = (v: number) => Math.min(1 - margin, Math.max(margin, v));
  return { fx: clamp(0.5 + dx / scale / (2 * halfW)), fy: clamp(0.5 + dy / scale / (2 * halfH)), angle: Math.atan2(dy, dx) };
}

/** How long an arrow stays, in ms. */
export const ARROW_MS = 5000;
