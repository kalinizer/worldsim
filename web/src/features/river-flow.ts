import { Sprite } from "pixi.js";
import type { Feature, World } from "../feature";
import { COAST_FOAM, rgb } from "../map/palette";
import { pixelTexture } from "../map/view";
import { glintAt, riverDown, stepsToMouth } from "./river-flow-logic";

/** Zoom from which the glints are worth drawing. */
const CLOSE = 6;
const FRAME_MS = 120;

/** 0977: small glints run down the rivers toward the sea when the camera is close. Only for looks. */
export function setUp(world: World): Feature {
  const { map, info, cells } = world;
  const { width, height } = info;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const steps = stepsToMouth(riverDown(width, height, cells.elevation, cells.flags), cells.flags);
  const river: number[] = [];
  for (let i = 0; i < steps.length; i++) if (steps[i]! >= 0) river.push(i);
  const pixels = new Uint8Array(width * height * 4);
  const texture = pixelTexture(pixels, width, height, true);
  const sprite = new Sprite(texture);
  sprite.label = "River flow";
  map.layer("land").addChild(sprite);
  const [r, g, b] = rgb(COAST_FOAM);
  const alpha = 0.75;
  let last = 0;

  function paint(now: number): boolean {
    const show = !still.matches && !map.camera.deep && map.camera.scale >= CLOSE && (map.mode === "political" || map.mode === "terrain");
    sprite.visible = show;
    if (!show) return false;
    if (now - last < FRAME_MS) return true;
    last = now;
    const seconds = now / 1000;
    for (const i of river) {
      const on = glintAt(steps[i]!, seconds);
      const at = i * 4;
      pixels[at] = on ? Math.round(r * alpha) : 0;
      pixels[at + 1] = on ? Math.round(g * alpha) : 0;
      pixels[at + 2] = on ? Math.round(b * alpha) : 0;
      pixels[at + 3] = on ? Math.round(alpha * 255) : 0;
    }
    texture.source.update();
    map.changed();
    return true;
  }

  const wake = () => map.animate(paint);
  map.onMode(wake);
  setInterval(() => {
    if (!document.hidden) wake();
  }, 1000);
  return { draw: wake };
}
