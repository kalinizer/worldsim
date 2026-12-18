import { expect, test } from "@playwright/test";

const FAST = { name: "25 years per second" };

test("events say why, link to what led to them, and a fallen realm shows its years", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  await page.goto("/?seed=42");
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "2");
  await page.getByRole("button", FAST).click();
  await page.waitForTimeout(25_000);
  await page.getByRole("button", { name: "Pause" }).click();

  await page.keyboard.press("h");
  const whys = page.locator("#chronicle-scroll .why-text");
  await expect(whys.first()).toBeVisible();
  const linked = page.locator("#chronicle-scroll .why-cause");
  await linked.first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/why-chronicle.png" });
  const earlier = (await linked.first().getAttribute("data-key"))!.replace("cause-", "");
  await linked.first().click();
  await expect(page.locator(`.log-row[data-id="${earlier}"]`)).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");

  // A tribe is soon taken in by a realm. Its panel then shows when it lived.
  const panel = page.locator("#civ-panel");
  let found = false;
  for (let y = 150; y < 860 && !found; y += 26) {
    for (let x = 300; x < 1_800 && !found; x += 26) {
      await page.mouse.click(x, y);
      await page.waitForTimeout(15);
      found = await panel.isVisible();
    }
  }
  expect(found).toBe(true);
  await page.getByRole("button", FAST).click();
  await expect(page.locator("#civ-state")).toContainText("Ended", { timeout: 40_000 });
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.locator(".stats")).toContainText(/Lived.*to.*lasted \d+ years?/is);
  await page.screenshot({ path: "test-results/why-lifespan.png" });
  expect(problems).toEqual([]);
});
