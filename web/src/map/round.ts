/** The world goes once around: the cell east of the last column is in the first one. */

/** The same spot with x from 0 up to the width. */
export function wrap(x: number, width: number): number {
  const there = x % width;
  return there < 0 ? there + width : there;
}

/** The shorter way from one x to another, negative when it goes west. */
export function across(from: number, to: number, width: number): number {
  return wrap(to - from + width / 2, width) - width / 2;
}

/** Points written one after another as x, y, with x running on past the edge instead of jumping back. */
export function unrolled(points: readonly number[], width: number): number[] {
  const out = [...points];
  for (let i = 2; i + 1 < out.length; i += 2) out[i] = out[i - 2]! + across(out[i - 2]!, points[i]!, width);
  return out;
}

/** Whether a spot, or any of its repeats, lies between two x. */
export function within(x: number, left: number, right: number, width: number): boolean {
  return left + wrap(x - left, width) <= right;
}
