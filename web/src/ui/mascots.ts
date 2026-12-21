import { paintSprite } from "../sprites/paint";

/** 0469: the animal a people takes as its sign, with an 8x8 picture in its realm's colors. 1 ink,
 * 2 paper, 5 and 6 the realm's main and dark color. */
export const MASCOTS: readonly { name: string; grid: readonly string[] }[] = [
  { name: "the heron", grid: ["....11..", "...1521.", "....1...", "....1...", "...155..", "..15561.", "....1...", "...1.1.."] },
  { name: "the wolf", grid: ["1.....1.", "15...51.", "155555..", "152555..", ".55555..", "..5665..", "..1..1..", "........"] },
  { name: "the bear", grid: [".11..11.", ".155551.", ".525525.", ".555555.", "..5665..", ".555555.", ".55..55.", "........"] },
  { name: "the falcon", grid: ["...11...", "..1521..", "..5555..", "1555555.", "15655651", "..5555..", "..6..6..", "........"] },
  { name: "the stag", grid: ["1.1..1.1", ".1.11.1.", "..1551..", "..5255..", "...55...", ".555555.", ".5....5.", ".1....1."] },
  { name: "the serpent", grid: ["........", ".1155...", "1525.5..", ".55..5..", "....55..", "...55...", "..55.5..", ".55..61."] },
  { name: "the bull", grid: ["1......1", ".1....1.", "..5555..", ".525525.", ".555555.", "..5665..", "...55...", "........"] },
  { name: "the fish", grid: ["........", "........", ".555..5.", "52555555", "5555556.", ".555..5.", "........", "........"] },
];

/** The animal of a people, the same for it in every world it appears in, by its id. */
export function mascotOf(folk: number): (typeof MASCOTS)[number] {
  return MASCOTS[(Math.imul(folk, 2654435761) >>> 0) % MASCOTS.length]!;
}

/** The mascot as a small canvas in the realm's colors, or null outside a browser. */
export function mascotIcon(folk: number, color: string, dark: string): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 8;
  canvas.className = "mascot-icon";
  canvas.setAttribute("aria-hidden", "true");
  const context = canvas.getContext?.("2d");
  if (context) context.putImageData(new ImageData(new Uint8ClampedArray(paintSprite(mascotOf(folk).grid, color, dark)), 8, 8), 0, 0);
  return canvas;
}
