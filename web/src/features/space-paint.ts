import { SITE, type Site } from "../contract";
import { CIV_COLORS, LATER, PAPER, rgb, type Rgb } from "../map/palette";
import { paintSprite } from "../sprites/paint";
import {
  hash,
  MARS,
  MOON,
  orbitAt,
  PLANET,
  RINGS,
  SCENE_H,
  SCENE_W,
  shipProgress,
  shipSpot,
  stageOf,
  starsOf,
  unit,
} from "./space-logic";

/** Sprite grids. Letters are the ones `paintSprite` knows: 5 and 6 are the owner's colors. */
export const GRIDS = {
  satellite: ["55a55", "66a66"],
  station: ["5.....5", "55.b.55", "5aaaaa5", "55.b.55", "5.....5"],
  ship: ["..aaa.....", "caa55aaa..", "caa66aaaa.", "..aaa....."],
  dome: [".bbb.", "bbabb", "aaaaa"],
  town: ["bb.b", "aaaa"],
  mast: ["a", "a", "a"],
  flag: ["55", "a."],
} as const satisfies Record<string, readonly string[]>;

const sprites = new Map<string, { width: number; height: number; pixels: Uint8Array }>();
function sprite(name: keyof typeof GRIDS, color: string, dark: string) {
  const key = `${name}${color}${dark}`;
  let found = sprites.get(key);
  if (!found) {
    const grid = GRIDS[name];
    found = { width: grid[0].length, height: grid.length, pixels: paintSprite(grid, color, dark) };
    sprites.set(key, found);
  }
  return found;
}

class Pixels {
  readonly data = new Uint8ClampedArray(SCENE_W * SCENE_H * 4);

  set(x: number, y: number, [r, g, b]: Rgb): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= SCENE_W || y >= SCENE_H) return;
    this.data.set([r, g, b, 255], (y * SCENE_W + x) * 4);
  }

  put(name: keyof typeof GRIDS, color: string, dark: string, cx: number, cy: number, flip = false): void {
    const { width, height, pixels } = sprite(name, color, dark);
    const left = Math.round(cx - width / 2);
    const top = Math.round(cy - height / 2);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const at = (y * width + (flip ? width - 1 - x : x)) * 4;
        if (pixels[at + 3] === 0) continue;
        this.set(left + x, top + y, [pixels[at]!, pixels[at + 1]!, pixels[at + 2]!]);
      }
    }
  }
}

const C = {
  space: rgb(LATER.space),
  paper: rgb(PAPER),
  steel: rgb(LATER.steel),
  glass: rgb(LATER.glass),
  light: rgb(LATER.light),
  moon: rgb(LATER.moon),
  mars: rgb(LATER.mars),
  brick: rgb(LATER.brick),
  stone: rgb("#8E8476"),
  stoneDark: rgb("#635C53"),
  oceanDeep: rgb("#2F4B5A"),
  oceanLow: rgb("#2B4553"),
  shallow: rgb("#4D707D"),
  shallowHigh: rgb("#68848C"),
  grass: rgb("#AEB57D"),
  grassLow: rgb("#A0A773"),
  forest: rgb("#738D5C"),
  forestLow: rgb("#6A8255"),
  desert: rgb("#DCC793"),
  desertLow: rgb("#CAB787"),
  snow: rgb("#EEEDE6"),
  snowLow: rgb("#DBDAD4"),
  mountain: rgb("#8E8476"),
};

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Smooth noise in 0..1, the same everywhere. */
function noise(x: number, y: number, salt: number): number {
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [smooth(x - x0), smooth(y - y0)];
  const at = (i: number, j: number) => unit(i * 7919 + j * 104729, salt);
  const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx;
  const bottom = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx;
  return top * (1 - fy) + bottom * fy;
}

function paintPlanet(buffer: Pixels): void {
  const { x: cx, y: cy, r } = PLANET;
  for (let y = Math.max(0, cy - r - 1); y < SCENE_H; y++) {
    for (let x = 0; x <= cx + r + 1; x++) {
      const [dx, dy] = [x - cx, y - cy];
      const d = Math.hypot(dx, dy);
      if (d > r + 0.4) continue;
      const dark = dx * 0.5 - dy * 0.1 > r * 0.38;
      const land = noise(x / 7, y / 7, 21) * 0.65 + noise(x / 3, y / 3, 22) * 0.35;
      const cloud = noise(x / 5 + 40, y / 4, 23) > 0.74 && hash(x * 31 + y, 24) % 3 !== 0;
      let color: Rgb;
      if (d > r - 1.1) color = C.glass;
      else if (cloud) color = dark ? C.snowLow : C.snow;
      else if (land > 0.56) {
        const heat = noise(x / 11 + 9, y / 11, 25);
        const cold = (cy - r + 10 - y) / 10;
        if (cold > 0 && heat < 0.5 + cold * 0.4) color = dark ? C.snowLow : C.snow;
        else if (heat > 0.66) color = dark ? C.desertLow : C.desert;
        else if (heat > 0.4) color = dark ? C.forestLow : C.forest;
        else color = dark ? C.grassLow : C.grass;
        if (land > 0.7 && heat > 0.3 && heat < 0.5) color = C.mountain;
      } else if (land > 0.5) color = dark ? C.oceanDeep : C.shallowHigh;
      else color = dark ? C.oceanLow : hash(x + y * 3, 26) % 9 === 0 ? C.shallowHigh : C.shallow;
      if (dark && color !== C.glass && land > 0.56 && hash(x * 13 + y, 27) % 17 === 0) color = C.light;
      buffer.set(x, y, color);
    }
  }
}

function paintDisc(buffer: Pixels, at: { x: number; y: number; r: number }, lit: Rgb, shade: Rgb, spots: Rgb, salt: number): void {
  for (let y = -at.r; y <= at.r; y++) {
    for (let x = -at.r; x <= at.r; x++) {
      if (x * x + y * y > at.r * at.r + 0.5) continue;
      const side = (x + y) * 0.7 > at.r * 0.5;
      buffer.set(at.x + x, at.y + y, side ? shade : lit);
    }
  }
  for (let i = 0; i < 7; i++) {
    const [x, y] = [(hash(i, salt) % (at.r * 2 - 4)) - at.r + 2, (hash(i, salt + 1) % (at.r * 2 - 4)) - at.r + 2];
    if (x * x + y * y > (at.r - 3) * (at.r - 3) || (x + y) * 0.7 > at.r * 0.4) continue;
    buffer.set(at.x + x, at.y + y, spots);
    if (i % 2 === 0) buffer.set(at.x + x + 1, at.y + y, spots);
  }
}

let background: Uint8ClampedArray | null = null;

function makeBackground(): Uint8ClampedArray {
  const buffer = new Pixels();
  for (let i = 0; i < SCENE_W * SCENE_H; i++) buffer.data.set([...C.space, 255], i * 4);
  // A faint haze low in the sky, in dithered steps.
  for (let y = SCENE_H - 16; y < SCENE_H; y++) {
    for (let x = 0; x < SCENE_W; x++) {
      if ((x + y) % 2 === 0 && hash(x * 3 + y, 9) % 4 === 0) buffer.set(x, y, C.oceanLow);
    }
  }
  for (const star of starsOf(46)) buffer.set(star.x, star.y, star.bright ? C.paper : C.steel);
  for (const r of RINGS) {
    for (let a = 0; a < 2 * Math.PI; a += 1 / r) {
      if (Math.round(a * r) % 6 !== 0) continue;
      buffer.set(PLANET.x + r * Math.cos(a), PLANET.y + r * Math.sin(a), C.oceanDeep);
    }
  }
  paintPlanet(buffer);
  paintDisc(buffer, MOON, C.moon, C.stone, C.stone, 31);
  paintDisc(buffer, MARS, C.mars, C.brick, C.brick, 41);
  for (let x = -MARS.r + 3; x <= MARS.r - 3; x++) buffer.set(MARS.x + x, MARS.y - MARS.r + (Math.abs(x) < 2 ? 0 : 1), C.snow);
  return buffer.data;
}

type Piece = readonly [keyof typeof GRIDS | "light", number, number];

/** What stands on the Moon at each stage, as offsets from its middle. Later stages add to earlier ones. */
const MOON_STAGES: readonly (readonly Piece[])[] = [
  [["light", -3, 4], ["mast", -4, 3]],
  [["dome", -1, 4], ["light", 3, 5], ["light", -6, 2]],
  [["dome", 4, 0], ["town", -6, 0], ["light", 1, 7], ["light", -2, 7], ["mast", 7, -2]],
  [["dome", -3, -5], ["town", 5, 5], ["light", 8, 2], ["light", -8, -1], ["light", -5, 7], ["flag", 0, -2]],
];
const MARS_STAGES: readonly (readonly Piece[])[] = [
  [["light", -2, 3]],
  [["dome", 1, 3], ["light", -4, 1], ["light", 5, 5]],
  [["dome", -4, 4], ["town", 3, -1], ["light", 0, 6], ["light", -5, -1]],
  [["dome", 3, -3], ["town", -3, -2], ["light", 6, 1], ["light", -1, 1], ["light", 2, 7], ["flag", 0, 0]],
];

function paintBase(buffer: Pixels, stages: readonly (readonly Piece[])[], stage: number, at: { x: number; y: number }, color: string, dark: string, flip: boolean): void {
  for (let s = 0; s <= stage; s++) {
    for (const [what, dx, dy] of stages[s]!) {
      const x = at.x + (flip ? -dx : dx);
      const y = at.y + dy;
      if (what === "light") buffer.set(x, y, C.light);
      else buffer.put(what, color, dark, x, y, flip);
    }
  }
}

export interface SceneInput {
  sites: readonly Site[];
  year: number;
  /** Seconds on the scene's own clock. */
  t: number;
  /** Seconds since the colony ship was first seen, or null for the past. */
  seconds: (id: number) => number | null;
  colors: (civ: number) => readonly [string, string];
}

const MOST_SATELLITES = 48;

/** The whole sky as RGBA pixels, SCENE_W x SCENE_H. A pure function of what it is given. */
export function renderScene(input: SceneInput): Uint8ClampedArray {
  background ??= makeBackground();
  const buffer = new Pixels();
  buffer.data.set(background);
  const of = (kind: number) => input.sites.filter((site) => site.kind === kind);
  const paint = (site: Site) => input.colors(site.civ);
  of(SITE.moonBase).forEach((site, i) => {
    const [color, dark] = paint(site);
    paintBase(buffer, MOON_STAGES, stageOf(input.year - site.builtYear), MOON, color, dark, i % 2 === 1);
  });
  of(SITE.marsColony).forEach((site, i) => {
    const [color, dark] = paint(site);
    paintBase(buffer, MARS_STAGES, stageOf(input.year - site.builtYear), MARS, color, dark, i % 2 === 1);
  });
  for (const site of of(SITE.satellite).slice(0, MOST_SATELLITES)) {
    const at = orbitAt(site.id, input.t);
    const [color, dark] = paint(site);
    buffer.put("satellite", color, dark, at.x, at.y);
  }
  for (const site of of(SITE.station).slice(0, 8)) {
    const at = orbitAt(site.id, input.t * 0.6);
    const [color, dark] = paint(site);
    buffer.put("station", color, dark, at.x, at.y);
  }
  for (const site of of(SITE.colonyShip)) {
    const p = shipProgress(input.year - site.builtYear, input.seconds(site.id));
    if (p === null) continue;
    const at = shipSpot(p);
    const [color, dark] = paint(site);
    for (let i = 1; i <= 7; i++) if (i % 2 === 1 || p > 0.2) buffer.set(at.x - 6 - i, at.y + 0.5, i < 4 ? C.light : i < 6 ? C.steel : C.stoneDark);
    buffer.put("ship", color, dark, at.x, at.y);
  }
  return buffer.data;
}

export const civColors = (index: number): readonly [string, string] => CIV_COLORS[index] ?? CIV_COLORS[0];
