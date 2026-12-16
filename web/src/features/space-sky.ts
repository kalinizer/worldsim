import { Container, Sprite, Texture } from "pixi.js";
import type { Site } from "../contract";
import type { World } from "../feature";
import { COAST_FOAM } from "../map/palette";
import { pixelTexture } from "../map/view";
import { paintSprite } from "../sprites/paint";
import { civColors, GRIDS } from "./space-paint";
import { passAt } from "./space-logic";

export const MOST_ON_MAP = 12;
const TRAIL = [0.5, 0.32, 0.18];

/** Satellites passing over the world, as small sprites with a faint foam trail. */
export class Sky {
  readonly #layer = new Container();
  readonly #textures = new Map<string, Texture>();
  readonly #world: World;
  #sats: { site: Site; body: Sprite; trail: Sprite[] }[] = [];
  #key = "";

  constructor(world: World) {
    this.#world = world;
    world.map.layer("sky").addChild(this.#layer);
    this.#layer.visible = false;
    world.map.addProps([this.#layer], () =>
      this.#layer.visible
        ? this.#sats.map(({ site, body }) => ({ model: "satellite", x: body.x + 2, y: body.y + 1, lift: 13, size: 1.3, color: world.store.civs.get(site.civ)?.color ?? 0 }))
        : [],
    );
  }

  #texture(color: string, dark: string): Texture {
    const key = color + dark;
    let found = this.#textures.get(key);
    if (!found) {
      const grid = GRIDS.satellite;
      found = pixelTexture(paintSprite(grid, color, dark), grid[0].length, grid.length);
      this.#textures.set(key, found);
    }
    return found;
  }

  /** Which satellites to draw. Does nothing when they are the same as before. */
  set(sites: readonly Site[]): void {
    const chosen = sites.slice(0, MOST_ON_MAP);
    const key = chosen.map((site) => `${site.id}-${this.#world.store.civs.get(site.civ)?.color ?? 0}`).join();
    if (key === this.#key) return;
    this.#key = key;
    this.#layer.removeChildren().forEach((child) => child.destroy());
    this.#sats = chosen.map((site) => {
      const [color, dark] = civColors(this.#world.store.civs.get(site.civ)?.color ?? 0);
      const trail = TRAIL.map((alpha) => {
        const cell = new Sprite({ texture: Texture.WHITE, tint: COAST_FOAM, alpha });
        cell.width = 1;
        cell.height = 1;
        return cell;
      });
      const body = new Sprite({ texture: this.#texture(color, dark) });
      this.#layer.addChild(...trail, body);
      return { site, body, trail };
    });
  }

  get count(): number {
    return this.#sats.length;
  }

  show(visible: boolean): void {
    this.#layer.visible = visible && this.#sats.length > 0;
  }

  /** Puts everything where it is at time `t` seconds. */
  place(t: number): void {
    const { width, height } = this.#world.info;
    for (const { site, body, trail } of this.#sats) {
      const at = passAt(site.id, t, width, height);
      body.position.set(at.x - 2, at.y - 1);
      trail.forEach((cell, i) => {
        const behind = passAt(site.id, t, width, height, 3 + i);
        cell.position.set(behind.x, behind.y);
      });
    }
  }
}
