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
const COVERS: readonly Ink[] = [INK.main, INK.main, INK.main, INK.dark, clay, darkStone];

export interface Look {
  style: Style;
  /** Biome code, 2 to 9. */
  biome: number;
  /** 0 before the Middle Ages, 1 until industry, 2 after it. */
  era: number;
}

const wallInk = ({ style, biome, era }: Look): Ink => (era === 2 && style.wall % 2 ? brick : WALLS[biome - 2]![style.wall]!);

function coverInk({ style, biome, era }: Look): Ink {
  const grown = GROWN[biome - 2]!;
  if (era === 0 && style.cover % 2) return grown[0];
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

const GABLE = [[-1, 0], [0, 1], [1, 0]] as const;
const BARN = [[-1, 0], [-0.66, 0.66], [0, 1], [0.66, 0.66], [1, 0]] as const;
const VAULT = [[-1, 0], [-0.8, 0.6], [-0.3, 0.97], [0.3, 0.97], [0.8, 0.6], [1, 0]] as const;
const FLARED = [[-1.2, -0.06], [-0.5, 0.42], [0, 1], [0.5, 0.42], [1.2, -0.06]] as const;
const SHED = [[-1, 0], [-1, 1], [1, 0.12], [1, 0]] as const;

/** gable, steep, barn, vault, flared, saddle, shed, steps, hip, pagoda, tall hip, flat, horned, terraces, dome, onion */
function addRoof(mesh: Mesh, look: Look, part: Part, main = true): number {
  const kind = look.style.roof;
  const [roof, wall] = [coverInk(look), wallInk(look)];
  const { x, y, wide, deep, high } = part;
  const short = Math.min(wide, deep);
  if (part.round) {
    const r = short / 2;
    if (kind >= 14) return ball(mesh, roof, 8, r * 1.02, high, [x, y], kind === 15);
    if (kind === 11 || kind === 12 || kind === 13) {
      mesh.drum(wall, 8, [r, r], [high, high + 0.12], [x, y], roof);
      return high + 0.12;
    }
    const tall = kind === 1 || kind === 10 ? r * 2.6 : kind === 3 || kind === 6 ? r : r * 1.6;
    if (kind === 9 || kind === 4 || kind === 5) {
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

/** crenels, cone, hip, dome, onion, pagoda, wide platform, needle */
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
    default:
      mesh.drum(roof, 4, [r * 1.3, r * 0.25], [z, z + r * 1.6], at).drum(roof, 4, [r * 0.25, 0], [z + r * 1.6, z + r * 4], at);
      return z + r * 4;
  }
}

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

/** four towers, one great tower, tiers with roofs, steps, two towers, a ring with a hall */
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
  const skin = [paper, sand, brick, moon, paper, clay, stone, paper][look.style.wall]!;
  const [wide, deep, tall] = high ? [0.95, 0.6, 1.6] : [1, 0.64, 1.1];
  mesh.block(skin, wide, deep, [DEEP, tall], [0, 0], darkStone);
  glaze(mesh, wide, deep, [0, tall], [0, 0]);
  if (look.style.trim % 3 === 1) for (let z = 0.36; z < tall; z += 0.32) mesh.box(INK.main, [-wide / 2, wide / 2], [deep / 2, deep / 2 + 0.1], [z, z + 0.04]);
  const part: Part = { x: 0, y: 0, wide, deep, low: 0, high: tall };
  // Roofs of the old style live on, but flatter.
  if (look.style.roof <= 10 && !high) addRoof(mesh, look, part);
  else if (look.style.plan % 3 === 0) mesh.block(leaf, wide * 0.7, deep * 0.6, [tall, tall + 0.08]);
  else mesh.block(INK.main, wide + 0.04, deep + 0.04, [tall - 0.06, tall + 0.05], [0, 0], darkStone);
  return mesh;
}

/** slab, setbacks, round, taper, twist, twins, terraces, sail. `scale` makes the lower offices. */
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
  const skin = SKINS[look.style.wall]!;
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

/** columns, step pyramid, pagoda, stupa, church, dome with minarets, onions, obelisk court, stone ring, great roof, spires, gate shrine */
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
