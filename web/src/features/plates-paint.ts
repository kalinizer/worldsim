import type { Plate } from "../contract";
import { CIV_COLORS, PAPER, rgb } from "../map/palette";

/** What two plates do to each other. */
export const PUSH = 1;
export const PULL = 2;
export const SLIDE = 3;
export const EDGE_COLORS = { [PUSH]: "#D2573F", [PULL]: "#9CC4D6", [SLIDE]: "#FFD98A" } as const;

const TINT = 0.3;
const FADE = [1, 0.8, 0.45] as const;
const ARROWS = 74;

/** Plate pairs by what their drift does: push together, pull apart, or slide past each other. */
export function meeting(a: Plate, b: Plate, width: number): typeof PUSH | typeof PULL | typeof SLIDE {
  let x = b.x - a.x;
  if (Math.abs(x) > width / 2) x -= Math.sign(x) * width;
  const y = b.y - a.y;
  const closing = ((a.dx - b.dx) * x + (a.dy - b.dy) * y) / Math.max(1, Math.hypot(x, y));
  return closing > 0.15 ? PUSH : closing < -0.15 ? PULL : SLIDE;
}

/** The plates as a see-through picture: a tint for each, its edges by what happens there, and arrows for its drift. */
export function paintPlates(width: number, height: number, cells: Uint8Array, plates: readonly Plate[]): Uint8Array<ArrayBuffer> {
  const pixels = new Uint8Array(width * height * 4);
  const byId = new Map(plates.map((plate) => [plate.id, plate]));
  const put = (i: number, color: readonly number[], alpha: number) => {
    for (let k = 0; k < 3; k++) pixels[i * 4 + k] = Math.round(color[k]! * alpha);
    pixels[i * 4 + 3] = Math.round(255 * alpha);
  };
  const tints = plates.map((_, i) => rgb(CIV_COLORS[(i % (CIV_COLORS.length - 1)) + 1]![0]));
  const order = new Map(plates.map((plate, i) => [plate.id, i]));
  for (let i = 0; i < cells.length; i++) put(i, tints[order.get(cells[i]!) ?? 0]!, TINT);

  const ink = { [PUSH]: rgb(EDGE_COLORS[PUSH]), [PULL]: rgb(EDGE_COLORS[PULL]), [SLIDE]: rgb(EDGE_COLORS[SLIDE]) };
  for (let away = FADE.length - 1; away >= 0; away--) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const here = cells[y * width + x]!;
        for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
          const [nx, ny] = [(x + dx * (away + 1) + width) % width, y + dy * (away + 1)];
          if (ny < 0 || ny >= height) continue;
          const there = cells[ny * width + nx]!;
          if (there === here) continue;
          put(y * width + x, ink[meeting(byId.get(here)!, byId.get(there)!, width)], FADE[away]!);
          break;
        }
      }
    }
  }

  const paper = rgb(PAPER);
  const dot = (x: number, y: number) => {
    const [cx, cy] = [Math.round(x), Math.round(y)];
    if (cx >= 0 && cy >= 0 && cx < width && cy < height) put(cy * width + cx, paper, 0.95);
  };
  for (let y = ARROWS / 2; y < height; y += ARROWS) {
    for (let x = ARROWS / 2; x < width; x += ARROWS) {
      const plate = byId.get(cells[Math.floor(y) * width + Math.floor(x)]!)!;
      const speed = Math.hypot(plate.dx, plate.dy);
      const long = 8 + 18 * speed;
      const [ux, uy] = [plate.dx / speed, plate.dy / speed];
      const tip = [x + (ux * long) / 2, y + (uy * long) / 2] as const;
      for (let t = 0; t <= long; t += 0.5) for (const side of [0, 1]) dot(tip[0] - ux * t - uy * side, tip[1] - uy * t + ux * side);
      for (let t = 0; t <= 5; t += 0.5) {
        for (const side of [-1, 1]) dot(tip[0] - ux * t - uy * t * side * 0.8, tip[1] - uy * t + ux * t * side * 0.8);
      }
    }
  }
  return pixels;
}
