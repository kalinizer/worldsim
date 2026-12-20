import { expect, test, type Page } from "@playwright/test";

// With less motion the waves stand still and the view jumps instead of gliding, so pictures can be compared.
test.use({ contextOptions: { reducedMotion: "reduce" } });

async function open(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  await page.goto("/?seed=42&history=42");
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "2");
  return problems;
}

async function zoomTo(page: Page, zoom: number): Promise<void> {
  const map = page.locator("#map");
  await page.mouse.move(1136, 490);
  while (Number(await map.getAttribute("data-zoom")) < zoom) {
    const before = await map.getAttribute("data-zoom");
    await page.mouse.wheel(0, -100);
    await expect(map).not.toHaveAttribute("data-zoom", before!);
  }
}

test("zooming in tips the map into 3D, and zooming out makes it flat again", async ({ page }) => {
  const problems = await open(page);
  const map = page.locator("#map");
  await expect(map).toHaveAttribute("data-view", "flat");
  await zoomTo(page, 8);
  await expect(map).toHaveAttribute("data-view", "deep");
  await page.mouse.move(5, 5);
  await expect(page).toHaveScreenshot("seed42-deep-8x.png", { maxDiffPixelRatio: 0.02 });
  await zoomTo(page, 64);
  await expect(map).toHaveAttribute("data-view", "deep");
  for (let i = 0; i < 5; i++) await page.locator("#zoom-out").click();
  await expect(map).toHaveAttribute("data-zoom", "2");
  await expect(map).toHaveAttribute("data-view", "flat");
  expect(problems).toEqual([]);
});

test("the 3D switch is remembered", async ({ page }) => {
  await open(page);
  await page.locator("#deep").click();
  await expect(page.locator("#deep")).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await expect(page.locator("#deep")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "2");
  await page.locator("#zoom-in").click();
  await expect(page.locator("#map")).toHaveAttribute("data-view", "flat");
  await page.locator("#deep").click();
  await expect(page.locator("#map")).toHaveAttribute("data-view", "deep");
});

test("a settlement can be found and clicked in 3D", async ({ page }) => {
  await open(page);
  await zoomTo(page, 16);
  // Walk over the view until the pointer rests on a camp.
  let found = false;
  for (let y = 200; y < 900 && !found; y += 45) {
    for (let x = 560; x < 1560 && !found; x += 45) {
      await page.mouse.move(x, y);
      found = await page.locator("#tooltip").isVisible();
      if (found) await page.mouse.click(x, y);
    }
  }
  expect(found).toBe(true);
  await expect(page.locator(".side-panel:visible, #civ-panel:visible").first()).toBeVisible();
});

test("land with roads keeps its colors in 3D", async ({ page }) => {
  await page.goto("/?seed=42&history=42&routes=demo");
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "2");
  await page.waitForTimeout(500);
  await zoomTo(page, 8);
  await expect(page.locator("#map")).toHaveAttribute("data-view", "deep");
  const image = (await page.screenshot({ clip: { x: 1000, y: 300, width: 400, height: 400 } })).toString("base64");
  const green = await page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    const raw = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
    let land = 0;
    for (let i = 0; i < raw.length; i += 4) if (raw[i + 1]! > raw[i + 2]! + 20) land++;
    return land / (raw.length / 4);
  }, image);
  expect(green).toBeGreaterThan(0.4);
});
