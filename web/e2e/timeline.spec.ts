import { createHash } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

/** A hash of what the map canvas shows (a screenshot, since the canvas does not keep its buffer). */
async function fingerprint(page: Page): Promise<string> {
  const png = await page.locator("canvas").first().screenshot();
  return createHash("sha1").update(png).digest("hex");
}

test("drag back through history, the map changes, and Back to now returns", async ({ page }) => {
  await page.goto("/?seed=42&history=42");
  await expect(page.locator("#year")).toHaveText("3,000");
  await page.getByRole("button", { name: "25 years per second", exact: true }).click();
  await page.waitForTimeout(10_000);
  const bar = page.locator("#timeline");
  await page.keyboard.press("t");
  await expect(bar).toBeVisible();
  const slider = page.getByRole("slider", { name: "Year" });
  const max = Number(await slider.getAttribute("max"));
  const min = Number(await slider.getAttribute("min"));
  expect(max - min).toBeGreaterThanOrEqual(150);
  const before = await fingerprint(page);
  await slider.focus();
  await page.keyboard.press("Home");
  await expect(page.locator(".tl-note")).toContainText("Looking at");
  await page.waitForTimeout(300);
  expect(await page.locator("#year").innerText()).not.toBe("");
  const past = await fingerprint(page);
  expect(past, 'map changed').not.toBe(before);
  // The sim was paused by looking back; the arrows step one decade.
  await page.keyboard.press("ArrowRight");
  expect(Number(await slider.inputValue())).toBe(min + 10);
  await page.screenshot({ path: "test-results/timeline.png", scale: "css" });
  await page.getByRole("button", { name: "Back to now" }).click();
  await expect(page.locator(".tl-note")).toHaveText("Showing the present.");
  await page.waitForTimeout(300);
  expect(Number(await slider.inputValue())).toBeGreaterThanOrEqual(max);
  expect(await fingerprint(page), 'back to now').not.toBe(past);
  await page.keyboard.press("Escape");
  await expect(bar).toBeHidden();
});
