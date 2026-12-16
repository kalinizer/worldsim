import { COAST_FOAM, LABEL_INK, LATER, PAPER, rgb, type Rgb } from "../palette";

type Spot = readonly [number, number, number];

/** How a face gets its color. */
export const PAINT = { fixed: 0, main: 1, dark: 2, window: 3 } as const;

/** A palette color, or a part that takes the owner's color. */
export interface Ink {
  color: Rgb;
  kind: number;
}

const fixed = (hex: string): Ink => ({ color: rgb(hex), kind: PAINT.fixed });
export const INK = {
  ink: fixed(LABEL_INK),
  paper: fixed(PAPER),
  stone: fixed("#8E8476"),
  darkStone: fixed("#635C53"),
  thatch: fixed("#DCC793"),
  brick: fixed(LATER.brick),
  steel: fixed(LATER.steel),
  glass: fixed(LATER.glass),
  light: fixed(LATER.light),
  smog: fixed(LATER.smog),
  moon: fixed(LATER.moon),
  war: fixed("#D2573F"),
  water: fixed("#4D707D"),
  leaf: fixed("#738D5C"),
  mars: fixed(LATER.mars),
  timber: fixed("#894A20"),
  clay: fixed(LATER.mars),
  slate: fixed("#3C4555"),
  foam: fixed(COAST_FOAM),
  main: { color: rgb("#8E8476"), kind: PAINT.main },
  dark: { color: rgb("#635C53"), kind: PAINT.dark },
  /** Glass by day, lit at night. */
  window: { color: rgb(LATER.glass), kind: PAINT.window },
  /** Dark by day, lit at night. */
  shutter: { color: rgb(LABEL_INK), kind: PAINT.window },
} as const satisfies Record<string, Ink>;

/** Bytes per corner: x, y, z as floats, then the normal and the color as bytes. */
export const CORNER_BYTES = 20;

/** Collects flat faces. x goes east, y south and z up, and 1 is one map cell. */
export class Mesh {
  readonly spots: number[] = [];
  readonly normals: number[] = [];
  readonly colors: number[] = [];

  get corners(): number {
    return this.spots.length / 3;
  }

  face(ink: Ink, ...points: Spot[]): this {
    const [a, b, c] = points as [Spot, Spot, Spot];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
    const size = Math.hypot(...n) || 1;
    for (let i = 2; i < points.length; i++) {
      for (const point of [a, points[i - 1]!, points[i]!]) {
        this.spots.push(...point);
        this.normals.push(...n.map((part) => part / size));
        this.colors.push(...ink.color, ink.kind);
      }
    }
    return this;
  }

  box(ink: Ink, x: readonly [number, number], y: readonly [number, number], z: readonly [number, number], top: Ink = ink): this {
    const [[x0, x1], [y0, y1], [z0, z1]] = [x, y, z];
    this.face(top, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    this.face(ink, [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]);
    this.face(ink, [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y0, z0]);
    this.face(ink, [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [x1, y0, z0]);
    return this.face(ink, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
  }

  /** A box around a middle, standing on `z`. */
  block(ink: Ink, wide: number, deep: number, z: readonly [number, number], [x, y]: readonly [number, number] = [0, 0], top: Ink = ink): this {
    return this.box(ink, [x - wide / 2, x + wide / 2], [y - deep / 2, y + deep / 2], z, top);
  }

  /** A ridged roof along x, with walls under its ends. */
  gable(roof: Ink, wall: Ink, wide: number, deep: number, z: readonly [number, number], [x, y]: readonly [number, number] = [0, 0], over = 0.08): this {
    const [x0, x1, y0, y1] = [x - wide / 2 - over, x + wide / 2 + over, y - deep / 2 - over, y + deep / 2 + over];
    this.face(roof, [x0, y1, z[0]], [x0, y, z[1]], [x1, y, z[1]], [x1, y1, z[0]]);
    this.face(roof, [x1, y0, z[0]], [x1, y, z[1]], [x0, y, z[1]], [x0, y0, z[0]]);
    this.face(wall, [x1 - over, y1 - over, z[0]], [x1 - over, y, z[1] - over], [x1 - over, y0 + over, z[0]]);
    return this.face(wall, [x0 + over, y0 + over, z[0]], [x0 + over, y, z[1] - over], [x0 + over, y1 - over, z[0]]);
  }

  /** A round shape with flat sides. A top radius of 0 makes a cone. */
  drum(ink: Ink, sides: number, [low, high]: readonly [number, number], z: readonly [number, number], [x, y]: readonly [number, number] = [0, 0], top: Ink = ink): this {
    const at = (i: number, radius: number, up: number): Spot => {
      const angle = ((i + 0.5) / sides) * 2 * Math.PI;
      return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, up];
    };
    for (let i = 0; i < sides; i++) {
      if (high > 0) this.face(ink, at(i, low, z[0]), at(i, high, z[1]), at(i + 1, high, z[1]), at(i + 1, low, z[0]));
      else this.face(ink, at(i, low, z[0]), [x, y, z[1]], at(i + 1, low, z[0]));
    }
    if (high > 0) this.face(top, ...Array.from({ length: sides }, (_, i) => at(i, high, z[1])));
    return this;
  }

  /** Everything as bytes for the graphics card. */
  pack(): ArrayBuffer {
    const data = new ArrayBuffer(this.corners * CORNER_BYTES);
    const view = new DataView(data);
    for (let i = 0; i < this.corners; i++) {
      const at = i * CORNER_BYTES;
      for (let k = 0; k < 3; k++) {
        view.setFloat32(at + k * 4, this.spots[i * 3 + k]!, true);
        view.setInt8(at + 12 + k, Math.round(this.normals[i * 3 + k]! * 127));
      }
      for (let k = 0; k < 4; k++) view.setUint8(at + 16 + k, this.colors[i * 4 + k]!);
    }
    return data;
  }
}

const LETTERS: Record<string, Ink> = {
  "1": INK.ink, "2": INK.paper, "3": INK.stone, "4": INK.thatch, "5": INK.main, "6": INK.dark, "7": INK.leaf, "8": INK.darkStone,
  "9": INK.brick, a: INK.steel, b: INK.window, c: INK.light, d: INK.war, e: INK.water, f: INK.mars, g: INK.moon, h: INK.timber,
};

/** The letter that draws this color in a sprite. */
export function letterOf(ink: Ink): string {
  const same = ([, other]: [string, Ink]) => other.kind === ink.kind && other.color.every((part, i) => part === ink.color[i]);
  return Object.entries(LETTERS).find(same)?.[0] ?? "3";
}

/** Turns a sprite into a solid: what fits the same outline from the front and from the side.
 * `unit` is the size of a sprite pixel in cells. `thick` makes a slab of that many pixels instead. */
export function carve(grid: readonly string[], unit: number, thick = 0): Mesh {
  const rows = grid.filter((row) => /[^.]/.test(row));
  const columns = [...rows[0]!].map((_, x) => x).filter((x) => rows.some((row) => row[x] !== "."));
  const [first, last] = [columns[0]!, columns.at(-1)!];
  const picture = rows.map((row) => inside(row.slice(first, last + 1)));
  const [wide, tall] = [last - first + 1, rows.length];
  const deep = thick || wide;
  const letter = (x: number, z: number) => picture[tall - 1 - z]?.[x] ?? ".";
  const solid = (x: number, y: number, z: number) =>
    letter(x, z) !== "." && y >= 0 && y < deep && (thick > 0 || letter(y, z) !== ".");
  const mesh = new Mesh();
  for (let z = 0; z < tall; z++) {
    for (let y = 0; y < deep; y++) {
      for (let x = 0; x < wide; x++) {
        if (!solid(x, y, z)) continue;
        const [x0, x1] = [(x - wide / 2) * unit, (x + 1 - wide / 2) * unit];
        const [y0, y1] = [(y - deep / 2) * unit, (y + 1 - deep / 2) * unit];
        const [z0, z1] = [z * unit, (z + 1) * unit];
        const front = LETTERS[letter(x, z)]!;
        const side = thick ? front : LETTERS[letter(y, z)]!;
        if (!solid(x, y, z + 1)) mesh.face(front, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
        if (!solid(x, y + 1, z)) mesh.face(front, [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]);
        if (!solid(x, y - 1, z)) mesh.face(front, [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y0, z0]);
        if (!solid(x + 1, y, z)) mesh.face(side, [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [x1, y0, z0]);
        if (!solid(x - 1, y, z)) mesh.face(side, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
      }
    }
  }
  return mesh;
}

/** The drawn outline of a sprite becomes the color next to it. In 3D the outline is added at the end. */
function inside(row: string): string {
  const letters = [...row];
  const colored = letters.map((letter, x) => (letter !== "." && letter !== "1" ? x : -1)).filter((x) => x >= 0);
  return letters
    .map((letter, x) => {
      if (letter !== "1") return letter;
      if (colored.length === 0) return "8";
      const near = colored.reduce((best, at) => (Math.abs(at - x) < Math.abs(best - x) ? at : best));
      const edge = x === 0 || x === letters.length - 1 || letters[x - 1] === "." || letters[x + 1] === ".";
      return edge ? letters[near]! : "1";
    })
    .join("");
}
