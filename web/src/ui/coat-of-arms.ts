import { paintSprite } from "../sprites/paint";

/** 0432: a 16x16 coat of arms for a royal house, the same for one house name in every world. */
const SHIELD = [
  "1111111111111111",
  "1..............1",
  "1..............1",
  "1..............1",
  "1..............1",
  "1..............1",
  "1..............1",
  "1..............1",
  "1..............1",
  "1..............1",
  ".1............1.",
  ".1............1.",
  "..1..........1..",
  "...1........1...",
  "....11....11....",
  "......1111......",
];

const CHARGES: readonly (readonly string[])[] = [
  ["..x..", ".xxx.", "xxxxx", ".x.x.", "x...x"], // star
  ["..x..", "..x..", "xxxxx", "..x..", "..x.."], // cross
  [".xxx.", "x...x", "x...x", "x...x", ".xxx."], // ring
  ["x.x.x", "xxxxx", ".xxx.", ".xxx.", ".xxx."], // tower
  [".xx..", "x....", "x....", "x....", ".xx.."], // crescent
  ["x...x", ".x.x.", "..x..", ".x.x.", "x...x"], // saltire
];

/** Field divisions: which half of each inside pixel takes the second color. */
const DIVISIONS: readonly ((x: number, y: number) => boolean)[] = [
  () => false, // plain
  (x) => x >= 8, // per pale
  (_x, y) => y >= 8, // per fess
  (x, y) => x >= 8 !== y >= 8, // quartered
  (x, y) => x > y, // per bend
  (x, y) => y > 10 - Math.abs(x - 7.5) * 0.8, // chevron
];

function hash(text: string, salt: number): number {
  let h = 0x811c9dc5 ^ salt;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** The grid in sprites/paint.ts colors: 1 ink, 2 paper, 4 sand, 5 and 6 the realm's main and dark. */
export function armsGrid(house: string): string[] {
  const division = DIVISIONS[hash(house, 1) % DIVISIONS.length]!;
  const charge = CHARGES[hash(house, 2) % CHARGES.length]!;
  const [field, second] = [["5", "2"], ["5", "4"], ["6", "2"], ["2", "5"]][hash(house, 3) % 4]!;
  const ink = field === "2" ? "6" : "2";
  return SHIELD.map((row, y) =>
    [...row]
      .map((c, x) => {
        if (c === "1") return "1";
        const inside = row.indexOf("1") < x && x < row.lastIndexOf("1");
        if (!inside) return ".";
        const cx = x - 5;
        const cy = y - 4;
        if (cx >= 0 && cx < 5 && cy >= 0 && cy < 5 && charge[cy]![cx] === "x") return ink;
        return division(x, y) ? second! : field!;
      })
      .join(""),
  );
}

/** The arms as a small canvas in the realm's colors, or null outside a browser. */
export function armsIcon(house: string, color: string, dark: string): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  canvas.className = "arms-icon";
  canvas.setAttribute("aria-hidden", "true");
  const context = canvas.getContext?.("2d");
  if (context) context.putImageData(new ImageData(new Uint8ClampedArray(paintSprite(armsGrid(house), color, dark)), 16, 16), 0, 0);
  return canvas;
}
