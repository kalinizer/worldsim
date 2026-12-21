/** 0251: watchtowers along the long borders between two realms. */

/** Border cells a pair must share before it raises towers. */
export const LONG_BORDER = 40;
/** Border cells between towers. */
export const TOWER_GAP = 12;

/** Cells for watchtowers: every `TOWER_GAP`th cell along each border at least `LONG_BORDER` cells
 * long, on the side of the realm whose cell it is, if `builds` says that realm builds them. */
export function towerCells(width: number, height: number, cellRegion: ArrayLike<number>, ownerOf: (region: number) => number, builds: (civ: number) => boolean): number[] {
  const borders = new Map<string, number[]>();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cell = y * width + x;
      const here = ownerOf(cellRegion[cell] ?? 0);
      if (!here) continue;
      const right = y * width + ((x + 1) % width);
      const below = y + 1 < height ? cell + width : -1;
      for (const other of [right, below]) {
        if (other < 0) continue;
        const there = ownerOf(cellRegion[other] ?? 0);
        if (!there || there === here) continue;
        const key = here < there ? `${here}-${there}` : `${there}-${here}`;
        let list = borders.get(key);
        if (!list) borders.set(key, (list = []));
        list.push(cell);
        break;
      }
    }
  }
  const out: number[] = [];
  for (const cellsOfPair of borders.values()) {
    if (cellsOfPair.length < LONG_BORDER) continue;
    for (let i = TOWER_GAP / 2; i < cellsOfPair.length; i += TOWER_GAP) {
      const cell = cellsOfPair[i]!;
      if (builds(ownerOf(cellRegion[cell] ?? 0))) out.push(cell);
    }
  }
  return out;
}
