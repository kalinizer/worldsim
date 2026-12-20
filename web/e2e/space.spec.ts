import { expect, test } from "@playwright/test";

const OUT = process.env.SPACE_SHOTS ?? "test-results";

test("before anything is in space there is no sky tool and no panel", async ({ page }) => {
  await page.goto("/?seed=42&history=42");
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "2");
  await expect(page.getByRole("button", { name: "Space" })).toHaveCount(0);
  await expect(page.locator("#sky-panel")).toBeHidden();
});

for (const stage of ["early", "middle", "late"] as const) {
  test(`the ${stage} sky`, async ({ page }) => {
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(String(error)));
    await page.goto(`/?seed=42&history=42&space=${stage}`);
    await expect(page.locator("#map")).toHaveAttribute("data-zoom", "2");
    const panel = page.locator("#sky-panel");
    await expect(panel).toBeVisible();
    await expect(page.getByRole("button", { name: "Space" })).toHaveCount(1);
    await expect(panel.locator("#sky-scene")).toHaveAttribute("aria-label", /The sky above the planet/);
    const scene = await panel.locator("#sky-scene").boundingBox();
    expect(scene?.width).toBe(320);
    expect(scene?.height).toBe(200);
    await expect(panel).toHaveClass(/glow/);
    if (stage === "early") await expect(panel).not.toHaveClass(/glow/, { timeout: 9000 });
    if (stage === "late") {
      await expect(panel).toContainText("Moon base Haven");
      await expect(panel).toContainText("On the way to another sun, 43 years out");
      await expect(panel).toContainText("26 satellites");
      await page.getByRole("button", { name: "1 year per second" }).click();
      await page.waitForTimeout(2500);
    }
    await expect(panel).not.toHaveClass(/glow/, { timeout: 9000 });
    await page.screenshot({ path: `${OUT}/space-${stage}.png`, clip: { x: 1920 - 24 - 344, y: 90, width: 344, height: 520 }, scale: "css" });
    await page.screenshot({ path: `${OUT}/space-${stage}-page.png`, scale: "css" });
    // The panel hides while a panel on the right is open, and the tool and the key bring it back.
    await page.getByRole("button", { name: "Close the sky" }).click();
    await expect(panel).toBeHidden();
    await page.keyboard.press("o");
    await expect(panel).toBeVisible();
    await page.getByRole("button", { name: "Space" }).click();
    await expect(panel).toBeHidden();
    expect(problems).toEqual([]);
  });
}

test("the list opens the owner civ, and the panel gives way to a civ panel", async ({ page }) => {
  await page.goto("/?seed=42&history=42&space=middle");
  const panel = page.locator("#sky-panel");
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: /Moon base/ }).click();
  await expect(page.locator("body")).toHaveClass(/civ-open/);
  await expect(panel).toBeHidden();
});

test("in a narrow window the sky opens only on demand", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 700 });
  await page.goto("/?seed=42&history=42&space=early");
  await expect(page.getByRole("button", { name: "Space" })).toHaveCount(1);
  await expect(page.locator("#sky-panel")).toBeHidden();
  await page.getByRole("button", { name: "Space" }).click();
  await expect(page.locator("#sky-panel")).toBeVisible();
});
