import { Sprite, Texture } from "pixi.js";
import type { Feature, View, World } from "../feature";
import { rgb } from "../map/palette";
import { pixelTexture } from "../map/view";
import { towerCells } from "./towers-logic";

const STONE = rgb("#8E8476");
const INK = rgb("#2A2620");
/** Towers are placed again at most this often, in years. */
const EVERY_YEARS = 10;

/** 0251: watchtowers along long borders between realms that have left the tribal age: a dark top
 * over a stone shaft, one cell each. */
export function setUp(world: World): Feature {
  const { info, cells } = world;
  const sprite = new Sprite({ texture: Texture.EMPTY });
  world.map.layer("ground").addChild(sprite);
  let shown = Number.NaN;

  function paint(view: View): void {
    const towers = towerCells(info.width, info.height, cells.cellRegion, (region) => view.lands.owner[region] ?? 0, (civ) => (view.moment.civs.get(civ)?.age ?? 0) >= 1);
    const pixels = new Uint8Array(info.width * info.height * 4);
    for (const cell of towers) {
      pixels.set([...STONE, 255], cell * 4);
      if (cell >= info.width) pixels.set([...INK, 255], (cell - info.width) * 4);
    }
    const old = sprite.texture;
    sprite.texture = pixelTexture(pixels, info.width, info.height);
    if (old !== Texture.EMPTY) old.destroy(true);
  }

  return {
    draw(view) {
      if (!Number.isNaN(shown) && Math.abs(view.year - shown) < EVERY_YEARS) return;
      shown = view.year;
      paint(view);
    },
  };
}
