/** The minimap's size in pixels. The world is 16 by 9. */
export const MINI_W = 192;
export const MINI_H = 108;

/** Where a minimap pixel lies on the world, in cells. */
export function miniToCells(x: number, y: number, width: number, height: number): { x: number; y: number } {
  return { x: (x / MINI_W) * width, y: (y / MINI_H) * height };
}

/** The view's box on the minimap. The map wraps east and west, so a box past the edge comes back on
 * the other side: one or two rectangles. */
export function viewBoxes(
  bounds: { left: number; top: number; right: number; bottom: number },
  width: number,
  height: number,
): { x: number; y: number; w: number; h: number }[] {
  const sx = MINI_W / width;
  const sy = MINI_H / height;
  const top = Math.max(0, bounds.top) * sy;
  const h = Math.max(1, (Math.min(height, bounds.bottom) - Math.max(0, bounds.top)) * sy);
  const span = Math.min(width, bounds.right - bounds.left);
  const left = ((bounds.left % width) + width) % width;
  const first = Math.min(span, width - left);
  const boxes = [{ x: left * sx, y: top, w: Math.max(1, first * sx), h }];
  if (span > first) boxes.push({ x: 0, y: top, w: (span - first) * sx, h });
  return boxes;
}
