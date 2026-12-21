import { Container, Sprite, type Texture } from "pixi.js";
import type { Feature, View, World } from "../feature";
import { CIV_COLORS } from "../map/palette";
import { pixelTexture } from "../map/view";
import { paintSprite } from "../sprites/paint";
import { MARK_GRIDS, disasterMarks, type MarkKind } from "./disaster-marks-logic";

/** 0771: quakes, eruptions, floods and storms leave a small mark on the land that fades over 25 years. */
export function setUp(world: World): Feature {
  const { info, store, map } = world;
  const layer = new Container();
  layer.label = "Disaster marks";
  map.layer("ground").addChild(layer);
  const textures = new Map<MarkKind, Texture>();
  const texture = (kind: MarkKind) => {
    let found = textures.get(kind);
    if (!found) {
      const grid = MARK_GRIDS[kind];
      textures.set(kind, (found = pixelTexture(paintSprite(grid, CIV_COLORS[0][0], CIV_COLORS[0][1]), grid[0]!.length, grid.length)));
    }
    return found;
  };
  let key = "";
  let shown = Number.NaN;

  function show(view: View): void {
    if (view.year === shown) return;
    shown = view.year;
    const marks = disasterMarks(store.events, view.year);
    const next = marks.map((m) => `${m.region}${m.kind}${m.alpha.toFixed(1)}`).join(",");
    if (next === key) return;
    key = next;
    layer.removeChildren().forEach((child) => child.destroy());
    for (const mark of marks) {
      const place = info.regions[mark.region - 1];
      if (!place) continue;
      const sprite = new Sprite(texture(mark.kind));
      sprite.anchor.set(0.5);
      sprite.position.set(place.x + 3, place.y - 2);
      sprite.alpha = mark.alpha;
      sprite.label = `Mark of a ${mark.kind}`;
      layer.addChild(sprite);
    }
  }

  return {
    frame(_c, view) {
      show(view);
    },
    draw(view) {
      show(view);
    },
  };
}
