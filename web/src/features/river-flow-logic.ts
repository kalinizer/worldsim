const RIVER_FLAG = 1;

/** Cells between two glints running down a river. */
export const GLINT_GAP = 7;
/** River cells a glint moves each second. */
export const GLINT_SPEED = 3;

/** 0977: for each river cell, the next cell its water runs to (the same rule as `riverFlow` in map/terrain.ts), or -1. */
export function riverDown(width: number, height: number, elevation: Uint8Array, flags: Uint8Array): Int32Array {
  const down = new Int32Array(width * height).fill(-1);
  for (let i = 0; i < flags.length; i++) {
    if (!(flags[i]! & RIVER_FLAG)) continue;
    const x = i % width;
    const y = Math.floor(i / width);
    let best = -1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const ny = y + dy;
      if (ny < 0 || ny >= height) continue;
      const n = ny * width + ((x + dx + width) % width);
      if (!(flags[n]! & RIVER_FLAG) || elevation[n]! > elevation[i]!) continue;
      if (elevation[n]! === elevation[i]! && n < i) continue;
      if (best < 0 || elevation[n]! < elevation[best]!) best = n;
    }
    down[i] = best;
  }
  return down;
}

/** Steps from each river cell to its mouth, following `down`; -1 off the rivers. Loops are cut. */
export function stepsToMouth(down: Int32Array, flags: Uint8Array): Int32Array {
  const steps = new Int32Array(down.length).fill(-1);
  for (let i = 0; i < down.length; i++) {
    if (!(flags[i]! & RIVER_FLAG) || steps[i]! >= 0) continue;
    const path: number[] = [];
    let at = i;
    while (at >= 0 && steps[at]! < 0 && !path.includes(at) && path.length < 4096) {
      path.push(at);
      at = down[at]!;
    }
    let base = at >= 0 && steps[at]! >= 0 ? steps[at]! + 1 : 0;
    for (let k = path.length - 1; k >= 0; k--) steps[path[k]!] = base++;
  }
  return steps;
}

/** Whether a river cell this many steps from the mouth shows a glint at `seconds`: glints walk toward the mouth. */
export function glintAt(steps: number, seconds: number): boolean {
  if (steps < 0) return false;
  const phase = Math.floor(steps + seconds * GLINT_SPEED);
  return phase % GLINT_GAP === 0;
}
