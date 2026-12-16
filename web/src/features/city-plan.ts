/** The layout of one town: pure, the same for the same input. Positions are pixels of a 196 x 120 picture. */
export const W = 196;
export const H = 120;
export const CX = 98;
export const CY = 64;
export const PX = 28;
export const PY = 22;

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

export interface Street {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  main: boolean;
}

export interface Plan {
  input: PlanInput;
  water: Uint8Array;
  streets: Street[];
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

const RADIUS = [0.75, 1.0, 1.35, 1.7, 2.0, 2.4, 2.8, 3.4];
const WALL = { left: 34, right: 162, top: 36, bottom: 94 };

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

function clip(x: number, y: number, w: number, h: number): { x: number; y: number; w: number; h: number } {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  return { x: x0, y: y0, w: Math.min(W, x + w) - x0, h: Math.min(H, y + h) - y0 };
}

const VERTICAL_FROM = [0, 1, 3, 5];
const HORIZONTAL_FROM = [0, 2, 4];

export function streetsFor(input: PlanInput): Street[] {
  const { size, id } = input;
  const extX = Math.min(98, 22 + size * 14);
  const extY = Math.min(60, 14 + size * 8);
  const late = hash(id, 11) % 2;
  const streets: Street[] = [];
  for (let k = -3; k <= 3; k++) {
    const need = VERTICAL_FROM[Math.abs(k)]! + (k !== 0 ? late * (Math.abs(k) === 3 ? 1 : 0) : 0);
    if (size < need) continue;
    const width = k === 0 ? 4 : 3;
    streets.push({ key: `v${k}`, ...clip(CX + k * PX - (k === 0 ? 2 : 1), CY - extY, width, extY * 2), main: k === 0 });
  }
  for (let m = -2; m <= 2; m++) {
    if (size < HORIZONTAL_FROM[Math.abs(m)]!) continue;
    const height = m === 0 ? 4 : 3;
    streets.push({ key: `h${m}`, ...clip(CX - extX, CY + m * PY - (m === 0 ? 2 : 1), extX * 2, height), main: m === 0 });
  }
  streets.push({ key: "plaza", x: CX - 4, y: CY - 4, w: 8, h: 8, main: true });
  return streets;
}

function wallPieces(): Thing[] {
  const pieces: Thing[] = [];
  const gaps = (lines: number[], main: number): [number, number][] =>
    lines.map((center): [number, number] => (center === main ? [center - 6, center + 6] : [center - 3, center + 3]));
  const cut = (from: number, to: number, holes: [number, number][]): [number, number][] => {
    const out: [number, number][] = [];
    let at = from;
    for (const [a, b] of [...holes].sort((p, q) => p[0] - q[0])) {
      if (a > at) out.push([at, a]);
      at = Math.max(at, b);
    }
    if (at < to) out.push([at, to]);
    return out;
  };
  const across = gaps([-2, -1, 0, 1, 2].map((k) => CX + k * PX), CX);
  const down = gaps([-1, 0, 1].map((m) => CY + m * PY), CY);
  for (const [a, b] of cut(WALL.left, WALL.right, across)) {
    pieces.push({ kind: "wall", x: a, y: WALL.top, w: b - a, h: 3, variant: 0, tier: 0 });
    pieces.push({ kind: "wall", x: a, y: WALL.bottom - 3, w: b - a, h: 3, variant: 0, tier: 0 });
  }
  for (const [a, b] of cut(WALL.top, WALL.bottom, down)) {
    pieces.push({ kind: "wall", x: WALL.left, y: a, w: 3, h: b - a, variant: 1, tier: 0 });
    pieces.push({ kind: "wall", x: WALL.right - 3, y: a, w: 3, h: b - a, variant: 1, tier: 0 });
  }
  return pieces;
}

const SLOT = { w: 11, h: 8 };

export function planTown(input: PlanInput): Plan {
  const { id, size, age } = input;
  const water = makeWater(input);
  const streets = streetsFor(input);
  const things: Thing[] = [];
  const wall = size >= 3 ? wallPieces() : [];
  const reserved: { x: number; y: number; w: number; h: number }[] = [
    { x: WALL.left - 1, y: WALL.top - 1, w: WALL.right - WALL.left + 2, h: 4 },
    { x: WALL.left - 1, y: WALL.bottom - 4, w: WALL.right - WALL.left + 2, h: 4 },
    { x: WALL.left - 1, y: WALL.top, w: 5, h: WALL.bottom - WALL.top },
    { x: WALL.right - 4, y: WALL.top, w: 5, h: WALL.bottom - WALL.top },
    { x: CX - 6, y: CY - 6, w: 12, h: 12 },
  ];
  // The full set of streets is the largest town's: lots never use a place a later street takes.
  const futureStreets = streetsFor({ ...input, size: 7 });
  const blocked = (rect: { x: number; y: number; w: number; h: number }): boolean =>
    wetIn(water, rect.x - 1, rect.y - 1, rect.w + 2, rect.h + 2) ||
    reserved.some((r) => hit(rect, r)) ||
    futureStreets.some((s) => hit(rect, s, 1));

  const hallRect = { x: CX - 24, y: CY - 18, w: 20, h: 14 };
  const templeRect = { x: CX + 3, y: CY - 18, w: 20, h: 14 };
  if (size >= 2) {
    const kind: Kind = size < 4 ? "hall" : age <= 3 ? "castle" : "civic";
    things.push({ kind, ...hallRect, variant: hash(id, 21) % 3, tier: 0 });
  }
  if (size >= 1) {
    things.push({ kind: size >= 2 ? "temple" : "shrine", ...(size >= 2 ? templeRect : { x: CX + 9, y: CY - 11, w: 9, h: 7 }), variant: hash(id, 22) % 3, tier: 0 });
  }

  for (let a = -3; a <= 2; a++) {
    for (let b = -2; b <= 1; b++) {
      if (b === -1 && (a === -1 || a === 0)) continue;
      const dist = Math.hypot(a + 0.5, b + 0.5);
      const inside = dist <= RADIUS[size]!;
      const tier = Math.max(0, Math.min(age, age - 2 + Math.floor(dist * 1.5)));
      const tall = tier >= 5;
      const x0 = CX + a * PX + 3;
      const y0 = CY + b * PY + 3;
      const rows = tall ? 1 : 2;
      const slotH = tall ? 16 : 8;
      if (!inside && age <= 3 && size <= 4 && unit(id, a, b, 31) < 0.55) {
        const field = { x: x0, y: y0, w: 22, h: 16 };
        if (!blocked(field)) things.push({ kind: "field", ...field, variant: hash(id, a, b, 32) % 3, tier: 0 });
        continue;
      }
      for (let i = 0; i < 2; i++) {
        for (let j = 0; j < rows; j++) {
          const slot = { x: x0 + i * SLOT.w, y: y0 + j * slotH, w: SLOT.w, h: slotH };
          if (blocked(slot)) continue;
          const pick = unit(id, a, b, i, j, 7);
          const style = unit(id, a, b, i, j, 8);
          const density = Math.max(0.45, Math.min(1, 0.68 + size * 0.05 - dist * 0.06));
          if (inside && pick < density) {
            const kind = chooseKind(tier, size, style, dist);
            const [w, h] = SIZE_OF[kind];
            things.push({
              kind,
              x: slot.x + Math.floor((slot.w - w) / 2),
              y: slot.y + slot.h - h,
              w,
              h,
              variant: hash(id, a, b, i, j, 9) % 4,
              tier,
            });
          } else if (unit(id, a, b, i, j, 10) < 0.55 && !(inside && size >= 4)) {
            things.push({ kind: "tree", x: slot.x + 3, y: slot.y + slot.h - 6, w: 5, h: 6, variant: hash(id, a, b, i, j, 12) % 3, tier: 0 });
          }
        }
      }
    }
  }
  things.push(...wall);

  const shore = hash(id, 1) % 3;
  if (input.coast) addHarbor(input, water, things, shore);
  return { input, water, streets, things, shore };
}

export const SIZE_OF: Record<Kind, [number, number]> = {
  tent: [9, 8], hut: [9, 8], house: [11, 8], stone: [11, 8], brick: [11, 8], flat: [11, 16], tower: [9, 16], dome: [11, 8],
  factory: [11, 8], park: [11, 16], hall: [20, 14], castle: [20, 14], civic: [20, 14], temple: [20, 14], shrine: [9, 7],
  wall: [0, 0], pier: [0, 0], ship: [12, 7], field: [22, 16], tree: [5, 6],
};

function chooseKind(tier: number, size: number, u: number, dist: number): Kind {
  if (tier === 0) return size === 0 || u < 0.25 ? "tent" : "hut";
  if (tier === 1) return u < 0.4 ? "hut" : "house";
  if (tier === 2) return u < 0.45 ? "house" : "stone";
  if (tier === 3) return u < 0.12 && dist > 0.9 ? "dome" : u < 0.35 ? "house" : "stone";
  if (tier === 4) return u < 0.2 && dist > 1 ? "factory" : "brick";
  if (tier === 5) return u < 0.2 ? "brick" : "flat";
  return u > 0.9 ? "park" : u < 0.55 ? "tower" : "flat";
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
