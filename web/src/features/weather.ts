import { Sprite } from "pixi.js";
import type { Feature, View, World } from "../feature";
import { scatter } from "../map/deep/heights";
import { FALL } from "../map/deep/models";
import type { Prop } from "../map/deep/land";
import { SKY } from "../map/deep/towns";
import { within, wrap } from "../map/round";
import { pixelTexture } from "../map/view";
import { SEASON_SECONDS, SUMMER, seasonAngleAt, seasonAt, seasonName, type Season } from "../map/season";
import { SeasonPaint } from "./weather-paint";

const ICON = "M9 2v14M3 5.5l12 7M15 5.5l-12 7M7 3.2l2 1.8l2-1.8M7 14.8l2-1.8l2 1.8";
/** Seconds for all four seasons. */
export const YEAR_LASTS = SEASON_SECONDS;
/** The flat map changes its picture this often in one round of the seasons. */
const STEPS = 48;
/** Room per cloud, in cells. */
const SPREAD = 44;
const LIFT = 15;
const KEY = "seasons";

/** Seasons, clouds, rain and snow. Made up for looks: the history only knows whole years. */
export function setUp(world: World): Feature {
  const { map, info, cells } = world;
  const { width, height } = info;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let on = read();
  let climate = 0;
  let painted = "";

  const paint = new SeasonPaint(width, height, cells.biome, cells.elevation);
  const texture = pixelTexture(paint.pixels, width, height, true);
  const flat = new Sprite(texture);
  flat.visible = false;
  map.layer("land").addChild(flat);

  const button = world.addTool("Seasons", "w", ICON, () => toggle());

  function toggle(): void {
    on = !on;
    try {
      localStorage.setItem(KEY, on ? "on" : "off");
    } catch {
      // Private windows may refuse. The switch still works until the page closes.
    }
    update(true);
  }

  const seconds = () => performance.now() / 1000;
  function season(): Season {
    const angle = still.matches ? SUMMER : seasonAngleAt(seconds());
    return { angle, climate, on };
  }

  function update(now = false): void {
    const current = season();
    map.setSeason(current);
    button.setAttribute("aria-pressed", String(on));
    const name = on ? `Seasons: ${seasonName(current.angle).toLowerCase()} in the north` : "Seasons: off";
    if (button.title !== `${name} (w)`) {
      button.title = `${name} (w)`;
      button.setAttribute("aria-label", name);
    }
    flat.visible = on && (map.mode === "political" || map.mode === "terrain");
    if (map.camera.deep) {
      if (now) map.changed();
      return;
    }
    const turn = Math.floor((current.angle / (2 * Math.PI)) * STEPS);
    const key = `${on} ${turn % STEPS} ${climate.toFixed(2)} ${flat.visible}`;
    if (key === painted) return;
    painted = key;
    if (flat.visible) {
      paint.paint({ ...current, angle: (turn / STEPS) * 2 * Math.PI });
      texture.source.update();
    }
    map.changed();
  }

  // The clouds drift around the world, so their rows have to close.
  const row = Math.round(width / SPREAD);
  const count = row * Math.ceil(height / SPREAD);
  function sky(): Prop[] {
    const current = season();
    map.setSeason(current);
    if (!on || (map.mode !== "political" && map.mode !== "terrain")) return [];
    const { scale, bounds } = map.camera;
    const time = still.matches ? 0 : seconds();
    // From close by one looks through the clouds and sees their shadows and the rain.
    const solid = Math.min(0.85, Math.max(0, (17 - scale) / 9));
    const props: Prop[] = [];
    for (let n = 0; n < count; n++) {
      if (scatter(n, 401) > 0.62) continue;
      const x = wrap(((n % row) + scatter(n, 402)) * (width / row) + time * (0.55 + 0.3 * scatter(n, 403)), width);
      const y = (Math.floor(n / row) + scatter(n, 404)) * SPREAD;
      if (!within(x, bounds.left - 16, bounds.right + 16, width) || y < bounds.top - 10 || y > bounds.bottom + 24) continue;
      const cell = Math.min(height - 1, Math.max(0, Math.floor(y))) * width + Math.floor(x);
      const biome = cells.biome[cell]!;
      const size = 0.8 + 0.8 * scatter(n, 405);
      // Clouds rain in turns, and never over deserts.
      const wet = biome !== 6 && (time / 50 + scatter(n, 406)) % 1 < (biome === 5 ? 0.6 : 0.36);
      const turn = scatter(n, 407) * 0.8 - 0.4;
      props.push({ model: wet ? "stormCloud" : "cloud", x, y, lift: LIFT, turn, size: size * 0.8, tall: size * 0.7, color: SKY, seed: solid });
      if (!wet || scale < 5) continue;
      const cold = seasonAt(current, 1 - (2 * y) / height, 0)[0] > 0.4 || biome === 8;
      const fall = (time * (cold ? 1.4 : 11)) % FALL;
      for (const [dx, dy] of [[-1.6, 0], [1.7, 0.8]] as const) {
        props.push({ model: cold ? "snowfall" : "rain", x: x + dx, y: y + dy, lift: 1 - fall, size, tall: 1, color: SKY, seed: scale > 24 ? 0.9 : 0.6 });
      }
    }
    return props;
  }
  // The flat picture stays behind in 3D, where the shader does the same with more detail.
  map.addProps([flat], sky);
  map.onMode(() => update());
  setInterval(() => {
    if (!document.hidden) update();
  }, 500);

  return {
    draw(view: View) {
      // Only the present has a climate to show. The past keeps the last one.
      if (view.live) climate = Math.max(-0.25, Math.min(0.25, world.store.climate.temperature * 0.06));
      update();
    },
    key(key) {
      if (key !== "w") return false;
      toggle();
      return true;
    },
  };
}

function read(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}
