import { type BuildProject, type MapLabel, type RegionInfo, SITE, type Site } from "../contract";
import { WONDER_LOOKS } from "./sites-art";
import { across, unrolled, wrap } from "../map/round";

export const MAP_W = 960;
export const MAP_H = 540;

/** Sites that hide when two overlap: the first kinds win. */
const IMPORTANCE = [SITE.wonder, SITE.volcano, SITE.wall, SITE.canal, SITE.crater, SITE.monument, SITE.temple, SITE.dam, SITE.launchPad, SITE.dig, SITE.ruin] as number[];

/** Kinds that are too small to read on the whole map. */
const SMALL = new Set<number>([SITE.ruin, SITE.dig, SITE.monument, SITE.temple, SITE.dam]);

export const KIND_NAMES: Record<number, string> = {
  [SITE.ruin]: "Ruin", [SITE.wonder]: "Wonder", [SITE.temple]: "Temple", [SITE.wall]: "Wall", [SITE.canal]: "Canal",
  [SITE.dam]: "Dam", [SITE.volcano]: "Volcano", [SITE.crater]: "Crater", [SITE.dig]: "Dig", [SITE.monument]: "Monument", [SITE.launchPad]: "Launch pad",
};

const NAMED: readonly (readonly [string, (typeof WONDER_LOOKS)[number]])[] = [
  ["colossus", "colossus"], ["pyramid", "pyramid"], ["ziggurat", "ziggurat"], ["lighthouse", "lighthouse"], ["library", "library"],
  ["cathedral", "cathedral"], ["garden", "gardens"], ["observatory", "observatory"], ["palace", "palace"], ["spire", "spire"], ["tower", "tower"],
];

const ERAS: readonly (readonly (typeof WONDER_LOOKS)[number][])[] = [
  ["pyramid", "ziggurat", "colossus", "lighthouse", "library", "gardens"],
  ["cathedral", "palace", "ziggurat", "library", "lighthouse", "observatory"],
  ["tower", "spire", "observatory", "palace", "cathedral", "lighthouse"],
];

/** Which picture a site gets. Null for sites in space. Depends only on the site itself. */
export function lookOf(site: Pick<Site, "id" | "kind" | "name" | "builtYear">): string | null {
  const name = site.name.toLowerCase();
  switch (site.kind) {
    case SITE.ruin: return `ruin${site.id % 3}`;
    case SITE.wonder: {
      const hit = NAMED.find(([word]) => name.includes(word));
      if (hit) return hit[1];
      const pool = ERAS[site.builtYear < 500 ? 0 : site.builtYear < 1500 ? 1 : 2]!;
      return pool[(site.id * 7 + Math.abs(site.builtYear)) % pool.length]!;
    }
    case SITE.temple: return "temple";
    case SITE.volcano: return "volcano";
    case SITE.crater: return "crater";
    case SITE.dig: return "dig";
    case SITE.dam: return "dam";
    case SITE.launchPad: return "launchPad";
    case SITE.monument: return name.includes("arch") ? "arch" : name.includes("column") || name.includes("statue") ? "column" : "obelisk";
    default: return null;
  }
}

export function isLine(kind: number): boolean {
  return kind === SITE.wall || kind === SITE.canal;
}

/** The past: built by then and not yet ended. Sites in space never show. */
export function isStanding(site: Site, year: number): boolean {
  if (site.kind > SITE.launchPad) return false;
  return site.builtYear <= year && (site.endedYear === null || site.endedYear > year);
}

export function isHiddenAtZoom(kind: number, zoom: number): boolean {
  return zoom <= 1 && SMALL.has(kind);
}

export interface Land {
  biome: Uint8Array;
}

const RING = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]] as const;

/** Where the bottom middle of a site's sprite goes. The same site always gets the same spot.
 * If a settlement is close, the sprite moves to the side: toward land, away from the settlement. */
export function anchorOf(
  site: Pick<Site, "id" | "x" | "y">,
  size: { w: number; h: number },
  land: Land | null,
  near: readonly { x: number; y: number }[],
): { x: number; y: number } {
  const clamp = (x: number, y: number) => ({
    x: wrap(Math.round(x), MAP_W),
    y: Math.min(MAP_H - 2, Math.max(size.h, Math.round(y))),
  });
  const home = clamp(site.x, site.y);
  const crowded = near.some((town) => Math.abs(across(town.x, site.x, MAP_W)) < 10 && Math.abs(town.y - site.y) < 10);
  if (!crowded) return home;
  const first = site.id % 8;
  let best = home;
  let bestScore = -Infinity;
  for (let k = 0; k < 8; k++) {
    const [dx, dy] = RING[(first + k) % 8]!;
    const spot = clamp(site.x + dx * 10, site.y + dy * 7);
    const onLand = !land || (land.biome[Math.min(MAP_H - 1, spot.y) * MAP_W + spot.x] ?? 0) >= 2;
    const away = Math.min(...near.map((town) => Math.hypot(across(town.x, spot.x, MAP_W), town.y - spot.y)));
    const score = (onLand ? 1000 : 0) + Math.min(away, 40) - k * 0.01;
    if (score > bestScore) [best, bestScore] = [spot, score];
  }
  return best;
}

export interface Placed {
  id: number;
  kind: number;
  x: number;
  y: number;
}

/** Drops what overlaps something more important, and small things when zoomed all the way out. */
export function chooseShown(items: readonly Placed[], zoom: number): Set<number> {
  const order = (kind: number) => {
    const at = IMPORTANCE.indexOf(kind);
    return at < 0 ? 99 : at;
  };
  const sorted = items
    .filter((item) => !isHiddenAtZoom(item.kind, zoom))
    .sort((a, b) => order(a.kind) - order(b.kind) || a.id - b.id);
  const shown = new Set<number>();
  const taken: Placed[] = [];
  for (const item of sorted) {
    const wonder = item.kind === SITE.wonder;
    if (!wonder && !isLine(item.kind) && taken.some((other) => Math.abs(across(other.x, item.x, MAP_W)) < 9 && Math.abs(other.y - item.y) < 8)) continue;
    shown.add(item.id);
    if (!isLine(item.kind)) taken.push(item);
  }
  return shown;
}

/** Cells along a path of x, y pairs, joined with straight steps. It goes the short way
 * around the world, so x may run on past the edge of the map. Cells beyond the poles are left out. */
export function traceCells(way: readonly number[]): { x: number; y: number; vertical: boolean }[] {
  const points = unrolled(way, MAP_W);
  const cells: { x: number; y: number; vertical: boolean }[] = [];
  const seen = new Set<number>();
  const add = (x: number, y: number, vertical: boolean) => {
    const key = y * MAP_W + wrap(x, MAP_W);
    if (y < 0 || y >= MAP_H || seen.has(key)) return;
    seen.add(key);
    cells.push({ x, y, vertical });
  };
  const count = Math.floor(points.length / 2);
  if (count === 1) add(points[0]!, points[1]!, false);
  for (let i = 0; i + 1 < count; i++) {
    let [x, y] = [points[2 * i]!, points[2 * i + 1]!];
    const [x2, y2] = [points[2 * i + 2]!, points[2 * i + 3]!];
    const [dx, dy] = [Math.abs(x2 - x), -Math.abs(y2 - y)];
    const [sx, sy] = [x < x2 ? 1 : -1, y < y2 ? 1 : -1];
    let error = dx + dy;
    for (let guard = 0; guard < 4000; guard++) {
      add(x, y, -dy > dx);
      if (x === x2 && y === y2) break;
      const double = 2 * error;
      if (double >= dy) { error += dy; x += sx; }
      if (double <= dx) { error += dx; y += sy; }
    }
  }
  return cells;
}

export interface LineGrid {
  grid: string[];
  left: number;
  top: number;
  cells: { x: number; y: number }[];
}

/** A wall (battlements, towers at the points) or a canal (two cells of water between stone banks) as a grid. */
export function lineGrid(kind: number, points: readonly number[]): LineGrid | null {
  const cells = traceCells(points);
  if (cells.length === 0) return null;
  const pad = kind === SITE.wall ? 4 : 3;
  const xs = cells.map((cell) => cell.x);
  const ys = cells.map((cell) => cell.y);
  const left = Math.min(...xs) - pad;
  const top = Math.max(0, Math.min(...ys) - pad);
  const width = Math.max(...xs) + pad + 1 - left;
  const height = Math.min(MAP_H, Math.max(...ys) + pad + 1) - top;
  const rows = Array.from({ length: height }, () => Array<string>(width).fill("."));
  const put = (x: number, y: number, ch: string) => {
    const [gx, gy] = [x - left, y - top];
    if (gx >= 0 && gy >= 0 && gx < width && gy < height) rows[gy]![gx] = ch;
  };
  if (kind === SITE.wall) {
    cells.forEach(({ x, y }, i) => {
      if (i % 2 === 0) put(x, y - 2, "3");
      put(x, y - 1, "3");
      put(x, y, "8");
    });
    const towers = unrolled(points, MAP_W);
    for (let i = 0; i + 1 < towers.length; i += 2) {
      const [x, y] = [towers[i]!, towers[i + 1]!];
      for (let dx = -1; dx <= 1; dx++) {
        put(x + dx, y - 3, dx === 0 ? "." : "3");
        put(x + dx, y - 2, "3");
        put(x + dx, y - 1, dx === 0 ? "5" : "3");
        put(x + dx, y, "8");
      }
    }
  } else {
    for (const { x, y, vertical } of cells) {
      for (const bank of [-1, 2]) put(vertical ? x + bank : x, vertical ? y : y + bank, "3");
    }
    for (const { x, y, vertical } of cells) {
      put(x, y, "e");
      put(vertical ? x + 1 : x, vertical ? y : y + 1, "e");
    }
  }
  return { grid: rows.map((row) => row.join("")), left, top, cells: cells.map(({ x, y }) => ({ x, y })) };
}

export function builtBy(site: Site, civName: string | undefined, formatYear: (year: number) => string): string {
  if (site.kind === SITE.volcano) return "";
  if (site.kind === SITE.ruin) return `fell ${formatYear(site.builtYear)}${civName ? `, once of ${civName}` : ""}`;
  return `built${civName ? ` by ${civName}` : ""}, ${formatYear(site.builtYear)}`;
}

/** A work being built, as the list shows it. */
export interface WorkLine {
  name: string;
  region: number;
  due: number;
  /** Share done, 0 to 1. */
  done: number;
  /** Due within this decade or the next ten years, whichever is later. */
  soon: boolean;
}

/** 0025: works under construction, soonest due first, with how far along each is. */
export function worksBeingBuilt(projects: readonly BuildProject[], year: number): WorkLine[] {
  const decadeEnd = Math.max(Math.floor(year / 10) * 10 + 9, year + 10);
  return projects
    .filter((p) => p.finishYear >= year)
    .map((p) => ({
      name: p.name,
      region: p.region,
      due: p.finishYear,
      done: p.finishYear > p.startYear ? Math.min(1, Math.max(0, (year - p.startYear) / (p.finishYear - p.startYear))) : 1,
      soon: p.finishYear <= decadeEnd,
    }))
    .sort((a, b) => a.due - b.due || a.name.localeCompare(b.name));
}

/** A strait from the map labels, with the land it is named for. */
export interface Strait {
  name: string;
  x: number;
  y: number;
  /** The region the strait is named for, which stands on one of its shores; 0 if not found. */
  region: number;
}

/** 0302: the straits worldgen named, the choke points of the sea, in name order. */
export function straitsOf(labels: readonly MapLabel[], regions: readonly RegionInfo[]): Strait[] {
  const byName = new Map(regions.map((r) => [r.name, r.id]));
  return labels
    .filter((label) => label.text.startsWith("Strait of "))
    .map((label) => ({ name: label.text, x: label.x, y: label.y, region: byName.get(label.text.slice("Strait of ".length)) ?? 0 }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
