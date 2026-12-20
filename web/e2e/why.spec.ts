import { expect, test } from "@playwright/test";

const FAST = { name: "25 years per second" };

test("events say why, link to what led to them, and a fallen realm shows its years", async ({ page }) => {
  test.setTimeout(300_000);
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  await page.goto("/?seed=42&history=42");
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

  // Tribes are soon taken in by realms. A fallen one's panel shows when it lived.
  const panel = page.locator("#civ-panel");
  const state = page.locator("#civ-state");
  let ended = false;
  let waits = 0;
  for (let y = 150; y < 860 && !ended && waits < 3; y += 26) {
    for (let x = 300; x < 1_800 && !ended && waits < 3; x += 26) {
      await page.mouse.click(x, y);
      await page.waitForTimeout(15);
      if (!(await panel.isVisible()) || !(await state.textContent())?.includes("Tribal")) continue;
      // Follow this tribe for up to 1,500 years.
      waits += 1;
      await page.getByRole("button", FAST).click();
      ended = await expect(state).toContainText("Ended", { timeout: 60_000 }).then(() => true, () => false);
      await page.getByRole("button", { name: "Pause" }).click();
      if (!ended) await page.keyboard.press("Escape");
    }
  }
  expect(ended).toBe(true);
  await expect(page.locator(".stats")).toContainText(/Lived.*to.*lasted \d+ years?/is);
  await page.screenshot({ path: "test-results/why-lifespan.png" });
  expect(problems).toEqual([]);
});
