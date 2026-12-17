import type { FaithStyle, Style } from "../map/deep/styles";

/** A picture drawn with color letters, see paint.ts. Light comes from the top left. */
export class Grid {
  readonly rows: string[][];
  constructor(readonly w: number, readonly h: number) {
    this.rows = Array.from({ length: h }, () => Array<string>(w).fill("."));
  }
  px(x: number, y: number, c: string): void {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.rows[y]![x] = c;
  }
  rect(x: number, y: number, w: number, h: number, c: string): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
  }
  /** A lit left half and a shaded right half. */
  split(x: number, y: number, w: number, h: number, left: string, right: string): void {
    const half = Math.ceil(w / 2);
    this.rect(x, y, half, h, left);
    this.rect(x + half, y, w - half, h, right);
  }
  /** A roof that widens downward. */
  roof(x: number, y: number, w: number, rows: number, left: string, right: string, ridge?: string): void {
    for (let j = 0; j < rows; j++) {
      const inset = Math.min(Math.floor(w / 2) - 1, rows - 1 - j);
      this.split(x + inset, y + j, w - inset * 2, 1, left, right);
    }
    if (ridge) this.rect(x + Math.floor(w / 2) - 1, y, 2, 1, ridge);
  }
  done(): string[] {
    const mark = this.rows.map((row, y) =>
      row.map((c, x) => {
        if (c === ".") return false;
        const near = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]];
        return near.some(([i, j]) => i! < 0 || j! < 0 || i! >= this.w || j! >= this.h || this.rows[j!]![i!] === ".");
      }),
    );
    return this.rows.map((row, y) => row.map((c, x) => (mark[y]![x] ? "1" : c)).join(""));
  }
}

/** What a house is drawn with, as color letters. */
export interface Letters {
  roof: string;
  /** The side of the roof in the shade. */
  shade: string;
  wall: string;
  wallShade: string;
}

/** The darker neighbor of a color letter. */
export const DARKER: Readonly<Record<string, string>> = { "2": "3", "3": "8", "4": "3", "5": "6", "6": "8", "7": "8", "8": "1", "9": "8", f: "9", g: "3", h: "8", a: "8" };

const round = (tall: number, wide: number): number[] => Array.from({ length: tall }, (_, j) => Math.round((wide / 2) * (1 - Math.sqrt(1 - ((tall - 1 - j) / tall) ** 2))));

/** A roof over `wide` pixels whose lowest row is `bottom`. Returns its highest row. */
function drawRoof(g: Grid, style: Style, x: number, bottom: number, wide: number, tall: number, { roof, shade, wall, wallShade }: Letters): number {
  const kind = style.roof;
  const rows = (insets: readonly number[]) => insets.forEach((inset, j) => wide - inset * 2 > 0 && g.split(x + inset, bottom - insets.length + 1 + j, wide - inset * 2, 1, roof, shade));
  const slope = (count: number, steps: number) => Array.from({ length: count }, (_, j) => Math.min(Math.floor((wide - 1) / 2), Math.round((count - 1 - j) * steps)));
  if (kind === 11 || kind === 12 || kind === 13) {
    g.split(x, bottom, wide, 1, wall, wallShade);
    g.rect(x + 1, bottom, wide - 2, 1, roof);
    if (kind === 12) for (const at of [x, x + wide - 1]) g.px(at, bottom - 1, wall);
    if (kind === 13) g.split(x + 1, bottom - 2, Math.max(2, Math.floor(wide / 2)), 2, wall, wallShade);
    return bottom - (kind === 13 ? 2 : 1);
  }
  if (kind === 19) {
    // Mud walls with a row of cones on top.
    g.split(x, bottom, wide, 1, wall, wallShade);
    for (let at = x; at < x + wide; at += 2) g.px(at, bottom - 1, at < x + wide / 2 ? wall : wallShade);
    g.px(x + (wide >> 1), bottom - 2, wall);
    return bottom - 2;
  }
  if (kind === 20) {
    // A level roof with a dome between two pavilions.
    g.split(x - 1, bottom, wide + 2, 1, wall, wallShade);
    for (const at of [x, x + wide - 1]) g.px(at, bottom - 1, roof);
    const half = Math.max(1, wide >> 2);
    g.split(x + (wide >> 1) - half, bottom - 1, half * 2, 1, roof, shade);
    g.rect(x + (wide >> 1) - (half >> 1), bottom - 2, Math.max(1, half), 1, roof);
    return bottom - 2;
  }
  if (kind === 21) {
    // A level roof with a tower that catches the wind.
    g.split(x, bottom, wide, 1, wall, wallShade);
    g.rect(x + 1, bottom - 4, 2, 4, wall);
    g.px(x + 1, bottom - 3, "1");
    g.split(x + Math.max(3, wide - 4), bottom - 1, Math.min(3, wide - 3), 1, roof, shade);
    return bottom - 4;
  }
  if (kind === 16 || kind === 17) {
    // A wide roof with corners that turn up, or a gable on a wide skirt.
    const top = kind === 16 ? Math.max(2, tall - 1) : Math.max(3, tall);
    for (let j = 0; j < top; j++) {
      const inset = kind === 16 ? [0, 2, 3, 3][j] ?? 3 : [0, 1, 2, 2, 3][j] ?? 3;
      const w = wide + 2 - Math.min(inset, (wide - 1) >> 1) * 2;
      g.split(x - 1 + Math.min(inset, (wide - 1) >> 1), bottom - j, w, 1, roof, shade);
    }
    if (kind === 16) for (const at of [x - 1, x + wide]) g.px(at, bottom - 1, shade);
    else if (wide > 4) g.rect(x + 2, bottom - 1, wide - 4, 1, shade);
    return bottom - top + 1;
  }
  if (kind === 18) {
    // Steep gables behind each other, with golden tips.
    rows(slope(tall + 2, (wide / 2 - 0.5) / (tall + 1)));
    for (const at of [x - 1, x + wide]) g.px(at, bottom - 1, shade);
    g.rect(x + 1, bottom - 1, wide - 2, 1, shade);
    g.px(x + (wide >> 1), bottom - tall - 2, "c");
    return bottom - tall - 2;
  }
  if (kind === 22) {
    rows(slope(tall + 1, (wide / 2 - 0.5) / tall));
    g.px(x + (wide >> 1) - 1, bottom - tall - 1, "h");
    g.px(x + (wide >> 1) + 1, bottom - tall - 1, "h");
    return bottom - tall - 1;
  }
  if (kind === 14 || kind === 3) {
    rows(round(Math.max(3, Math.round(wide * 0.45)), wide));
    return bottom - Math.max(3, Math.round(wide * 0.45)) + 1;
  }
  if (kind === 15) {
    const ball = round(Math.max(3, Math.round(wide * 0.45)), wide);
    rows([...ball, Math.min(1, wide >> 2)]);
    g.px(x + (wide >> 1), bottom - ball.length - 1, roof);
    return bottom - ball.length - 1;
  }
  if (kind === 1 || kind === 10) {
    rows(slope(tall + 2, (wide / 2 - 0.5) / (tall + 1)));
    return bottom - tall - 1;
  }
  if (kind === 8 || kind === 2) {
    rows(slope(Math.max(2, tall - 1), kind === 8 ? 1.3 : 0.8));
    return bottom - Math.max(2, tall - 1) + 1;
  }
  if (kind === 6) {
    for (let j = 0; j < 3; j++) g.split(x, bottom - 2 + j, Math.round(wide * (0.5 + j * 0.25)), 1, roof, shade);
    return bottom - 2;
  }
  if (kind === 4 || kind === 5 || kind === 9) {
    // Eaves that reach out and turn up.
    rows(slope(tall, (wide / 2 - 1) / Math.max(1, tall - 1)).map((inset, j) => (j === tall - 1 ? 0 : Math.min(inset + 1, Math.floor((wide - 1) / 2)))));
    g.px(x - 1, bottom - 1, shade);
    g.px(x + wide, bottom - 1, shade);
    if (kind === 5) for (const at of [x + 1, x + wide - 2]) g.px(at, bottom - tall + 1, roof);
    if (kind === 9) g.split(x + (wide >> 2), bottom - tall, wide - (wide >> 2) * 2, 1, roof, shade);
    return bottom - tall;
  }
  rows(slope(tall, Math.max(0.5, (wide / 2 - 0.5) / Math.max(1, tall - 1))));
  if (kind === 7) for (const at of [x, x + wide - 1]) g.rect(at, bottom - 1, 1, 2, wall);
  return bottom - tall + 1;
}

/** One house standing on row `ground`. Returns its highest row. */
export function drawHouse(g: Grid, style: Style, letters: Letters, x: number, ground: number, wide: number, walls: number, roof: number): number {
  const { wall, wallShade } = letters;
  const dark = wall === "8" || wall === "9" || wall === "h" ? "2" : "8";
  const lift = style.base === 2 ? 1 : 0;
  const top = ground - walls + 1 - lift;
  g.split(x, top, wide, walls, wall, wallShade);
  if (lift) for (const at of [x, x + wide - 1]) g.px(at, ground, "8");
  if (style.base === 1 || style.base === 3) g.rect(x, ground, wide, 1, "3");
  if (style.trim === 1 || style.trim === 5) for (const at of [x, x + (wide >> 1), x + wide - 1]) g.rect(at, top, 1, walls, dark);
  if (style.trim === 2) for (const at of [x, x + wide - 1]) g.rect(at, top, 1, walls, dark === "2" ? "2" : "3");
  if (style.trim === 3) g.rect(x, top, wide, 1, "5");
  if (style.trim === 4) for (let y = top + 1; y < top + walls; y += 2) g.rect(x, y, wide, 1, dark);
  const peak = drawRoof(g, style, x - (wide > 4 && style.roof < 11 ? 1 : 0), top - 1, wide + (wide > 4 && style.roof < 11 ? 2 : 0), roof, letters);
  if (style.trim === 8) for (let at = x; at < x + wide; at += 2) g.rect(at, top, 1, walls, wall === "f" ? "1" : "f");
  if (style.trim === 9) for (let at = x + 1; at < x + wide; at += 2) g.px(at, top + 1, "h");
  if (style.trim === 10 && wide > 4) for (let at = x + 1; at < x + wide; at += 2) g.px(at, ground - lift, "1");
  if (style.trim === 11) for (let at = x; at < x + wide; at++) g.px(at, top + (at % 2), "5");
  if (style.trim === 7) g.px(x + (wide >> 1), peak - 1, "5");
  // Some part is always in the owner's color.
  const door = letters.roof === "5" || letters.roof === "6" ? "1" : "5";
  g.rect(x + (wide >> 1), ground - lift - 1, 1, 2, door);
  if (wide > 6) for (const at of [x + 1, x + wide - 2]) g.px(at, top + 1, "1");
  return peak;
}

function drawTower(g: Grid, style: Style, { roof, shade, wall, wallShade }: Letters, x: number, ground: number, wide: number, tall: number): void {
  const top = ground - tall + 1;
  g.split(x, top, wide, tall, wall, wallShade);
  const mid = x + (wide >> 1);
  switch (style.top) {
    case 0: case 6:
      for (let at = x; at < x + wide; at += 2) g.px(at, top - 1, wall);
      if (style.top === 6) g.rect(x - 1, top, wide + 2, 1, roof);
      break;
    case 3:
      g.split(x, top - 1, wide, 1, roof, shade);
      g.split(x + 1, top - 2, wide - 2, 1, roof, shade);
      break;
    case 4:
      g.split(x - 1, top - 2, wide + 2, 2, roof, shade);
      g.px(mid, top - 3, roof);
      break;
    case 8:
      g.split(x, top - 1, wide, 1, wall, wallShade);
      g.px(mid, top - 2, wall);
      g.px(mid, top - 3, wall);
      for (let at = top + 1; at < ground; at += 3) g.rect(x - 1, at, wide + 2, 1, "h");
      break;
    case 9:
      for (const at of [x, x + wide - 1]) g.px(at, top - 1, wall);
      g.split(x - 1, top - 2, wide + 2, 1, roof, shade);
      g.split(x, top - 3, wide, 1, roof, shade);
      break;
    case 5:
      g.split(x - 1, top - 1, wide + 2, 1, roof, shade);
      g.split(x, top - 2, wide, 1, wall, wallShade);
      g.split(x - 1, top - 3, wide + 2, 1, roof, shade);
      break;
    default:
      for (let j = 0; j < (style.top === 7 ? 4 : 3); j++) g.split(x + Math.min(wide >> 1, Math.max(0, 2 - j)), top - (style.top === 7 ? 4 : 3) + j, Math.max(1, wide - 2 * Math.max(0, 2 - j)), 1, roof, shade);
  }
}

function drawTent(g: Grid, camp: number, x: number, ground: number): void {
  if (camp === 2 || camp === 1) {
    g.split(x + 1, ground - 2, 7, 3, camp === 2 ? "2" : "4", "3");
    if (camp === 2) g.rect(x + 1, ground - 2, 7, 1, "5");
    g.split(x + 1, ground - 4, 7, 2, camp === 2 ? "2" : "4", "3");
    g.split(x + 2, ground - 5, 5, 1, camp === 2 ? "2" : "4", "3");
    if (camp === 1) g.split(x + 3, ground - 7, 3, 2, "4", "3");
  } else if (camp === 3) {
    g.split(x - 1, ground - 1, 11, 2, "4", "3");
    g.split(x - 1, ground - 4, 11, 3, "h", "8");
    g.split(x, ground - 5, 9, 1, "h", "8");
    g.px(x + 8, ground - 6, "5");
  } else {
    const tall = camp === 0 ? 9 : 6;
    for (let j = 0; j < tall; j++) {
      const half = Math.round(((j + 1) / tall) * 4);
      g.split(x + 4 - half, ground - tall + 1 + j, half * 2 + 1, 1, camp === 4 ? "5" : "4", camp === 4 ? "6" : "3");
    }
    if (camp === 0) g.rect(x, ground, 9, 1, "5");
  }
  g.rect(x + 4, ground - 2, 1, 3, "1");
}

/** Castles that are not castles: a people with a palace of its own kind shows it. Returns whether there is one. */
function drawPalace(g: Grid, style: Style, letters: Letters, ground: number): boolean {
  const { wall, wallShade, roof, shade } = letters;
  switch (style.keep) {
    case 6: // a hall with two wide roofs on a terrace
      g.split(0, ground - 1, 16, 2, "g", "3");
      g.split(2, ground - 4, 12, 3, "2", "4");
      for (let x = 2; x < 14; x += 2) g.rect(x, ground - 4, 1, 3, "f");
      g.split(1, ground - 6, 14, 2, roof, shade);
      for (const x of [0, 15]) g.rect(x, ground - 7, 1, 2, shade);
      g.split(4, ground - 8, 8, 2, "f", "9");
      g.split(4, ground - 10, 8, 2, roof, shade);
      for (const x of [3, 12]) g.rect(x, ground - 11, 1, 2, shade);
      g.split(6, ground - 11, 4, 1, roof, shade);
      for (const x of [6, 9]) g.px(x, ground - 12, "c");
      g.rect(7, ground - 3, 2, 2, "1");
      g.rect(7, ground - 1, 2, 2, "4");
      return true;
    case 7: // mud towers with beams
      g.split(1, ground - 5, 14, 6, wall, wallShade);
      for (const [x, tall] of [[2, 9], [7, 12], [12, 9]] as const) {
        g.split(x, ground - tall + 1, 2, tall, wall, wallShade);
        g.px(x, ground - tall, wall);
        for (let y = ground - tall + 3; y < ground; y += 3) g.rect(x - 1, y, 4, 1, "h");
      }
      g.rect(7, ground - 2, 2, 3, "1");
      g.rect(7, ground - 12, 1, 1, "5");
      return true;
    case 8: // a shrine on a pyramid
      for (let i = 0; i < 4; i++) g.split(i * 2, ground - 1 - i * 2, 16 - i * 4, 2, i % 2 ? roof : wall, i % 2 ? shade : wallShade);
      g.rect(7, ground - 7, 2, 8, "2");
      g.split(6, ground - 10, 4, 3, wall, wallShade);
      g.rect(6, ground - 12, 4, 2, "5");
      g.px(7, ground - 8, "1");
      return true;
    case 9: // a great dome between four towers
      g.split(2, ground - 5, 12, 6, wall, wallShade);
      for (const x of [0, 14]) {
        g.split(x, ground - 8, 2, 9, wall, wallShade);
        g.split(x, ground - 10, 2, 2, roof, shade);
      }
      g.split(5, ground - 9, 6, 4, roof, shade);
      g.split(6, ground - 11, 4, 2, roof, shade);
      g.px(8, ground - 12, "c");
      g.rect(7, ground - 3, 2, 4, "1");
      return true;
    case 10: // a ring of stone around round houses
      for (const [x, w] of [[3, 5], [8, 5]] as const) {
        g.roof(x - 1, ground - 9, w + 1, 4, "4", "3");
        g.split(x, ground - 5, w - 1, 2, wall, wallShade);
      }
      g.split(1, ground - 10, 2, 8, "3", "8");
      g.split(0, ground - 3, 16, 4, "3", "8");
      for (let x = 1; x < 15; x += 2) g.px(x, ground - 2, "5");
      g.rect(7, ground - 1, 2, 2, "1");
      return true;
    case 11: // the great tent
      for (const [x, y, w] of [[0, ground - 1, 5], [11, ground - 1, 5]] as const) {
        g.split(x, y - 1, w, 3, "2", "3");
        g.split(x + 1, y - 3, w - 2, 2, "2", "3");
      }
      g.split(3, ground - 5, 10, 6, "2", "3");
      g.rect(3, ground - 5, 10, 1, "5");
      g.split(4, ground - 7, 8, 2, "2", "3");
      g.split(6, ground - 9, 4, 2, "2", "3");
      g.rect(7, ground - 10, 2, 1, "c");
      g.rect(7, ground - 3, 2, 4, "1");
      return true;
    case 12: // two pylons and a gate
      g.split(4, ground - 4, 8, 5, wall, wallShade);
      for (const x of [0, 10]) {
        g.split(x, ground - 5, 6, 6, wall, wallShade);
        g.split(x + 1, ground - 10, 4, 5, wall, wallShade);
        g.rect(x, ground - 11, 6, 1, "5");
        g.rect(x + 2, ground - 8, 1, 6, "5");
      }
      g.rect(7, ground - 2, 2, 3, "1");
      return true;
    case 13: // one house for a whole town
      for (const [x, y, w, h] of [[0, 4, 16, 5], [1, 7, 11, 3], [2, 10, 6, 3]] as const) {
        g.split(x, ground - y, w, h, wall, wallShade);
        for (let at = x + 1; at < x + w - 1; at += 3) g.px(at, ground - y + 1, "1");
        g.rect(x, ground - y, w, 1, x ? wall : "5");
      }
      for (const [x, y] of [[11, 2], [6, 6]] as const) g.rect(x, ground - y - 1, 1, 4, "h");
      return true;
    default:
      return false;
  }
}

/** A settlement on the flat map, 16 x 16, from camp to castle. The row below the last pixel is free. */
export function townSprite(size: number, style: Style, letters: Letters): string[] {
  const g = new Grid(16, 16);
  const ground = 14;
  if (size === 0) drawTent(g, style.camp, 4, ground - (style.camp === 3 ? 0 : 0));
  else if (size === 1) {
    drawHouse(g, style, letters, 2, ground - 2, 5, 3, 3);
    drawHouse(g, style, letters, 9, ground, 5, 3, 3);
  } else if (size === 2) {
    drawHouse(g, style, letters, 4, ground - 4, 8, 4, 4);
    drawHouse(g, style, letters, 1, ground, 5, 3, 3);
    drawHouse(g, style, letters, 10, ground, 5, 3, 3);
  } else if (size <= 3 || !drawPalace(g, style, letters, ground)) {
    // Town walls are of stone or of what the houses are made of. The hall behind them always stands out.
    const stone = style.guard % 2 === 0;
    const fort = { ...letters, wall: stone ? "3" : letters.wall, wallShade: stone ? "8" : letters.wallShade };
    const inner = fort.wall === "2" || fort.wall === "4" ? "3" : "2";
    const hall = { ...letters, wall: inner, wallShade: inner === "2" ? "4" : "8" };
    const castle = size > 3;
    drawHouse(g, { ...style, trim: 0, base: 0 }, hall, 4, ground - 4, castle ? 8 : 7, 4, 4);
    for (const x of castle ? [1, 12] : [1, 13]) drawTower(g, style, fort, x, ground, castle ? 3 : 2, castle ? 9 : 6);
    g.split(3, ground - 2, 10, 3, fort.wall, fort.wallShade);
    for (let x = 4; x < 12; x += 2) g.px(x, ground - 3, fort.wall);
    g.rect(7, ground - 1, 2, 2, "1");
    if (castle) g.rect(7, ground - 3, 2, 1, "5");
  }
  return g.done();
}

const HOLY = ["2", "3", "4", "9", "g", "h"] as const;

/** A temple seen from the front, 20 x 14. */
export function templeSprite(style: FaithStyle): string[] {
  const g = new Grid(20, 14);
  const wall = HOLY[style.wall]!;
  const under = DARKER[wall]!;
  const [roof, shade] = style.cover === 1 ? ["6", "8"] : style.cover === 2 ? ["f", "9"] : ["5", "6"];
  const ball = (x: number, y: number, wide: number, tip = false) => {
    g.split(x + 1, y, wide - 2, 1, roof!, shade!);
    g.split(x, y + 1, wide, 2, roof!, shade!);
    if (tip) g.px(x + (wide >> 1), y - 1, "c");
  };
  const door = (x = 9) => g.rect(x, 11, 2, 3, "1");
  switch (style.form) {
    case 0:
      g.roof(1, 1, 18, 5, roof!, shade!);
      g.rect(2, 6, 16, 7, under);
      for (const x of [2, 5, 8, 11, 14, 17]) g.rect(x, 6, 1, 7, wall);
      g.rect(1, 13, 18, 1, "3");
      break;
    case 1:
      for (let i = 0; i < 4; i++) g.split(1 + i * 2, 11 - i * 3, 18 - i * 4, 3, i % 2 ? roof! : wall, i % 2 ? shade! : under);
      g.rect(9, 5, 2, 9, "4");
      break;
    case 2:
      for (let i = 0; i < 3; i++) {
        g.split(6 + i, 11 - i * 4, 8 - i * 2, 3, wall, under);
        g.split(3 + i, 10 - i * 4, 14 - i * 2, 1, roof!, shade!);
        g.split(5 + i, 9 - i * 4, 10 - i * 2, 1, roof!, shade!);
      }
      door();
      break;
    case 3:
      g.split(1, 11, 18, 3, "3", "8");
      g.split(3, 7, 14, 4, wall, under);
      g.split(5, 5, 10, 2, wall, under);
      g.split(8, 1, 4, 4, roof!, shade!);
      g.px(9, 0, "c");
      break;
    case 4:
      g.roof(6, 3, 13, 4, roof!, shade!);
      g.split(7, 7, 11, 7, wall, under);
      g.split(2, 5, 5, 9, wall, under);
      g.roof(2, 1, 5, 4, roof!, shade!);
      for (const x of [10, 13, 16]) g.rect(x, 9, 1, 2, "1");
      g.rect(4, 11, 1, 3, "1");
      break;
    case 5:
      g.split(4, 7, 12, 7, wall, under);
      ball(5, 3, 10, true);
      g.split(5, 6, 10, 1, roof!, shade!);
      for (const x of [1, 17]) {
        g.rect(x, 3, 2, 11, wall);
        g.rect(x, 2, 2, 1, roof!);
      }
      door();
      break;
    case 6:
      g.split(3, 8, 14, 6, wall, under);
      for (const [x, y, w] of [[2, 4, 5], [13, 4, 5], [7, 1, 6]] as const) {
        g.split(x + 1, y + 3, w - 2, 4, wall, under);
        ball(x, y, w, true);
      }
      door();
      break;
    case 7:
      g.split(2, 9, 16, 5, wall, under);
      g.rect(2, 8, 16, 1, roof!);
      for (const x of [4, 14]) {
        g.rect(x, 1, 2, 13, wall);
        g.px(x, 0, "c");
      }
      door();
      break;
    case 8:
      for (const [x, y] of [[1, 8], [5, 5], [10, 4], [14, 5], [17, 8], [3, 10], [15, 10]] as const) g.split(x, y, 2, 4, wall === "2" ? "3" : wall, under);
      g.split(8, 10, 4, 3, roof!, shade!);
      break;
    case 9:
      g.split(3, 10, 14, 4, wall, under);
      for (let j = 0; j < 8; j++) g.split(1 + Math.round((7 - j) * 0.7), 2 + j, 18 - 2 * Math.round((7 - j) * 0.7), 1, roof!, shade!);
      for (const x of [5, 14]) g.px(x, 1, "c");
      door();
      break;
    case 10:
      g.roof(5, 4, 14, 4, roof!, shade!);
      g.split(6, 8, 12, 6, wall, under);
      for (const x of [1, 5]) {
        g.split(x, 5, 3, 9, wall, under);
        g.split(x, 3, 3, 2, roof!, shade!);
        g.rect(x + 1, 0, 1, 3, roof!);
      }
      for (const x of [10, 13, 16]) g.rect(x, 10, 1, 2, "1");
      break;
    case 12: // a tall shrine with curved sides
      g.split(1, 12, 18, 2, "3", "8");
      for (const [y, w] of [[10, 8], [8, 8], [6, 7], [4, 6], [3, 4], [2, 3]] as const) g.split(6 - (w >> 1), y, w, 2, y % 4 === 0 ? roof! : wall, y % 4 === 0 ? shade! : under);
      g.rect(5, 1, 2, 1, "c");
      for (let i = 0; i < 3; i++) g.split(11 + i, 10 - i * 2, 8 - i * 2, 2, i % 2 ? roof! : wall, i % 2 ? shade! : under);
      g.rect(14, 10, 2, 2, "1");
      break;
    case 13: { // mud towers with beams
      const [mud, dim] = wall === "9" ? ["f", "9"] : [wall, under];
      g.split(1, 7, 18, 7, mud!, dim!);
      for (let x = 1; x < 19; x += 2) g.px(x, 6, x < 10 ? mud! : dim!);
      for (const [x, y] of [[3, 4], [9, 1], [15, 4]] as const) {
        g.split(x, y + 1, 2, 13 - y, mud!, dim!);
        g.px(x, y, mud!);
        for (let at = y + 3; at < 13; at += 3) g.rect(x - 1, at, 4, 1, "h");
      }
      door();
      break;
    }
    case 14: // a round hall on three steps
      for (let i = 0; i < 2; i++) g.split(2 + i * 2, 13 - i, 16 - i * 4, 1, "g", "3");
      for (let i = 0; i < 3; i++) {
        g.split(6 + i, 9 - i * 3, 8 - i * 2, 3, i ? "f" : wall, i ? "9" : under);
        g.split(4 + i, 8 - i * 3, 12 - i * 2, 1, roof!, shade!);
        if (i < 2) g.split(5 + i, 7 - i * 3, 10 - i * 2, 1, roof!, shade!);
      }
      g.rect(9, 0, 2, 2, "c");
      door();
      break;
    case 15: // towers like lotus buds
      g.split(1, 12, 18, 2, "3", "8");
      g.split(3, 10, 14, 2, wall, under);
      for (const [x, y, w] of [[2, 6, 4], [14, 6, 4], [7, 2, 6]] as const) {
        const low = 12 - y;
        g.split(x, y + 2, w, low - 2, wall, under);
        g.split(x, y + 3, w, 1, roof!, shade!);
        g.split(x + 1, y, w - 2, 2, wall, under);
        g.px(x + (w >> 1), y - 1, "c");
      }
      g.rect(9, 9, 2, 5, "4");
      break;
    default:
      g.rect(1, 3, 18, 2, roof!);
      g.rect(3, 6, 14, 1, roof!);
      for (const x of [4, 14]) g.rect(x, 3, 2, 11, roof!);
      g.roof(6, 7, 8, 3, "6", "8");
      g.split(7, 10, 6, 4, wall, under);
  }
  if (style.crown === 1) g.px(10, 0, "c");
  return g.done();
}
