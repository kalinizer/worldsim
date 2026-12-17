import type { Point } from "./camera";

/** How far the globe may tip, so north stays up. */
export const MOST_TILT = 1.35;

/** A ball on the screen, and the spot on it that faces the viewer, in radians. Screen positions have y going down. */
export interface Ball {
  x: number;
  y: number;
  radius: number;
  lon: number;
  lat: number;
}

interface Size {
  readonly width: number;
  readonly height: number;
}

/** The map goes once around from left to right, and from pole to pole from top to bottom. */
export const lonOf = (x: number, { width }: Size): number => (x / width) * 2 * Math.PI;
export const latOf = (y: number, { height }: Size): number => (0.5 - y / height) * Math.PI;

/** The shortest way around from one angle to another. */
export function turnBetween(from: number, to: number): number {
  const turn = (to - from) % (2 * Math.PI);
  return turn > Math.PI ? turn - 2 * Math.PI : turn < -Math.PI ? turn + 2 * Math.PI : turn;
}

/** Where a spot of the map is on screen. `front` is 1 in the middle of the ball, 0 at its edge and less behind it. */
export function toBall(ball: Ball, map: Size, spot: Point, lift = 0): Point & { front: number } {
  const [lon, lat] = [lonOf(spot.x, map) - ball.lon, latOf(spot.y, map)];
  const [x, y, z] = [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
  const [sin, cos] = [Math.sin(ball.lat), Math.cos(ball.lat)];
  const r = ball.radius * (1 + lift);
  return { x: ball.x + r * x, y: ball.y - r * (y * cos - z * sin), front: y * sin + z * cos };
}

/** The spot of the map under a screen position, or null beside the ball. */
export function fromBall(ball: Ball, map: Size, screen: Point): Point | null {
  const [x, up] = [(screen.x - ball.x) / ball.radius, (ball.y - screen.y) / ball.radius];
  const rest = 1 - x * x - up * up;
  if (rest < 0) return null;
  const front = Math.sqrt(rest);
  const [sin, cos] = [Math.sin(ball.lat), Math.cos(ball.lat)];
  const [y, z] = [up * cos + front * sin, front * cos - up * sin];
  const around = (ball.lon + Math.atan2(x, z)) / (2 * Math.PI);
  return {
    x: Math.min(map.width - 1e-6, (around - Math.floor(around)) * map.width),
    y: Math.min(map.height - 1e-6, (0.5 - Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI) * map.height),
  };
}
