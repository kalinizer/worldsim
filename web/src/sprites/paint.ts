import { LABEL_INK, LATER, PAPER, rgb, type Rgb } from "../map/palette";

const FIXED: Record<string, Rgb> = {
  "1": rgb(LABEL_INK),
  "2": rgb(PAPER),
  "3": rgb("#8E8476"),
  "4": rgb("#DCC793"),
  "7": rgb("#738D5C"),
  "8": rgb("#635C53"),
  "9": rgb(LATER.brick),
  a: rgb(LATER.steel),
  b: rgb(LATER.glass),
  c: rgb(LATER.light),
  d: rgb("#D2573F"),
  e: rgb("#4D707D"),
  f: rgb(LATER.mars),
  g: rgb(LATER.moon),
  h: rgb("#894A20"),
};

/** Turns a sprite grid into RGBA pixels, using `color` and `dark` for the owner's parts. */
export function paintSprite(grid: readonly string[], color: string, dark: string): Uint8Array<ArrayBuffer> {
  const width = grid[0]?.length ?? 0;
  const pixels = new Uint8Array(width * grid.length * 4);
  const owner: Record<string, Rgb> = { ...FIXED, "5": rgb(color), "6": rgb(dark) };
  grid.forEach((row, y) => {
    [...row].forEach((character, x) => {
      if (character === ".") return;
      const paint = owner[character];
      if (!paint) throw new Error(`Unknown sprite color "${character}"`);
      pixels.set([...paint, 255], (y * width + x) * 4);
    });
  });
  return pixels;
}
