import { expect, test } from "@playwright/test";

test("the graphs panel shows the world in numbers", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/?seed=42&history=42");
  await expect(page.locator("#year")).toHaveText("3,000");
  await page.getByRole("button", { name: "25 years per second", exact: true }).click();
  await page.waitForTimeout(45_000);
  await page.keyboard.press("g");
  const panel = page.locator("#graphs-panel");
  await expect(panel).toBeVisible();
  await expect(panel.locator("figure.gr-chart")).toHaveCount(8);
  await expect(panel.locator(".gr-fig")).toHaveCount(5);
  for (const path of await panel.locator(".gr-pop").all()) expect(await path.getAttribute("d")).toMatch(/^M/);
  // Every chart has a text alternative.
  for (const desc of await panel.locator("svg.gr-svg desc").all()) expect((await desc.textContent()) ?? "").toMatch(/First|No data/);
  // Crosshair by pointer and by keyboard.
  const svg = panel.locator("svg.gr-svg").nth(1);
  const box = (await svg.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.4, box.y + 40);
  await expect(panel.locator(".gr-cross[visibility=visible]").first()).toBeAttached();
  const hovered = await panel.locator(".gr-year").innerText();
  expect(hovered).toMatch(/BCE|CE/);
  await page.mouse.move(2, 2);
  await expect(panel.locator(".gr-year")).toContainText("Latest");
  await panel.locator("svg.gr-svg").nth(2).focus();
  await page.keyboard.press("ArrowLeft");
  expect(await panel.locator(".gr-year").innerText()).not.toContain("Latest");
  await page.screenshot({ path: "test-results/graphs-1920.png", scale: "css" });
  // Periods.
  await page.getByRole("button", { name: "Last 300 years" }).click();
  await expect(page.getByRole("button", { name: "Last 300 years" })).toHaveAttribute("aria-pressed", "true");
  // Closed means closed.
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await page.setViewportSize({ width: 700, height: 900 });
  await page.keyboard.press("g");
  await expect(panel).toBeVisible();
  await page.waitForTimeout(600);
  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.screenshot({ path: "test-results/graphs-700.png", scale: "css" });
  // A turning point can be clicked.
  const tick = panel.locator(".gr-tick-event").first();
  if (await tick.count()) {
    await tick.focus();
    await expect(panel.locator(".gr-tip")).toBeVisible();
    await page.keyboard.press("Enter");
  }
});
