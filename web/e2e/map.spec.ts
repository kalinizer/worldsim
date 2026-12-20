import { expect, test, type Page } from "@playwright/test";
import { CIV_COLORS, COAST_FOAM, LABEL_INK, PAPER, TERRAIN, rgb } from "../src/map/palette";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const flat = [COAST_FOAM, LABEL_INK, PAPER, ...CIV_COLORS[0]].map(rgb);
const palette = new Set([...TERRAIN.flat(), ...flat].map((color) => color.join(",")));

async function open(page: Page): Promise<void> {
  await page.goto("/?seed=42&history=42");
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "2");
}

/** Reads a screenshot back as rows of "r,g,b". */
async function readPixels(page: Page, clip: { x: number; y: number; width: number; height: number }): Promise<string[][]> {
  const image = (await page.screenshot({ clip })).toString("base64");
  return page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    const { data: raw, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    return Array.from({ length: height }, (_, y) =>
      Array.from({ length: width }, (_, x) => raw.slice((y * width + x) * 4, (y * width + x) * 4 + 3).join(",")),
    );
  }, image);
}

for (const [zoom, clicks] of [[1, -1], [2, 0], [4, 1], [8, 2]] as const) {
  test(`the map is sharp and correct at ${zoom}x`, async ({ page }) => {
    await open(page);
    // This is about the flat map. The 3D view has its own tests in deep.spec.ts.
    await page.locator("#deep").click();
    for (let i = 0; i < Math.abs(clicks); i++) await page.locator(clicks < 0 ? "#zoom-out" : "#zoom-in").click();
    await expect(page.locator("#map")).toHaveAttribute("data-zoom", String(zoom));
    await expect(page).toHaveScreenshot(`seed42-${zoom}x.png`, { maxDiffPixelRatio: 0.001 });
  });
}

test("map pixels are never blended", async ({ page }) => {
  await open(page);
  await page.locator("#deep").click();
  await page.locator("#zoom-in").click();
  await page.locator("#zoom-in").click();
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "8");
  // Move some coast into view, away from names and the shadows of panels.
  await page.mouse.move(960, 600);
  await page.mouse.down();
  await page.mouse.move(1400, 400, { steps: 4 });
  await page.mouse.up();
  const rows = await readPixels(page, { x: 580, y: 200, width: 560, height: 500 });
  const colors = new Set(rows.flat());
  expect(colors.size).toBeGreaterThan(3);
  expect([...colors].filter((color) => !palette.has(color))).toEqual([]);
  // Every cell is one solid 8 x 8 block, so color changes only happen on one grid.
  const steps = new Set<number>();
  for (const row of rows) row.forEach((color, x) => x > 0 && color !== row[x - 1] && steps.add(x % 8));
  expect(steps.size).toBe(1);
});

test("dragging around the whole world ends at the same picture", async ({ page }) => {
  await open(page);
  await page.locator("#deep").click();
  const clip = { x: 520, y: 200, width: 1000, height: 640 };
  const before = await readPixels(page, clip);
  // The map is 1920 pixels wide at 2x: four pulls of 480 to the east.
  const pull = async () => {
    await page.mouse.move(700, 500);
    await page.mouse.down();
    await page.mouse.move(1180, 500, { steps: 4 });
    await page.mouse.up();
    await page.mouse.move(1700, 900);
    await page.waitForTimeout(200);
  };
  await pull();
  const apart = await readPixels(page, clip);
  expect(apart).not.toEqual(before);
  // The same land, 480 pixels further, across what used to be the edge.
  expect(apart.map((row) => row.slice(480))).toEqual(before.map((row) => row.slice(0, 520)));
  for (let i = 0; i < 3; i++) await pull();
  expect(await readPixels(page, clip)).toEqual(before);
});

test("another seed can be visited from the world badge", async ({ page }) => {
  await open(page);
  await page.locator("#world").click();
  await page.locator("#seed-input").fill("-3");
  await page.keyboard.press("Enter");
  expect(page.url()).toContain("seed=42");
  await page.locator("#seed-input").fill("9127");
  await page.keyboard.press("Enter");
  await expect(page.locator("#seed")).toHaveText("Seed 9127");
});

// Only catches big slowdowns.
// The real target, 60 fps, is checked by hand. See docs/build-plan.md.
test("panning does not stall", async ({ page }) => {
  await open(page);
  await page.mouse.move(900, 600);
  await page.mouse.down();
  const frames = page.evaluate(
    () =>
      new Promise<number>((done) => {
        const start = performance.now();
        let count = 0;
        const tick = () => (performance.now() - start < 1000 ? (count++, requestAnimationFrame(tick)) : done(count));
        requestAnimationFrame(tick);
      }),
  );
  for (let i = 0; i < 40; i++) await page.mouse.move(900 - i * 5, 600 - i * 3);
  await page.mouse.up();
  const count = await frames;
  test.info().annotations.push({ type: "frames per second", description: String(count) });
  expect(count).toBeGreaterThan(process.env.SOFT ? 5 : 30);
});
