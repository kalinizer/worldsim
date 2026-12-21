import { CIV_COLORS } from "./map/palette";
import { paintSprite } from "./sprites/paint";
import { galleryGroups } from "./gallery-logic";
import "./style.css";

/** 1010: a page that shows every sprite at four times its size, in two realm colors, for review.
 * Open /gallery.html on the dev server. */
const root = document.getElementById("gallery")!;
root.style.cssText = "padding: 24px; color: var(--text-primary); background: var(--canvas); min-height: 100vh; font: 13px var(--sans);";
for (const group of galleryGroups()) {
  const heading = document.createElement("h2");
  heading.textContent = `${group.title} (${group.sprites.length})`;
  const row = document.createElement("div");
  row.style.cssText = "display: flex; flex-wrap: wrap; gap: 16px; margin-bottom: 24px;";
  for (const { name, grid } of group.sprites) {
    for (const color of [CIV_COLORS[1], CIV_COLORS[7]]) {
      const [main, dark] = color ?? CIV_COLORS[0];
      const width = grid[0]?.length ?? 0;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = grid.length;
      canvas.style.cssText = `width: ${width * 4}px; height: ${grid.length * 4}px; image-rendering: pixelated; background: var(--surface);`;
      canvas.getContext("2d")?.putImageData(new ImageData(new Uint8ClampedArray(paintSprite(grid, main, dark)), width, grid.length), 0, 0);
      const figure = document.createElement("figure");
      figure.style.cssText = "margin: 0; display: grid; gap: 4px; justify-items: center;";
      const caption = document.createElement("figcaption");
      caption.textContent = name;
      caption.style.color = "var(--text-secondary)";
      figure.append(canvas, caption);
      row.append(figure);
    }
  }
  root.append(heading, row);
}
