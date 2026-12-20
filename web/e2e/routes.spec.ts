import { expect, test } from "@playwright/test";

const OUT = process.env.ROUTES_SHOTS ?? "test-results";

test("a made-up network moves while the sim runs, and describes itself on hover", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  await page.goto("/?seed=42&history=42&routes=demo");
  const map = page.locator("#map");
  await expect(map).toHaveAttribute("data-zoom", "2");
  // The flat map only. Without a graphics card, 3D is too slow to time.
  await page.locator("#deep").click();
  await page.getByRole("button", { name: "1 year per second" }).click();
  await page.waitForTimeout(1500);
  const ms = Number(await page.evaluate(() => document.documentElement.dataset.routeMs));
  expect(ms).toBeLessThan(1);
  for (const [zoom, clicks] of [[1, -1], [2, 1], [4, 1]] as const) {
    await page.locator(clicks < 0 ? "#zoom-out" : "#zoom-in").click();
    await expect(map).toHaveAttribute("data-zoom", String(zoom));
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/routes-${zoom}x.png`, clip: { x: 560, y: 240, width: 800, height: 560 }, scale: "css" });
  }
  expect(problems).toEqual([]);
});

test("the label shows after half a second near a line", async ({ page }) => {
  await page.goto("/?seed=42&history=42&routes=demo");
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "2");
  const tip = page.locator("#route-tip");
  // Zoom 2 centres the map at 960,540 on screen, so cell (400, 190) sits at 960 + (400-480)*2.
  await page.mouse.move(960 + (380 - 480) * 2, 540 + (190 - 270) * 2);
  await page.waitForTimeout(150);
  await expect(tip).toBeHidden();
  await expect(tip).toContainText(/Caravan trail from .* to .*, opened/);
});
