import { Container, Sprite } from "pixi.js";
import type { Feature, View, World } from "../feature";
import { CIV_COLORS } from "../map/palette";
import { pixelTexture } from "../map/view";
import { paintSprite } from "../sprites/paint";
import { TOMB, tombsAt } from "./tombs-logic";

/** 0579: the tombs of famous rulers, conquerors and prophets stand on the map where they lived. */
export function setUp(world: World): Feature {
  const { info, store } = world;
  const layer = new Container();
  world.map.layer("ground").addChild(layer);
  const texture = pixelTexture(paintSprite(TOMB, CIV_COLORS[0][0], CIV_COLORS[0][1]), TOMB[0]!.length, TOMB.length);
  const sprites = new Map<number, Sprite>();
  let key = "";
  let shownYear = Number.NaN;
  let shownPersons = -1;

  function show(view: View): void {
    // Only a new year or new people can change the tombs.
    if (view.year === shownYear && store.persons.size === shownPersons) return;
    shownYear = view.year;
    shownPersons = store.persons.size;
    const tombs = tombsAt(store.persons.values(), view.year);
    const next = tombs.map((p) => p.id).join(",");
    if (next === key) return;
    key = next;
    const keep = new Set(tombs.map((p) => p.id));
    for (const [id, sprite] of sprites) {
      if (keep.has(id)) continue;
      sprite.destroy();
      sprites.delete(id);
    }
    for (const person of tombs) {
      if (sprites.has(person.id)) continue;
      const place = info.regions[person.region - 1];
      if (!place) continue;
      const sprite = new Sprite(texture);
      sprite.anchor.set(0.5, 1);
      // Beside the region's middle, so the tomb does not sit on the town.
      sprite.position.set(place.x + 3, place.y + 3);
      sprite.label = `Tomb of ${person.house ? `${person.name} ${person.house}` : person.name}`;
      layer.addChild(sprite);
      sprites.set(person.id, sprite);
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
