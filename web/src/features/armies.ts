import { battleSlowdown } from "./battle-slowmo-logic";
import { Container, Sprite, type Texture } from "pixi.js";
import type { Army } from "../contract";
import type { Feature, View, World } from "../feature";
import { CIV_COLORS } from "../map/palette";
import { pixelTexture } from "../map/view";
import { paintSprite } from "../sprites/paint";
import { mascotOf } from "../ui/mascots";
import { ARMY_GRIDS, armyLabel, DIGITS, DUST, DUST_FRAME_MS, markerPlace, SIEGE_RING, strengthDigit } from "./armies-logic";

/** How long a marker takes to walk to where it stands this year, in ms. */
const MARCH_MS = 600;

interface Marker {
  root: Container;
  body: Sprite;
  badge: Sprite;
  /** 0469: the people's animal, carried above the army like a standard. */
  sign: Sprite;
  from: { x: number; y: number };
  to: { x: number; y: number };
  since: number;
}

/** 0622, 0623, 0655, 0247: armies in the field stand on the map in their realm's colors, walk toward the
 * land they fight for, carry a strength digit, and raise dust where a battle was fought this year. Besieged towns get a ring of siege works.
 * Only the present has armies: the page does not keep them for the past. */
export function setUp(world: World): Feature {
  const { map, store, info } = world;
  const root = new Container();
  const dustLayer = new Container();
  const siegeLayer = new Container();
  map.layer("ground").addChild(siegeLayer, root, dustLayer);
  const rings = new Map<number, Sprite>();
  const textures = new Map<string, Texture>();
  const markers = new Map<number, Marker>();
  let armies: Army[] = [];
  let dust: { sprite: Sprite; born: number }[] = [];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const texture = (key: string, grid: readonly string[], color: number): Texture => {
    let found = textures.get(`${key}-${color}`);
    if (!found) {
      const [main, dark] = CIV_COLORS[color] ?? CIV_COLORS[0];
      found = pixelTexture(paintSprite(grid, main, dark), grid[0]!.length, grid.length);
      textures.set(`${key}-${color}`, found);
    }
    return found;
  };
  const at = (region: number) => {
    const place = info.regions[region - 1];
    return place ? { x: place.x, y: place.y } : undefined;
  };

  function place(now: number): void {
    const live = new Set<number>();
    for (const army of armies) {
      const spot = markerPlace(army, at);
      if (!spot) continue;
      live.add(army.id);
      const color = store.civs.get(army.civ)?.color ?? 0;
      let marker = markers.get(army.id);
      if (!marker) {
        const body = new Sprite();
        body.anchor.set(0.5);
        const badge = new Sprite();
        badge.position.set(4, -6);
        const sign = new Sprite();
        sign.anchor.set(0.5, 1);
        sign.position.set(-3, -4);
        sign.scale.set(0.75);
        const holder = new Container();
        holder.addChild(body, badge, sign);
        holder.position.set(spot.x, spot.y);
        root.addChild(holder);
        marker = { root: holder, body, badge, sign, from: spot, to: spot, since: now };
        markers.set(army.id, marker);
      } else if (marker.to.x !== spot.x || marker.to.y !== spot.y) {
        marker.from = { x: marker.root.x, y: marker.root.y };
        marker.to = spot;
        marker.since = now;
      }
      marker.body.texture = texture(`army${army.kind}`, ARMY_GRIDS[army.kind] ?? ARMY_GRIDS[0]!, color);
      const digit = strengthDigit(army.strength);
      marker.badge.texture = texture(`digit${digit}`, DIGITS[digit]!, 0);
      const folk = store.civs.get(army.civ)?.folk ?? 0;
      const sign = mascotOf(folk);
      marker.sign.texture = texture(`sign-${sign.name}`, sign.grid, color);
      marker.root.label = armyLabel(army, store.civs.get(army.civ)?.name ?? "a realm", store.civs.get(army.enemy)?.name ?? "a realm");
    }
    // 0247: siege works stand around every town under siege.
    const besieged = new Set(armies.map((army) => army.besieging).filter((town) => town !== 0));
    for (const town of besieged) {
      if (rings.has(town)) continue;
      const place = store.settlements.get(town);
      if (!place) continue;
      const ring = new Sprite(texture("siege", SIEGE_RING, 0));
      ring.anchor.set(0.5);
      ring.position.set(place.x + 0.5, place.y + 0.5);
      siegeLayer.addChild(ring);
      rings.set(town, ring);
    }
    for (const [town, ring] of rings) {
      if (besieged.has(town)) continue;
      ring.destroy();
      rings.delete(town);
    }
    for (const [id, marker] of markers) {
      if (live.has(id)) continue;
      marker.root.destroy({ children: true });
      markers.delete(id);
    }
  }

  function animate(now: number): void {
    for (const marker of markers.values()) {
      const t = still ? 1 : Math.min(1, (now - marker.since) / MARCH_MS);
      marker.root.position.set(marker.from.x + (marker.to.x - marker.from.x) * t, marker.from.y + (marker.to.y - marker.from.y) * t);
    }
    dust = dust.filter((cloud) => {
      // 0017: a battle the camera is close on plays slower.
      const page = map.toPage(cloud.sprite.x, cloud.sprite.y);
      const slow = battleSlowdown(map.camera.scale, page, window.innerWidth, window.innerHeight);
      const frame = Math.floor((now - cloud.born) / (DUST_FRAME_MS * slow));
      if (frame >= DUST.length || still) {
        cloud.sprite.destroy();
        return false;
      }
      cloud.sprite.texture = texture(`dust${frame}`, DUST[frame]!, 0);
      return true;
    });
  }

  return {
    frame(changes, view) {
      const now = performance.now();
      if (changes?.armies) {
        armies = changes.armies;
        place(now);
      }
      if (changes && changes.battles.length > 0 && view.live) {
        for (const battle of changes.battles.slice(-6)) {
          const spot = at(battle.region);
          if (!spot) continue;
          const sprite = new Sprite(texture("dust0", DUST[0]!, 0));
          sprite.anchor.set(0.5);
          sprite.position.set(spot.x, spot.y);
          dustLayer.addChild(sprite);
          dust.push({ sprite, born: now });
        }
      }
      root.visible = view.live;
      dustLayer.visible = view.live;
      siegeLayer.visible = view.live;
      animate(now);
    },
    draw(view: View) {
      root.visible = view.live;
      dustLayer.visible = view.live;
      siegeLayer.visible = view.live;
    },
  };
}
