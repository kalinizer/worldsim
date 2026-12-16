export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Keeps each box only if it touches none of the ones kept before it. Put the important ones first. */
export function fitBoxes(boxes: readonly Box[], gap = 3): boolean[] {
  const kept: Box[] = [];
  return boxes.map((box) => {
    const free = kept.every(
      (other) =>
        box.x >= other.x + other.width + gap ||
        other.x >= box.x + box.width + gap ||
        box.y >= other.y + other.height + gap ||
        other.y >= box.y + box.height + gap,
    );
    if (free) kept.push(box);
    return free;
  });
}

/** The box around something centered on a point and turned by `angle` degrees. */
export function turnedBox(x: number, y: number, width: number, height: number, angle: number): Box {
  const turn = (angle * Math.PI) / 180;
  const [c, s] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
  const [w, h] = [width * c + height * s, width * s + height * c];
  return { x: x - w / 2, y: y - h / 2, width: w, height: h };
}

/** The area two boxes share. */
export function overlap(a: Box, b: Box): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return width > 0 && height > 0 ? width * height : 0;
}
