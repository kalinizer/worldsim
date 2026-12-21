import type { Route } from "../contract";
import { COAST_FOAM, rgb } from "../map/palette";
import { across, unrolled, wrap } from "../map/round";

export type Cell = readonly [number, number];

const THATCH = rgb("#DCC793");
const STONE = rgb("#8E8476");
const DARK_STONE = rgb("#635C53");
const FOAM = rgb(COAST_FOAM);
const TIMBER = rgb("#894A20");

/** Cells per second for caravan, sea, rail, highway and air. */
export const SPEED = [1.2, 2.4, 7, 5, 9] as const;
export const KIND_NAMES = ["Caravan trail", "Sea route", "Railway", "Highway", "Air route"] as const;

/** Every whole cell on the straight line between two cells, both ends included. */
export function bresenham(x0: number, y0: number, x1: number, y1: number): Cell[] {
  const cells: Cell[] = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let error = dx + dy;
  let [x, y] = [x0, y0];
  for (;;) {
    cells.push([x, y]);
    if (x === x1 && y === y1) return cells;
    const double = 2 * error;
    if (double >= dy) {
      error += dy;
      x += sx;
    }
    if (double <= dx) {
      error += dx;
      y += sy;
    }
  }
}

/** The cells a route runs over, from its first point to its last, with no gaps and no repeats.
 * On a world of that width a route across the edge runs on past it. */
export function trace(way: readonly number[], width = 0): Cell[] {
  const points = width ? unrolled(way, width) : way;
  const cells: Cell[] = [];
  const count = Math.floor(points.length / 2);
  if (count === 1) return [[Math.round(points[0]!), Math.round(points[1]!)]];
  for (let i = 1; i < count; i++) {
    const line = bresenham(
      Math.round(points[2 * i - 2]!),
      Math.round(points[2 * i - 1]!),
      Math.round(points[2 * i]!),
      Math.round(points[2 * i + 1]!),
    );
    cells.push(...(i === 1 ? line : line.slice(1)));
  }
  return cells;
}

export function isOpen(route: Route, year: number): boolean {
  return route.openedYear <= year && (route.closedYear === null || route.closedYear > year);
}

/** The routes that exist in a year, in id order. */
export function openRoutes(routes: Iterable<Route>, year: number): Route[] {
  return [...routes].filter((route) => isOpen(route, year)).sort((a, b) => a.id - b.id);
}

/** Years an abandoned land road stays visible as it fades. */
export const DECAY_YEARS = 100;

/** 0288: land roads closed less than `DECAY_YEARS` ago, with how much of them still shows (1 just
 * closed, near 0 almost gone). Roads left without upkeep fade from the map over a century. */
export function decayingRoutes(routes: Iterable<Route>, year: number): { route: Route; left: number }[] {
  const out: { route: Route; left: number }[] = [];
  for (const route of routes) {
    if (route.closedYear === null || route.closedYear > year || route.kind === 1 || route.kind === 4) continue;
    const age = year - route.closedYear;
    if (age < DECAY_YEARS) out.push({ route, left: 1 - age / DECAY_YEARS });
  }
  return out.sort((a, b) => a.route.id - b.route.id);
}

/** Changes whenever the lines have to be painted again. */
export function lineKey(routes: readonly Route[]): string {
  return routes.map((route) => `${route.id}.${route.kind}.${route.points.length}`).join(",");
}

/** Paints all lines into one RGBA picture. Pixels are opaque and overwrite each other, so shared stretches stay equal. */
/** 0229: the cells where a land route crosses a river, each with the way the river runs under
 * it: "flat" when the road runs east and west, so the bridge rails go above and below. */
export function bridgeCells(path: readonly Cell[], river: (x: number, y: number) => boolean): { at: Cell; flat: boolean }[] {
  const out: { at: Cell; flat: boolean }[] = [];
  path.forEach(([x, y], i) => {
    if (!river(x, y)) return;
    const next = path[Math.min(i + 1, path.length - 1)]!;
    const before = path[Math.max(i - 1, 0)]!;
    out.push({ at: [x, y], flat: Math.abs(next[0] - before[0]) >= Math.abs(next[1] - before[1]) });
  });
  return out;
}

/** Cells between waystations on a busy road. */
export const WAYSTATION_GAP = 14;

/** 0252: inns and waystations a day's travel apart along busy land roads (traffic 3 or more),
 * never at the ends, where the towns are. */
export function waystations(path: readonly Cell[], traffic: number): Cell[] {
  if (traffic < 3) return [];
  const out: Cell[] = [];
  for (let i = WAYSTATION_GAP; i < path.length - WAYSTATION_GAP / 2; i += WAYSTATION_GAP) out.push(path[i]!);
  return out;
}

export function paintLines(
  routes: readonly Route[],
  paths: ReadonlyMap<number, Cell[]>,
  width: number,
  height: number,
  river?: (x: number, y: number) => boolean,
  decaying: readonly { route: Route; left: number }[] = [],
) {
  const pixels = new Uint8Array(width * height * 4);
  // 0288: old roads first, so living ones paint over them: broken dots that thin out as they fade.
  for (const { route, left } of decaying) {
    const path = paths.get(route.id) ?? [];
    const every = left > 0.66 ? 2 : left > 0.33 ? 3 : 5;
    const alpha = Math.round(70 + 110 * left);
    path.forEach(([x, y], i) => {
      if (i % every !== 0 || y < 0 || y >= height) return;
      pixels.set([...THATCH, alpha], (y * width + wrap(x, width)) * 4);
    });
  }
  const put = (x: number, y: number, color: readonly number[]): void => {
    if (y < 0 || y >= height) return;
    pixels.set([...color, 255], (y * width + wrap(x, width)) * 4);
  };
  for (const kind of [0, 1, 2, 3]) {
    for (const route of routes) {
      if (route.kind !== kind) continue;
      const path = paths.get(route.id) ?? [];
      path.forEach(([x, y], i) => {
        if (kind === 0 && i % 2 === 0) put(x, y, THATCH);
        else if (kind === 1 && i % 3 === 1) put(x, y, FOAM);
        else if (kind === 2) put(x, y, i % 2 === 0 ? DARK_STONE : STONE);
        else if (kind === 3) {
          put(x, y, STONE);
          const next = path[Math.min(i + 1, path.length - 1)]!;
          const before = path[Math.max(i - 1, 0)]!;
          const flat = Math.abs(next[0] - before[0]) >= Math.abs(next[1] - before[1]);
          put(flat ? x : x + 1, flat ? y + 1 : y, STONE);
        }
      });
    }
  }
  // 0252: a roof and a wall beside the road for each waystation.
  for (const route of routes) {
    if (route.kind !== 0 && route.kind !== 3) continue;
    for (const [x, y] of waystations(paths.get(route.id) ?? [], route.traffic)) {
      put(x + 1, y - 1, TIMBER);
      put(x + 2, y - 1, TIMBER);
      put(x + 1, y, THATCH);
      put(x + 2, y, THATCH);
    }
  }
  // 0229: bridges where land routes cross rivers: timber for trails, stone for rail and roads.
  if (river) {
    for (const route of routes) {
      if (route.kind === 1 || route.kind === 4) continue;
      const deck = route.kind === 0 ? TIMBER : STONE;
      for (const { at: [x, y], flat } of bridgeCells(paths.get(route.id) ?? [], river)) {
        put(x, y, deck);
        put(flat ? x : x - 1, flat ? y - 1 : y, DARK_STONE);
        put(flat ? x : x + 1, flat ? y + 1 : y, DARK_STONE);
      }
    }
  }
  return pixels;
}

export function vehicleCount(traffic: number): number {
  return traffic >= 5 ? 3 : traffic >= 3 ? 2 : 1;
}

/** Where a vehicle is at a moment: an index into the path, and whether it heads for the end. Even pace there and back. */
export function travel(steps: number, kind: number, seconds: number, id: number, index: number, count: number) {
  if (steps <= 0) return { at: 0, exact: 0, forward: true };
  const shift = 2 * (((id * 0.6180339887 + index / count) % 1 + 1) % 1);
  const oneWay = steps / (SPEED[kind] ?? 2);
  const phase = (((seconds / oneWay + shift) % 2) + 2) % 2;
  const forward = phase < 1;
  const exact = (forward ? phase : 2 - phase) * steps;
  return { at: Math.round(exact), exact, forward };
}

/** The route nearest to a spot on the map, if one passes within `radius` cells. */
export function nearest(paths: ReadonlyMap<number, Cell[]>, x: number, y: number, radius: number, width: number): number | null {
  let best: number | null = null;
  let least = radius * radius;
  for (const [id, path] of paths) {
    for (const [px, py] of path) {
      const distance = across(x, px + 0.5, width) ** 2 + (py + 0.5 - y) ** 2;
      if (distance < least || (distance === least && best !== null && id < best)) {
        least = distance;
        best = id;
      }
    }
  }
  return best;
}
