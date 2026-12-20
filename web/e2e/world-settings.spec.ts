import { expect, test, type Page } from "@playwright/test";

/** Sets a range input the way a person drags it: by value and an input event. */
async function slide(page: Page, id: string, value: number): Promise<void> {
  await page.locator(`#${id}`).evaluate((input: HTMLInputElement, next) => {
    input.value = String(next);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}

async function openSettings(page: Page): Promise<void> {
  await page.getByRole("button", { name: /World/ }).first().click();
  // The section starts open when the world was made with settings.
  if (!(await page.locator("#setting-land").isVisible())) await page.getByText("World settings").click();
  await expect(page.locator("#setting-land")).toBeVisible();
}

test("the seed form has world settings that reach the core", async ({ page }) => {
  await page.goto("/?seed=42&history=42");
  await expect(page.locator("#year")).toHaveText("3,000");
  await openSettings(page);
  await expect(page.locator(".settings-value").first()).toHaveText("Seed's own");

  await slide(page, "setting-land", 0.5);
  await slide(page, "setting-continents", 2);
  await slide(page, "setting-temperature", -0.5);
  await slide(page, "setting-rain", 0.25);
  await slide(page, "setting-age", 0.2);
  await expect(page.locator(".settings-value").first()).toHaveText("50%");
  await page.screenshot({ path: "test-results/world-settings-1920.png" });

  await page.getByRole("button", { name: "Go", exact: true }).click();
  await expect(page).toHaveURL(/seed=42&land=0\.5&continents=2&temperature=-0\.5&rain=0\.25&age=0\.2$/);
  await expect(page.locator("#year")).toHaveText("3,000");
  await openSettings(page);
  await expect(page.locator("#setting-land")).toHaveValue("0.5");
  await expect(page.locator("#setting-continents")).toHaveValue("2");
  await page.getByRole("button", { name: "Reset to defaults" }).click();
  await expect(page.locator(".settings-value").first()).toHaveText("Seed's own");
  await page.getByRole("button", { name: "Go", exact: true }).click();
  await expect(page).toHaveURL(/\?seed=42$/);
});

test("the settings fit in a window 700 pixels wide", async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 800 });
  await page.goto("/?seed=7&history=7&land=0.3&age=0.8");
  await expect(page.locator("#year")).toHaveText("3,000");
  await openSettings(page);
  await expect(page.locator("#setting-age")).toHaveValue("0.8");
  const box = await page.locator("#seed-form").boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(700);
  await page.screenshot({ path: "test-results/world-settings-700.png" });
});
