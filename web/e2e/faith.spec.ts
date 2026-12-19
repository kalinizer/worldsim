import { expect, test } from "@playwright/test";

test("the faiths panel opens from the toolbar and lists what the world has", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  await page.goto("/?seed=42");
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "2");
  await page.keyboard.press("i");
  const panel = page.locator("#faith-panel");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Faiths");
  const rows = panel.locator(".faith-row");
  if ((await rows.count()) === 0) {
    await expect(panel).toContainText("No faith has taken hold yet.");
  } else {
    await rows.first().click();
    await expect(panel).toContainText(/Folk belief|Religion|Sect|Ideology/);
    await expect(panel.locator(".faith-back, .faith")).toBeVisible();
  }
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  expect(problems).toEqual([]);
});
