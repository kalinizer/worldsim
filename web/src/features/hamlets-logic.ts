/** 0225: hamlets and farmsteads scattered in the countryside of settled land. */

/** People a region needs for one, two and three farmsteads. */
export const HAMLET_PEOPLE = [2_000, 8_000, 20_000] as const;
/** How far from the region's middle a farmstead may stand, in cells. */
const REACH = 4;

/** A small stable hash, so each region keeps its farmsteads in the same places. */
function hash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x27d4eb2d);
  return (h ^ (h >>> 13)) >>> 0;
}

/** How many farmsteads a region of this many people shows. */
export function hamletCount(people: number): number {
  return HAMLET_PEOPLE.filter((need) => people >= need).length;
}

/** Cells for a region's farmsteads: near its middle, on its own land, never on a town. */
export function hamletCells(
  region: number,
  middle: { x: number; y: number },
  count: number,
  width: number,
  height: number,
  cellRegion: ArrayLike<number>,
  towns: ReadonlySet<number>,
): number[] {
  const out: number[] = [];
  for (let k = 0; out.length < count && k < count * 6; k++) {
    const h = hash(region, k);
    const x = Math.round(middle.x) + ((h % (2 * REACH + 1)) - REACH);
    const y = Math.round(middle.y) + (((h >>> 8) % (2 * REACH + 1)) - REACH);
    if (y < 0 || y >= height || x < 0 || x >= width) continue;
    const cell = y * width + x;
    if (cellRegion[cell] !== region || towns.has(cell) || out.includes(cell)) continue;
    out.push(cell);
  }
  return out;
}
