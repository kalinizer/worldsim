import { Container, Sprite } from "pixi.js";
import type { Feature, View, World } from "../feature";
import { CIV_COLORS } from "../map/palette";
import { pixelTexture } from "../map/view";
import { paintSprite } from "../sprites/paint";
import { landmarks, STONE } from "./landmarks-logic";

/** 0851: the turning points of history leave a standing stone where they happened. */
export function setUp(world: World): Feature {
  const { info, store, map } = world;
  const layer = new Container();
  layer.label = "Turning points";
  map.layer("ground").addChild(layer);
  const texture = pixelTexture(paintSprite(STONE, CIV_COLORS[0][0], CIV_COLORS[0][1]), STONE[0]!.length, STONE.length);
  let key = "";
  let shownCount = -1;
  let shownYear = Number.NaN;

  function show(view: View): void {
    if (view.year === shownYear && store.events.length === shownCount) return;
    shownYear = view.year;
    shownCount = store.events.length;
    const stones = landmarks(store.events, view.year);
    const next = stones.map((s) => s.id).join(",");
    if (next === key) return;
    key = next;
    layer.removeChildren().forEach((child) => child.destroy());
    for (const stone of stones) {
      const place = info.regions[stone.region - 1];
      const event = store.event(stone.id);
      if (!place || !event) continue;
      const sprite = new Sprite(texture);
      sprite.anchor.set(0.5, 1);
      sprite.position.set(place.x - 4, place.y + 3);
      sprite.label = event.text.replace(/\*/g, "");
      layer.addChild(sprite);
    }
  }

  return {
    frame(_c, view) {
      if (view.year % 10 === 0 || !view.live) show(view);
    },
    draw(view) {
      show(view);
    },
  };
}
