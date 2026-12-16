/** The layout of one town: pure, the same for the same input. Positions are pixels of a 196 x 120 picture. */
export const W = 196;
export const H = 120;
export const CX = 98;
export const CY = 64;

export interface PlanInput {
  id: number;
  /** 0 to 7, see SIZES. */
  size: number;
  /** 0 to 7, see AGES. */
  age: number;
  river: boolean;
  coast: boolean;
  biome: number;
}

export type Kind =
  | "tent" | "hut" | "house" | "stone" | "brick" | "flat" | "tower" | "dome" | "factory" | "park"
  | "hall" | "castle" | "civic" | "temple" | "shrine"
  | "wall" | "pier" | "ship" | "field" | "tree";

/** Things that count as buildings: they must keep clear of streets and water. */
export const BUILDINGS: ReadonlySet<Kind> = new Set<Kind>([
  "tent", "hut", "house", "stone", "brick", "flat", "tower", "dome", "factory", "park", "hall", "castle", "civic", "temple", "shrine",
]);

export interface Thing {
  kind: Kind;
  x: number;
  y: number;
  w: number;
  h: number;
  variant: number;
  /** How new its style is: 0 is the oldest. */
  tier: number;
}

/** What `Plan.road` holds. */
export const road = { NONE: 0, LANE: 1, MAIN: 2, PLAZA: 3 } as const;

export interface Plan {
  input: PlanInput;
  water: Uint8Array;
  /** One code of `road` per pixel. */
  road: Uint8Array;
  /** The middle lines of the four main streets, from the market outward. */
  arms: [number, number][][];
  /** How far the town reaches, measured by `reach`. */
  edge: number;
  things: Thing[];
  /** 0 bottom, 1 left, 2 right. */
  shore: number;
}

export function hash(...values: number[]): number {
  let h = 2166136261;
  for (const value of values) {
    h ^= value | 0;
    h = Math.imul(h, 16777619);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
  }
  h ^= h >>> 15;
  return h >>> 0;
}

export function unit(...values: number[]): number {
  return hash(...values) / 4294967296;
}

/** How far a town of each size reaches. */
const EDGE = [16, 21, 27, 34, 39, 56, 76, 130];
const WALL_AT = 42;
/** From here on the streets follow a grid, as planned suburbs do. */
const SUBURBS = 46;

/** Distance from the market, on an ellipse that fits the picture. */
export function reach(x: number, y: number): number {
  return Math.hypot((x - CX) / 1.35, (y - CY) / 0.85);
}

function makeWater(input: PlanInput): Uint8Array {
  const water = new Uint8Array(W * H);
  const { id } = input;
  const side = hash(id, 1) % 3;
  const bank = hash(id, 2) % 2 ? 1 : -1;
  const riverX = CX + bank * (40 + (hash(id, 3) % 28));
  const phase = (hash(id, 4) % 628) / 100;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let wet = false;
      if (input.river && Math.abs(x - (riverX + Math.round(3 * Math.sin(y / 8 + phase)))) <= 3) wet = true;
      if (input.coast) {
        if (side === 0 && y > 100 + Math.round(3 * Math.sin(x / 10 + phase))) wet = true;
        if (side === 1 && x < 18 + Math.round(3 * Math.sin(y / 9 + phase))) wet = true;
        if (side === 2 && x > W - 18 + Math.round(3 * Math.sin(y / 9 + phase))) wet = true;
      }
      if (wet) water[y * W + x] = 1;
    }
  }
  return water;
}

function wetIn(water: Uint8Array, x: number, y: number, w: number, h: number): boolean {
  for (let j = Math.max(0, y); j < Math.min(H, y + h); j++) {
    for (let i = Math.max(0, x); i < Math.min(W, x + w); i++) if (water[j * W + i]) return true;
  }
  return false;
}

function hit(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }, gap = 0): boolean {
  return a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const HALL: Rect = { x: CX - 25, y: CY - 20, w: 20, h: 14 };
const TEMPLE: Rect = { x: CX + 5, y: CY - 20, w: 20, h: 14 };
/** The ground a house stands on. Roofs may hide what is behind them. */
const LOT = { w: 10, h: 6 };

/** The four main streets wind from the market to the edges of the picture. */
function mainStreets(id: number): [number, number][][] {
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy], arm) => {
    const line: [number, number][] = [];
    const phase = unit(id, arm, 41) * 6.3;
    const sway = 2 + unit(id, arm, 42) * 4;
    for (let step = 0; step <= (dx ? CX : CY); step++) {
      const off = Math.round(sway * Math.sin(step / 15 + phase) * Math.min(1, Math.max(0, step - 22) / 14));
      const x = CX + dx! * step + (dx ? 0 : off);
      const y = CY + dy! * step + (dx ? off : 0);
      if (x >= 0 && y >= 0 && x < W && y < H) line.push([x, y]);
    }
    return line;
  });
}

/** Every street the town will ever have. Smaller towns show the part they have reached. */
function allRoads(id: number, water: Uint8Array, arms: [number, number][][]): Uint8Array {
  const roads = new Uint8Array(W * H);
  const lane = (x: number, y: number): void => {
    for (const [i, j] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]] as const) {
      if (i < 0 || j < 0 || i >= W || j >= H || water[j * W + i]) continue;
      const spot = { x: i, y: j, w: 1, h: 1 };
      if (hit(spot, HALL, 1) || hit(spot, TEMPLE, 1)) continue;
      roads[j * W + i] = road.LANE;
    }
  };
  const phase = unit(id, 43) * 6.3;
  const ring = 25 + unit(id, 44) * 4;
  for (let step = 0; step < 720; step++) {
    const angle = (step / 720) * Math.PI * 2;
    const at = ring + 2.5 * Math.sin(angle * 3 + phase);
    lane(Math.round(CX + Math.cos(angle) * at * 1.35), Math.round(CY + Math.sin(angle) * at * 0.85));
  }
  for (let spoke = 0; spoke < 4; spoke++) {
    const from = Math.PI * (0.25 + spoke / 2) + (unit(id, spoke, 45) - 0.5) * 0.6;
    for (let at = 13; at < WALL_AT - 4; at += 0.4) {
      const angle = from + 0.16 * Math.sin(at / 8 + phase + spoke);
      lane(Math.round(CX + Math.cos(angle) * at * 1.35), Math.round(CY + Math.sin(angle) * at * 0.85));
    }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const across = Math.abs(x - CX) % 27 === 0 && x !== CX;
      const down = Math.abs(y - CY) % 18 === 0 && y !== CY;
      if ((across || down) && reach(x, y) > SUBURBS) lane(x, y);
    }
  }
  arms.forEach((line, arm) => {
    for (const [x, y] of line) {
      for (let k = -1; k <= 1; k++) {
        const i = arm < 2 ? x : x + k;
        const j = arm < 2 ? y + k : y;
        if (i >= 0 && j >= 0 && i < W && j < H) roads[j * W + i] = road.MAIN;
      }
    }
  });
  for (let y = CY - 5; y <= CY + 5; y++) for (let x = CX - 7; x <= CX + 7; x++) roads[y * W + x] = road.PLAZA;
  return roads;
}

interface Lot extends Rect {
  at: number;
}

/** Every lot the town will ever build on, packed along the streets first and then behind them. */
function allLots(water: Uint8Array, roads: Uint8Array): Lot[] {
  const taken = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const at = reach(x, y);
      const cell = y * W + x;
      if (roads[cell] || wetIn(water, x - 1, y - 1, 3, 3) || (at > WALL_AT - 3 && at < SUBURBS - 1)) taken[cell] = 1;
    }
  }
  for (const spot of [HALL, TEMPLE]) {
    for (let y = spot.y + 6; y < spot.y + spot.h; y++) for (let x = spot.x; x < spot.x + spot.w; x++) taken[y * W + x] = 1;
  }
  const lots: Lot[] = [];
  for (const front of [true, false]) {
    for (let y = 14; y + LOT.h <= H; y++) {
      for (let x = 1; x + LOT.w < W; x++) {
        if (front) {
          let faces = 0;
          if (y + LOT.h < H) for (let i = 0; i < LOT.w; i++) if (roads[(y + LOT.h) * W + x + i]) faces++;
          if (faces < 5) continue;
        }
        let free = true;
        for (let j = 0; free && j < LOT.h; j++) for (let i = 0; i < LOT.w; i++) if (taken[(y + j) * W + x + i]) { free = false; break; }
        if (!free) continue;
        for (let j = 0; j < LOT.h; j++) for (let i = 0; i < LOT.w; i++) taken[(y + j) * W + x + i] = 1;
        lots.push({ x, y, ...LOT, at: reach(x + LOT.w / 2, y + LOT.h / 2) });
      }
    }
  }
  return lots;
}

/** The wall stands in short pieces, so houses can stand before and behind it. Streets leave gates open. */
function wallPieces(water: Uint8Array, roads: Uint8Array): Thing[] {
  const pieces: Thing[] = [];
  const seen = new Set<number>();
  let open = false;
  for (let step = 0; step <= 1440; step++) {
    const angle = (step / 1440) * Math.PI * 2;
    const x = Math.round(CX + Math.cos(angle) * WALL_AT * 1.35);
    const y = Math.round(CY + Math.sin(angle) * WALL_AT * 0.85);
    const cell = y * W + x;
    if (seen.has(cell)) continue;
    seen.add(cell);
    const gate = wetIn(water, x - 1, y - 1, 3, 3) || roads[cell] === road.MAIN;
    if (gate !== open && step > 0) pieces.push({ kind: "wall", x: x - 3, y: y - 8, w: 6, h: 10, variant: -1, tier: 0 });
    else if (!gate && pieces.length % 34 === 33) pieces.push({ kind: "wall", x: x - 2, y: y - 7, w: 5, h: 9, variant: -1, tier: 0 });
    open = gate;
    if (!gate) pieces.push({ kind: "wall", x, y: y - 4, w: 1, h: 5, variant: x + y, tier: 0 });
  }
  return pieces;
}

export function planTown(input: PlanInput): Plan {
  const { id, size, age } = input;
  const edge = EDGE[size]!;
  const water = makeWater(input);
  const arms = mainStreets(id);
  const everyRoad = allRoads(id, water, arms);
  const lots = allLots(water, everyRoad);
  const things: Thing[] = [];
  const walled = size >= 3 && age <= 4;

  const roads = everyRoad.map((code, cell) => {
    const at = reach(cell % W, Math.floor(cell / W));
    if (code === road.LANE) return at <= edge + 2 ? code : 0;
    if (code === road.MAIN) return size >= 1 || at <= edge + 4 ? code : 0;
    // Later ages pull the old wall down and make it a ring road.
    if (!code && size >= 5 && age >= 5 && at > WALL_AT - 1 && at < WALL_AT + 2 && !water[cell]) return road.LANE;
    return code;
  });

  if (size >= 2) things.push({ kind: size < 4 ? "hall" : age <= 3 ? "castle" : "civic", ...HALL, variant: hash(id, 21) % 3, tier: 0 });
  if (size >= 2) things.push({ kind: "temple", ...TEMPLE, variant: hash(id, 22) % 3, tier: 0 });
  else if (size === 1) things.push({ kind: "shrine", x: CX + 5, y: CY - 13, w: 9, h: 7, variant: hash(id, 22) % 3, tier: 0 });

  for (const lot of lots) {
    const u = (what: number): number => unit(id, lot.x, lot.y, what);
    const tree = (): void => {
      things.push({ kind: "tree", x: lot.x + 2 + Math.floor(u(13) * 4), y: lot.y, w: 5, h: 6, variant: hash(id, lot.x, lot.y, 12) % 3, tier: 0 });
    };
    if (lot.at > edge) {
      if (u(10) < 0.2 && lot.at > edge + 3) tree();
      continue;
    }
    if (size < 2 && hit(lot, { x: CX + 4, y: CY - 14, w: 11, h: 9 })) continue;
    if (u(7) < 0.07 + (size < 3 ? 0.15 : 0)) {
      tree();
      continue;
    }
    // The oldest houses stand near the market, the newest at the edge.
    const years = u(6) + (lot.at < 22 ? 0.25 : 0);
    const tier = Math.max(0, age - (years < 0.5 ? 0 : years < 0.95 ? 1 : 2));
    const kind = chooseKind(tier, size, u(8), lot.at);
    const [w, h] = SIZE_OF[kind];
    things.push({ kind, x: lot.x + Math.floor((LOT.w - w) / 2), y: lot.y + LOT.h - h, w, h, variant: hash(id, lot.x, lot.y, 9) % 4, tier });
  }

  if (walled) things.push(...wallPieces(water, everyRoad));
  if (age >= 1 && age <= 4 && size <= 5) addFields(input, edge, walled, water, roads, things);
  const shore = hash(id, 1) % 3;
  if (input.coast) addHarbor(input, water, things, shore);
  return { input, water, road: roads, arms, edge, things, shore };
}

/** Fields lie around the town, clear of streets, water and the wall. */
function addFields(input: PlanInput, edge: number, walled: boolean, water: Uint8Array, roads: Uint8Array, things: Thing[]): void {
  const inner = Math.max(edge, walled ? WALL_AT + 2 : 0) + 2;
  const fields: Rect[] = [];
  for (let y = 4; y + 13 <= H; y += 15) {
    for (let x = 2; x + 22 <= W; x += 24) {
      const field = { x: x + (hash(input.id, x, y, 33) % 3), y, w: 20, h: 12 };
      const corners = [[0, 0], [20, 0], [0, 12], [20, 12], [10, 0], [10, 12]].map(([i, j]) => reach(field.x + i!, field.y + j!));
      if (Math.min(...corners) < inner || Math.max(...corners) > inner + 46 || unit(input.id, x, y, 31) < 0.25) continue;
      if (wetIn(water, field.x - 1, field.y - 1, 22, 14) || wetIn(roads, field.x - 1, field.y - 1, 22, 14)) continue;
      fields.push(field);
    }
  }
  for (let index = things.length - 1; index >= 0; index--) {
    if (things[index]!.kind === "tree" && fields.some((field) => hit(things[index]!, field))) things.splice(index, 1);
  }
  for (const field of fields) things.push({ kind: "field", ...field, variant: hash(input.id, field.x, field.y, 32) % 3, tier: 0 });
}

export const SIZE_OF: Record<Kind, [number, number]> = {
  tent: [9, 8], hut: [9, 8], house: [11, 8], stone: [11, 8], brick: [11, 8], flat: [11, 16], tower: [9, 16], dome: [11, 8],
  factory: [11, 8], park: [11, 16], hall: [20, 14], castle: [20, 14], civic: [20, 14], temple: [20, 14], shrine: [9, 7],
  wall: [0, 0], pier: [0, 0], ship: [12, 7], field: [20, 12], tree: [5, 6],
};

function chooseKind(tier: number, size: number, u: number, at: number): Kind {
  if (tier === 0) return size === 0 || u < 0.25 ? "tent" : "hut";
  if (tier === 1) return u < 0.35 ? "hut" : "house";
  if (tier === 2) return u < 0.45 ? "house" : "stone";
  if (tier === 3) return u < 0.06 ? "dome" : u < 0.35 ? "house" : "stone";
  if (tier === 4) return u < 0.16 && at > 24 ? "factory" : u < 0.3 ? "stone" : "brick";
  // High buildings crowd the middle and thin out toward the suburbs.
  const tall = size < 4 ? 0.1 : at < 40 ? 0.75 : 0.35;
  if (u >= tall) return u > 0.94 ? "park" : tier >= 6 && u > 0.86 ? "dome" : "brick";
  return tier === 5 || u < tall * 0.45 ? "flat" : "tower";
}

function addHarbor(input: PlanInput, water: Uint8Array, things: Thing[], shore: number): void {
  const { size } = input;
  const count = size >= 5 ? 4 : size >= 2 ? 2 : 1;
  const bottom = [CX - 14, CX + 14, CX + 42, CX - 42];
  const side = [CY + 11, CY - 11, CY + 33, CY - 33];
  for (let index = 0; index < count; index++) {
    let pier: Thing;
    if (shore === 0) {
      const x = bottom[index]!;
      let y = 60;
      while (y < H && !water[y * W + x]) y++;
      pier = { kind: "pier", x: x - 1, y: y - 4, w: 3, h: 11, variant: index, tier: 0 };
    } else {
      const y = side[index]!;
      if (shore === 1) {
        let x = 60;
        while (x > 0 && !water[y * W + x - 1]) x--;
        pier = { kind: "pier", x: Math.max(0, x - 7), y: y - 1, w: 11, h: 3, variant: index, tier: 0 };
      } else {
        let x = 136;
        while (x < W && !water[y * W + x]) x++;
        pier = { kind: "pier", x: x - 4, y: y - 1, w: 11, h: 3, variant: index, tier: 0 };
      }
    }
    things.push(pier);
    if (size >= 1 && index < 1 + Math.floor(size / 2)) {
      const ship: Thing =
        shore === 0
          ? { kind: "ship", x: pier.x - 5, y: pier.y + pier.h + 1, w: 12, h: 7, variant: index, tier: input.age }
          : shore === 1
            ? { kind: "ship", x: Math.max(0, pier.x - 12), y: pier.y - 2, w: 12, h: 7, variant: index, tier: input.age }
            : { kind: "ship", x: Math.min(W - 12, pier.x + pier.w + 1), y: pier.y - 2, w: 12, h: 7, variant: index, tier: input.age };
      if (ship.y + ship.h <= H && ship.x >= 0 && wetIn(water, ship.x, ship.y, ship.w, ship.h) && !hasDryCorner(water, ship)) things.push(ship);
    }
  }
}

function hasDryCorner(water: Uint8Array, t: Thing): boolean {
  const corners = [[t.x, t.y], [t.x + t.w - 1, t.y], [t.x, t.y + t.h - 1], [t.x + t.w - 1, t.y + t.h - 1]];
  return corners.some(([x, y]) => !water[y! * W + x!]);
}

export { hit as overlaps, wetIn };
