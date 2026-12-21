import { EVENT_COLORS } from "../map/palette";
import { paintSprite } from "../sprites/paint";

/** 0155: an 8x8 icon for each good, in palette colors only. 1 ink, 2 paper, 3 stone, 4 sand,
 * 7 green, 8 dark earth, 9 brick, a steel, b glass, c light, d red, e teal, h wood; 5 and 6 are
 * the gold and its shade passed in below. */
export const GOOD_ICONS: Readonly<Record<string, readonly string[]>> = {
  Grain: ["...4....", "..4.4...", "...4.4..", "..4.4...", "...4....", "...7....", "..77....", "...7...."],
  Horses: ["....11..", "...1hh1.", "..1hhh1.", ".1hhhh1.", "1hh1hh1.", "11.1h1..", "...1.1..", "...1.1.."],
  Timber: ["........", ".hhhhhh.", "h4hhhh4h", ".hhhhhh.", ".hhhhhh.", "h4hhhh4h", ".hhhhhh.", "........"],
  Spices: ["........", "...dd...", "..dddd..", ".d9dd9d.", ".dd9ddd.", "..dddd..", "...hh...", "........"],
  Salt: ["........", "...22...", "..2222..", ".222222.", "22222222", ".3....3.", "33333333", "........"],
  Fish: ["........", "........", ".eee..e.", "ecceeee.", "eeeeeee.", ".eee..e.", "........", "........"],
  Furs: ["........", "..hhhh..", ".hh88hh.", "hh8888hh", "hh8888hh", ".hh88hh.", "..h..h..", "........"],
  Copper: ["........", "..9999..", ".9dddd9.", "9dd99dd9", "9dd99dd9", ".9dddd9.", "..9999..", "........"],
  Iron: ["........", "........", "..aaaa..", ".a3333a.", "a333333a", "aaaaaaaa", "........", "........"],
  Gold: ["........", "........", "..5555..", ".5c55c5.", "56555556", "66666666", "........", "........"],
  Gems: ["........", "...bb...", "..bccb..", ".bcbbcb.", "..bbbb..", "...bb...", "........", "........"],
  Coal: ["........", "...11...", "..1881..", ".188881.", ".181181.", "..1881..", "...11...", "........"],
  Oil: ["...1....", "...1....", "..111...", "..181...", ".18881..", ".18881..", "..111...", "........"],
  "Rare earths": ["........", ".b..e...", "..bee.b.", ".ebbbe..", "..ebe.b.", ".b..e...", "....b...", "........"],
};

const GOLD = EVENT_COLORS[1];
const GOLD_DARK = EVENT_COLORS[6];

/** The good's icon as a small canvas, drawn 2x with crisp pixels, or null for an unknown good. */
export function goodIcon(name: string): HTMLCanvasElement | null {
  const grid = GOOD_ICONS[name];
  if (!grid || typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 8;
  canvas.className = "good-icon";
  canvas.setAttribute("aria-hidden", "true");
  const context = canvas.getContext?.("2d");
  if (context) context.putImageData(new ImageData(new Uint8ClampedArray(paintSprite(grid, GOLD, GOLD_DARK)), 8, 8), 0, 0);
  return canvas;
}
