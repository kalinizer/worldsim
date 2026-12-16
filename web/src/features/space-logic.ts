import { SITE, type Site } from "../contract";
import { formatYear } from "../year";

/** The sky scene is drawn at 160 x 100 pixels and shown at twice that size. */
export const SCENE_W = 160;
export const SCENE_H = 100;
export const SCALE = 2;
/** The planet: the centre sits below the scene so only the curve shows at the bottom left. */
export const PLANET = { x: 18, y: 128, r: 56 } as const;
export const MOON = { x: 132, y: 25, r: 11 } as const;
export const MARS = { x: 124, y: 72, r: 10 } as const;
export const RINGS = [66, 76, 86, 96, 106] as const;
/** Years the ship needs to cross the scene, as it is drawn for the past. */
export const SHIP_YEARS = 8;
export const SHIP_SECONDS = 24;

const KINDS: readonly number[] = [SITE.satellite, SITE.station, SITE.moonBase, SITE.marsColony, SITE.colonyShip];

export const isSpaceKind = (kind: number): boolean => KINDS.includes(kind);

/** Was this record up there in `year`? */
export function isUp(site: Site, year: number): boolean {
  return isSpaceKind(site.kind) && site.builtYear <= year && (site.endedYear === null || site.endedYear > year);
}

export function upIn(sites: Iterable<Site>, year: number): Site[] {
  return [...sites].filter((site) => isUp(site, year)).sort((a, b) => a.id - b.id);
}

/** 0 to 3: first lights, a dome, a small town, a settled base. */
export function stageOf(years: number): 0 | 1 | 2 | 3 {
  return years < 10 ? 0 : years < 40 ? 1 : years < 100 ? 2 : 3;
}

/** A fixed number from a whole number, the same everywhere. */
export function hash(n: number, salt = 0): number {
  let h = (Math.imul(n | 0, 0x9e3779b1) ^ Math.imul(salt | 0, 0x85ebca6b) ^ 0x27d4eb2f) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}

export const unit = (n: number, salt = 0): number => hash(n, salt) / 4294967296;

export interface Spot {
  x: number;
  y: number;
}

/** Where something sits on its orbit around the planet at time `t` seconds. It enters at the bottom right
 * and leaves at the left edge, so the loop closes where nobody can see it. */
export function orbitAt(id: number, t: number, ring = hash(id, 1) % RINGS.length): Spot {
  const r = RINGS[ring % RINGS.length]!;
  const start = -Math.asin(Math.min(1, (PLANET.y - SCENE_H - 4) / r));
  const end = -Math.acos(Math.max(-1, -(PLANET.x + 4) / r));
  const period = 70 + ring * 14;
  const turns = unit(id, 2) + t / period;
  const along = turns - Math.floor(turns);
  const angle = start + (end - start) * along;
  return { x: PLANET.x + r * Math.cos(angle), y: PLANET.y + r * Math.sin(angle) };
}

/** Stars, fixed by hash and kept off the planet. */
export function starsOf(count: number): { x: number; y: number; bright: boolean }[] {
  const stars: { x: number; y: number; bright: boolean }[] = [];
  for (let i = 0; stars.length < count && i < count * 4; i++) {
    const x = hash(i, 11) % SCENE_W;
    const y = hash(i, 12) % SCENE_H;
    if (Math.hypot(x - PLANET.x, y - PLANET.y) < PLANET.r + 3) continue;
    stars.push({ x, y, bright: hash(i, 13) % 5 === 0 });
  }
  return stars;
}

/** The colony ship: 0 at the planet, 1 past the right edge. Live ships go by real seconds since they were first
 * seen, ships in the past by years since they left. Null means it is gone from the scene. */
export function shipProgress(yearsOut: number, seconds: number | null): number | null {
  const p = seconds === null ? yearsOut / SHIP_YEARS : seconds / SHIP_SECONDS;
  return p < 0 || p >= 1 ? null : p;
}

export function shipSpot(p: number): Spot {
  return { x: 38 + p * 140, y: 78 - p * 54 + Math.sin(p * 9) * 1.5 };
}

/** Satellites over the map: a pure function of time and id. Cells in the world's coordinates. */
export function passAt(id: number, t: number, width: number, height: number, behind = 0): Spot {
  const speed = 3 + (hash(id, 3) % 30) / 10;
  const way = id % 2 === 0 ? 1 : -1;
  const start = unit(id, 4) * width;
  const x = (((start + way * (t * speed - behind)) % width) + width) % width;
  const sway = height * (0.08 + 0.1 * unit(id, 5));
  const y = height * (0.2 + 0.6 * unit(id, 6)) + sway * Math.sin((x / width) * Math.PI * 2 + unit(id, 7) * 6.28);
  return { x: Math.round(x), y: Math.round(y) };
}

export interface Row {
  key: string;
  text: string;
  /** What the text says besides the name, for the owner button. */
  name: string;
  civ: number;
  /** Text before the name, after it and a second line. */
  before: string;
  after: string;
  note: string;
}

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const group = (sites: Site[], noun: string, nounMany: string): Row | null => {
  if (sites.length === 0) return null;
  const nations = new Set(sites.map((site) => site.civ)).size;
  const counts = new Map<number, number>();
  for (const site of sites) counts.set(site.civ, (counts.get(site.civ) ?? 0) + 1);
  const lead = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]![0];
  const text = `${sites.length} ${sites.length === 1 ? noun : nounMany}, ${plural(nations, "nation")}`;
  return { key: noun, text, name: "", civ: lead, before: text, after: "", note: "" };
};

/** What is up there in `year`, as lines for the list: groups for satellites and stations, one line each for the rest. */
export function rowsOf(sites: Iterable<Site>, year: number, civName: (id: number) => string): Row[] {
  const up = upIn(sites, year);
  const kind = (k: number) => up.filter((site) => site.kind === k);
  const rows: Row[] = [];
  const add = (row: Row | null) => row && rows.push(row);
  add(group(kind(SITE.satellite), "satellite", "satellites"));
  add(group(kind(SITE.station), "station", "stations"));
  const place = (k: number, label: string) => {
    for (const site of kind(k)) {
      const since = `since ${formatYear(site.builtYear)}`;
      rows.push({
        key: `${k}-${site.id}`,
        text: `${label} ${site.name}, ${civName(site.civ)}, ${since}`,
        name: site.name,
        civ: site.civ,
        before: `${label} `,
        after: `, ${civName(site.civ)}, ${since}`,
        note: "",
      });
    }
  };
  place(SITE.moonBase, "Moon base");
  place(SITE.marsColony, "Mars colony");
  for (const site of kind(SITE.colonyShip)) {
    const out = Math.max(0, year - site.builtYear);
    const line = out === 0 ? "Leaving for another sun" : `On the way to another sun, ${plural(out, "year")} out`;
    rows.push({
      key: `ship-${site.id}`,
      text: `${line}. Colony ship ${site.name}, ${civName(site.civ)}`,
      name: site.name,
      civ: site.civ,
      before: "Colony ship ",
      after: `, ${civName(site.civ)}`,
      note: line,
    });
  }
  return rows;
}

/** For the canvas label: everything in one sentence. */
export function summaryOf(rows: readonly Row[]): string {
  if (rows.length === 0) return "The sky above the planet is empty.";
  return `The sky above the planet. ${rows.map((row) => row.text).join(". ")}.`;
}
