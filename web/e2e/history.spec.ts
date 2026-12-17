import { expect, test, type Page } from "@playwright/test";

const FAST = { name: "25 years per second" };

async function open(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  await page.goto("/?seed=42");
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "2");
  return problems;
}

/** Moves over the map until `found` is true, then returns where that was. */
async function sweep(act: (x: number, y: number) => Promise<void>, found: () => Promise<boolean>) {
  for (let y = 150; y < 860; y += 26) {
    for (let x = 300; x < 1_800; x += 26) {
      await act(x, y);
      if (await found()) return { x, y };
    }
  }
  throw new Error("Nothing found on the map");
}

test("settlements describe themselves on hover", async ({ page }) => {
  await open(page);
  const tooltip = page.locator("#tooltip");
  await sweep((x, y) => page.mouse.move(x, y), () => tooltip.isVisible());
  await expect(tooltip).toContainText(/camp.*Wandering tribe · \d+ people · founded 3,000 BCE/s);
});

test("the log fills up, filters, searches and jumps to places", async ({ page }) => {
  const problems = await open(page);
  await expect(page.locator("#ticker-list")).toContainText("Press play");
  await page.getByRole("button", FAST).click();
  await page.waitForTimeout(8_000);
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.locator("#ticker-list li").first()).toContainText("BCE");

  await page.keyboard.press("/");
  const search = page.locator("#search");
  await expect(search).toBeFocused();
  await expect(page.locator("#ticker")).toBeHidden();
  const rows = page.locator(".log-row");
  const total = await rows.count();
  expect(total).toBeGreaterThan(10);

  const name = await rows.first().locator("strong").first().innerText();
  await search.fill(name.toUpperCase());
  await expect(rows.first()).toContainText(name);
  expect(await rows.count()).toBeLessThan(total);
  await search.fill("zzzz");
  await expect(rows).toHaveCount(0);
  await search.fill("");
  await page.getByRole("button", { name: "War", exact: true }).click();
  await expect(page.locator("#found")).toHaveText(new RegExp(`^Showing \\d+ of ${total}$`));
  await page.locator("[data-key=type-all]").click();
  await expect(rows).toHaveCount(total);
  await expect(page.locator("#type-chips .chip")).toHaveCount(13);
  await page.locator("[data-key=type-turning]").click();
  expect(await rows.count()).toBe(await page.locator(".log-row.epoch").count());
  await page.locator("[data-key=type-all]").click();
  await expect(rows).toHaveCount(total);

  const years = async () => (await page.locator(".log-row .when").allInnerTexts()).map((text) => parseInt(text.replace(",", "")));
  expect(await years()).toEqual([...(await years())].sort((a, b) => a - b));
  await page.locator("#sort").click();
  expect(await years()).toEqual([...(await years())].sort((a, b) => b - a));

  await rows.first().click();
  await expect(rows.first()).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(page.locator("#chronicle")).toBeHidden();
  await expect(page.locator("#ticker")).toBeVisible();
  await page.keyboard.press("h");
  await expect(page.locator("#chronicle")).toBeVisible();
  expect(problems).toEqual([]);
});

test("clicking a realm opens its panel, and the map does not stall at full speed", async ({ page }) => {
  test.setTimeout(150_000);
  const problems = await open(page);
  await page.getByRole("button", FAST).click();
  await expect(page.locator("#civ-count")).toHaveText(/^[3-9] civilizations$/, { timeout: 100_000 });
  const frames = await page.evaluate(
    () =>
      new Promise<number>((done) => {
        const start = performance.now();
        let count = 0;
        const next = () => (performance.now() - start < 2_000 ? (count++, requestAnimationFrame(next)) : done(count / 2));
        requestAnimationFrame(next);
      }),
  );
  test.info().annotations.push({ type: "frames per second", description: String(frames) });
  expect(frames).toBeGreaterThan(3); // No graphics card here: about 5 alone, less beside another test. With one it is 60.
  await page.getByRole("button", { name: "Pause" }).click();

  const panel = page.locator("#civ-panel");
  const rank = page.locator("#civ-rank");
  const spot = await sweep(
    async (x, y) => {
      await page.mouse.click(x, y);
      await page.waitForTimeout(15);
    },
    async () => (await panel.isVisible()) && (await rank.innerText()).toLowerCase() !== "tribe of",
  );
  const name = await page.locator("#civ-name").innerText();
  await expect(page.locator(".stats")).toContainText(/population.*capital.*founded.*settlements/is);
  await expect(page.locator(".key-event").first()).toBeVisible();
  await expect(page.locator(".facts")).toContainText("Government");
  await expect(page.locator("#civ-body")).not.toContainText("None");
  await page.screenshot({ path: "test-results/civ-panel.png" });

  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await page.mouse.click(spot.x, spot.y);
  await expect(page.locator("#civ-name")).toHaveText(name);

  await page.getByRole("button", { name: "Full history" }).click();
  await expect(page.locator("#civ-chips [aria-pressed=true]")).toHaveText(name);
  const texts = await page.locator(".log-row").allInnerTexts();
  expect(texts.length).toBeGreaterThan(0);
  expect(problems).toEqual([]);
});
