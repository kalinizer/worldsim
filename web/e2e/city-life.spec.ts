import { expect, test } from "@playwright/test";

const FAST = { name: "25 years per second" };

/** Moves over the map until a settlement tooltip shows, and returns the spot. */
async function findTown(page: import("@playwright/test").Page, width: number, height: number): Promise<{ x: number; y: number }> {
  const tooltip = page.locator("#tooltip");
  // At zoom 1 on a narrow screen a settlement is only about 18 px across, so the sweep is fine.
  for (let y = 150; y < height - 60; y += 18) {
    for (let x = 20; x < width - 20; x += 18) {
      await page.mouse.move(x, y);
      if (await tooltip.isVisible()) return { x, y };
    }
  }
  throw new Error("No town under the pointer");
}

for (const [label, viewport] of [["1920", { width: 1920, height: 1080 }], ["700", { width: 700, height: 900 }]] as const) {
  test(`open a town and meet a person at ${label} px`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize(viewport);
    await page.goto("/?seed=42&history=42");
    await page.getByRole("button", FAST).click();
    await page.waitForTimeout(40_000);
    await page.getByRole("button", { name: "Pause" }).click();
    const spot = await findTown(page, viewport.width, viewport.height);
    await page.mouse.click(spot.x, spot.y);
    const panel = page.locator("#city-panel");
    await expect(panel.locator(".life-person canvas")).toBeVisible();
    const first = await panel.locator(".life-story").first().textContent();
    expect(first).toBeTruthy();
    await panel.getByRole("button", { name: "Meet someone else" }).click();
    await expect(panel.locator(".life-story").first()).not.toHaveText(first!);
    // The core's own numbers arrive a moment later.
    await expect(panel.locator("summary", { hasText: "How long people live" })).toBeVisible({ timeout: 10_000 });
    await panel.locator("summary", { hasText: "A day in the life" }).click();
    await panel.locator("summary", { hasText: "How long people live" }).click();
    const years = panel.locator('details[data-key="s-years"]');
    await expect(years).toHaveJSProperty("open", true);
    await expect(years.locator(".life-spark, .life-text").first()).toBeVisible();
    await panel.locator(".life").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/city-life-${label}.png` });
    const select = panel.locator(".life-select");
    if ((await select.locator("option").count()) > 1) {
      await select.selectOption({ index: 1 });
      await expect(panel.locator(".life-job")).toContainText("years old");
      await page.screenshot({ path: `test-results/city-life-past-${label}.png` });
    }
  });
}
