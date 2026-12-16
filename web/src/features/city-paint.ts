import { COAST_FOAM, LABEL_INK, LATER, PAPER, rgb, TERRAIN, type Rgb } from "../map/palette";
import { paintSprite } from "../sprites/paint";
import { kindGrid } from "./city-buildings";
import { BUILDINGS, CX, CY, H, hash, planTown, unit, W, type Plan, type PlanInput, type Thing } from "./city-plan";

export interface TownColors {
  civ: string;
  civDark: string;
  faith: string;
  faithDark: string;
}

export interface TownLook {
  /** Moves the little pixels and the smoke. */
  frame: number;
  /** The settlement has ended. */
  ruined: boolean;
  owners: number;
  population: number;
}

export interface Picture {
  w: number;
  h: number;
  pixels: Uint8ClampedArray<ArrayBuffer>;
}

const INK = rgb(LABEL_INK);
const PAPER_RGB = rgb(PAPER);
const DARK_STONE = rgb("#635C53");
const SMOG = rgb(LATER.smog);
const LIGHT = rgb(LATER.light);
const WAR = rgb("#D2573F");

const sprites = new Map<string, { w: number; h: number; px: Uint8Array }>();

function sprite(thing: Thing, biome: number, colors: TownColors): { w: number; h: number; px: Uint8Array } {
  const temple = thing.kind === "temple" || thing.kind === "shrine";
  const key = `${thing.kind}/${thing.variant}/${thing.tier}/${biome}/${temple ? colors.faith : colors.civ}`;
  let made = sprites.get(key);
  if (!made) {
    const grid = kindGrid(thing.kind, thing.variant, thing.tier, biome);
    made = {
      w: grid[0]!.length,
      h: grid.length,
      px: paintSprite(grid, temple ? colors.faith : colors.civ, temple ? colors.faithDark : colors.civDark),
    };
    sprites.set(key, made);
  }
  return made;
}

export function paintTown(input: PlanInput, colors: TownColors, look: TownLook, planned?: Plan): Picture {
  const plan = planned ?? planTown(input);
  const pixels = new Uint8ClampedArray(W * H * 4);
  const surface = new Uint8Array(W * H);
  const biome = Math.max(2, Math.min(9, input.biome));
  const [low, base, high] = TERRAIN[biome]!;
  const sea = TERRAIN[1]![1]!;
  const seaHigh = TERRAIN[1]![2]!;
  const foam = rgb(COAST_FOAM);
  const set = (x: number, y: number, c: Rgb): void => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const at = (y * W + x) * 4;
    pixels[at] = c[0];
    pixels[at + 1] = c[1];
    pixels[at + 2] = c[2];
    pixels[at + 3] = 255;
  };
  const wet = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H && plan.water[y * W + x] === 1;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (wet(x, y)) {
        const shore = !wet(x - 1, y) || !wet(x + 1, y) || !wet(x, y - 1) || !wet(x, y + 1);
        set(x, y, shore ? foam : (x + 2 * y + look.frame) % 23 === 0 ? seaHigh : sea);
        surface[y * W + x] = 9;
        continue;
      }
      const n = unit(input.id, x, y, 90);
      set(x, y, n < 0.09 ? high : n > 0.88 ? low : base);
      if ((x * 5 + y * 3) % 29 === 0 && n > 0.3) {
        set(x, y, low);
        set(x + 1, y, low);
      }
    }
  }

  const old = input.age <= 2;
  const roadBase = old ? (biome === 6 ? TERRAIN[7]![1]! : TERRAIN[6]![1]!) : input.age === 3 ? TERRAIN[7]![1]! : SMOG;
  const roadEdge = old ? (biome === 6 ? TERRAIN[7]![0]! : TERRAIN[6]![0]!) : input.age === 3 ? TERRAIN[7]![0]! : TERRAIN[9]![0]!;

  for (const thing of plan.things) if (thing.kind === "field") paintField(thing, set, input, biome);

  for (const street of plan.streets) {
    const plaza = street.key === "plaza";
    for (let y = street.y; y < street.y + street.h; y++) {
      for (let x = street.x; x < street.x + street.w; x++) {
        const bridge = wet(x, y);
        const horizontal = street.w > street.h;
        const edge = plaza ? false : horizontal ? y === street.y || y === street.y + street.h - 1 : x === street.x || x === street.x + street.w - 1;
        if (bridge) set(x, y, edge ? DARK_STONE : (horizontal ? x : y) % 3 === 0 ? TERRAIN[9]![0]! : TERRAIN[9]![2]!);
        else if (plaza) set(x, y, (x + y) % 2 ? TERRAIN[7]![1]! : TERRAIN[7]![2]!);
        else {
          const lane = input.age >= 5 && street.main && (horizontal ? y === street.y + 1 && x % 6 < 3 : x === street.x + 1 && y % 6 < 3);
          set(x, y, lane ? PAPER_RGB : edge ? roadEdge : roadBase);
          if (!look.ruined || unit(input.id, x, y, 61) > 0.3) surface[y * W + x] = 1;
          else set(x, y, TERRAIN[4]![1]!);
        }
      }
    }
  }

  paintMiddle(input, plan, look, set);

  const shadowOf = (x: number, y: number): Rgb | null => {
    if (x < 0 || y < 0 || x >= W || y >= H) return null;
    const s = surface[y * W + x];
    return s === 0 ? low : s === 1 ? roadEdge : null;
  };

  const order = plan.things.filter((t) => t.kind !== "field").sort((a, b) => a.y + a.h - (b.y + b.h) || a.x - b.x);
  for (const thing of order) {
    if (thing.kind === "wall") {
      paintWall(thing, set, look.ruined, input.id);
      continue;
    }
    if (thing.kind === "pier") {
      for (let y = thing.y; y < thing.y + thing.h; y++)
        for (let x = thing.x; x < thing.x + thing.w; x++) {
          const edge = thing.w > thing.h ? y === thing.y + thing.h - 1 : x === thing.x + thing.w - 1;
          set(x, y, edge ? TERRAIN[9]![0]! : (thing.w > thing.h ? x : y) % 3 === 0 ? TERRAIN[9]![0]! : TERRAIN[9]![2]!);
        }
      continue;
    }
    if (thing.kind === "ship" && look.ruined) continue;
    const art = sprite(thing, biome, colors);
    const bob = thing.kind === "ship" ? (look.frame >> 3) % 2 : 0;
    const building = BUILDINGS.has(thing.kind);
    if (building) {
      for (let j = 2; j <= art.h; j++) {
        for (const x of [thing.x + art.w, thing.x + art.w + 1]) {
          const c = shadowOf(x, thing.y + j);
          if (c) set(x, thing.y + j, c);
        }
      }
      for (let i = 1; i <= art.w + 1; i++) {
        const c = shadowOf(thing.x + i, thing.y + art.h);
        if (c) set(thing.x + i, thing.y + art.h, c);
      }
    }
    const rubble = look.ruined && building;
    for (let j = 0; j < art.h; j++) {
      for (let i = 0; i < art.w; i++) {
        const at = (j * art.w + i) * 4;
        if (!art.px[at + 3]) continue;
        if (rubble && (j < art.h / 2 || unit(input.id, thing.x + i, thing.y + j, 62) < 0.3)) continue;
        set(thing.x + i + (thing.kind === "ship" ? bob : 0), thing.y + j, [art.px[at]!, art.px[at + 1]!, art.px[at + 2]!]);
      }
    }
    if (thing.kind === "factory" && !look.ruined) smoke(thing, look.frame, set);
    if (rubble) {
      for (let k = 0; k < 4; k++) set(thing.x + 1 + ((k * 3 + thing.variant) % Math.max(1, art.w - 2)), thing.y + art.h - 1 - (k % 2), k % 2 ? TERRAIN[4]![1]! : DARK_STONE);
    }
  }

  if (!look.ruined) paintPeople(input, plan, colors, look, set);
  return { w: W, h: H, pixels };
}

function paintField(thing: Thing, set: (x: number, y: number, c: Rgb) => void, _input: PlanInput, biome: number): void {
  const green = thing.variant === 1;
  const furrow = green ? TERRAIN[4]![0]! : TERRAIN[3]![0]!;
  const crop = green ? TERRAIN[2]![2]! : thing.variant === 2 ? TERRAIN[6]![1]! : TERRAIN[3]![2]!;
  for (let y = thing.y; y < thing.y + thing.h; y++) {
    for (let x = thing.x; x < thing.x + thing.w; x++) {
      const edge = x === thing.x || y === thing.y || x === thing.x + thing.w - 1 || y === thing.y + thing.h - 1;
      set(x, y, edge ? TERRAIN[biome]![0]! : (thing.variant === 2 ? x : y) % 3 === 0 ? furrow : crop);
    }
  }
}

function paintWall(thing: Thing, set: (x: number, y: number, c: Rgb) => void, ruined: boolean, id: number): void {
  const vertical = thing.variant === 1;
  const stone = [TERRAIN[9]![2]!, TERRAIN[9]![1]!, DARK_STONE];
  for (let y = thing.y; y < thing.y + thing.h; y++) {
    for (let x = thing.x; x < thing.x + thing.w; x++) {
      if (ruined && unit(id, x, y, 63) < 0.35) continue;
      const depth = vertical ? x - thing.x : y - thing.y;
      const along = vertical ? y : x;
      if (depth === 0 && along % 4 === 3) set(x, y, INK);
      else set(x, y, stone[depth]!);
    }
  }
}

/** The middle of the market square, and the towers of the gates. */
function paintMiddle(input: PlanInput, plan: Plan, look: TownLook, set: (x: number, y: number, c: Rgb) => void): void {
  const { size } = input;
  if (size < 2) {
    for (const [x, y] of [[-2, -1], [-1, -2], [1, -2], [2, -1], [2, 1], [1, 2], [-1, 2], [-2, 1]] as const) set(CX + x - 0, CY + y, TERRAIN[9]![1]!);
    set(CX, CY - 1, look.ruined ? DARK_STONE : look.frame % 2 ? LIGHT : WAR);
    set(CX, CY, look.ruined ? DARK_STONE : WAR);
    set(CX - 1, CY, DARK_STONE);
  } else if (look.owners > 1) {
    for (let y = -5; y <= 0; y++) set(CX, CY + y, y === -5 ? LIGHT : y < -1 ? PAPER_RGB : DARK_STONE);
    set(CX - 1, CY, INK);
    set(CX + 1, CY, INK);
  } else {
    for (const [x, y] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const) set(CX + x, CY + y, INK);
    set(CX, CY, look.ruined ? DARK_STONE : TERRAIN[1]![1]!);
  }
  if (size >= 3) {
    const tower = (x: number, y: number, w: number, h: number): void => {
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const edge = i === 0 || j === 0 || i === w - 1 || j === h - 1;
          set(x + i, y + j, edge ? INK : i < w / 2 ? TERRAIN[9]![2]! : TERRAIN[9]![1]!);
        }
    };
    if (!look.ruined || unit(input.id, 5) < 0.5) {
      tower(CX - 9, 34, 5, 7);
      tower(CX + 4, 34, 5, 7);
      tower(CX - 9, 91, 5, 7);
      tower(CX + 4, 91, 5, 7);
      tower(32, CY - 9, 7, 5);
      tower(32, CY + 4, 7, 5);
      tower(157, CY - 9, 7, 5);
      tower(157, CY + 4, 7, 5);
    }
  }
  void plan;
}

function smoke(thing: Thing, frame: number, set: (x: number, y: number, c: Rgb) => void): void {
  for (let k = 0; k < 4; k++) {
    const rise = (Math.floor(frame / 2) + k * 3 + thing.variant * 2) % 12;
    set(thing.x + 8 + (rise >> 2), thing.y - 1 - rise, k % 2 ? SMOG : TERRAIN[7]![1]!);
    if (rise < 6) set(thing.x + 9 + (rise >> 2), thing.y - 1 - rise, SMOG);
  }
}

function paintPeople(input: PlanInput, plan: Plan, colors: TownColors, look: TownLook, set: (x: number, y: number, c: Rgb) => void): void {
  const count = Math.max(1, Math.min(14, Math.floor(Math.log2(look.population + 2)) - 1));
  const road = plan.streets.find((s) => s.key === "h0");
  const lane = plan.streets.find((s) => s.key === "v0");
  const civ = rgb(colors.civ);
  for (let n = 0; n < count; n++) {
    const along = n % 3 !== 2 || !lane;
    const street = along ? road : lane;
    if (!street) continue;
    const length = along ? street.w : street.h;
    const dir = hash(input.id, n, 70) % 2 ? 1 : -1;
    const speed = 1 + (hash(input.id, n, 71) % 2) * 0;
    const at = (((hash(input.id, n, 72) % length) + dir * speed * look.frame) % length + length) % length;
    const offset = hash(input.id, n, 73) % 2;
    const x = along ? street.x + at : street.x + offset + (street.w > 3 ? 1 : 0);
    const y = along ? street.y + offset + (street.h > 3 ? 1 : 0) : street.y + at;
    if (Math.abs(x - CX) < 5 && Math.abs(y - CY) < 5) continue;
    const kind = hash(input.id, n, 74) % 5;
    if (input.age >= 5 && kind < 2) {
      set(x, y, kind ? rgb(LATER.glass) : WAR);
      set(x + (along ? dir : 0), y + (along ? 0 : dir), INK);
    } else if (input.age >= 1 && kind === 0) {
      set(x, y, DARK_STONE);
      set(x - (along ? dir : 0), y - (along ? 0 : dir), INK);
    } else set(x, y, kind % 2 ? civ : PAPER_RGB);
  }
}

export { BUILDINGS };
