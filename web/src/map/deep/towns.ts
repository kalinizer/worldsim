import { scatter } from "./heights";
import { shapeName, templeName, type Shape } from "./kit";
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
/** The same for things that hang in the sky: their lift is measured from the sea, not from the hills. */
export const SKY = 100;

/** Who builds a town, as codes from styles.ts: the usual style, the poor one and the rich one. */
export interface Builders {
  /** The people who live there, and how their towns lie. */
  folk: readonly string[];
  layout: number;
  /** The people of the ruler, who build the castle, the walls and some of the houses. */
  ruler: readonly string[];
  /** The faith of the land, or "" for none, and its color. */
  faith: string;
  faithColor: number;
  /** The land it stands on, which gives wood, stone or clay. */
  biome: number;
}

export interface TownLook extends Builders {
  id: number;
  x: number;
  y: number;
  /** 0 camp, 1 village, 2 town, 3 walled town, 4 castle, 5 city, 6 factory city, 7 metropolis. */
  size: number;
  /** Age code, 0 to 7. */
  age: number;
  /** Age group: 0 up to the age of sail, then industrial, atomic, information and space. */
  group: number;
  color: number;
  capital: boolean;
  /** 0228: open sea routes that call at the town; harbors grow with them. */
  ships?: number;
}

/** 0228: piers a harbor town has: one, two with two sea routes, three with four or more. */
export const piersFor = (ships: number): number => (ships >= 4 ? 3 : ships >= 2 ? 2 : 1);

export interface TownPlan {
  things: Things;
  /** Where smoke rises: x, y and height. */
  chimneys: [number, number, number][];
  /** Roads out of town: the way they go, in radians, and how long they are. */
  roads: [number, number][];
  fields: [number, number][];
  radius: number;
}

const RADIUS = [1.5, 2.5, 3.9, 4.3, 4.6, 6, 6.6, 7] as const;
const COUNT = [4, 9, 24, 34, 32, 56, 52, 62] as const;
const FIELDS = [0, 5, 9, 9, 8, 9, 6, 3] as const;
const WALLED = [3, 4];

type Mix = readonly Shape[];
/** Homes by age group. The first list is for the middle, the second for the rest. */
const HOMES: readonly (readonly [Mix, Mix])[] = [
  [["h1", "h1", "h0"], ["h0", "h2", "h0", "h1"]],
  [["flats", "flats", "h1"], ["h1", "flats", "h0"]],
  [["tall", "flats", "tall"], ["flats", "h1", "h0"]],
  [["tall", "office", "tall"], ["flats", "tall", "h1"]],
  [["office", "tall", "tower"], ["tall", "pod", "flats"]],
];
/** Built the same everywhere, because machines look the same everywhere. */
const PLANTS = ["factory", "tank"];

/** What stands in the very middle. "temple" is the temple of the faith. */
function landmarks(size: number, group: number): string[] {
  switch (size) {
    case 1:
      return group === 0 ? ["temple"] : [];
    case 2:
    case 3:
      return ["temple", "hall"];
    case 4:
      return ["keep", "temple"];
    case 5:
      return group < 2 ? ["hall", "temple", "keep", "temple"] : ["hall", "temple", "office", "tower"];
    case 6:
      return ["factory", "factory", "tank", "factory", "hall", "factory", "tank", "factory", "temple"];
    case 7:
      return group === 4
        ? ["tower", "pod", "tower", "temple", "office", "pod", "tower", "office", "tower"]
        : ["tower", "hall", "office", "tower", "temple", "tower", "office", "tower"];
    default:
      return [];
  }
}

/** Where houses stand, nearest to the middle first: x, y from the middle, the way they face, and how
 * far out they are from 0 to 1. Every people lays its towns out in its own way. */
export function lots(layout: number, count: number, radius: number, roll: () => number): [number, number, number, number][] {
  const found: [number, number, number, number][] = [];
  const add = (x: number, y: number, turn: number) => found.push([x, y, turn, Math.hypot(x, y) / radius]);
  const start = roll() * 2 * Math.PI;
  const gap = radius * Math.sqrt(Math.PI / count);
  if (layout === 1 || layout === 2) {
    // Blocks of a grid, or rows along a few long streets.
    const [wide, deep] = layout === 1 ? [gap, gap] : [gap * 0.84, gap * 1.2];
    const lean = roll() * 0.7 - 0.35;
    const reach = Math.ceil(radius / wide) + 1;
    for (let j = -reach; j <= reach; j++) {
      for (let i = -reach; i <= reach; i++) {
        const x = (i + (layout === 2 && j % 2 ? 0.5 : 0)) * wide;
        // Houses stand in pairs, back to back, with a street between the pairs.
        const y = j * deep + (j % 2 ? -0.12 : 0.12) * deep;
        add(x * Math.cos(lean) - y * Math.sin(lean), x * Math.sin(lean) + y * Math.cos(lean), lean);
      }
    }
  } else if (layout === 3) {
    // Families live around shared courts.
    const courts = Math.max(1, Math.round(count / 6));
    for (let c = 0; c < courts; c++) {
      const angle = start + c * 2.39996;
      const away = courts === 1 ? 0 : Math.sqrt((c + 0.35) / courts) * radius * 0.9;
      const each = Math.ceil(count / courts) + 1;
      for (let n = 0; n < each; n++) {
        const turn = start + (n / each) * 2 * Math.PI;
        add(Math.cos(angle) * away + Math.cos(turn) * gap * 1.12, Math.sin(angle) * away + Math.sin(turn) * gap * 1.12, turn + Math.PI / 2);
      }
    }
  } else if (layout === 4) {
    const rings = Math.max(1, Math.round(radius / (gap * 1.08)));
    for (let ring = 1; ring <= rings; ring++) {
      const away = (ring / rings) * radius * 0.94;
      const each = Math.max(3, Math.round((2 * Math.PI * away) / (gap * 0.93)));
      for (let n = 0; n < each; n++) {
        const angle = start + ((n + (ring % 2) / 2) / each) * 2 * Math.PI;
        add(Math.cos(angle) * away, Math.sin(angle) * away, angle + Math.PI / 2);
      }
    }
  } else {
    // From the middle out, like seeds in a sunflower.
    for (let n = 0; n < count; n++) {
      const angle = start + n * 2.39996 + (roll() - 0.5) * 0.2;
      const away = (Math.sqrt((n + 0.7) / count) + 0.06) * radius * 0.94;
      add(Math.cos(angle) * away, Math.sin(angle) * away, angle + Math.PI / 2 + (roll() - 0.5) * 0.25);
    }
  }
  return found.sort((a, b) => a[3] - b[3]).slice(0, count);
}

/** Lays out one settlement. The same settlement always looks the same. `dry` says where one may build.
 * `far` gives fewer and larger buildings, so a town seen from high up is not just noise. */
export function planTown(town: TownLook, dry: (x: number, y: number) => boolean, far = false): TownPlan {
  const { id, x, y, size, color, biome } = town;
  const group = size >= 6 ? Math.max(1, town.group) : town.group;
  /** Old towns use what grows nearby. Later ones tile their roofs, and the latest build in brick. */
  const era = town.group > 0 ? 2 : town.age < 2 ? 0 : 1;
  const things: Things = new Map();
  const chimneys: [number, number, number][] = [];
  const ways: [number, number][] = [];
  const fields: [number, number][] = [];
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
      ways.push([turn, long]);
      put(things, "road", { x: x + Math.cos(turn) * long * 0.5, y: y + Math.sin(turn) * long * 0.5, size: long, tall: size >= 5 ? 0.42 : 0.3, turn, color: ground });
    }
  }

  const bulk = far ? 1.75 : 1;
  const taken: [number, number, number][] = [];
  landmarks(size, group).slice(0, far ? 4 : 99).forEach((mark, n) => {
    const seed = roll();
    const small = size === 1;
    const angle = start + n * 2.39996;
    const away = n === 0 && !small ? 0 : Math.sqrt(n + 0.6) * 1.25 * bulk * (small ? 0.4 : 1);
    const [hx, hy] = [x + Math.cos(angle) * away, y + Math.sin(angle) * away * 0.94];
    if (!dry(hx, hy) || (mark === "temple" && !town.faith)) return;
    const turn = n === 0 ? 0 : (Math.round(seed * 4) * Math.PI) / 2;
    const grow = (small ? 0.62 : size === 4 && n === 0 ? 1.45 : size === 7 ? 0.95 + seed * 0.35 : mark === "keep" ? 0.9 : 1.05) * (far ? 1.4 : 1);
    const holy = mark === "temple";
    const model = holy ? templeName(town.faith) : PLANTS.includes(mark) ? mark : shapeName(mark as Shape, town.ruler[0]!, biome, era);
    put(things, model, { x: hx, y: hy, turn, size: size === 7 ? 1.02 * (far ? 1.4 : 1) : grow, tall: grow, color: holy ? town.faithColor : color, seed });
    taken.push([hx, hy, (mark === "keep" && size === 4 ? 1.7 : small ? 0.9 : 1.18) * bulk]);
    if (mark === "factory") chimneys.push([hx, hy, 2.2]);
  });

  const count = Math.ceil(COUNT[size]! * (far ? 0.34 : 1));
  /** In a modern city the old town still stands, in one direction from the middle. */
  const quarter = roll() * 2 * Math.PI;
  for (const [dx, dy, facing, part] of lots(size === 0 ? 0 : town.layout, count, radius, roll)) {
    const [hx, hy] = [x + dx, y + dy * 0.96];
    const seed = roll();
    const other = roll();
    if (!dry(hx, hy) || taken.some(([tx, ty, room]) => Math.hypot(tx - hx, ty - hy) < room)) continue;
    const old = group >= 2 && size >= 5 && part < 0.75 && Math.cos(Math.atan2(dy, dx) - quarter) > 0.75;
    const shape = size === 0 ? "camp" : old ? pick(HOMES[0]![0]) : size === 1 && group === 0 && town.age === 0 ? pick(["camp", "h0", "h0"]) : pick(HOMES[group]![part < 0.55 ? 0 : 1]!);
    const tall = 0.92 + seed * 0.26;
    // One house in five is built by the people of the ruler, when they are not from here.
    const people = other < 0.2 ? town.ruler : town.folk;
    // The rich live near the middle, the poor at the edge.
    const wealth = scatter(id * 17 + 3, draws) + 0.35 - part * 0.5;
    const code = people[shape === "camp" ? 0 : wealth < 0.32 ? 1 : wealth > 0.93 ? 2 : 0]!;
    put(things, shapeName(shape, code, biome, old ? 1 : era), { x: hx, y: hy, turn: facing, size: 0.97 * bulk, tall: tall * bulk, color, seed });
    if (group > 0 && shape[0] === "h" && seed > 0.8) chimneys.push([hx, hy, 1.2]);
    else if (group === 0 && size > 0 && seed > 0.9) chimneys.push([hx, hy, 0.9]);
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
      put(things, shapeName(i === 0 ? "gate" : "wall", town.ruler[0]!, biome, era), { x: wx, y: wy, turn: angle + Math.PI / 2, tall, color });
      if (i % 4 === 2) put(things, shapeName("wallTower", town.ruler[0]!, biome, era), { x: wx, y: wy, turn: angle, size: far ? 1.5 : 1, color });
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
    fields.push([fx, fy]);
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

  // A harbor where the sea comes close, with more piers where more ships call (0228).
  if (size >= 1) {
    let piers = piersFor(town.ships ?? 0);
    for (let i = 0; i < 12 && piers > 0; i++) {
      const angle = start + (i / 12) * 2 * Math.PI;
      let away = 1;
      while (away < radius + 3 && dry(x + Math.cos(angle) * away, y + Math.sin(angle) * away)) away += 0.25;
      if (away >= radius + 3 || dry(x + Math.cos(angle) * (away + 2.4), y + Math.sin(angle) * (away + 2.4))) continue;
      const [px, py] = [x + Math.cos(angle) * (away - 0.4), y + Math.sin(angle) * (away - 0.4)];
      put(things, "pier", { x: px, y: py, turn: angle });
      const side = angle + Math.PI / 2;
      const boat = group === 0 ? "boat" : "steamship";
      put(things, boat, { x: px + Math.cos(angle) * 1.7 + Math.cos(side) * 0.75, y: py + Math.sin(angle) * 1.7 + Math.sin(side) * 0.75, turn: angle, size: group === 0 ? 1.1 : 0.7, color });
      piers -= 1;
      // The next pier is a little way round the shore.
      i += 2;
    }
  }
  if (town.capital) put(things, "banner", { x: x + (size >= 5 ? 1.6 : 1.1), y: y + 0.9, color, size: size >= 6 ? 1.6 : 1.1 });
  return { things, chimneys, roads: ways, fields, radius };
}
