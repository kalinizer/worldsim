import { Rectangle, Sprite, Texture } from "pixi.js";
import { AGE, LAND } from "../contract";
import type { Feature, View, World } from "../feature";
import { FIRST_LAND_BIOME } from "../map/palette";
import { pixelTexture } from "../map/view";
import {
  LightPaint, LIT_AGE, LINE_AGE, NIGHT_ALPHA, NIGHT_STEPS, SETTING_LABEL, bandPattern, bandShift, lightRuns, nextSetting,
  readSetting, regionStep, saveSetting, type RegionLook, type Setting,
} from "./night-lights-logic";
import "./night-lights.css";

const MOON = "M14.5 11.2A6 6 0 0 1 6.8 3.5a6 6 0 1 0 7.7 7.7z";
/** Palette: Night. */
const NIGHT = [0x0e, 0x16, 0x26] as const;
/** A settlement of this size or more keeps one ember in dark lands. */
const EMBER_SIZE = 3;

type Show = "none" | "band" | "full";

/** Night over the map, and the lights of the modern world. */
export function setUp(world: World): Feature {
  const { map, info, cells } = world;
  const { width, height } = info;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let setting: Setting = readSetting();
  let show: Show = "none";
  let running = false;
  let clock = 0;
  let last = -1;
  let shift = -1;
  let possible = false;
  let view: View | null = null;

  // Night: a 2 x width strip of the band, cropped to the window that shows now. Whole cells only.
  const pattern = bandPattern(width);
  const strip = new Uint8Array(width * 2 * 4);
  for (let i = 0; i < width * 2; i++) {
    const a = Math.round((pattern[i % width]! / NIGHT_STEPS) * NIGHT_ALPHA * 255);
    strip.set([...NIGHT.map((v) => Math.round((v * a) / 255)), a], i * 4);
  }
  const stripSource = pixelTexture(strip, width * 2, 1, true).source;
  const band = new Sprite(Texture.EMPTY);
  const full = new Sprite(pixelTexture(new Uint8Array([...NIGHT.map((v) => Math.round(v * NIGHT_ALPHA)), Math.round(NIGHT_ALPHA * 255)]), 1, 1, true));
  full.width = width;
  full.height = height;
  full.visible = band.visible = false;

  // Lights: one texture, shown through up to two windows of the night.
  const land = Uint8Array.from(cells.biome, (b) => (b >= FIRST_LAND_BIOME ? 1 : 0));
  const paint = new LightPaint(width, height, cells.cellRegion, land, info.regions);
  const lightsTexture = pixelTexture(paint.pixels, width, height, true);
  const windows = [new Sprite(Texture.EMPTY), new Sprite(Texture.EMPTY)];
  for (const w of windows) w.visible = false;
  map.layer("sky").addChild(band, full, ...windows);

  const button = world.addTool("Night", "n", MOON, () => cycle());

  function cycle(): void {
    setting = nextSetting(setting);
    saveSetting(setting);
    update();
  }

  function labelButton(): void {
    button.setAttribute("aria-pressed", String(setting !== "off"));
    button.setAttribute("aria-label", `Night: ${SETTING_LABEL[setting]}`);
    button.title = `Night: ${SETTING_LABEL[setting]} (n)`;
    button.dataset.night = setting;
  }

  const shows = (): Show => {
    if (setting === "off" || (map.mode !== "political" && map.mode !== "terrain")) return "none";
    if (setting === "always") return "full";
    return possible && !still.matches ? "band" : "none";
  };

  function windowsAt(): void {
    const runs = show === "full" ? [[0, width] as [number, number]] : show === "band" ? lightRuns(clock, width) : [];
    windows.forEach((sprite, i) => {
      const run = runs[i];
      sprite.visible = !!run;
      if (!run) return;
      const old = sprite.texture;
      sprite.texture = new Texture({ source: lightsTexture.source, frame: new Rectangle(run[0], 0, run[1] - run[0], height) });
      if (old !== Texture.EMPTY) old.destroy(false);
      sprite.x = run[0];
    });
  }

  function place(): void {
    if (show !== "band") return;
    const now = bandShift(clock, width);
    if (now === shift) return;
    shift = now;
    const old = band.texture;
    band.texture = new Texture({ source: stripSource, frame: new Rectangle(now, 0, width, 1) });
    band.width = width;
    band.height = height;
    if (old !== Texture.EMPTY) old.destroy(false);
    windowsAt();
  }

  /** Moves the clock only while the sim runs. */
  function step(now: number): boolean {
    if (show !== "band" || world.speed() === 0) {
      running = false;
      last = -1;
      return false;
    }
    if (last >= 0) clock += Math.min(now - last, 100);
    last = now;
    place();
    return true;
  }

  function begin(): void {
    if (running || show !== "band" || world.speed() === 0) return;
    running = true;
    map.animate(step);
  }

  function update(): void {
    labelButton();
    show = shows();
    band.visible = show === "band";
    full.visible = show === "full";
    shift = -1;
    if (show === "none") {
      for (const w of windows) w.visible = false;
      return;
    }
    place();
    windowsAt();
    if (view) lights(view);
    begin();
  }

  /** Looks of every region at this moment. Nothing else needs the world data. */
  function lights(now: View): void {
    const { owner, development, state } = now.lands;
    const largest = new Map<number, number>();
    for (const s of now.moment.standing.values()) {
      if (s.size < EMBER_SIZE) continue;
      const have = largest.get(s.region);
      if (have === undefined || s.size > now.moment.standing.get(have)!.size) largest.set(s.region, s.id);
    }
    const looks: RegionLook[] = [];
    for (let r = 0; r < info.regionCount; r++) {
      const age = now.moment.civs.get(owner[r]!)?.age ?? 0;
      const fallout = (state[r]! & LAND.fallout) !== 0;
      const step = owner[r] ? regionStep(development[r]!, age, fallout) : -1;
      const big = largest.get(r);
      const s = big === undefined ? null : now.moment.standing.get(big)!;
      const ember = step < 0 && !fallout && owner[r] && s ? Math.min(height - 1, Math.max(0, s.y)) * width + Math.min(width - 1, Math.max(0, s.x)) : -1;
      looks.push({ step, linked: age >= LINE_AGE, ember });
    }
    if (paint.sync(looks) > 0) lightsTexture.source.update();
  }

  map.onMode(() => update());
  still.addEventListener("change", () => update());

  return {
    frame() {
      begin();
    },
    draw(now) {
      view = now;
      if (setting === "off") return;
      // Auto: night comes with the first industrial civ at this moment.
      possible = false;
      for (const civ of now.moment.civs.values()) if (civ.age >= Math.max(LIT_AGE, AGE.industrial)) possible = true;
      const before = show;
      if (shows() !== before) update();
      if (show !== "none") {
        lights(now);
        begin();
      }
    },
    key(key) {
      if (key !== "n") return false;
      cycle();
      return true;
    },
  };
}
