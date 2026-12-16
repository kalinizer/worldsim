import { expect, test, type Page } from "@playwright/test";

/** Years since the start, read from the page. The era is BCE for all of these tests. */
async function yearsPassed(page: Page): Promise<number> {
  const text = await page.locator("#year").innerText();
  return 3_000 - Number(text.replace(",", ""));
}

test.beforeEach(async ({ page }) => {
  await page.goto("/?seed=42");
  await expect(page.locator("#year")).toHaveText("3,000");
  await expect(page.getByText("Seed 42")).toBeVisible();
});

test("the year goes up at each speed", async ({ page }) => {
  for (const [name, speed] of [
    ["1 year per second", 1],
    ["5 years per second", 5],
    ["25 years per second", 25],
  ] as const) {
    await page.getByRole("button", { name, exact: true }).click();
    const before = await yearsPassed(page);
    await page.waitForTimeout(3_000);
    const passed = (await yearsPassed(page)) - before;
    expect(passed, name).toBeGreaterThanOrEqual(speed * 3 * 0.8 - 1);
    expect(passed, name).toBeLessThanOrEqual(speed * 3 * 1.2 + 1);
  }
});

test("pause stops the clock", async ({ page }) => {
  await page.getByRole("button", { name: "25 years per second" }).click();
  await expect.poll(() => yearsPassed(page)).toBeGreaterThan(5);
  await page.getByRole("button", { name: "Pause" }).click();
  await page.waitForTimeout(200);
  const before = await yearsPassed(page);
  await page.waitForTimeout(1_000);
  expect(await yearsPassed(page)).toBe(before);
});

test("Space pauses and plays, even when a speed button has focus", async ({ page }) => {
  const fast = page.getByRole("button", { name: "5 years per second", exact: true });
  const pause = page.getByRole("button", { name: "Pause" });
  await fast.click();
  await page.keyboard.press("Space");
  await expect(pause).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Space");
  await expect(fast).toHaveAttribute("aria-pressed", "true");
});

test("the same seed names the same world", async ({ page }) => {
  const name = await page.locator("#world-name").innerText();
  await page.reload();
  await expect(page.locator("#world-name")).toHaveText(name);
});
