import { across, wrap } from "./round";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Keeps each box only if it touches none of the ones kept before it. Put the important ones first.
 * On a map that repeats every `round` pixels, boxes also meet across its edge. */
export function fitBoxes(boxes: readonly Box[], gap = 3, round = 0): boolean[] {
  const kept: Box[] = [];
  return boxes.map((box) => {
    const free = kept.every(
      (other) =>
        apart(box, other, gap, round) ||
        box.y >= other.y + other.height + gap ||
        other.y >= box.y + box.height + gap,
    );
    if (free) kept.push(box);
    return free;
  });
}

function apart(a: Box, b: Box, gap: number, round: number): boolean {
  if (round === 0) return a.x >= b.x + b.width + gap || b.x >= a.x + a.width + gap;
  const ahead = wrap(b.x - a.x, round);
  return ahead >= a.width + gap && round - ahead >= b.width + gap;
}

/** The box around something centered on a point and turned by `angle` degrees. */
export function turnedBox(x: number, y: number, width: number, height: number, angle: number): Box {
  const turn = (angle * Math.PI) / 180;
  const [c, s] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
  const [w, h] = [width * c + height * s, width * s + height * c];
  return { x: x - w / 2, y: y - h / 2, width: w, height: h };
}

/** The area two boxes share. `round` is as for `fitBoxes`. */
export function overlap(a: Box, b: Box, round = 0): number {
  const bx = round ? a.x + a.width / 2 + across(a.x + a.width / 2, b.x + b.width / 2, round) - b.width / 2 : b.x;
  const width = Math.min(a.x + a.width, bx + b.width) - Math.max(a.x, bx);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return width > 0 && height > 0 ? width * height : 0;
}
