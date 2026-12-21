import { Sprite } from "pixi.js";
import type { Feature, View, World } from "../feature";
import { LABEL_INK, rgb } from "../map/palette";
import { pixelTexture } from "../map/view";
import { make } from "../ui/dom";
import { chartLines, SAIL } from "./sail-chart-logic";
import "./sail-chart.css";

/** 0990: while the world is in the Age of Sail, the map wears a navigator's chart: faint lines of
 * latitude and longitude and a compass rose in the corner. */
export function setUp(world: World): Feature {
  const { info } = world;
  const ink = rgb(LABEL_INK);
  const pixels = new Uint8Array(info.width * info.height * 4);
  for (const cell of chartLines(info.width, info.height)) pixels.set([...ink, 255], cell * 4);
  const grid = new Sprite(pixelTexture(pixels, info.width, info.height));
  grid.alpha = 0.22;
  grid.visible = false;
  world.map.layer("ground").addChild(grid);
  const rose = make("div", { class: "sail-rose", "aria-hidden": "true", hidden: true });
  rose.innerHTML =
    '<svg viewBox="0 0 40 40" width="56" height="56"><g fill="none" stroke="currentColor" stroke-width="1"><circle cx="20" cy="20" r="14"/><circle cx="20" cy="20" r="9"/></g><path d="M20 2 L23 20 L20 38 L17 20 Z M2 20 L20 17 L38 20 L20 23 Z" fill="currentColor"/><text x="20" y="8" text-anchor="middle" font-size="5" fill="currentColor">N</text></svg>';
  document.body.append(rose);

  function show(view: View): void {
    const on = world.store.furthestAge === SAIL && view.live;
    grid.visible = on;
    rose.hidden = !on;
  }
  return { draw: show, frame: (_c, view) => show(view) };
}
