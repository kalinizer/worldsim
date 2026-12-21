import { Container, Sprite, type Texture } from "pixi.js";
import type { BuildProject } from "../contract";
import type { Feature, View, World } from "../feature";
import { CIV_COLORS } from "../map/palette";
import { pixelTexture } from "../map/view";
import { BUILDING_STAGES, type BuildingStage, stageOf } from "../sprites/building-stages";
import { BUILDER_ZOOM, BUILDERS, builderAt } from "./construction-logic";
import { paintSprite } from "../sprites/paint";

/** 0006, 0209, 0267: works under construction stand on the map as building sites that grow
 * through four steps between the year they start and the year they are due. */
export function setUp(world: World): Feature {
  const { store, map } = world;
  const layer = new Container();
  map.layer("ground").addChild(layer);
  const textures = new Map<BuildingStage, Texture>();
  const sprites = new Map<string, Sprite>();
  let shownKey = "";

  const texture = (stage: BuildingStage): Texture => {
    let found = textures.get(stage);
    if (!found) {
      const grid = BUILDING_STAGES[stage];
      found = pixelTexture(paintSprite(grid, CIV_COLORS[0][0], CIV_COLORS[0][1]), grid[0].length, grid.length);
      textures.set(stage, found);
    }
    return found;
  };
  const keyOf = (p: BuildProject) => `${p.kind}:${p.civ}:${p.region}:${p.startYear}`;

  function draw(view: View): void {
    // Only the present has building sites: the page does not keep them for the past.
    const list = view.live ? store.projects : [];
    const year = view.year;
    const key = `${year}|${list.map(keyOf).join(",")}`;
    if (key === shownKey) return;
    shownKey = key;
    const live = new Set<string>();
    for (const project of list) {
      const id = keyOf(project);
      live.add(id);
      let sprite = sprites.get(id);
      if (!sprite) {
        sprite = new Sprite();
        sprite.anchor.set(0.5, 1);
        sprite.position.set(project.x, project.y + 1);
        layer.addChild(sprite);
        sprites.set(id, sprite);
      }
      sprite.texture = texture(stageOf(project.startYear, project.finishYear, year));
    }
    for (const [id, sprite] of sprites) {
      if (live.has(id)) continue;
      sprite.destroy();
      sprites.delete(id);
    }
  }

  // 0259: builders: three tiny figures that walk around each site, only when zoomed in close.
  const workers = new Container();
  layer.addChild(workers);
  const builder = pixelTexture(paintSprite(["1", "3"], CIV_COLORS[0][0], CIV_COLORS[0][1]), 1, 2);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function walk(): void {
    const close = map.camera.zoom >= BUILDER_ZOOM && !still;
    workers.visible = close;
    if (!close) return;
    const t = performance.now() / 1000;
    let i = 0;
    for (const sprite of sprites.values()) {
      for (let k = 0; k < BUILDERS; k++, i++) {
        let figure = workers.children[i] as Sprite | undefined;
        if (!figure) {
          figure = new Sprite(builder);
          figure.anchor.set(0.5, 1);
          workers.addChild(figure);
        }
        figure.visible = true;
        const at = builderAt(sprite.x, sprite.y, k, t);
        figure.position.set(at.x, at.y);
      }
    }
    for (; i < workers.children.length; i++) workers.children[i]!.visible = false;
  }

  return {
    draw,
    frame() {
      walk();
    },
  };
}
