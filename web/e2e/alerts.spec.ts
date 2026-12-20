import { expect, test } from "@playwright/test";

test("a big moment pauses the sim, Continue goes on, and following a realm shows a chip", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/?seed=42&history=42");
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "2");

  await page.locator('button[data-speed="25"]').click();
  const banner = page.locator(".alert-banner");
  await expect(banner).toBeVisible({ timeout: 90_000 });
  await expect(page.locator("#rate")).toHaveText("Paused");
  await expect(banner.getByRole("button", { name: "Show on the map" })).toBeVisible();
  await page.screenshot({ path: "test-results/alerts-banner.png", scale: "css" });
  await banner.getByRole("button", { name: "Continue" }).click();
  await expect(page.locator("#rate")).toContainText("25 years");

  // Open a realm by clicking the land, then follow it from the button in its panel.
  await page.keyboard.press("Space");
  const panel = page.locator("#civ-panel");
  for (let x = 500; x < 1500 && (await panel.isHidden()); x += 90) {
    for (let y = 300; y < 800 && (await panel.isHidden()); y += 90) await page.mouse.click(x, y);
  }
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Follow" }).click();
  const chip = page.locator(".follow-chip");
  await expect(chip).toBeVisible();
  await expect(chip).toContainText("Following");
  const dragFrom = { x: 900, y: 600 };
  await page.mouse.move(dragFrom.x, dragFrom.y);
  await page.mouse.down();
  await page.mouse.move(dragFrom.x + 120, dragFrom.y + 60, { steps: 6 });
  await page.mouse.up();
  await expect(chip.getByRole("button", { name: "Back to it" })).toBeVisible();
  await page.screenshot({ path: "test-results/alerts-chip.png", scale: "css" });
  await chip.getByRole("button", { name: "Stop following" }).click();
  await expect(chip).toBeHidden();
});
