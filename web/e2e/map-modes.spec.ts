import { expect, test } from "@playwright/test";

const OUT = process.env.MODES_SHOTS ?? "test-results";

test("screenshot mode hides the interface and comes back", async ({ page }) => {
  await page.goto("/?seed=42&history=42");
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "2");
  await page.locator("#shot").click();
  await expect(page.locator("body")).toHaveClass(/shot/);
  await expect(page.locator("#ticker")).toBeHidden();
  await expect(page.locator("#modes")).toBeHidden();
  await page.keyboard.press("u");
  await expect(page.locator("body")).not.toHaveClass(/shot/);
  await expect(page.locator("#ticker")).toBeVisible();
});

test("religion shows a legend, development a scale, and the narrow window gets a More menu", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/?seed=42&history=42");
  const legend = page.locator("#mode-legend");
  await expect(legend).toBeHidden();
  await page.getByRole("button", { name: "1 year per second" }).click();
  await page.waitForTimeout(1500);
  await page.locator('#modes [data-mode="religion"]').click();
  await expect(legend).toBeVisible();
  await expect(legend).toContainText(/Religion/);
  await page.screenshot({ path: `${OUT}/modes-religion.png`, scale: "css" });
  await page.locator('#modes [data-mode="development"]').click();
  await expect(legend.locator(".mm-row")).toHaveCount(6);
  await page.locator('#modes [data-mode="political"]').click();
  await expect(legend).toBeHidden();

  await page.setViewportSize({ width: 700, height: 800 });
  await expect(page.locator('#modes [data-mode="religion"]')).toBeHidden();
  await page.getByRole("button", { name: "More" }).click();
  await page.locator('[data-extra="wealth"]').click();
  await expect(legend).toBeVisible();
  const [a, b] = await Promise.all([legend.boundingBox(), page.locator("#ticker").boundingBox()]);
  expect(a!.y + a!.height).toBeLessThanOrEqual(b!.y + 1);
  await page.screenshot({ path: `${OUT}/modes-narrow.png`, scale: "css" });
  expect(problems).toEqual([]);
});
