import { Sprite } from "pixi.js";
import type { Feature, World } from "../feature";
import { make } from "../ui/dom";
import { pixelTexture } from "../map/view";
import { GENESIS, genesisStep, paintGenesis } from "./genesis-logic";

/** 0083, 0930, 0055: a new world shows how it was made, height map, seas and wilds, before history starts. */
export function setUp(world: World): Feature {
  const { map, info, cells, store } = world;
  // Only for a world seen from its first years, and never for people who turned motion off.
  if (world.loaded || store.year > 5 || matchMedia("(prefers-reduced-motion: reduce)").matches || navigator.webdriver || new URLSearchParams(location.search).has("nogenesis")) return {};
  const { width, height } = info;
  const pixels = new Uint8Array(width * height * 4);
  const texture = pixelTexture(pixels, width, height, true);
  const sprite = new Sprite(texture);
  sprite.label = "Making the world";
  map.layer("sky").addChild(sprite);
  const caption = make("p", { class: "panel genesis-caption", role: "status" });
  document.body.append(caption);
  const start = performance.now();
  let shownStep = -1;

  map.animate((now) => {
    const at = genesisStep(now - start);
    if (!at) {
      sprite.destroy();
      caption.remove();
      map.changed();
      return false;
    }
    if (at.step !== shownStep) {
      shownStep = at.step;
      caption.textContent = GENESIS[at.step]!.name;
    }
    paintGenesis(pixels, cells.elevation, cells.biome, at.step, at.t);
    texture.source.update();
    map.changed();
    return true;
  });
  return {};
}
