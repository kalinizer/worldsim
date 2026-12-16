import { expect, test } from "@playwright/test";
import { LightPaint, NIGHT_ALPHA, bandPattern, regionStep, type RegionLook } from "../src/features/night-lights-logic";
import { TERRAIN } from "../src/map/palette";

const W = 960;
const H = 540;
const NIGHT = [0x0e, 0x16, 0x26];

/** A made-up modern world: blobs of land cut into a grid of regions, with a few bright centers. */
function fake() {
  const biome = new Uint8Array(W * H);
  const cellRegion = new Uint16Array(W * H);
  const cols = 12;
  const rows = 7;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const v = Math.sin(x / 83) + Math.cos(y / 61) + Math.sin((x + y) / 140);
      biome[y * W + x] = v > -0.4 ? (v > 1.6 ? 9 : v > 1.1 ? 4 : v > 0.2 ? 2 : 3) : 0;
      cellRegion[y * W + x] = Math.floor(y / (H / rows)) * cols + Math.floor(x / (W / cols));
    }
  const centers = Array.from({ length: cols * rows }, (_, r) => ({
    x: Math.floor(((r % cols) + 0.5) * (W / cols)),
    y: Math.floor((Math.floor(r / cols) + 0.5) * (H / rows)),
  }));
  const looks: RegionLook[] = centers.map((c, r) => {
    const dev = Math.max(0, 255 - Math.hypot(c.x - 300, c.y - 250) * 0.6 - ((r * 37) % 50));
    return { step: regionStep(dev, 5, r === 40), linked: r % 5 !== 0, ember: -1 };
  });
  const land = Uint8Array.from(biome, (b) => (b >= 2 ? 1 : 0));
  const paint = new LightPaint(W, H, cellRegion, land, centers);
  paint.sync(looks);
  return { biome, paint };
}

/** One frame: land colors, the night at a given strength, and lights where the night is deep. */
function compose(world: ReturnType<typeof fake>, strength: number): string {
  const pattern = bandPattern(W);
  const out = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const step = strength < 0 ? pattern[(i % W + 480) % W]! : 4;
    const alpha = strength < 0 ? (step / 4) * NIGHT_ALPHA : strength * NIGHT_ALPHA;
    let c = [...TERRAIN[world.biome[i]!]![1]].map((v, k) => v * (1 - alpha) + NIGHT[k]! * alpha);
    const dark = strength < 0 ? step >= 2 : strength >= 0.5;
    if (dark && world.paint.pixels[i * 4 + 3]) c = [0xff, 0xd9, 0x8a];
    out.set([c[0]!, c[1]!, c[2]!, 255], i * 4);
  }
  return Buffer.from(out.buffer).toString("base64");
}

test("a modern world by day, at dusk and at night", async ({ page }) => {
  const world = fake();
  expect(world.paint.count()).toBeGreaterThan(500);
  const frames = [compose(world, 0), compose(world, -1), compose(world, 1)];
  await page.goto("about:blank");
  await page.setContent(`<body style="margin:0;background:#000">${["day", "dusk", "night"].map((n, i) => `<canvas id="c${i}" width="${W}" height="${H}" style="width:960px;height:540px;image-rendering:pixelated"></canvas>`).join("")}</body>`);
  await page.setViewportSize({ width: 2880, height: 540 });
  await page.evaluate(([list, w, h]) => {
    (list as string[]).forEach((text, i) => {
      const pixels = Uint8ClampedArray.from(atob(text), (c) => c.charCodeAt(0));
      const context = (document.getElementById(`c${i}`) as HTMLCanvasElement).getContext("2d")!;
      context.putImageData(new ImageData(pixels, w as number, h as number), 0, 0);
    });
  }, [frames, W, H]);
  await page.screenshot({ path: "test-results/night-sheet.png" });
});
