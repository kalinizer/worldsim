import { expect, test, type Page } from "@playwright/test";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const dataOf = (page: Page, name: string) => page.locator("#map").getAttribute(`data-${name}`);

test("zooming out leads to the globe, dragging spins it, and zooming in lands on the map", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  await page.goto("/?seed=42&history=42");
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "2");
  const button = page.getByRole("button", { name: "Globe" });
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await page.locator("#zoom-out").click();
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "1");
  await page.locator("#zoom-out").click();
  await expect(page.locator("#map")).toHaveAttribute("data-view", "globe");
  await expect(button).toHaveAttribute("aria-pressed", "true");

  const look = () => page.screenshot({ clip: { x: 760, y: 340, width: 400, height: 300 } });
  const before = await look();
  await page.mouse.move(960, 500);
  await page.mouse.down();
  await page.mouse.move(700, 540, { steps: 5 });
  await page.mouse.up();
  await page.mouse.move(960, 5);
  await page.waitForTimeout(300);
  expect((await look()).equals(before)).toBe(false);

  // Map modes work on it too.
  await page.locator('#modes [data-mode="plates"]').click();
  await expect(page.locator("#mode-legend")).toContainText("Push together");
  await page.locator('#modes [data-mode="political"]').click();

  await page.mouse.move(960, 500);
  await page.mouse.wheel(0, -120);
  await expect(page.locator("#map")).toHaveAttribute("data-view", "flat");
  expect(await dataOf(page, "zoom")).toBe("2");
  await page.keyboard.press("e");
  await expect(page.locator("#map")).toHaveAttribute("data-view", "globe");
  await page.locator("#recenter").click();
  await expect(page.locator("#map")).toHaveAttribute("data-view", "flat");
  expect(problems).toEqual([]);
});
