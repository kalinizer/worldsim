import { expect, test } from "@playwright/test";

test("the faiths panel opens, lists a faith and shows its page", async ({ page }) => {
  test.setTimeout(150_000);
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  await page.goto("/?seed=42&history=42");
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "2");
  await page.keyboard.press("i");
  const panel = page.locator("#faith-panel");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Faiths");

  const rows = panel.locator(".faith-row");
  if ((await rows.count()) === 0) {
    // Let the world reach its first organized faiths, then pause.
    await page.getByRole("button", { name: "25 years per second", exact: true }).click();
    await expect(rows.first()).toBeVisible({ timeout: 120_000 });
    await page.getByRole("button", { name: "Pause" }).click();
  }
  await expect(rows.first()).toBeVisible();
  await rows.first().click();

  // A faith page: kind, dates, followers, branches and main realms.
  await expect(panel.locator(".faith-head h3")).toBeVisible();
  await expect(panel.locator(".facts")).toContainText("Kind");
  await expect(panel.locator(".facts")).toContainText("Founded");
  await expect(panel.locator(".facts")).toContainText("Followers");
  await expect(panel).toContainText("Branches and sects");
  await expect(panel).toContainText("Main realms");
  await expect(panel).toContainText(/Folk belief|Religion|Sect|Ideology/);

  await panel.locator(".back").click();
  await expect(panel.locator(".faith-row").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  expect(problems).toEqual([]);
});
