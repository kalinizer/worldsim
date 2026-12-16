import { scatter } from "./heights";
import { SHADE } from "./palette-pairs";

/** Numbers per thing on the map: x, y, lift, turn, size, height, color pair, and a number from 0 to 1. */
export const THING = 8;

/** Things to draw, sorted by model. */
export type Things = Map<string, number[]>;

export interface Placing {
  x: number;
  y: number;
  lift?: number;
  /** Radians, clockwise on the map. 0 points east. */
  turn?: number;
  size?: number;
  tall?: number;
  color?: number;
  seed?: number;
}

export function put(things: Things, model: string, { x, y, lift = 0, turn = 0, size = 1, tall = size, color = 0, seed = 0.5 }: Placing): void {
  let list = things.get(model);
  if (!list) things.set(model, (list = []));
  list.push(x, y, lift, turn, size, tall, color, seed);
}

/** A color pair that stands for smoke. Its number from 0 to 1 says how thick it is. */
export const SMOKE = 99;

export interface TownLook {
  id: number;
  x: number;
  y: number;
  /** 0 camp, 1 village, 2 town, 3 walled town, 4 castle, 5 city, 6 factory city, 7 metropolis. */
  size: number;
  /** Age group: 0 up to the age of sail, then industrial, atomic, information and space. */
  group: number;
  color: number;
  capital: boolean;
}

export interface TownPlan {
  things: Things;
  /** Where smoke rises: x, y and height. */
  chimneys: [number, number, number][];
  radius: number;
}

const RADIUS = [1.5, 2.5, 3.9, 4.3, 4.6, 6, 6.6, 7] as const;
const COUNT = [4, 9, 24, 34, 32, 56, 52, 62] as const;
const FIELDS = [0, 5, 9, 9, 8, 9, 6, 3] as const;
const WALLED = [3, 4];

type Mix = readonly string[];
/** Houses by age group. The first list is for the middle, the second for the rest. */
const HOMES: readonly (readonly [Mix, Mix])[] = [
  [["tallHouse", "houseDark", "house"], ["house", "longhouse", "houseDark", "house"]],
  [["tenement", "tenement", "brickHouse"], ["brickHouse", "house", "brickHouse"]],
  [["block", "tenement", "block"], ["brickHouse", "tenement", "house"]],
  [["block", "office", "block"], ["block", "brickHouse", "house"]],
  [["office", "block", "glassTower"], ["block", "dome", "brickHouse"]],
];

/** What stands in the very middle. */
function landmarks(size: number, group: number): string[] {
  switch (size) {
    case 2:
    case 3:
      return group === 0 ? ["temple"] : ["church"];
    case 4:
      return ["keep", "church"];
    case 5:
      return group < 2 ? ["domeHall", "church", "temple", "church"] : ["domeHall", "stepTower", "office", "church"];
    case 6:
      return ["factory", "factory", "tank", "factory", "domeHall", "factory", "tank", "factory"];
    case 7:
      return group === 4
        ? ["glassTower", "dome", "stepTower", "glassTower", "office", "dome", "glassTower", "office", "stepTower"]
        : ["stepTower", "glassTower", "office", "glassTower", "office", "stepTower", "office", "domeHall"];
    default:
      return [];
  }
}

/** Lays out one settlement. The same settlement always looks the same. `dry` says where one may build.
 * `far` gives fewer and larger buildings, so a town seen from high up is not just noise. */
export function planTown(town: TownLook, dry: (x: number, y: number) => boolean, far = false): TownPlan {
  const { id, x, y, size, color } = town;
  const group = size >= 6 ? Math.max(1, town.group) : town.group;
  const things: Things = new Map();
  const chimneys: [number, number, number][] = [];
  let draws = 0;
  const roll = () => scatter(id * 131 + 7, draws++);
  const pick = (mix: Mix) => mix[Math.floor(roll() * mix.length)]!;
  const radius = RADIUS[size]!;
  const start = roll() * 2 * Math.PI;

  if (size > 0) {
    const ground = size >= 5 && group > 0 ? SHADE.paving : SHADE.earth;
    put(things, "dirt", { x, y, size: radius * 0.95, turn: start, color: ground });
    const roads = size === 1 ? 2 : size < 5 ? 3 : 5;
    for (let i = 0; i < roads; i++) {
      const turn = start + (i / roads) * 2 * Math.PI + (roll() - 0.5) * 0.5;
      const long = radius + 1.6 + roll() * 1.8;
      put(things, "road", { x: x + Math.cos(turn) * long * 0.5, y: y + Math.sin(turn) * long * 0.5, size: long, tall: size >= 5 ? 0.42 : 0.3, turn, color: ground });
    }
  }

  // Buildings fill the circle from the middle out, like seeds in a sunflower.
  const bulk = far ? 1.75 : 1;
  const marks = landmarks(size, group).slice(0, far ? 4 : 99);
  const count = Math.ceil(COUNT[size]! * (far ? 0.34 : 1));
  for (let n = 0; n < count; n++) {
    const mark = marks[n];
    const part = Math.sqrt((n + (marks.length ? 0.02 : 0.7)) / count);
    const spread = marks.length && n < marks.length ? Math.max(part, n === 0 ? 0 : Math.sqrt(n + 0.6) * ((1.25 * bulk) / radius)) : part + 0.08;
    const angle = start + n * 2.39996 + (roll() - 0.5) * 0.2;
    const away = spread * radius * 0.94 + (roll() - 0.5) * 0.25;
    const [hx, hy] = [x + Math.cos(angle) * away, y + Math.sin(angle) * away * 0.94];
    const seed = roll();
    if (!dry(hx, hy)) continue;
    if (mark) {
      const turn = n === 0 ? 0 : (Math.round(roll() * 4) * Math.PI) / 2;
      const grow = size === 4 && n === 0 ? 1.45 : size === 7 ? 0.95 + seed * 0.35 : 1.05;
      put(things, mark, { x: hx, y: hy, turn, size: (size === 7 ? 1.02 : grow) * (far ? 1.4 : 1), tall: grow * (far ? 1.4 : 1), color, seed });
      if (mark === "factory") chimneys.push([hx, hy, 2.2]);
      continue;
    }
    const model = size === 0 ? "tent" : size === 1 && group === 0 ? pick(["hut", "hut", "longhouse"]) : pick(HOMES[group]![part < 0.55 ? 0 : 1]!);
    // Streets run around the middle, so houses face it.
    const turn = angle + Math.PI / 2 + (roll() - 0.5) * 0.25;
    const tall = 0.9 + seed * 0.3;
    put(things, model, { x: hx, y: hy, turn, size: 0.97 * bulk, tall: tall * bulk, color, seed });
    if (model === "brickHouse" && seed > 0.8) chimneys.push([hx, hy, 1.1]);
  }

  if (WALLED.includes(size) && group < 2) {
    const ring = radius + 0.45;
    const parts = Math.round(2 * Math.PI * ring);
    for (let i = 0; i < parts; i++) {
      // Part 0 is at the south, toward the viewer.
      const angle = Math.PI / 2 + (i / parts) * 2 * Math.PI;
      const [wx, wy] = [x + Math.cos(angle) * ring, y + Math.sin(angle) * ring];
      if (!dry(wx, wy)) continue;
      const tall = far ? 1.5 : 1;
      put(things, i === 0 ? "gate" : "wall", { x: wx, y: wy, turn: angle + Math.PI / 2, tall, color });
      if (i % 4 === 2) put(things, "wallTower", { x: wx, y: wy, turn: angle, size: far ? 1.5 : 1, color });
    }
  }

  const crops = [SHADE.crops, SHADE.desert, SHADE.grass, SHADE.steppe, SHADE.forestLight];
  for (let i = 0; i < FIELDS[size]!; i++) {
    const angle = start + 0.4 + (i / FIELDS[size]!) * 2 * Math.PI + (roll() - 0.5) * 0.3;
    const away = radius + 1.6 + roll() * 1.5;
    const [fx, fy] = [x + Math.cos(angle) * away, y + Math.sin(angle) * away];
    const wide = 1.3 + roll() * 0.9;
    const seed = roll();
    const edges = [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
    if (!edges.every(([dx, dy]) => dry(fx + dx * 0.8, fy + dy * 0.8))) continue;
    put(things, "field", { x: fx, y: fy, turn: Math.round(angle * 3) / 3, size: wide, tall: 1.1 + seed * 0.8, color: crops[Math.floor(seed * crops.length)]!, seed });
  }
  if (size >= 1 && size <= 5) {
    const angle = start + 1.9;
    const [mx, my] = [x + Math.cos(angle) * (radius + 0.9), y + Math.sin(angle) * (radius + 0.9)];
    if (dry(mx, my) && roll() > 0.4) {
      if (group >= 2) for (const step of [0, 1.1, 2.2]) put(things, "turbine", { x: mx + step, y: my + step * 0.3, color, size: 1.1 });
      else if (size >= 2) put(things, "windmill", { x: mx, y: my, color, size: 1.1 });
    }
  }

  // A harbor where the sea comes close.
  if (size >= 1) {
    for (let i = 0; i < 12; i++) {
      const angle = start + (i / 12) * 2 * Math.PI;
      let away = 1;
      while (away < radius + 3 && dry(x + Math.cos(angle) * away, y + Math.sin(angle) * away)) away += 0.25;
      if (away >= radius + 3 || dry(x + Math.cos(angle) * (away + 2.4), y + Math.sin(angle) * (away + 2.4))) continue;
      const [px, py] = [x + Math.cos(angle) * (away - 0.4), y + Math.sin(angle) * (away - 0.4)];
      put(things, "pier", { x: px, y: py, turn: angle });
      const side = angle + Math.PI / 2;
      const boat = group === 0 ? "boat" : "steamship";
      put(things, boat, { x: px + Math.cos(angle) * 1.7 + Math.cos(side) * 0.75, y: py + Math.sin(angle) * 1.7 + Math.sin(side) * 0.75, turn: angle, size: group === 0 ? 1.1 : 0.7, color });
      break;
    }
  }
  if (town.capital) put(things, "banner", { x: x + (size >= 5 ? 1.6 : 1.1), y: y + 0.9, color, size: size >= 6 ? 1.6 : 1.1 });
  return { things, chimneys, radius };
}
