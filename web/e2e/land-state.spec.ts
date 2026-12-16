import { expect, test } from "@playwright/test";
import { LAND } from "../src/contract";
import { LandPaint } from "../src/features/land-state-paint";
import { TERRAIN } from "../src/map/palette";

const BITS = [LAND.drought, LAND.frozen, LAND.flooded, LAND.ash, LAND.fallout, LAND.plague, LAND.revolt, LAND.smog];
const BIOMES = [6, 2, 3, 4, 2, 5, 8, 9];

test("contact sheet of the eight land states on different biomes", async ({ page }) => {
  const [pw, ph, cols] = [100, 80, 4];
  const W = pw * cols;
  const H = ph * 2;
  const biome = new Uint8Array(W * H);
  const cellRegion = new Uint16Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const r = Math.floor(y / ph) * cols + Math.floor(x / pw);
      cellRegion[y * W + x] = r;
      biome[y * W + x] = BIOMES[r]!;
    }
  const paint = new LandPaint(W, H, biome, cellRegion, 8);
  paint.sync(new Uint8Array(BITS));
  const out = new Uint8ClampedArray(W * H * 4);
  const smog = paint.smog![3]!;
  for (let i = 0; i < W * H; i++) {
    const base = TERRAIN[biome[i]!]![1];
    let c = [...base];
    for (const buf of [paint.ground, paint.fireA, smog]) {
      const a = buf[i * 4 + 3]! / 255;
      c = c.map((v, k) => buf[i * 4 + k]! + v * (1 - a));
    }
    out.set([c[0]!, c[1]!, c[2]!, 255], i * 4);
  }
  await page.goto("about:blank");
  await page.setContent(`<body style="margin:0"><canvas id="c" width="${W}" height="${H}" style="width:${W * 2}px;height:${H * 2}px;image-rendering:pixelated"></canvas></body>`);
  await page.evaluate(([pixels, w, h]) => {
    const context = (document.getElementById("c") as HTMLCanvasElement).getContext("2d")!;
    context.putImageData(new ImageData(new Uint8ClampedArray(pixels as number[]), w as number, h as number), 0, 0);
  }, [[...out], W, H]);
  await page.locator("#c").screenshot({ path: "test-results/land-sheet.png" });
  expect(out.length).toBe(W * H * 4);
});
