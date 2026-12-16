import { Sprite } from "pixi.js";
import { LAND } from "../contract";
import type { Feature, View, World } from "../feature";
import { pixelTexture } from "../map/view";
import { make } from "../ui/dom";
import { describe, LandPaint, SMOG_FRAMES } from "./land-state-paint";
import "./land-state.css";

const STEP_MS = 200;

/** Drought, frost, floods, smog, ash, fallout, plague and revolts on the map. */
export function setUp(world: World): Feature {
  const { map, cells, info } = world;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const paint = new LandPaint(info.width, info.height, cells.biome, cells.cellRegion, info.regionCount);
  const { width, height } = info;
  const groundTexture = pixelTexture(paint.ground, width, height, true);
  const fireA = new Sprite(pixelTexture(paint.fireA, width, height, true));
  const fireB = new Sprite(pixelTexture(paint.fireB, width, height, true));
  fireB.visible = false;
  const smogBuffer = new Uint8Array(width * height * 4);
  const smogTexture = pixelTexture(smogBuffer, width, height, true);
  map.layer("land").addChild(new Sprite(groundTexture), fireA, fireB);
  map.layer("air").addChild(new Sprite(smogTexture));

  let state: Uint8Array = new Uint8Array(0);
  let smogRegions = 0;
  let fireRegions = 0;
  let running = false;
  let lastStep = -1;
  let frame = 0;
  let moved = false;

  const showFrame = (f: number): void => {
    if (paint.smog && smogRegions) smogBuffer.set(paint.smog[f]!);
    else smogBuffer.fill(0);
    smogTexture.source.update();
  };

  const moving = (): boolean =>
    (smogRegions > 0 || fireRegions > 0) && (map.mode === "political" || map.mode === "terrain") && !still.matches;

  function step(now: number): boolean {
    if (!moving()) {
      running = false;
      return false;
    }
    const tick = Math.floor(now / STEP_MS);
    if (tick === lastStep) return true;
    lastStep = tick;
    if (fireRegions) {
      fireA.visible = tick % 2 === 0;
      fireB.visible = !fireA.visible;
    }
    if (smogRegions && tick % 2 === 0) {
      const n = tick / 2;
      // Back and forth, so the clumps wander slowly and never jump.
      const cycle = n % (2 * SMOG_FRAMES - 2);
      frame = cycle < SMOG_FRAMES ? cycle : 2 * SMOG_FRAMES - 2 - cycle;
      showFrame(frame);
    }
    return true;
  }

  function begin(): void {
    if (running || !moving()) return;
    running = true;
    moved = true;
    map.animate(step);
  }

  function quiet(): void {
    if (!moved) return;
    moved = false;
    fireA.visible = true;
    fireB.visible = false;
    frame = 0;
    showFrame(0);
  }

  map.onMode(() => {
    if (moving()) begin();
    else quiet();
  });
  still.addEventListener("change", () => (moving() ? begin() : quiet()));

  // ---- Small explanations ----
  const tip = make("div", { id: "land-tip", class: "panel", role: "status", hidden: true });
  document.body.append(tip);
  let timer = 0;
  const hideTip = (): void => {
    clearTimeout(timer);
    tip.hidden = true;
  };
  const canvas = document.getElementById("map");
  canvas?.addEventListener("pointermove", (event: PointerEvent) => {
    hideTip();
    if (event.buttons) return;
    timer = window.setTimeout(() => {
      const settlement = document.getElementById("tooltip");
      if (settlement && !settlement.hidden) return;
      const scale = map.scale;
      const { x, y } = map.camera.toMap({ x: event.clientX * scale, y: event.clientY * scale });
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const region = cells.cellRegion[Math.floor(y) * width + Math.floor(x)]!;
      const bits = state[region] ?? 0;
      if (!bits) return;
      tip.textContent = describe(bits);
      tip.style.transform = `translate(${event.clientX + 14}px, ${event.clientY + 16}px)`;
      tip.hidden = false;
    }, 500);
  });
  canvas?.addEventListener("pointerleave", hideTip);
  canvas?.addEventListener("pointerdown", hideTip);
  canvas?.addEventListener("wheel", hideTip, { passive: true });

  return {
    draw(view: View): void {
      const next = view.lands?.state;
      if (!next) return;
      state = next;
      if (paint.sync(next).length) {
        groundTexture.source.update();
        fireA.texture.source.update();
        fireB.texture.source.update();
        smogRegions = 0;
        fireRegions = 0;
        for (let r = 0; r < next.length; r++) {
          if (next[r]! & LAND.smog) smogRegions++;
          if (next[r]! & LAND.revolt) fireRegions++;
        }
        showFrame(frame);
      }
      if (moving()) begin();
      else quiet();
    },
  };
}
