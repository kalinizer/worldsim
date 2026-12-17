import { DARKER, type Letters } from "../../sprites/draw";
import { INK, Mesh, letterOf, type Ink } from "./mesh";
import { faithStyleOf, styleOf, type FaithStyle, type Style } from "./styles";

/** Walls go this far into the ground, so nothing floats on a slope. */
const DEEP = -0.6;

/** A room or wing: middle, size and floor and ceiling heights. */
interface Part {
  x: number;
  y: number;
  wide: number;
  deep: number;
  low: number;
  high: number;
  round?: boolean;
}

// ---- What the land gives ----

/** Walls by land: the codes are grassland, steppe, forest, jungle, desert, tundra, snow and mountain. */
const { paper, stone, darkStone, thatch: sand, brick, timber, clay, moon, leaf } = INK;
const WALLS: readonly (readonly Ink[])[] = [
  [paper, brick, stone, timber, sand, moon, clay, paper],
  [sand, paper, clay, brick, stone, sand, moon, timber],
  [timber, paper, timber, darkStone, paper, brick, stone, moon],
  [timber, sand, stone, paper, clay, timber, moon, darkStone],
  [sand, clay, paper, sand, brick, moon, clay, stone],
  [darkStone, timber, stone, timber, sand, paper, brick, clay],
  [timber, darkStone, stone, moon, paper, timber, brick, clay],
  [stone, darkStone, moon, timber, paper, brick, clay, stone],
];
/** Roofs from the land: what poor and old houses use. */
const GROWN: readonly (readonly [Ink, Ink])[] = [
  [sand, leaf], [sand, clay], [timber, sand], [sand, leaf], [sand, clay], [leaf, timber], [timber, darkStone], [darkStone, leaf],
];
const COVERS: readonly (Ink | null)[] = [INK.main, INK.main, INK.main, INK.dark, clay, darkStone, null, null, leaf, paper];
/** Walls that a people builds wherever it lives. */
const OWN_WALLS: readonly Ink[] = [paper, clay, timber, stone, brick, sand, moon, darkStone];

export interface Look {
  style: Style;
  /** Biome code, 2 to 9. */
  biome: number;
  /** 0 before the Middle Ages, 1 until industry, 2 after it. */
  era: number;
}

const wallInk = ({ style, biome, era }: Look): Ink =>
  style.wall >= 8 ? OWN_WALLS[style.wall - 8]! : era === 2 && style.wall % 2 ? brick : WALLS[biome - 2]![style.wall]!;

function coverInk({ style, biome, era }: Look): Ink {
  const grown = GROWN[biome - 2]!;
  if (era === 0 && style.cover % 2 && style.cover < 8) return grown[0];
  return COVERS[style.cover] ?? grown[style.cover - 6]!;
}

/** The colors of walls and roofs, as letters for the sprites of the flat map and the city view. */
export function lettersOf(look: Look): Letters {
  const [wall, roof] = [letterOf(wallInk(look)), letterOf(coverInk(look))];
  return { roof, shade: DARKER[roof] ?? "8", wall, wallShade: DARKER[wall] ?? "8" };
}

const owned = (ink: Ink): boolean => ink === INK.main || ink === INK.dark;
/** Something dark for doors and beams that shows on the wall. */
const beamInk = (wall: Ink): Ink => (wall === timber || wall === darkStone || wall === brick ? paper : timber);

// ---- Roofs ----

/** Stretches a cross section along the longer side. Points run from one eave to the other:
 * across from -1 to 1, and up from 0 to 1. `lift` raises the two ends, as on a saddle. */
function stretch(mesh: Mesh, roof: Ink, wall: Ink, part: Part, rise: number, points: readonly (readonly [number, number])[], over: number, lift = 0): Mesh {
  const along = part.wide >= part.deep;
  const [long, half] = along ? [part.wide / 2, part.deep / 2] : [part.deep / 2, part.wide / 2];
  const at = (l: number, across: number, up: number): readonly [number, number, number] =>
    along ? [part.x + l, part.y + across, part.high + up] : [part.x + across, part.y - l, part.high + up];
  const cuts = lift ? [-1, 0, 1] : [-1, 1];
  for (let c = 0; c + 1 < cuts.length; c++) {
    for (let i = 0; i + 1 < points.length; i++) {
      const spot = (cut: number, [a, u]: readonly [number, number]) => at(cut * (long + over), a * (half + over), u * rise + Math.abs(cut) * lift * u);
      mesh.face(roof, spot(cuts[c]!, points[i]!), spot(cuts[c + 1]!, points[i]!), spot(cuts[c + 1]!, points[i + 1]!), spot(cuts[c]!, points[i + 1]!));
    }
  }
  for (const end of [-1, 1]) mesh.face(wall, ...points.map(([a, u]) => at(end * long, a * half * 0.98, u * rise * 0.96)));
  return mesh;
}

/** A cut-off pyramid with a rectangular foot. */
function taper(mesh: Mesh, ink: Ink, x: number, y: number, low: readonly [number, number], high: readonly [number, number], z: readonly [number, number], top: Ink | null = ink): Mesh {
  const ring = ([w, d]: readonly [number, number], up: number) =>
    [[x - w / 2, y - d / 2, up], [x + w / 2, y - d / 2, up], [x + w / 2, y + d / 2, up], [x - w / 2, y + d / 2, up]] as const;
  const [a, b] = [ring(low, z[0]), ring(high, z[1])];
  for (let i = 0; i < 4; i++) mesh.face(ink, a[i]!, b[i]!, b[(i + 1) % 4]!, a[(i + 1) % 4]!);
  if (top && high[0] > 0 && high[1] > 0) mesh.face(top, ...b);
  return mesh;
}

/** Four slopes that meet in a ridge or a point. */
function hip(mesh: Mesh, ink: Ink, part: Part, rise: number, over = 0.1): Mesh {
  const short = Math.min(part.wide, part.deep);
  const ridge = [part.wide - short, part.deep - short].map((length) => Math.max(0.02, length)) as [number, number];
  return taper(mesh, ink, part.x, part.y, [part.wide + over * 2, part.deep + over * 2], ridge, [part.high, part.high + rise], null);
}

/** Walls that go on above a flat roof. */
function parapet(mesh: Mesh, wall: Ink, part: Part, tall = 0.12): Mesh {
  const { x, y, wide, deep, high } = part;
  taper(mesh, wall, x, y, [wide, deep], [wide, deep], [high, high + tall], null);
  return mesh;
}

function ball(mesh: Mesh, ink: Ink, sides: number, r: number, z: number, at: readonly [number, number], onion = false): number {
  if (onion) {
    mesh.drum(ink, sides, [r * 0.72, r], [z, z + r * 0.6], at).drum(ink, sides, [r, r * 0.42], [z + r * 0.6, z + r * 1.4], at).drum(ink, sides, [r * 0.42, 0], [z + r * 1.4, z + r * 2.3], at);
    return z + r * 2.3;
  }
  mesh.drum(ink, sides, [r, r * 0.78], [z, z + r * 0.55], at).drum(ink, sides, [r * 0.78, 0], [z + r * 0.55, z + r], at);
  return z + r;
}

/** A hipped roof whose corners sweep up, with a ridge that ends in horns. */
function swept(mesh: Mesh, ink: Ink, ridge: Ink, part: Part, rise: number, over: number, lift: number): number {
  const along = part.wide >= part.deep;
  const [long, half] = along ? [part.wide / 2, part.deep / 2] : [part.deep / 2, part.wide / 2];
  const at = (l: number, a: number, up: number): readonly [number, number, number] =>
    along ? [part.x + l, part.y + a, part.high + up] : [part.x + a, part.y - l, part.high + up];
  const [el, ea] = [long + over, half + over];
  const [ml, ma, mid] = [long * 0.74, half * 0.56, rise * 0.42];
  const top = Math.max(0.04, long - half * 0.62);
  for (const s of [1, -1] as const) {
    const eave = [at(-s * (el + 0.07), s * (ea + 0.07), lift), at(0, s * ea, -0.05), at(s * (el + 0.07), s * (ea + 0.07), lift)] as const;
    const ring = [at(-s * ml, s * ma, mid), at(0, s * ma, mid), at(s * ml, s * ma, mid)] as const;
    mesh.face(ink, eave[0], ring[0], ring[1], eave[1]).face(ink, eave[1], ring[1], ring[2], eave[2]);
    mesh.face(ink, ring[0], at(-s * top, 0, rise), at(s * top, 0, rise), ring[2]);
    const end = [at(s * (el + 0.07), s * (ea + 0.07), lift), at(s * el, 0, -0.05), at(s * (el + 0.07), -s * (ea + 0.07), lift)] as const;
    const side = [at(s * ml, s * ma, mid), at(s * ml, 0, mid), at(s * ml, -s * ma, mid)] as const;
    mesh.face(ink, end[0], side[0], side[1], end[1]).face(ink, end[1], side[1], side[2], end[2]);
    mesh.face(ink, side[0], at(s * top, 0, rise), side[2]);
    const [hx, hy] = at(s * top, 0, 0);
    mesh.block(ridge, 0.07, 0.07, [part.high + rise - 0.04, part.high + rise + 0.13], [hx, hy]);
  }
  const [rx, ry] = along ? [top * 2, 0.06] : [0.06, top * 2];
  mesh.block(ridge, rx, ry, [part.high + rise - 0.05, part.high + rise + 0.05], [part.x, part.y]);
  return part.high + rise + 0.05;
}

/** An open pavilion with a dome on four posts. */
function pavilion(mesh: Mesh, post: Ink, roof: Ink, r: number, z: number, [x, y]: readonly [number, number]): number {
  for (const dx of [-1, 1]) for (const dy of [-1, 1]) mesh.block(post, r * 0.3, r * 0.3, [z, z + r * 1.3], [x + dx * r * 0.7, y + dy * r * 0.7]);
  mesh.block(post, r * 2.1, r * 2.1, [z + r * 1.3, z + r * 1.5], [x, y]);
  return ball(mesh, roof, 6, r * 0.9, z + r * 1.5, [x, y]);
}

/** Beams that stick out of mud walls. Masons climb on them to plaster the house. */
function beams(mesh: Mesh, part: Part, z: number, step = 0.4): void {
  const many = (length: number) => Math.max(2, Math.round(length / step));
  for (let i = 0; i < many(part.wide); i++) mesh.block(timber, 0.045, part.deep + 0.2, [z, z + 0.045], [part.x + ((i + 0.5) / many(part.wide) - 0.5) * part.wide, part.y]);
  for (let i = 0; i < many(part.deep); i++) mesh.block(timber, part.wide + 0.2, 0.045, [z, z + 0.045], [part.x, part.y + ((i + 0.5) / many(part.deep) - 0.5) * part.deep]);
}

const GABLE = [[-1, 0], [0, 1], [1, 0]] as const;
const BARN = [[-1, 0], [-0.66, 0.66], [0, 1], [0.66, 0.66], [1, 0]] as const;
const VAULT = [[-1, 0], [-0.8, 0.6], [-0.3, 0.97], [0.3, 0.97], [0.8, 0.6], [1, 0]] as const;
const FLARED = [[-1.2, -0.06], [-0.5, 0.42], [0, 1], [0.5, 0.42], [1.2, -0.06]] as const;
const SHED = [[-1, 0], [-1, 1], [1, 0.12], [1, 0]] as const;

/** gable, steep, barn, vault, flared, saddle, shed, steps, hip, pagoda, tall hip, flat, horned, terraces, dome, onion,
 * then swept, hip and gable, stacked gables, mud pinnacles, roof pavilions, wind tower and dragon gable */
function addRoof(mesh: Mesh, look: Look, part: Part, main = true): number {
  const kind = look.style.roof;
  const [roof, wall] = [coverInk(look), wallInk(look)];
  const { x, y, wide, deep, high } = part;
  const short = Math.min(wide, deep);
  if (part.round) {
    const r = short / 2;
    if (kind === 14 || kind === 15 || kind === 20 || kind === 21) {
      const top = ball(mesh, roof, 8, r * 1.04, high, [x, y], kind === 15);
      // A felt tent has a ring for the smoke, and a belt in the color of its owner.
      if (look.style.cover === 9) mesh.drum(INK.main, 8, [r * 1.05, r * 1.05], [high - 0.07, high], [x, y]).drum(darkStone, 6, [r * 0.24, 0.02], [top - 0.1, top + 0.03], [x, y]);
      return top;
    }
    if (kind === 11 || kind === 12 || kind === 13 || kind === 19) {
      mesh.drum(wall, 8, [r, r], [high, high + 0.12], [x, y], roof);
      if (kind === 19) mesh.drum(wall, 6, [r * 0.5, 0.04], [high + 0.1, high + 0.5], [x, y]);
      return high + 0.12;
    }
    const tall = kind === 1 || kind === 10 ? r * 2.6 : kind === 3 || kind === 6 ? r : r * 1.6;
    if (kind === 9 || kind === 4 || kind === 5 || (kind >= 16 && kind <= 18)) {
      mesh.drum(roof, 8, [r * 1.55, r * 0.7], [high - 0.05, high + tall * 0.4], [x, y]).drum(roof, 8, [r * 0.8, 0], [high + tall * 0.4, high + tall * 1.1], [x, y]);
      return high + tall * 1.1;
    }
    mesh.drum(roof, 8, [r * 1.35, 0], [high - 0.04, high + tall], [x, y]);
    return high + tall;
  }
  switch (kind) {
    case 0:
      stretch(mesh, roof, wall, part, short * 0.6, GABLE, 0.08);
      return high + short * 0.6;
    case 1:
      stretch(mesh, roof, wall, part, short * 1.15, GABLE, 0.12);
      return high + short * 1.15;
    case 2:
      stretch(mesh, roof, wall, part, short * 0.72, BARN, 0.07);
      return high + short * 0.72;
    case 3:
      stretch(mesh, roof, wall, part, short * 0.5, VAULT, 0.04);
      return high + short * 0.5;
    case 4:
      stretch(mesh, roof, wall, part, short * 0.78, FLARED, 0.1);
      return high + short * 0.78;
    case 5:
      stretch(mesh, roof, wall, part, short * 0.62, FLARED, 0.16, 0.34);
      return high + short * 0.62;
    case 6:
      stretch(mesh, roof, wall, part, short * 0.5, SHED, 0.06);
      return high + short * 0.5;
    case 7: {
      stretch(mesh, roof, wall, part, short * 0.78, GABLE, 0);
      const along = wide >= deep;
      for (const end of [-1, 1]) {
        for (const [share, up] of [[0.72, 0.34], [0.36, 0.68]] as const) {
          const at = along ? ([x + (end * wide) / 2, y] as const) : ([x, y + (end * deep) / 2] as const);
          const size = along ? ([0.09, deep * share] as const) : ([wide * share, 0.09] as const);
          if (main || end > 0) mesh.block(wall, size[0], size[1], [high, high + short * up + 0.1], at);
        }
      }
      return high + short * 0.78;
    }
    case 8:
      hip(mesh, roof, part, short * 0.5);
      return high + short * 0.5;
    case 9: {
      const step = short * 0.24;
      taper(mesh, roof, x, y, [wide + 0.36, deep + 0.36], [wide * 0.66, deep * 0.66], [high - 0.06, high + step], null);
      mesh.block(wall, wide * 0.62, deep * 0.62, [high + step * 0.6, high + step + 0.16], [x, y]);
      hip(mesh, roof, { ...part, wide: wide * 0.62, deep: deep * 0.62, high: high + step + 0.12 }, short * 0.42, 0.14);
      return high + step + 0.12 + short * 0.42;
    }
    case 10:
      hip(mesh, roof, part, short * 1.25, 0.05);
      return high + short * 1.25;
    case 11:
    case 12:
      mesh.face(roof, [x - wide / 2, y - deep / 2, high], [x + wide / 2, y - deep / 2, high], [x + wide / 2, y + deep / 2, high], [x - wide / 2, y + deep / 2, high]);
      parapet(mesh, wall, part);
      if (kind === 12) for (const dx of [-1, 1]) for (const dy of [-1, 1]) mesh.drum(wall, 4, [0.1, 0], [high, high + 0.36], [x + (dx * (wide - 0.1)) / 2, y + (dy * (deep - 0.1)) / 2]);
      return high + 0.12;
    case 13:
      mesh.block(wall, wide * 0.68, deep * 0.7, [high, high + 0.24], [x - wide * 0.1, y], roof);
      mesh.block(wall, wide * 0.34, deep * 0.4, [high + 0.24, high + 0.44], [x - wide * 0.18, y], roof);
      return high + 0.44;
    case 16:
      return swept(mesh, roof, roof === INK.main ? INK.dark : darkStone, part, short * 0.62, 0.17, 0.13);
    case 17: {
      const [up, low] = [short * 0.34, 0.2];
      taper(mesh, roof, x, y, [wide + low * 2, deep + low * 2], [wide * 0.72, deep * 0.6], [high - 0.07, high + up], null);
      stretch(mesh, roof, wall, { ...part, wide: wide * 0.72, deep: deep * 0.6, high: high + up - 0.02 }, short * 0.36, GABLE, 0.07);
      const along = wide * 0.72 >= deep * 0.6;
      const peak = high + up + short * 0.34;
      for (const end of [-1, 0, 1]) {
        const spot = along ? ([x + end * wide * 0.33, y] as const) : ([x, y + end * deep * 0.27] as const);
        mesh.block(timber, along ? 0.06 : 0.2, along ? 0.2 : 0.06, [peak - 0.03, peak + 0.05], spot);
      }
      return peak;
    }
    case 18: {
      const along = wide >= deep;
      let peak = high;
      for (const [share, up] of [[1, 0], [0.7, 0.12], [0.4, 0.24]] as const) {
        const tier = { ...part, wide: along ? wide * share : wide, deep: along ? deep : deep * share, high: high + up };
        stretch(mesh, up === 0.12 ? (roof === INK.main ? INK.dark : clay) : roof, wall, tier, short * 0.92, FLARED, 0.1, 0.12);
        peak = high + up + short * 0.92;
        for (const end of [-1, 1]) {
          const reach = end * ((along ? wide : deep) * share * 0.5 + 0.1);
          mesh.drum(INK.light, 4, [0.035, 0], [peak, peak + 0.26], along ? [x + reach, y] : [x, y + reach]);
        }
      }
      return peak;
    }
    case 19:
      mesh.face(roof, [x - wide / 2, y - deep / 2, high], [x + wide / 2, y - deep / 2, high], [x + wide / 2, y + deep / 2, high], [x - wide / 2, y + deep / 2, high]);
      parapet(mesh, wall, part, 0.09);
      for (const dx of [-1, 0, 1]) for (const dy of [-1, 1]) if (main || dx) mesh.drum(wall, 4, [0.11, 0], [high, high + (dx ? 0.36 : 0.24)], [x + (dx * (wide - 0.1)) / 2, y + (dy * (deep - 0.1)) / 2]);
      beams(mesh, part, high - 0.1);
      return high + 0.1;
    case 20:
      mesh.block(wall, wide + 0.2, deep + 0.2, [high - 0.03, high + 0.03], [x, y], wall);
      parapet(mesh, wall, { ...part, high: high + 0.02 }, 0.08);
      if (!main) return high + 0.1;
      for (const dx of [-1, 1]) pavilion(mesh, wall, roof, 0.12, high + 0.03, [x + dx * (wide / 2 - 0.14), y + deep / 2 - 0.14]);
      return ball(mesh, roof, 8, short * 0.26, high + 0.03, [x, y - deep * 0.12], look.style.cover % 2 === 1);
    case 21:
      mesh.face(wall, [x - wide / 2, y - deep / 2, high], [x + wide / 2, y - deep / 2, high], [x + wide / 2, y + deep / 2, high], [x - wide / 2, y + deep / 2, high]);
      parapet(mesh, wall, part, 0.08);
      if (main) {
        const spot = [x - wide * 0.3, y - deep * 0.18] as const;
        mesh.block(wall, 0.2, 0.2, [high, high + 0.62], spot);
        for (const dx of [-0.05, 0.05]) mesh.block(INK.ink, 0.04, 0.22, [high + 0.32, high + 0.54], [spot[0] + dx, spot[1]]);
        ball(mesh, roof, 8, short * 0.3, high, [x + wide * 0.16, y]);
      }
      return high + 0.1;
    case 22: {
      stretch(mesh, roof, wall, part, short * 0.82, GABLE, 0.12);
      const along = wide >= deep;
      const peak = high + short * 0.82;
      for (const end of main ? [-1, 1] : [1]) {
        for (const lean of [-1, 1]) {
          const l = end * ((along ? wide : deep) / 2 + 0.13);
          const spot = (a: number, z: number) => (along ? ([x + l, y + a, z] as const) : ([x + a, y + l, z] as const));
          const board = [spot(-lean * 0.05, peak - 0.08), spot(lean * 0.2, peak + 0.2), spot(lean * 0.13, peak + 0.24), spot(-lean * 0.12, peak - 0.06)] as const;
          mesh.face(timber, ...board).face(timber, ...[...board].reverse());
        }
      }
      return peak;
    }
    default: {
      parapet(mesh, wall, part, 0.07);
      mesh.face(wall, [x - wide / 2, y - deep / 2, high], [x + wide / 2, y - deep / 2, high], [x + wide / 2, y + deep / 2, high], [x - wide / 2, y + deep / 2, high]);
      return ball(mesh, roof, 8, short * 0.44, high, [x, y], kind === 15);
    }
  }
}

// ---- Walls and what is on them ----

/** A flat piece on the front and the back wall. `u` runs along the wall. */
function onFront(mesh: Mesh, ink: Ink, part: Part, [u0, u1]: readonly [number, number], [z0, z1]: readonly [number, number], out = 0.012, back = true): void {
  for (const side of back ? [1, -1] : [1]) {
    const y = part.y + side * (part.deep / 2 + out);
    mesh.face(ink, [part.x + side * u0, y, z0], [part.x + side * u0, y, z1], [part.x + side * u1, y, z1], [part.x + side * u1, y, z0]);
  }
}

function addRoom(mesh: Mesh, ink: Ink, part: Part): void {
  if (part.round) mesh.drum(ink, 8, [part.wide / 2, part.wide / 2], [part.low, part.high], [part.x, part.y]);
  else mesh.block(ink, part.wide, part.deep, [part.low, part.high], [part.x, part.y]);
}

function windowsOn(mesh: Mesh, part: Part, floor: number, ink: Ink = INK.shutter, step = 0.3): void {
  if (part.round) return;
  const count = Math.max(2, Math.round(part.wide / step));
  for (let z = floor + 0.22; z < part.high - 0.1; z += 0.4) {
    for (let i = 0; i < count; i++) {
      const u = ((i + 0.5) / count - 0.5) * part.wide;
      onFront(mesh, ink, part, [u - 0.05, u + 0.05], [z, z + 0.13]);
    }
  }
}

function addTrim(mesh: Mesh, look: Look, part: Part, floor: number): void {
  const wall = wallInk(look);
  const beam = beamInk(wall);
  const w = part.wide / 2;
  if (part.round) return;
  switch (look.style.trim) {
    case 1: // beams
      for (const u of [-w + 0.02, 0, w - 0.02]) onFront(mesh, beam, part, [u - 0.025, u + 0.025], [floor, part.high]);
      onFront(mesh, beam, part, [-w, w], [part.high - 0.06, part.high]);
      break;
    case 2: // corner stones
      for (const u of [-w + 0.05, w - 0.05]) onFront(mesh, beam === paper ? paper : stone, part, [u - 0.05, u + 0.05], [floor, part.high]);
      break;
    case 3: // a painted band
      onFront(mesh, INK.main, part, [-w, w], [part.high - 0.1, part.high]);
      break;
    case 4: // stripes
      for (let z = floor + 0.1; z < part.high; z += 0.16) onFront(mesh, beam, part, [-w, w], [z, z + 0.045]);
      break;
    case 5: // crossed beams
      for (const side of [1, -1]) {
        const y = part.y + side * (part.deep / 2 + 0.014);
        for (const lean of [1, -1]) mesh.face(beam, [part.x - w * lean, y, floor], [part.x - w * lean + 0.06, y, floor], [part.x + w * lean, y, part.high], [part.x + w * lean - 0.06, y, part.high]);
      }
      break;
    case 6: // a dark foot
      onFront(mesh, darkStone, part, [-w, w], [floor, floor + 0.14]);
      break;
    case 8: { // red columns under the eaves
      const count = Math.max(3, Math.round(part.wide / 0.34) + 1);
      for (let i = 0; i < count; i++) mesh.block(wall === clay ? INK.ink : INK.mars, 0.055, part.deep + 0.14, [floor, part.high - 0.02], [part.x + (i / (count - 1) - 0.5) * (part.wide - 0.06), part.y]);
      break;
    }
    case 9: // beams that stick out
      for (let z = floor + 0.24; z < part.high - 0.16; z += 0.36) beams(mesh, part, z);
      break;
    case 10: { // pointed arches
      const count = Math.max(2, Math.round(part.wide / 0.3));
      for (let i = 0; i < count; i++) {
        const u = part.x + ((i + 0.5) / count - 0.5) * part.wide;
        for (const side of [1, -1]) {
          const y = part.y + side * (part.deep / 2 + 0.016);
          const tall = Math.min(0.3, part.high - floor - 0.06);
          mesh.face(INK.shutter, [u - side * 0.09, y, floor], [u - side * 0.09, y, floor + tall * 0.6], [u, y, floor + tall], [u + side * 0.09, y, floor + tall * 0.6], [u + side * 0.09, y, floor]);
        }
      }
      onFront(mesh, INK.main, part, [-w, w], [part.high - 0.06, part.high]);
      break;
    }
    case 11: { // a painted zigzag
      const count = Math.max(3, Math.round(part.wide / 0.2));
      for (let i = 0; i < count; i++) {
        const u = part.x + ((i + 0.5) / count - 0.5) * part.wide;
        const half = (part.wide / count) * 0.5;
        for (const side of [1, -1]) {
          const y = part.y + side * (part.deep / 2 + 0.016);
          mesh.face(i % 2 ? INK.dark : INK.main, [u - side * half, y, part.high - 0.16], [u, y, part.high - 0.02], [u + side * half, y, part.high - 0.16]);
        }
      }
      onFront(mesh, darkStone, part, [-w, w], [floor, floor + 0.07]);
      break;
    }
  }
}

/** Puts up one house. Sizes are those of the main room. */
function build(look: Look, wide: number, deep: number, floors: number): Mesh {
  const { style } = look;
  const mesh = new Mesh();
  const wall = wallInk(look);
  const floor = [0, 0.14, 0.32, 0.2][style.base]!;
  const tall = floors * 0.4 * [0.88, 1, 1.18][style.height]! + 0.04;
  const foot = style.base === 2 ? floor : DEEP;
  const main: Part = { x: 0, y: 0, wide, deep, low: foot, high: floor + tall };
  const parts = [main];
  if (style.base === 1) mesh.block(wall === stone ? darkStone : stone, wide + 0.2, deep + 0.2, [DEEP, floor]);
  else if (style.base === 2) for (const dx of [-1, 1]) for (const dy of [-1, 1]) mesh.block(darkStone, 0.07, 0.07, [DEEP, floor], [dx * (wide / 2 - 0.06), dy * (deep / 2 - 0.06)]);
  else if (style.base === 3) mesh.block(stone, wide + 0.16, deep + 0.16, [DEEP, floor]).block(stone, wide + 0.4, deep + 0.4, [DEEP, floor / 2]);
  switch (style.plan) {
    case 1: // round
      main.wide = main.deep = Math.min(wide, deep * 1.25);
      main.round = true;
      break;
    case 2: // a wing to the front
      main.y -= 0.08;
      parts.push({ x: wide * 0.24, y: deep * 0.42, wide: wide * 0.42, deep: deep * 0.6, low: foot, high: floor + tall * 0.8 });
      break;
    case 3: // the upper floor sticks out
      addRoom(mesh, style.trim % 2 ? stone : wall, { ...main, wide: wide * 0.8, deep: deep * 0.78, high: floor + tall * 0.5 });
      main.low = floor + tall * 0.42;
      break;
    case 4: // two houses as one
      main.wide = wide * 0.56;
      main.x = -wide * 0.24;
      parts.push({ x: wide * 0.28, y: 0.05, wide: wide * 0.48, deep: deep * 0.86, low: foot, high: floor + tall * 0.66 });
      break;
    case 5: { // a porch
      const y = deep / 2 + 0.16;
      mesh.box(coverInk(look), [-wide / 2, wide / 2], [deep / 2, y + 0.06], [floor + 0.32, floor + 0.36]);
      for (const x of [-wide / 2 + 0.05, 0, wide / 2 - 0.05]) mesh.block(beamInk(wall), 0.05, 0.05, [style.base === 2 ? DEEP : floor - 0.1, floor + 0.32], [x, y]);
      break;
    }
    case 6: // around a yard
      main.y = -deep * 0.3;
      main.deep = deep * 0.6;
      for (const side of [-1, 1]) parts.push({ x: side * wide * 0.38, y: deep * 0.28, wide: wide * 0.26, deep: deep * 0.6, low: foot, high: floor + tall * 0.75 });
      break;
    case 7: // a small tower on one end
      main.wide = wide * 0.82;
      main.x = wide * 0.08;
      break;
  }
  let peak = 0;
  for (const [i, part] of parts.entries()) {
    addRoom(mesh, wall, part);
    peak = Math.max(peak, addRoof(mesh, look, part, i === 0));
    if (i === 0) {
      addTrim(mesh, look, part, Math.max(floor, part.low));
      windowsOn(mesh, part, Math.max(floor, part.low));
    }
  }
  if (style.plan === 7) {
    const side = Math.min(wide, deep) * 0.5;
    const z = main.high + 0.34;
    mesh.block(wall, side, side, [foot, z], [-wide * 0.42, 0]);
    addTop(mesh, look, [-wide * 0.42, 0], side / 2, z);
  }
  // The door faces the street. On houses without a roof in the owner's color, the door has it.
  const front = { ...main, low: floor };
  if (!main.round) {
    const u = style.plan === 2 ? -main.wide * 0.2 : 0;
    onFront(mesh, owned(coverInk(look)) ? INK.ink : INK.main, front, [u - 0.08, u + 0.08], [style.plan === 3 ? main.low : floor, (style.plan === 3 ? main.low : floor) + 0.25], 0.02);
  } else {
    const r = main.wide / 2;
    mesh.block(owned(coverInk(look)) ? INK.ink : INK.main, 0.17, 0.05, [floor, floor + 0.25], [0, r * 0.95]);
  }
  if (style.trim === 7) mesh.drum(INK.main, 4, [0.05, 0], [peak - 0.03, peak + 0.24], [main.x, main.y]);
  if (look.era === 2) mesh.block(wall === brick ? darkStone : brick, 0.12, 0.12, [main.high, Math.max(peak, main.high) + 0.16], [main.x + main.wide * 0.3, main.y - main.deep * 0.2]);
  return mesh;
}

// ---- Towers, walls and castles ----

/** crenels, cone, hip, dome, onion, pagoda, wide platform, needle, mud pinnacle, pavilion */
function addTop(mesh: Mesh, look: Look, at: readonly [number, number], r: number, z: number, wall = wallInk(look)): number {
  const roof = coverInk(look);
  const [x, y] = at;
  const part: Part = { x, y, wide: r * 2, deep: r * 2, low: 0, high: z };
  switch (look.style.top) {
    case 0:
      for (const dx of [-1, 1]) for (const dy of [-1, 1]) mesh.block(wall, r * 0.6, r * 0.6, [z, z + 0.16], [x + dx * r * 0.7, y + dy * r * 0.7]);
      return z + 0.16;
    case 1:
      mesh.drum(roof, 6, [r * 1.35, 0], [z, z + r * 2.4], at);
      return z + r * 2.4;
    case 2:
      hip(mesh, roof, part, r * 1.4, r * 0.25);
      return z + r * 1.4;
    case 3:
      return ball(mesh, roof, 8, r * 1.02, z, at);
    case 4:
      return ball(mesh, roof, 8, r * 1.05, z, at, true);
    case 5:
      taper(mesh, roof, x, y, [r * 3.1, r * 3.1], [r * 1.3, r * 1.3], [z - 0.05, z + r * 0.6], null);
      mesh.block(wall, r * 1.3, r * 1.3, [z + r * 0.3, z + r * 1.1], at);
      taper(mesh, roof, x, y, [r * 2.4, r * 2.4], [0.02, 0.02], [z + r, z + r * 2.1], null);
      return z + r * 2.1;
    case 6:
      mesh.block(wall, r * 2.7, r * 2.7, [z, z + 0.14], at, roof);
      return z + 0.14;
    case 8: {
      mesh.drum(wall, 6, [r * 1.15, r * 0.3], [z, z + r * 2.2], at).drum(wall, 6, [r * 0.3, 0], [z + r * 2.2, z + r * 3], at);
      for (const up of [0.3, 1.2]) mesh.block(timber, r * 2.7, 0.045, [z + r * up, z + r * up + 0.045], at).block(timber, 0.045, r * 2.7, [z + r * up, z + r * up + 0.045], at);
      return z + r * 3;
    }
    case 9:
      mesh.block(wall, r * 2.3, r * 2.3, [z, z + r * 0.25], at);
      return pavilion(mesh, wall, roof, r * 0.95, z + r * 0.25, at);
    default:
      mesh.drum(roof, 4, [r * 1.3, r * 0.25], [z, z + r * 1.6], at).drum(roof, 4, [r * 0.25, 0], [z + r * 1.6, z + r * 4], at);
      return z + r * 4;
  }
}

const foundation = (body: Ink): Ink => (body === stone ? darkStone : stone);

/** Town walls are built of something that lasts. */
function wallStone(look: Look): Ink {
  const wall = wallInk(look);
  if (look.style.guard === 1) return timber;
  return wall === timber || wall === paper ? stone : wall;
}

/** stone with crenels, palisade, smooth clay, roofed, rampart */
function townWall(look: Look): Mesh {
  const mesh = new Mesh();
  const ink = wallStone(look);
  switch (look.style.guard) {
    case 1:
      mesh.block(ink, 1.1, 0.12, [DEEP * 2, 0.5]);
      for (let i = 0; i < 5; i++) mesh.drum(ink, 4, [0.13, 0], [0.48, 0.74], [(i - 2) * 0.22, 0]);
      return mesh;
    case 2:
      taper(mesh, ink, 0, 0, [1.1, 0.42], [1.1, 0.2], [DEEP * 2, 0.62]);
      return mesh.drum(ink, 4, [0.15, 0], [0.6, 0.84]);
    case 3:
      mesh.block(ink, 1.1, 0.2, [DEEP * 2, 0.56]);
      return stretch(mesh, coverInk(look), ink, { x: 0, y: 0, wide: 1.1, deep: 0.22, low: 0, high: 0.56 }, 0.16, GABLE, 0.07);
    case 4:
      taper(mesh, leaf, 0, 0, [1.1, 0.9], [1.1, 0.3], [DEEP * 2, 0.4]);
      return mesh.block(timber, 1.1, 0.06, [0.4, 0.6]);
    default:
      mesh.block(ink, 1.1, 0.24, [DEEP * 2, 0.55]);
      for (const x of [-0.4, 0, 0.4]) mesh.block(ink, 0.18, 0.26, [0.55, 0.68], [x, 0]);
      return mesh;
  }
}

function wallTower(look: Look): Mesh {
  const ink = wallStone(look);
  const mesh = look.style.keep % 2 ? new Mesh().block(ink, 0.6, 0.6, [DEEP * 2, 0.95]) : new Mesh().drum(ink, 6, [0.34, 0.3], [DEEP * 2, 0.95]);
  addTop(mesh, look, [0, 0], 0.3, 0.95, ink);
  return mesh;
}

function gate(look: Look): Mesh {
  const ink = wallStone(look);
  const mesh = new Mesh().block(ink, 1.1, 0.4, [DEEP * 2, 0.8]).block(INK.ink, 0.4, 0.44, [0, 0.46]);
  for (const x of [-0.5, 0.5]) {
    mesh.block(ink, 0.36, 0.5, [DEEP * 2, 1.1], [x, 0]);
    addTop(mesh, look, [x, 0], 0.19, 1.1, ink);
  }
  return mesh.block(INK.main, 0.3, 0.46, [0.5, 0.74]);
}

/** four towers, one great tower, tiers with roofs, steps, two towers, a ring with a hall, then palaces: on a terrace with
 * swept roofs, of mud, on a pyramid, under domes, in a ring of stone, of felt, behind pylons, and a town in one house */
function castle(look: Look): Mesh {
  const mesh = new Mesh();
  const ink = wallStone(look);
  const roof = coverInk(look);
  const flag = (z: number, x = 0, y = 0) => mesh.block(INK.ink, 0.08, 0.08, [z, z + 1.1], [x, y]).box(INK.main, [x + 0.04, x + 0.78], [y - 0.03, y + 0.03], [z + 0.62, z + 1.05]);
  const slits = (part: Part, floor = 0.1) => windowsOn(mesh, part, floor, INK.shutter, 0.42);
  const room = (part: Part): Part => {
    addRoom(mesh, ink, part);
    slits(part, Math.max(0.2, part.low));
    return part;
  };
  switch (look.style.keep) {
    case 1: {
      const main = room({ x: 0, y: -0.1, wide: 1.1, deep: 1, low: DEEP, high: 2.3 });
      room({ x: 0.75, y: 0.35, wide: 0.9, deep: 0.7, low: DEEP, high: 0.8 });
      addRoof(mesh, look, { x: 0.75, y: 0.35, wide: 0.9, deep: 0.7, low: 0, high: 0.8 });
      flag(addTop(mesh, look, [main.x, main.y], 0.55, 2.3, ink) - 0.1, 0, -0.1);
      break;
    }
    case 2: {
      mesh.block(stone, 2, 1.7, [DEEP, 0.35]);
      let z = 0.35;
      for (const size of [1.5, 1.14, 0.8]) {
        room({ x: 0, y: 0, wide: size, deep: size * 0.86, low: z, high: z + 0.5 });
        taper(mesh, roof, 0, 0, [size + 0.5, size * 0.86 + 0.5], [size * 0.7, size * 0.6], [z + 0.44, z + 0.72], null);
        z += 0.56;
      }
      addRoof(mesh, look, { x: 0, y: 0, wide: 0.66, deep: 0.56, low: 0, high: z });
      flag(z + 0.3);
      break;
    }
    case 3: {
      let z = DEEP;
      for (const [size, up] of [[2.2, 0.45], [1.7, 0.95], [1.2, 1.45]] as const) {
        mesh.block(ink, size, size * 0.84, [z, up]);
        z = up;
      }
      for (let i = 0; i < 3; i++) mesh.block(sand, 0.4, 0.3, [DEEP, 0.36 + i * 0.5], [0, 0.95 - i * 0.22]);
      const hall = room({ x: 0, y: 0, wide: 0.8, deep: 0.6, low: 1.45, high: 1.95 });
      flag(addRoof(mesh, look, hall) - 0.1);
      break;
    }
    case 4: {
      const main = room({ x: 0, y: 0, wide: 1.7, deep: 0.9, low: DEEP, high: 1.05 });
      const z = addRoof(mesh, look, main);
      for (const x of [-0.85, 0.85]) {
        mesh.block(ink, 0.56, 0.56, [DEEP, 1.75], [x, 0.2]);
        addTop(mesh, look, [x, 0.2], 0.28, 1.75, ink);
      }
      flag(z - 0.1);
      break;
    }
    case 5: {
      for (const [x, y, w, d] of [[0, -0.85, 2, 0.2], [0, 0.85, 2, 0.2], [-0.95, 0, 0.2, 1.7], [0.95, 0, 0.2, 1.7]] as const) mesh.block(ink, w, d, [DEEP, 0.7], [x, y]);
      for (const x of [-0.95, 0.95]) {
        mesh.drum(ink, 6, [0.26, 0.23], [DEEP, 1.05], [x, 0.85]);
        addTop(mesh, look, [x, 0.85], 0.22, 1.05, ink);
      }
      const hall = room({ x: 0, y: -0.2, wide: 1.1, deep: 0.8, low: DEEP, high: 1.35 });
      flag(addRoof(mesh, look, hall) - 0.1, 0, -0.2);
      break;
    }
    case 6: {
      mesh.block(moon, 2.5, 2, [DEEP, 0.16]).block(moon, 2.1, 1.6, [0.16, 0.34]).block(sand, 0.5, 0.34, [DEEP, 0.24], [0, 1]);
      const inner: Part = { x: 0, y: -0.2, wide: 1.5, deep: 0.82, low: 0.34, high: 0.95 };
      addRoom(mesh, paper, inner);
      addTrim(mesh, { ...look, style: { ...look.style, trim: 8 } }, inner, 0.34);
      taper(mesh, roof, 0, -0.2, [2, 1.32], [1.1, 0.5], [0.88, 1.16], null);
      const upper: Part = { ...inner, wide: 1.12, deep: 0.54, low: 1, high: 1.36 };
      addRoom(mesh, INK.mars, upper);
      flag(swept(mesh, roof, INK.light, upper, 0.46, 0.24, 0.16) - 0.15, 0, -0.2);
      for (const x of [-0.92, 0.92]) {
        const wing: Part = { x, y: 0.45, wide: 0.42, deep: 0.62, low: 0.16, high: 0.62 };
        addRoom(mesh, paper, wing);
        swept(mesh, roof, INK.dark, wing, 0.3, 0.12, 0.09);
      }
      break;
    }
    case 7: {
      const mud = wallInk(look) === sand ? sand : clay;
      const main: Part = { x: 0, y: 0, wide: 1.9, deep: 1.2, low: DEEP, high: 0.95 };
      addRoom(mesh, mud, main);
      slits(main, 0.2);
      for (const z of [0.4, 0.75]) beams(mesh, main, z, 0.36);
      for (let i = 0; i < 6; i++) for (const y of [-0.55, 0.55]) mesh.drum(mud, 5, [0.11, 0.03], [0.93, 1.25], [(i - 2.5) * 0.36, y]);
      for (const [x, tall] of [[-0.66, 1.5], [0, 1.95], [0.66, 1.5]] as const) {
        taper(mesh, mud, x, 0.62, [0.46, 0.42], [0.32, 0.3], [DEEP, tall]);
        for (const z of [0.6, 1, 1.4]) if (z < tall) mesh.block(timber, 0.62, 0.045, [z, z + 0.045], [x, 0.66]).block(timber, 0.045, 0.6, [z, z + 0.045], [x, 0.64]);
        mesh.drum(mud, 6, [0.2, 0.02], [tall, tall + 0.5], [x, 0.62]);
      }
      flag(1, 0, -0.2);
      break;
    }
    case 8: {
      const body = wallInk(look) === paper ? moon : ink;
      for (let i = 0; i < 5; i++) mesh.block(body, 2.3 - i * 0.36, 2.1 - i * 0.34, [i ? i * 0.3 : DEEP, (i + 1) * 0.3], [0, 0], i % 2 ? body : INK.main);
      for (const [sx, sy] of [[0, 1], [0, -1]] as const) mesh.face(paper, [-0.24 * sy + sx, 1.16 * sy, 0], [0.24 * sy + sx, 1.16 * sy, 0], [0.2 * sy + sx, 0.36 * sy, 1.52], [-0.2 * sy + sx, 0.36 * sy, 1.52]);
      const shrine: Part = { x: 0, y: -0.04, wide: 0.72, deep: 0.5, low: 1.5, high: 1.92 };
      addRoom(mesh, body, shrine);
      mesh.block(INK.main, 0.8, 0.58, [1.92, 2.02], [0, -0.04]).block(body, 0.5, 0.1, [2.02, 2.42], [0, -0.04]).block(INK.main, 0.36, 0.12, [2.12, 2.3], [0, -0.04]);
      mesh.block(INK.ink, 0.2, 0.04, [1.5, 1.78], [0, 0.22]);
      flag(1.5, 0.5, -0.2);
      break;
    }
    case 9: {
      const body = ink === stone ? (look.style.wall % 2 ? sand : moon) : ink;
      const main: Part = { x: 0, y: 0, wide: 1.8, deep: 1.3, low: DEEP, high: 0.95 };
      mesh.block(foundation(body), 2.2, 1.7, [DEEP, 0.12]);
      addRoom(mesh, body, main);
      addTrim(mesh, { ...look, style: { ...look.style, trim: 10 } }, main, 0.12);
      parapet(mesh, body, main, 0.1);
      mesh.face(body, [-0.9, -0.65, 0.95], [0.9, -0.65, 0.95], [0.9, 0.65, 0.95], [-0.9, 0.65, 0.95]);
      // The great gate, higher than the rest.
      mesh.block(body, 0.72, 0.3, [DEEP, 1.28], [0, 0.6]).face(INK.ink, [-0.2, 0.765, 0.12], [-0.2, 0.765, 0.66], [0, 0.765, 0.98], [0.2, 0.765, 0.66], [0.2, 0.765, 0.12]);
      mesh.drum(body, 8, [0.46, 0.46], [0.95, 1.12]);
      const z = ball(mesh, roof, 10, 0.52, 1.12, [0, 0], look.style.top % 2 === 0);
      for (const x of [-0.86, 0.86]) for (const y of [-0.62, 0.62]) {
        mesh.drum(body, 6, [0.15, 0.13], [DEEP, 1.3], [x, y]);
        pavilion(mesh, body, roof, 0.17, 1.3, [x, y]);
      }
      flag(Math.min(z, 1.7) - 0.2);
      break;
    }
    case 10: {
      const body = ink === sand ? stone : ink;
      for (let i = 0; i < 14; i++) {
        if (i === 3) continue;
        const angle = (i / 14) * 2 * Math.PI;
        mesh.drum(body, 5, [0.3, 0.26], [DEEP, 0.78 + (i % 3) * 0.05], [Math.cos(angle) * 1.05, Math.sin(angle) * 0.95]);
      }
      mesh.drum(body, 8, [0.32, 0.17], [DEEP, 1.9], [-0.5, -0.3]).drum(INK.main, 8, [0.2, 0.2], [1.72, 1.82], [-0.5, -0.3]);
      for (const [x, y, r] of [[0.32, -0.1, 0.4], [-0.15, 0.42, 0.26], [0.55, 0.45, 0.22]] as const) {
        mesh.drum(wallInk(look), 8, [r, r], [DEEP, 0.4], [x, y]).drum(INK.main, 8, [r * 1.02, r * 1.02], [0.26, 0.34], [x, y]);
        mesh.drum(GROWN[look.biome - 2]![0], 8, [r * 1.4, 0], [0.36, 0.4 + r * 1.9], [x, y]);
      }
      flag(0.9, 0.32, -0.1);
      break;
    }
    case 11: {
      mesh.block(timber, 2.3, 1.9, [DEEP, 0.16]);
      for (const [x, y, r] of [[0, -0.1, 0.82], [-0.9, 0.62, 0.3], [0.9, 0.62, 0.3]] as const) {
        mesh.drum(paper, 10, [r, r], [0.1, 0.16 + r * 0.62], [x, y]).drum(INK.main, 10, [r * 1.02, r * 1.02], [0.06 + r * 0.5, 0.16 + r * 0.64], [x, y]);
        mesh.drum(paper, 10, [r * 1.05, r * 0.34], [0.16 + r * 0.62, 0.16 + r * 1.15], [x, y]).drum(INK.light, 8, [r * 0.34, r * 0.1], [0.16 + r * 1.15, 0.16 + r * 1.4], [x, y]);
      }
      for (const x of [-0.4, 0.4]) mesh.block(timber, 0.05, 0.05, [0, 1.3], [x, 0.88]).drum(INK.dark, 6, [0.12, 0.02], [1.02, 1.3], [x, 0.88]);
      flag(1.2, 0, -0.1);
      break;
    }
    case 12: {
      const body = ink === stone ? sand : ink;
      for (const x of [-0.62, 0.62]) {
        taper(mesh, body, x, 0.72, [0.86, 0.42], [0.66, 0.26], [DEEP, 1.4]);
        mesh.block(INK.main, 0.74, 0.34, [1.4, 1.48], [x, 0.72]).block(INK.main, 0.1, 0.5, [0.25, 1], [x, 0.72]);
        mesh.block(timber, 0.05, 0.05, [0.2, 2], [x * 1.35, 0.98]).box(INK.main, [x * 1.35, x * 1.35 + 0.26], [0.96, 1], [1.72, 1.96]);
      }
      mesh.block(body, 0.4, 0.3, [0.62, 0.92], [0, 0.72]);
      const yard: Part = { x: 0, y: -0.3, wide: 1.7, deep: 1.5, low: DEEP, high: 0.72 };
      addRoom(mesh, body, yard);
      slits(yard, 0.2);
      for (let i = 0; i < 6; i++) mesh.drum(i % 2 ? INK.main : paper, 6, [0.08, 0.11], [0.72, 1.06], [(i - 2.5) * 0.28, 0.2]);
      mesh.block(body, 1.7, 0.3, [1.06, 1.16], [0, 0.2]);
      room({ x: 0, y: -0.55, wide: 1, deep: 0.8, low: 0.7, high: 1.2 });
      flag(1.2, 0, -0.5);
      break;
    }
    case 13: {
      const body = wallInk(look) === timber ? clay : wallInk(look);
      for (const [x, y, w, d, up] of [[0, 0.1, 2.3, 1.5, 0.45], [-0.1, -0.1, 1.9, 1.1, 0.85], [-0.3, -0.24, 1.3, 0.8, 1.25], [-0.45, -0.3, 0.7, 0.6, 1.65]] as const) {
        const step: Part = { x, y, wide: w, deep: d, low: up === 0.45 ? DEEP : up - 0.42, high: up };
        addRoom(mesh, body, step);
        slits(step, up - 0.36);
        beams(mesh, step, up - 0.1, 0.34);
        parapet(mesh, body, step, 0.05);
      }
      for (const [x, y, z] of [[0.5, 0.92, 0], [-0.4, 0.5, 0.45], [0.2, 0.2, 0.85]] as const) {
        for (const side of [-0.07, 0.07]) mesh.face(timber, [x + side - 0.015, y, z], [x + side - 0.015, y - 0.1, z + 0.56], [x + side + 0.015, y - 0.1, z + 0.56], [x + side + 0.015, y, z]);
      }
      flag(1.6, -0.45, -0.3);
      break;
    }
    default: {
      const main = room({ x: 0, y: 0, wide: 1.5, deep: 1.3, low: DEEP, high: 1.45 });
      mesh.face(roof, [-0.75, -0.65, 1.45], [0.75, -0.65, 1.45], [0.75, 0.65, 1.45], [-0.75, 0.65, 1.45]);
      parapet(mesh, ink, main, 0.14);
      for (const x of [-0.78, 0.78]) for (const y of [-0.66, 0.66]) {
        mesh.drum(ink, 6, [0.3, 0.27], [DEEP, 1.85], [x, y]);
        addTop(mesh, look, [x, y], 0.27, 1.85, ink);
      }
      flag(1.45);
    }
  }
  if (look.style.keep > 5) return mesh;
  return mesh.block(INK.ink, 0.34, 0.04, [0, 0.46], [0, look.style.keep === 5 ? 0.96 : look.style.keep === 3 ? 1.12 : 0.66]);
}

/** The town hall, with the roof of the people on a larger scale. */
function hall(look: Look): Mesh {
  const mesh = new Mesh();
  const wall = wallInk(look);
  const main: Part = { x: 0, y: 0, wide: 1.7, deep: 0.95, low: DEEP, high: 0.85 };
  mesh.block(stone, 2, 1.3, [DEEP, 0.14]);
  addRoom(mesh, wall, main);
  addTrim(mesh, look, main, 0.14);
  windowsOn(mesh, main, 0.14, INK.shutter, 0.28);
  const z = addRoof(mesh, look, main);
  for (let i = 0; i < 4; i++) mesh.block(beamInk(wall), 0.08, 0.08, [0.1, 0.6], [(i - 1.5) * 0.3, 0.6]);
  mesh.box(INK.main, [-0.6, 0.6], [0.47, 0.68], [0.6, 0.68]);
  if (look.style.height > 0) {
    mesh.block(wall, 0.36, 0.36, [0.8, Math.max(z, 1.2) + 0.2]);
    addTop(mesh, look, [0, 0], 0.18, Math.max(z, 1.2) + 0.2);
  }
  return mesh;
}

/** cone tent, round hut, felt dome, long house, ridge tent, lean-to */
function campHome(look: Look): Mesh {
  const mesh = new Mesh();
  const wall = wallInk(look);
  const grown = GROWN[look.biome - 2]![look.style.cover % 2]!;
  const door = (y: number) => mesh.block(INK.ink, 0.16, 0.04, [0, 0.26], [0, y]);
  switch (look.style.camp) {
    case 0:
      mesh.drum(INK.main, 6, [0.5, 0.4], [DEEP, 0.16]).drum(sand, 6, [0.42, 0.05], [0.16, 0.95]);
      for (const x of [-0.06, 0.06]) mesh.block(darkStone, 0.03, 0.03, [0.9, 1.15], [x, 0]);
      return door(0.38);
    case 1:
      mesh.drum(wall, 7, [0.36, 0.36], [DEEP, 0.32]).drum(grown, 7, [0.54, 0], [0.28, 0.86]);
      return door(0.34);
    case 2:
      mesh.drum(paper, 8, [0.46, 0.46], [DEEP, 0.28]).drum(INK.main, 8, [0.47, 0.47], [0.22, 0.28]).drum(paper, 8, [0.48, 0.16], [0.28, 0.52]).drum(darkStone, 6, [0.16, 0], [0.5, 0.58]);
      return door(0.44);
    case 3:
      stretch(mesh.block(wall, 1.1, 0.54, [DEEP, 0.24]), grown, wall, { x: 0, y: 0, wide: 1.1, deep: 0.54, low: 0, high: 0.24 }, 0.5, VAULT, 0.06);
      return door(0.28);
    case 4:
      stretch(mesh, INK.main, sand, { x: 0, y: 0, wide: 0.9, deep: 0.7, low: 0, high: 0 }, 0.62, GABLE, 0.05);
      return mesh.block(darkStone, 0.04, 0.04, [0, 0.74], [0.5, 0]);
    default:
      stretch(mesh, grown, wall, { x: 0, y: 0, wide: 0.86, deep: 0.56, low: 0, high: 0 }, 0.6, SHED, 0.04);
      return mesh.drum(INK.main, 4, [0.06, 0], [0.5, 0.8], [0.4, -0.2]);
  }
}

// ---- The modern world ----

function glaze(mesh: Mesh, wide: number, deep: number, z: readonly [number, number], at: readonly [number, number], every = 0.32): void {
  for (let floor = z[0] + 0.1; floor + 0.18 < z[1]; floor += every) {
    for (const side of [1, -1]) {
      const y = at[1] + (side * (deep + 0.02)) / 2;
      const x = at[0] + (side * (wide + 0.02)) / 2;
      const across = Math.max(2, Math.round(wide / 0.24));
      for (let i = 0; i < across; i++) {
        const u = at[0] + ((i + 0.5) / across - 0.5) * wide;
        mesh.face(INK.window, [u - 0.08, y, floor], [u - 0.08, y, floor + 0.18], [u + 0.08, y, floor + 0.18], [u + 0.08, y, floor]);
      }
      mesh.face(INK.window, [x, at[1] - deep * 0.4, floor], [x, at[1] - deep * 0.4, floor + 0.18], [x, at[1] + deep * 0.4, floor + 0.18], [x, at[1] + deep * 0.4, floor]);
    }
  }
}

const SKINS: readonly Ink[] = [INK.steel, INK.water, stone, paper, INK.steel, brick, moon, sand];

/** Homes for many. `high` ones have five floors and a level roof with a garden or a sign of the old style. */
function flats(look: Look, high: boolean): Mesh {
  const mesh = new Mesh();
  const skin = [paper, sand, brick, moon, paper, clay, stone, paper][look.style.wall % 8]!;
  const [wide, deep, tall] = high ? [0.95, 0.6, 1.6] : [1, 0.64, 1.1];
  mesh.block(skin, wide, deep, [DEEP, tall], [0, 0], darkStone);
  glaze(mesh, wide, deep, [0, tall], [0, 0]);
  if (look.style.trim % 3 === 1) for (let z = 0.36; z < tall; z += 0.32) mesh.box(INK.main, [-wide / 2, wide / 2], [deep / 2, deep / 2 + 0.1], [z, z + 0.04]);
  const part: Part = { x: 0, y: 0, wide, deep, low: 0, high: tall };
  // Roofs of the old style live on, but flatter.
  if ((look.style.roof <= 10 || look.style.roof >= 16) && !high) addRoof(mesh, look, part);
  else if (look.style.plan % 3 === 0) mesh.block(leaf, wide * 0.7, deep * 0.6, [tall, tall + 0.08]);
  else mesh.block(INK.main, wide + 0.04, deep + 0.04, [tall - 0.06, tall + 0.05], [0, 0], darkStone);
  return mesh;
}

/** slab, setbacks, round, taper, twist, twins, terraces, sail, stacked like a pagoda. `scale` makes the lower offices. */
function highRise(look: Look, scale: number): Mesh {
  const mesh = new Mesh();
  const { style } = look;
  const skin = SKINS[(style.wall + (scale < 1 ? 3 : 0)) % SKINS.length]!;
  const tall = 3.4 * scale * [0.9, 1, 1.15][style.height]!;
  const box = (wide: number, deep: number, z: readonly [number, number], at: readonly [number, number] = [0, 0]) => {
    mesh.block(skin, wide, deep, [z[0] || DEEP, z[1]], at, darkStone);
    glaze(mesh, wide, deep, z, at);
  };
  let top = tall;
  let [x, r] = [0, 0.26];
  switch (style.tower) {
    case 0:
      box(1, 0.5, [0, tall]);
      break;
    case 1:
      box(0.96, 0.86, [0, tall * 0.45]);
      box(0.72, 0.64, [tall * 0.45, tall * 0.8]);
      box(0.46, 0.42, [tall * 0.8, tall]);
      r = 0.2;
      break;
    case 2:
      mesh.drum(skin, 8, [0.44, 0.44], [DEEP, tall], [0, 0], darkStone);
      for (let z = 0.1; z < tall - 0.1; z += 0.32) mesh.drum(INK.window, 8, [0.455, 0.455], [z, z + 0.17]);
      break;
    case 3:
      taper(mesh, skin, 0, 0, [1, 0.9], [0.4, 0.36], [0, tall]);
      for (let z = 0.15; z < tall - 0.2; z += 0.34) {
        const at = (up: number) => [1.02 - (0.6 * up) / tall, 0.92 - (0.54 * up) / tall] as const;
        taper(mesh, INK.window, 0, 0, at(z), at(z + 0.17), [z, z + 0.17], null);
      }
      r = 0.18;
      break;
    case 4:
      for (let i = 0; i * 0.5 < tall - 0.3; i++) {
        const half = 0.52 * (1 - i * 0.03);
        const ring = (turn: number, z: number) => [0, 1, 2, 3].map((k) => [Math.cos(turn + (k * Math.PI) / 2) * half * 1.15, Math.sin(turn + (k * Math.PI) / 2) * half * 1.15, z] as const);
        const [a, b, c] = [ring(0.785 + i * 0.16, i * 0.5), ring(0.785 + i * 0.16 + 0.08, i * 0.5 + 0.27), ring(0.785 + i * 0.16 + 0.16, i * 0.5 + 0.5)];
        for (let k = 0; k < 4; k++) {
          const n = (k + 1) % 4;
          mesh.face(INK.window, a[k]!, b[k]!, b[n]!, a[n]!).face(skin, b[k]!, c[k]!, c[n]!, b[n]!);
        }
        mesh.face(darkStone, ...c);
        top = i * 0.5 + 0.5;
      }
      break;
    case 5:
      for (const side of [-1, 1]) box(0.46, 0.5, [0, tall * (side > 0 ? 1 : 0.86)], [side * 0.34, 0]);
      mesh.block(INK.glass, 0.4, 0.2, [tall * 0.5, tall * 0.56]);
      [x, r] = [0.34, 0.2];
      break;
    case 6:
      for (let i = 0; i < 4; i++) {
        box(1 - i * 0.2, 0.8 - i * 0.12, [(i * tall) / 4, ((i + 1) * tall) / 4], [i * 0.08 - 0.1, 0]);
        if (i < 3) mesh.block(leaf, 0.12, 0.5, [((i + 1) * tall) / 4, ((i + 1) * tall) / 4 + 0.08], [-0.52 + i * 0.18, 0]);
      }
      [x, r] = [0.14, 0.16];
      break;
    case 8:
      for (let i = 0; i < 7; i++) {
        const [z0, z1] = [(i * tall) / 7, ((i + 1) * tall) / 7];
        const wide = i === 0 ? 0.92 : 0.82 - i * 0.04;
        taper(mesh, skin, 0, 0, [wide * 0.8, wide * 0.74], [wide, wide * 0.94], [z0 || DEEP, z1], darkStone);
        for (const share of [0.3, 0.62]) taper(mesh, INK.window, 0, 0, [wide * (0.83 + share * 0.18), wide * (0.77 + share * 0.18)], [wide * (0.86 + share * 0.2), wide * (0.8 + share * 0.2)], [z0 + (z1 - z0) * share, z0 + (z1 - z0) * (share + 0.2)], null);
        mesh.block(INK.main, wide * 1.06, wide, [z1 - 0.05, z1 + 0.01]);
      }
      r = 0.2;
      break;
    default: {
      const side = (z: number) => 0.5 - 0.62 * (z / tall) ** 2;
      for (let i = 0; i < 6; i++) {
        const [z0, z1] = [(i * tall) / 6, ((i + 1) * tall) / 6];
        for (const y of [-0.28, 0.28]) mesh.face(i % 2 ? skin : INK.window, [-0.46, y, z0], [-0.46, y, z1], [side(z1), y, z1], [side(z0), y, z0]);
        mesh.face(i % 2 ? INK.window : skin, [side(z0), 0.28, z0], [side(z1), 0.28, z1], [side(z1), -0.28, z1], [side(z0), -0.28, z0]);
        mesh.face(skin, [-0.46, 0.28, z0], [-0.46, 0.28, z1], [-0.46, -0.28, z1], [-0.46, -0.28, z0]);
      }
      [x, r] = [-0.3, 0.1];
    }
  }
  // What old towers of this people ended in, the new ones quote.
  if (scale >= 1) {
    const { top: crown } = style;
    if (crown === 0 || crown === 6) mesh.block(INK.main, r * 2.1, r * 1.8, [top, top + 0.14], [x, 0]);
    else if (crown === 7 || crown === 1) mesh.drum(INK.steel, 4, [0.07, 0], [top, top + 1.1], [x, 0]).block(INK.main, r * 1.6, r * 1.4, [top, top + 0.08], [x, 0]);
    else if (crown === 3 || crown === 4) ball(mesh, INK.main, 8, r, top, [x, 0], crown === 4);
    else taper(mesh, INK.main, x, 0, [r * 2, r * 1.8], [0.04, 0.04], [top, top + r * 2], null);
  } else mesh.block(INK.main, r * 1.8, r * 1.4, [top, top + 0.08], [x, 0]);
  return mesh;
}

/** The space age keeps the shapes but grows domes, pods and arches. */
function pod(look: Look): Mesh {
  const mesh = new Mesh();
  const skin = SKINS[look.style.wall % 8]!;
  switch (look.style.tower % 4) {
    case 0:
      return mesh.drum(INK.steel, 8, [1, 1], [DEEP, 0.16]).drum(INK.window, 8, [0.96, 0.76], [0.16, 0.62]).drum(INK.glass, 8, [0.76, 0], [0.62, 1.02]);
    case 1:
      for (const [x, y, r] of [[-0.45, 0.1, 0.46], [0.4, 0.25, 0.36], [0.15, -0.45, 0.4]] as const) {
        mesh.drum(skin, 8, [r, r], [DEEP, 0.2], [x, y]);
        ball(mesh, INK.window, 8, r * 0.96, 0.2, [x, y]);
      }
      return mesh;
    case 2:
      mesh.drum(skin, 6, [0.16, 0.12], [DEEP, 1.5]).drum(INK.window, 8, [0.3, 0.8], [1.4, 1.65]).drum(INK.main, 8, [0.8, 0.84], [1.65, 1.75]);
      return mesh.drum(skin, 8, [0.84, 0.2], [1.75, 2.05]);
    default:
      stretch(mesh, INK.window, INK.glass, { x: 0, y: 0, wide: 1.9, deep: 1, low: 0, high: 0 }, 0.8, VAULT, 0);
      for (const x of [-0.9, 0, 0.9]) stretch(mesh, skin, skin, { x, y: 0, wide: 0.12, deep: 0.1, low: 0, high: 0 }, 0.1, GABLE, 0);
      return mesh.box(INK.main, [-0.95, 0.95], [-0.06, 0.06], [0.78, 0.86]);
  }
}

// ---- Temples ----

const HOLY: readonly Ink[] = [paper, stone, sand, brick, moon, timber];

/** nothing, needle, ball, sun disc, two horns, a small onion */
function addCrown(mesh: Mesh, style: FaithStyle, z: number, at: readonly [number, number] = [0, 0], size = 1): void {
  const [x, y] = at;
  const gold = INK.light;
  switch (style.crown) {
    case 1: mesh.drum(gold, 4, [0.06 * size, 0], [z - 0.04, z + 0.6 * size], at); break;
    case 2: mesh.drum(gold, 6, [0.04, 0.13 * size], [z - 0.02, z + 0.13 * size], at).drum(gold, 6, [0.13 * size, 0.03], [z + 0.13 * size, z + 0.26 * size], at); break;
    case 3: mesh.block(gold, 0.04, 0.04, [z - 0.04, z + 0.2], at).box(gold, [x - 0.17 * size, x + 0.17 * size], [y - 0.025, y + 0.025], [z + 0.16, z + 0.46 * size]); break;
    case 4: for (const side of [-1, 1]) mesh.face(gold, [x, y, z], [x + side * 0.26 * size, y, z + 0.42 * size], [x + side * 0.1 * size, y, z - 0.02]); break;
    case 5: ball(mesh, gold, 6, 0.1 * size, z - 0.02, at, true); break;
  }
}

/** columns, step pyramid, pagoda, stupa, church, dome with minarets, onions, obelisk court, stone ring, great roof, spires, gate shrine,
 * then tower shrine, mud shrine, round hall of heaven and lotus towers */
function temple(style: FaithStyle): Mesh {
  const mesh = new Mesh();
  const wall = HOLY[style.wall]!;
  const roof = [INK.main, INK.dark, clay, INK.main][style.cover]!;
  const foot = wall === stone ? darkStone : stone;
  const big = style.size === 1;
  const door = (y: number, z = 0) => mesh.block(INK.ink, 0.22, 0.04, [z, z + 0.36], [0, y]);
  const look = (kind: number): Look => ({ style: { roof: kind, cover: style.cover === 1 ? 3 : style.cover === 2 ? 4 : 0, wall: 0 } as Style, biome: 2, era: 1 });
  switch (style.form) {
    case 0: {
      const count = big ? 6 : 5;
      mesh.block(foot, 1.9, 1.25, [DEEP, 0.1]).block(foot, 1.7, 1.1, [0.1, 0.2]).block(wall, 1.1, 0.6, [0.2, 0.74]);
      for (let i = 0; i < count; i++) for (const y of [-0.42, 0.42]) mesh.block(wall, 0.12, 0.12, [0.2, 0.78], [(i - (count - 1) / 2) * (1.4 / (count - 1)), y]);
      mesh.block(wall, 1.6, 1.05, [0.78, 0.88]).gable(roof, wall, 1.5, 0.95, [0.88, 1.24]);
      addCrown(mesh, style, 1.24);
      return mesh;
    }
    case 1: {
      const steps = big ? 5 : 4;
      for (let i = 0; i < steps; i++) mesh.block(wall, 2 - i * 0.36, 1.9 - i * 0.35, [i ? i * 0.34 : DEEP, (i + 1) * 0.34], [0, 0], i % 2 ? roof : wall);
      mesh.face(foot, [-0.2, 1.05, 0], [0.2, 1.05, 0], [0.16, 0.3, steps * 0.34 + 0.02], [-0.16, 0.3, steps * 0.34 + 0.02]);
      mesh.block(wall, 0.44, 0.36, [steps * 0.34, steps * 0.34 + 0.34]).block(roof, 0.54, 0.46, [steps * 0.34 + 0.34, steps * 0.34 + 0.42]);
      addCrown(mesh, style, steps * 0.34 + 0.42);
      return mesh;
    }
    case 2: {
      const tiers = big ? 5 : 3;
      mesh.block(foot, 1.4, 1.4, [DEEP, 0.16]);
      let z = 0.16;
      for (let i = 0; i < tiers; i++) {
        const size = 0.95 - i * 0.13;
        mesh.block(wall, size, size, [z, z + 0.36]);
        taper(mesh, roof, 0, 0, [size + 0.5, size + 0.5], [size * 0.7, size * 0.7], [z + 0.3, z + 0.5], null);
        z += 0.42;
      }
      taper(mesh, roof, 0, 0, [0.5, 0.5], [0.04, 0.04], [z, z + 0.34], null);
      addCrown(mesh, style, z + 0.34);
      return door(0.49, 0.16);
    }
    case 3: {
      mesh.block(foot, 1.8, 1.8, [DEEP, 0.2]).drum(wall, 10, [0.84, 0.8], [0.2, 0.36]);
      mesh.drum(wall, 10, [0.72, 0.68], [0.36, 0.7]).drum(wall, 10, [0.68, 0.3], [0.7, 1.12]).block(roof, 0.36, 0.36, [1.08, 1.24]);
      mesh.drum(roof, 6, [0.2, 0.03], [1.24, big ? 2.2 : 1.8]);
      if (big) for (const x of [-0.78, 0.78]) for (const y of [-0.78, 0.78]) mesh.drum(wall, 6, [0.14, 0], [0.2, 0.7], [x, y]);
      addCrown(mesh, style, big ? 2.2 : 1.8, [0, 0], 0.7);
      return mesh;
    }
    case 4: {
      const z = big ? 1.7 : 1.35;
      const nave: Part = { x: 0.1, y: 0, wide: 1.3, deep: 0.6, low: DEEP, high: 0.7 };
      addRoom(mesh, wall, nave);
      windowsOn(mesh, nave, 0.05, INK.shutter, 0.32);
      mesh.gable(roof, wall, 1.3, 0.6, [0.7, 1.2], [0.1, 0]).block(wall, 0.48, 0.48, [DEEP, z], [-0.66, 0]).drum(roof, 4, [0.4, 0], [z, z + 0.9], [-0.66, 0]);
      addCrown(mesh, style, z + 0.9, [-0.66, 0]);
      return mesh.block(INK.ink, 0.18, 0.04, [0, 0.34], [-0.66, 0.25]);
    }
    case 5: {
      mesh.block(wall, 1.5, 1.2, [DEEP, 0.7], [0, 0], foot).drum(wall, 8, [0.5, 0.5], [0.7, 0.86]);
      addCrown(mesh, style, ball(mesh, roof, 10, 0.56, 0.86, [0, 0]));
      for (const x of big ? [-0.92, 0.92] : [0.92]) {
        for (const y of big ? [-0.6, 0.6] : [0.6]) {
          mesh.drum(wall, 6, [0.11, 0.08], [DEEP, 1.7], [x, y]).drum(foot, 6, [0.15, 0.15], [1.3, 1.36], [x, y]).drum(roof, 6, [0.11, 0], [1.7, 2], [x, y]);
        }
      }
      return door(0.61);
    }
    case 6: {
      mesh.block(wall, 1.2, 1.1, [DEEP, 0.9], [0, 0], foot).drum(wall, 8, [0.24, 0.24], [0.9, 1.3]);
      addCrown(mesh, style, ball(mesh, roof, 8, 0.32, 1.3, [0, 0], true));
      for (const x of [-0.42, 0.42]) for (const y of big ? [-0.36, 0.36] : [0.36]) {
        mesh.drum(wall, 6, [0.14, 0.14], [0.9, 1.1], [x, y]);
        ball(mesh, x * y > 0 ? roof : INK.dark, 6, 0.18, 1.1, [x, y], true);
      }
      return door(0.56);
    }
    case 7: {
      mesh.block(foot, 2, 1.7, [DEEP, 0.1]).block(wall, 1, 0.5, [0.1, 0.62], [0, -0.5], roof);
      for (const x of big ? [-0.72, 0.72] : [0]) {
        taper(mesh, wall, x, 0.3, [0.26, 0.26], [0.14, 0.14], [0.1, 1.9]);
        taper(mesh, INK.light, x, 0.3, [0.14, 0.14], [0.01, 0.01], [1.9, 2.1], null);
      }
      for (const x of [-0.36, 0.36]) taper(mesh, wall, x, -0.2, [0.4, 0.2], [0.3, 0.14], [0.1, 0.95]);
      return mesh.block(roof, 0.34, 0.08, [0.6, 0.76], [0, -0.2]);
    }
    case 8: {
      const count = big ? 10 : 7;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * 2 * Math.PI;
        mesh.block(wall === paper ? stone : wall, 0.22, 0.18, [DEEP, 0.75 + (i % 3) * 0.1], [Math.cos(angle) * 0.85, Math.sin(angle) * 0.85]);
      }
      mesh.drum(foot, 8, [0.4, 0.36], [DEEP, 0.16]).drum(roof, 4, [0.16, 0.1], [0.16, 0.8]);
      addCrown(mesh, style, 0.8);
      return mesh;
    }
    case 9: {
      const main: Part = { x: 0, y: 0, wide: 1.8, deep: 0.8, low: DEEP, high: 0.4 };
      addRoom(mesh, wall, main);
      stretch(mesh, roof, wall, main, big ? 1.3 : 1.05, FLARED, 0.16, 0.4);
      for (const x of [-1.02, 1.02]) addCrown(mesh, style, 0.4 + (big ? 1.7 : 1.4), [x, 0], 0.8);
      return door(0.41);
    }
    case 10: {
      const nave: Part = { x: 0, y: 0, wide: 1.5, deep: 0.56, low: DEEP, high: 0.95 };
      addRoom(mesh, wall, nave);
      windowsOn(mesh, nave, 0.1, INK.shutter, 0.3);
      mesh.gable(roof, wall, 1.5, 0.56, [0.95, 1.5]).block(wall, 0.4, 1.1, [DEEP, 0.8], [0.2, 0], roof);
      for (const y of big ? [-0.27, 0.27] : [0]) {
        mesh.block(wall, 0.34, 0.34, [DEEP, 1.8], [-0.74, y]).drum(roof, 4, [0.27, 0], [1.8, 3], [-0.74, y]);
        addCrown(mesh, style, 3, [-0.74, y], 0.6);
      }
      return mesh;
    }
    case 12: {
      mesh.block(foot, 2, 1.3, [DEEP, 0.18]);
      const spire = (x: number, y: number, size: number, tall: number) => {
        // The sides bend in towards the top.
        const ring = [[0, 1], [0.35, 0.95], [0.62, 0.78], [0.85, 0.5], [1, 0.3]] as const;
        for (let i = 0; i + 1 < ring.length; i++) {
          const [[z0, w0], [z1, w1]] = [ring[i]!, ring[i + 1]!];
          taper(mesh, i % 2 ? roof : wall, x, y, [size * w0, size * w0], [size * w1, size * w1], [0.18 + z0 * tall, 0.18 + z1 * tall]);
          taper(mesh, wall, x, y, [size * w0 * 1.12, size * w0 * 0.4], [size * w1 * 1.12, size * w1 * 0.4], [0.18 + z0 * tall, 0.18 + z1 * tall]);
        }
        mesh.drum(INK.light, 8, [size * 0.24, size * 0.24], [0.18 + tall, 0.28 + tall], [x, y]);
        return 0.28 + tall;
      };
      addCrown(mesh, style, spire(-0.36, 0, 0.86, big ? 2.3 : 1.8), [-0.36, 0], 0.7);
      for (let i = 0; i < 3; i++) mesh.block(i % 2 ? roof : wall, 0.86 - i * 0.22, 0.8 - i * 0.2, [i ? 0.6 + i * 0.16 : 0.18, 0.76 + i * 0.16], [0.46, 0]);
      for (const y of [-0.34, 0, 0.34]) mesh.block(foot, 0.08, 0.08, [0.18, 0.62], [0.96, y]);
      if (big) for (const y of [-0.5, 0.5]) spire(-0.36, y, 0.34, 0.9);
      return mesh.block(INK.ink, 0.22, 0.04, [0.18, 0.5], [0.46, 0.41]);
    }
    case 13: {
      const mud = wall === brick ? clay : wall;
      const hall: Part = { x: 0, y: -0.1, wide: 1.8, deep: 0.9, low: DEEP, high: 0.8 };
      addRoom(mesh, mud, hall);
      beams(mesh, hall, 0.5, 0.34);
      for (let i = 0; i < 7; i++) mesh.drum(mud, 5, [0.1, 0.02], [0.78, 1.08], [(i - 3) * 0.28, 0.3]);
      for (const x of big ? [-0.62, 0, 0.62] : [0]) {
        const tall = x ? 1.35 : big ? 1.75 : 1.5;
        taper(mesh, mud, x, 0.4, [0.42, 0.36], [0.28, 0.24], [DEEP, tall]);
        for (const z of [0.5, 0.85, 1.2]) mesh.block(timber, 0.58, 0.04, [z, z + 0.04], [x, 0.44]).block(timber, 0.04, 0.54, [z, z + 0.04], [x, 0.42]);
        mesh.drum(mud, 6, [0.17, 0.02], [tall, tall + 0.45], [x, 0.4]);
        mesh.drum(roof, 6, [0.04, 0.08], [tall + 0.4, tall + 0.48], [x, 0.4]);
        if (!x) addCrown(mesh, style, tall + 0.46, [x, 0.4], 0.6);
      }
      return mesh;
    }
    case 14: {
      for (let i = 0; i < 3; i++) mesh.drum(moon, 12, [1.1 - i * 0.16, 1.1 - i * 0.16], [i ? i * 0.12 : DEEP, (i + 1) * 0.12]);
      const tiers = big ? 3 : 2;
      let z = 0.36;
      for (let i = 0; i < tiers; i++) {
        const r = 0.58 - i * 0.14;
        mesh.drum(i ? INK.mars : wall, 10, [r, r], [z, z + 0.36]);
        if (!i) for (let k = 0; k < 10; k++) mesh.block(INK.mars, 0.06, 0.06, [z, z + 0.34], [Math.cos(k * 0.6283) * (r + 0.05), Math.sin(k * 0.6283) * (r + 0.05)]);
        mesh.drum(roof, 10, [r + 0.26, r * 0.72], [z + 0.3, z + 0.52]);
        z += 0.44;
      }
      mesh.drum(roof, 10, [(0.58 - (tiers - 1) * 0.14) * 0.74, 0.05], [z + 0.06, z + 0.4]).drum(INK.light, 6, [0.07, 0.09], [z + 0.38, z + 0.5]);
      addCrown(mesh, style, z + 0.5, [0, 0], 0.6);
      return mesh.face(foot, [-0.16, 1.14, 0], [0.16, 1.14, 0], [0.16, 0.74, 0.37], [-0.16, 0.74, 0.37]).block(INK.ink, 0.2, 0.05, [0.36, 0.66], [0, 0.6]);
    }
    case 15: {
      for (let i = 0; i < 3; i++) mesh.block(i % 2 ? wall : foot, 2 - i * 0.36, 1.8 - i * 0.36, [i ? i * 0.18 : DEEP, (i + 1) * 0.18]);
      const bud = (x: number, y: number, r: number, low: number) => {
        mesh.block(wall, r * 1.7, r * 1.7, [low, low + r * 1.2], [x, y]);
        let z = low + r * 1.2;
        for (const [a, b, up] of [[1.05, 1.1, 0.5], [0.95, 0.9, 0.5], [0.75, 0.6, 0.5], [0.45, 0.2, 0.5], [0.2, 0, 0.6]] as const) {
          mesh.drum(a > 0.9 && a < 1 ? roof : wall, 8, [r * a, r * b], [z, z + r * up], [x, y]);
          z += r * up;
        }
        return z;
      };
      addCrown(mesh, style, bud(0, 0, big ? 0.36 : 0.32, 0.54), [0, 0], 0.6);
      for (const x of [-0.52, 0.52]) for (const y of [-0.46, 0.46]) bud(x, y, 0.2, 0.54);
      return mesh.face(sand, [-0.16, 1.04, 0], [0.16, 1.04, 0], [0.14, 0.52, 0.56], [-0.14, 0.52, 0.56]);
    }
    default: {
      for (const y of big ? [0.75, 1.05] : [0.9]) {
        for (const x of [-0.4, 0.4]) mesh.block(roof, 0.1, 0.1, [DEEP, 0.85], [x, y]);
        mesh.box(roof, [-0.62, 0.62], [y - 0.06, y + 0.06], [0.85, 0.95]).box(roof, [-0.46, 0.46], [y - 0.04, y + 0.04], [0.64, 0.7]);
      }
      const main: Part = { x: 0, y: -0.2, wide: 1.1, deep: 0.76, low: DEEP, high: 0.6 };
      mesh.block(foot, 1.5, 1.1, [DEEP, 0.12], [0, -0.2]);
      addRoom(mesh, wall, main);
      const peak = addRoof(mesh, look(style.cover % 2 ? 9 : 4), main);
      addCrown(mesh, style, peak, [0, -0.2], 0.8);
      return mesh.block(INK.ink, 0.2, 0.04, [0.12, 0.44], [0, 0.18]);
    }
  }
}

// ---- Names ----

/** The shapes of a style. h0 to h2: houses, small, high and long. */
export type Shape = "camp" | "h0" | "h1" | "h2" | "hall" | "keep" | "wall" | "wallTower" | "gate" | "flats" | "tall" | "office" | "tower" | "pod";

export const shapeName = (shape: Shape, code: string, biome: number, era: number): string => `${shape}/${code}/${biome}${era}`;
export const templeName = (code: string): string => `temple/${code}`;

/** Builds the shape with this name, or null when it is not one of these. */
export function buildShape(name: string): Mesh | null {
  const [shape, code, land] = name.split("/");
  if (!code) return null;
  if (shape === "temple") return temple(faithStyleOf(code));
  const look: Look = { style: styleOf(code), biome: Number(land![0]), era: Number(land![1]) };
  switch (shape as Shape) {
    case "camp": return campHome(look);
    case "h0": return build(look, 0.82, 0.62, 1);
    case "h1": return build(look, 0.68, 0.62, 2);
    case "h2": return build(look, 1.2, 0.62, 1);
    case "hall": return hall(look);
    case "keep": return castle(look);
    case "wall": return townWall(look);
    case "wallTower": return wallTower(look);
    case "gate": return gate(look);
    case "flats": return flats(look, false);
    case "tall": return flats(look, true);
    case "office": return highRise(look, 0.68);
    case "tower": return highRise(look, 1.15);
    case "pod": return pod(look);
  }
}
