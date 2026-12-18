import { expect, test } from "@playwright/test";

/** Needs the dev server (`npx playwright test -c playwright.dev.config.ts e2e/city-life.spec.ts`), which shows `store` on window. */
for (const [label, viewport] of [["1920", { width: 1920, height: 1080 }], ["700", { width: 700, height: 900 }]] as const) {
  test(`open a town and meet a person at ${label} px`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize(viewport);
    await page.goto("/?seed=42");
    await expect(page.locator('button[data-speed="25"]')).toBeEnabled();
    await page.locator('button[data-speed="25"]').click();
    await page.waitForTimeout(70_000);
    await page.keyboard.press("Space");
    const spot = await page.evaluate(() => {
      type Town = { id: number; x: number; y: number; population: number; endedYear: number | null; foundedYear: number };
      const w = window as unknown as { store: { settlements: Map<number, Town>; year: number }; map: { centerOn(x: number, y: number): void; toPage(x: number, y: number): { x: number; y: number } } };
      const towns = [...w.store.settlements.values()].filter((s) => s.endedYear === null && w.store.year - s.foundedYear > 150);
      towns.sort((a, b) => b.population - a.population || a.id - b.id);
      const town = towns[0];
      if (!town) return null;
      w.map.centerOn(town.x, town.y);
      return { x: town.x, y: town.y };
    });
    test.skip(spot === null, "no old town yet");
    await page.waitForTimeout(500);
    const at = await page.evaluate((s) => (window as unknown as { map: { toPage(x: number, y: number): { x: number; y: number } } }).map.toPage(s!.x + 0.5, s!.y + 0.5), spot);
    await page.mouse.click(at.x, at.y);
    const panel = page.locator("#city-panel");
    await expect(panel.locator(".life-person canvas")).toBeVisible();
    const first = await panel.locator(".life-story").first().textContent();
    expect(first).toBeTruthy();
    await panel.getByRole("button", { name: "Meet someone else" }).click();
    await expect(panel.locator(".life-story").first()).not.toHaveText(first!);
    await panel.locator("summary", { hasText: "A day in the life" }).click();
    await panel.locator("summary", { hasText: "Holidays from real events" }).click();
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
