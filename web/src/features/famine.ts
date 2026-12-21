import { Container, Sprite } from "pixi.js";
import type { Feature, View, World } from "../feature";
import { CIV_COLORS } from "../map/palette";
import { pixelTexture } from "../map/view";
import { paintSprite } from "../sprites/paint";
import { famineRegions, WILTED } from "./famine-logic";

/** 0994: a wilted wheat stalk stands where a famine struck, for fifteen years. */
export function setUp(world: World): Feature {
  const { info, store } = world;
  const layer = new Container();
  world.map.layer("ground").addChild(layer);
  const texture = pixelTexture(paintSprite(WILTED, CIV_COLORS[0][0], CIV_COLORS[0][1]), WILTED[0]!.length, WILTED.length);
  let key = "";
  let shownYear = Number.NaN;

  function show(view: View): void {
    if (view.year === shownYear) return;
    shownYear = view.year;
    const regions = famineRegions(store.events, view.year);
    const next = regions.join(",");
    if (next === key) return;
    key = next;
    layer.removeChildren().forEach((child) => child.destroy());
    for (const region of regions) {
      const place = info.regions[region - 1];
      if (!place) continue;
      const sprite = new Sprite(texture);
      sprite.anchor.set(0.5, 1);
      sprite.position.set(place.x - 3, place.y + 2);
      sprite.label = "Famine";
      layer.addChild(sprite);
    }
  }

  return {
    frame(_changes, view) {
      show(view);
    },
    draw(view) {
      show(view);
    },
  };
}
