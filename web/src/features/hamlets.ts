import { Sprite, Texture } from "pixi.js";
import type { Feature, View, World } from "../feature";
import { rgb } from "../map/palette";
import { pixelTexture } from "../map/view";
import { hamletCells, hamletCount } from "./hamlets-logic";

const ROOF = rgb("#DCC793");
const WALL = rgb("#894A20");
/** Farmsteads are drawn again at most this often, in years. */
const EVERY_YEARS = 10;

/** 0225: tiny farmsteads in the countryside of settled land: one, two or three per region by how
 * many people live there. Each is a thatched roof over a timber wall, one cell each. */
export function setUp(world: World): Feature {
  const { info, cells, store } = world;
  const sprite = new Sprite({ texture: Texture.EMPTY });
  world.map.layer("ground").addChild(sprite);
  let shown = Number.NaN;
  let key = "";

  function paint(view: View): void {
    const towns = new Set<number>();
    for (const town of store.settlements.values()) if (town.endedYear === null) towns.add(town.y * info.width + town.x);
    const counts = info.regions.map((r) => (view.lands.owner[r.id] ? hamletCount(view.lands.population[r.id] ?? 0) : 0));
    const next = counts.join("");
    if (next === key) return;
    key = next;
    const pixels = new Uint8Array(info.width * info.height * 4);
    info.regions.forEach((region, i) => {
      for (const cell of hamletCells(region.id, region, counts[i]!, info.width, info.height, cells.cellRegion, towns)) {
        pixels.set([...ROOF, 255], cell * 4);
        const below = cell + info.width;
        if (below < info.width * info.height && cells.cellRegion[below] === region.id) pixels.set([...WALL, 255], below * 4);
      }
    });
    const old = sprite.texture;
    sprite.texture = pixelTexture(pixels, info.width, info.height);
    if (old !== Texture.EMPTY) old.destroy(true);
  }

  return {
    draw(view) {
      if (!Number.isNaN(shown) && Math.abs(view.year - shown) < EVERY_YEARS) return;
      shown = view.year;
      paint(view);
    },
  };
}
