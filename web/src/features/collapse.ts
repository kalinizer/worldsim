import { Container, Sprite, type Texture } from "pixi.js";
import type { Feature, World } from "../feature";
import { CIV_COLORS } from "../map/palette";
import { pixelTexture } from "../map/view";
import { paintSprite } from "../sprites/paint";
import { COLLAPSE, COLLAPSE_FRAME_MS, fallenThisYear, GHOST_TOWN, GHOST_YEARS, plagueGhosts } from "./collapse-logic";

/** 0261, 0265: when a town is abandoned or destroyed, its buildings fall in over three frames. Only
 * in the present, and not for people who ask for less motion. A town emptied by sickness stands on
 * as a grey ghost town until new people settle there or 120 years pass. */
export function setUp(world: World): Feature {
  const layer = new Container();
  world.map.layer("ground").addChild(layer);
  const frames: Texture[] = COLLAPSE.map((grid) => pixelTexture(paintSprite(grid, CIV_COLORS[0][0], CIV_COLORS[0][1]), grid[0]!.length, grid.length));
  let falling: { sprite: Sprite; born: number }[] = [];
  // 0265: towns emptied by sickness stand on as grey ghost towns for a while.
  const ghostTexture = pixelTexture(paintSprite(GHOST_TOWN, CIV_COLORS[0][0], CIV_COLORS[0][1]), 8, 8);
  let ghosts: { sprite: Sprite; until: number; cell: number }[] = [];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  return {
    frame(changes, view) {
      const now = performance.now();
      if (changes && view.live) {
        for (const town of plagueGhosts(fallenThisYear(changes.settlements, changes.year), view.lands.state).slice(0, 8)) {
          const sprite = new Sprite(ghostTexture);
          sprite.anchor.set(0.5, 1);
          sprite.position.set(town.x + 0.5, town.y + 1);
          sprite.alpha = 0.8;
          layer.addChild(sprite);
          ghosts.push({ sprite, until: changes.year + GHOST_YEARS, cell: town.y * world.info.width + town.x });
        }
        // A ghost town goes when its time is up or new people settle on its spot.
        const settled = new Set(changes.settlements.filter((t) => t.endedYear === null).map((t) => t.y * world.info.width + t.x));
        ghosts = ghosts.filter((ghost) => {
          if (changes.year < ghost.until && !settled.has(ghost.cell)) return true;
          ghost.sprite.destroy();
          return false;
        });
      }
      if (changes && view.live && !still) {
        for (const town of fallenThisYear(changes.settlements, changes.year).slice(0, 8)) {
          const sprite = new Sprite(frames[0]);
          sprite.anchor.set(0.5, 1);
          sprite.position.set(town.x + 0.5, town.y + 1);
          layer.addChild(sprite);
          falling.push({ sprite, born: now });
        }
      }
      falling = falling.filter((one) => {
        const frame = Math.floor((now - one.born) / COLLAPSE_FRAME_MS);
        if (frame >= frames.length) {
          one.sprite.destroy();
          return false;
        }
        one.sprite.texture = frames[frame]!;
        return true;
      });
      layer.visible = view.live;
    },
  };
}
