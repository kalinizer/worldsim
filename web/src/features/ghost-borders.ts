import { Sprite, Texture } from "pixi.js";
import type { Feature, View, World } from "../feature";
import { CIV_COLORS, rgb } from "../map/palette";
import { pixelTexture } from "../map/view";
import { edgeCells, ghostRealms, PeakLands } from "./ghost-borders-logic";

/** 0897, 0898: a faint dashed outline of the most land a great fallen realm ever held, in its old
 * color, for three centuries after it fell. Only the present: peaks are learned while watching. */
export function setUp(world: World): Feature {
  const { info, cells, store } = world;
  const peaks = new PeakLands();
  const sprite = new Sprite({ texture: Texture.EMPTY });
  sprite.alpha = 0.45;
  world.map.layer("ground").addChild(sprite);
  let recorded = Number.NaN;
  let key = "";

  function paint(view: View): void {
    const ghosts = ghostRealms(store.civs.values(), peaks, view.year);
    const next = ghosts.join(",");
    if (next === key) return;
    key = next;
    const pixels = new Uint8Array(info.width * info.height * 4);
    for (const id of ghosts) {
      const regions = new Set(peaks.peak(id)!.regions);
      const color = rgb((CIV_COLORS[store.civs.get(id)?.color ?? 0] ?? CIV_COLORS[0])[0]);
      for (const cell of edgeCells(regions, cells.cellRegion, info.width, info.height)) pixels.set([...color, 255], cell * 4);
    }
    const old = sprite.texture;
    sprite.texture = pixelTexture(pixels, info.width, info.height);
    if (old !== Texture.EMPTY) old.destroy(true);
  }

  return {
    frame(_changes, view) {
      if (!view.live) return;
      // A decade at a time is enough to catch a realm at its height.
      const decade = Math.floor(view.year / 10);
      if (decade === recorded) return;
      recorded = decade;
      peaks.record(view.lands.owner, view.year);
      paint(view);
    },
    draw(view) {
      sprite.visible = view.live;
    },
  };
}
