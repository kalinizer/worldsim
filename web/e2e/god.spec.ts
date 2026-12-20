import { expect, test, type Page } from "@playwright/test";

async function open(page: Page, address = "/?seed=42&history=42"): Promise<string[]> {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  await page.goto(address);
  await expect(page.getByRole("button", { name: "1 year per second", exact: true })).toBeEnabled({ timeout: 30_000 });
  return problems;
}

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/god-${name}.png` });

test("a god acts, sleeps 200 years and reads what came of it", async ({ page }) => {
  test.setTimeout(120_000);
  const problems = await open(page);
  await expect(page.locator("#god-bar")).toBeHidden();
  await page.keyboard.press("b");
  const panel = page.locator("#god-panel");
  await expect(panel.getByRole("button", { name: "Choose a people first" })).toBeDisabled();
  await panel.locator(".god-people").nth(1).click();
  await shot(page, "begin");
  await panel.getByRole("button", { name: /^Look after/ }).click();

  const bar = page.locator("#god-bar");
  await expect(bar).toBeVisible();
  await expect(bar).toContainText("30 favor");
  await panel.getByRole("button", { name: /^Give a commandment/ }).click();
  await expect(panel.locator(".god-quote")).toContainText("% chance");
  await shot(page, "acts");
  await panel.getByRole("button", { name: "Do it" }).click();
  await expect(bar).not.toContainText("30 favor");
  await panel.getByRole("tab", { name: "Laws" }).click();
  await expect(panel.locator(".god-law")).toHaveCount(1);

  await bar.getByRole("button", { name: "Skip 200 years" }).click();
  await expect(bar).toContainText("years left");
  const sheet = page.locator("#god-sheet");
  await expect(sheet).toBeVisible({ timeout: 40_000 });
  await expect(page.locator("#year")).toHaveText("2,800");
  await expect(sheet).toContainText("People");
  await shot(page, "report");
  await sheet.getByRole("button", { name: "What if you hadn't?" }).first().click();
  await expect(sheet.locator(".god-without")).toContainText("Without it", { timeout: 20_000 });
  await sheet.getByRole("button", { name: "Act again" }).click();
  await panel.getByRole("tab", { name: "People" }).click();
  await shot(page, "people");
  await panel.getByRole("tab", { name: "Gods" }).click();
  await panel.getByRole("button", { name: "Show who believes in whom" }).click();
  await shot(page, "gods");

  // Going back loads the world again, with the moment before the skip.
  await panel.getByRole("tab", { name: "Past" }).click();
  await panel.locator(".god-people").first().click();
  await expect(page.locator("#year")).toHaveText("3,000", { timeout: 30_000 });
  await expect(bar).toBeVisible();
  await page.keyboard.press("b");
  await panel.getByRole("tab", { name: "Past" }).click();
  await shot(page, "past");
  await panel.locator("summary").click();
  await expect(panel.locator(".god-save")).toHaveCount(2);
  await panel.locator(".god-save").last().click();
  await expect(page.locator("#year")).toHaveText("2,800", { timeout: 30_000 });
  expect(problems).toEqual([]);
});

test("a god lives one mortal life, and a place can be picked on the map", async ({ page }) => {
  test.setTimeout(120_000);
  const problems = await open(page);
  await page.keyboard.press("b");
  const panel = page.locator("#god-panel");
  const bar = page.locator("#god-bar");
  await panel.getByRole("button", { name: "Let fate choose" }).click();
  await panel.getByRole("button", { name: /^Look after/ }).click();
  await expect(bar).toContainText("30 favor");

  await panel.getByRole("button", { name: /^Open a spring/ }).click();
  await panel.getByRole("button", { name: "Choose on the map" }).click();
  await expect(page.locator("#pick-hint")).toContainText("click a place on land");
  await page.mouse.click(900, 560);
  await expect(page.locator("#pick-hint")).toBeHidden();
  await expect(panel.locator(".god-quote")).toContainText("% chance");
  await expect(page.locator("#civ-panel")).toBeHidden();
  await panel.getByRole("button", { name: /^Open a spring/ }).click();

  // Favor for a life takes a while to gather.
  await bar.getByRole("button", { name: "Skip 200 years" }).click();
  const sheet = page.locator("#god-sheet");
  await expect(sheet).toBeVisible({ timeout: 40_000 });
  await sheet.getByRole("button", { name: "Act again" }).click();
  await panel.getByRole("button", { name: /^Live one life/ }).click();
  await panel.getByRole("button", { name: "Do it" }).click();
  await expect(bar).toContainText("a mortal life");
  await expect(sheet).toContainText("The life you lived", { timeout: 40_000 });
  await shot(page, "life");
  await expect(bar).toContainText("god of");
  expect(problems).toEqual([]);
});
