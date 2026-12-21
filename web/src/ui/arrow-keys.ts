/** Screen pixels one press of an arrow key moves the map. */
export const ARROW_STEP = 90;

/** 1267: how far an arrow key pans the map, in screen pixels as `camera.pan` takes them (content moves with the drag), or null. */
export function arrowPan(key: string, step = ARROW_STEP, fast = false): [number, number] | null {
  const s = fast ? step * 3 : step;
  // Pressing right looks further east, so the map moves left, as when dragging it.
  return key === "ArrowLeft" ? [s, 0] : key === "ArrowRight" ? [-s, 0] : key === "ArrowUp" ? [0, s] : key === "ArrowDown" ? [0, -s] : null;
}

/** 1267: + and - zoom, as the zoom buttons do. */
export function keyZoom(key: string): 1 | -1 | null {
  return key === "+" || key === "=" ? 1 : key === "-" || key === "_" ? -1 : null;
}
