import { Sprite } from "pixi.js";
import type { Feature, World } from "../feature";
import { PAPER, rgb } from "../map/palette";
import { pixelTexture } from "../map/view";
import { fogAlpha, shoreCells } from "./fog-logic";

/** 0109: banks of fog roll along the coasts and burn off again. Only for looks. */
export function setUp(world: World): Feature {
  const { map, info, cells } = world;
  const { width, height } = info;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const shore = shoreCells(cells.biome, width, height);
  const pixels = new Uint8Array(width * height * 4);
  const texture = pixelTexture(pixels, width, height, true);
  const sprite = new Sprite(texture);
  sprite.label = "Coastal fog";
  map.layer("air").addChild(sprite);
  const [r, g, b] = rgb(PAPER);

  function paint(): void {
    const show = !map.camera.deep && (map.mode === "political" || map.mode === "terrain");
    sprite.visible = show;
    if (!show) return;
    const time = still.matches ? 0 : performance.now() / 1000;
    for (const { cell, near } of shore) {
      const alpha = fogAlpha(cell, near, width, time);
      const at = cell * 4;
      pixels[at] = Math.round(r * alpha);
      pixels[at + 1] = Math.round(g * alpha);
      pixels[at + 2] = Math.round(b * alpha);
      pixels[at + 3] = Math.round(alpha * 255);
    }
    texture.source.update();
    map.changed();
  }

  paint();
  map.onMode(() => paint());
  setInterval(() => {
    if (!document.hidden && !still.matches) paint();
  }, 1000);
  return {};
}
