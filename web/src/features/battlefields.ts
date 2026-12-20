import { Container, Sprite, type Texture } from "pixi.js";
import type { Battle } from "../contract";
import type { Feature, View, World } from "../feature";
import { CIV_COLORS } from "../map/palette";
import { pixelTexture } from "../map/view";
import { paintSprite } from "../sprites/paint";
import { decisiveBattles, SWORDS } from "./battlefields-logic";

/** 0629: crossed swords where each war was decided. They stay on the map, as old battlefields do. */
export function setUp(world: World): Feature {
  const { map, store, info } = world;
  const root = new Container();
  map.layer("ground").addChild(root);
  const battles: Battle[] = [];
  const textures = new Map<number, Texture>();
  const sprites = new Map<number, Sprite>();
  let decisive: Battle[] = [];
  let shownKey = "";

  const texture = (color: number): Texture => {
    let found = textures.get(color);
    if (!found) {
      const [main, dark] = CIV_COLORS[color] ?? CIV_COLORS[0];
      found = pixelTexture(paintSprite(SWORDS, main, dark), SWORDS[0]!.length, SWORDS.length);
      textures.set(color, found);
    }
    return found;
  };

  function show(view: View): void {
    const key = `${view.year}|${decisive.length}`;
    if (key === shownKey) return;
    shownKey = key;
    for (const battle of decisive) {
      let sprite = sprites.get(battle.id);
      if (!sprite) {
        const place = info.regions[battle.region - 1];
        if (!place) continue;
        sprite = new Sprite(texture(store.civs.get(battle.winner)?.color ?? 0));
        sprite.anchor.set(0.5);
        sprite.position.set(place.x, place.y);
        sprite.label = battle.name;
        root.addChild(sprite);
        sprites.set(battle.id, sprite);
      }
      sprite.visible = battle.year <= view.year;
    }
  }

  return {
    frame(changes, now) {
      if (changes && changes.battles.length > 0) {
        battles.push(...changes.battles);
        decisive = decisiveBattles(battles);
        // A war that went on can have a new decisive fight, so the old marker goes.
        const keep = new Set(decisive.map((b) => b.id));
        for (const [id, sprite] of sprites) {
          if (!keep.has(id)) {
            sprite.destroy();
            sprites.delete(id);
          }
        }
        shownKey = "";
      }
      show(now);
    },
    draw(view) {
      show(view);
    },
  };
}
