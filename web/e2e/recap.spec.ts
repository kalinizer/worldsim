import { expect, test } from "@playwright/test";

test("the recap, the story panel, bookmarks and photo mode", async ({ page }) => {
  test.setTimeout(240_000);
  // A big moment would stop the world and wait for a click.
  await page.addInitScript(() => localStorage.setItem("alerts-settings", JSON.stringify({ pause: false })));
  await page.goto("/?seed=42&history=42");
  await expect(page.locator("#year")).toHaveText("3,000");

  // Before anything has happened the recap says so and invents nothing.
  await page.keyboard.press("r");
  const recap = page.locator("#recap-panel");
  await expect(recap).toBeVisible();
  await expect(recap).toContainText("No realm has risen yet");
  await page.keyboard.press("Escape");
  await expect(recap).toBeHidden();

  await page.getByRole("button", { name: "25 years per second", exact: true }).click();
  // A card announces the next age.
  await expect(page.locator(".story-card")).toBeVisible({ timeout: 90_000 });
  await expect(page.locator(".story-title")).toContainText("Age");
  await page.screenshot({ path: "test-results/story-card.png", scale: "css" });
  await page.waitForTimeout(40_000);
  await page.getByRole("button", { name: "Pause", exact: true }).click();

  // The recap opens from its button and from the key.
  await page.getByRole("button", { name: "Recap", exact: true }).click();
  await expect(recap).toBeVisible();
  await expect(recap.locator(".rc-card").first()).toBeVisible();
  await expect(recap.getByRole("heading", { name: "Awards" })).toBeVisible();
  await expect(recap.getByRole("heading", { name: "Who was on top" })).toBeVisible();
  await expect(recap.locator(".rc-run").first()).toBeAttached();
  expect(await recap.locator(".rc-card-detail").first().innerText()).not.toContain("*");
  await page.screenshot({ path: "test-results/recap-1920.png", scale: "css" });

  // An award opens the thing it is about.
  const open = recap.locator("button.rc-card").first();
  await open.click();
  await expect(page.locator("#civ-panel, .side-panel:not(#recap-panel)").locator("visible=true").first()).toBeVisible();
  await page.keyboard.press("Escape");

  // Narrow window.
  await page.setViewportSize({ width: 700, height: 900 });
  await page.keyboard.press("r");
  await expect(recap).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "test-results/recap-700.png", scale: "css" });
  await page.setViewportSize({ width: 1920, height: 1080 });

  // The story panel: a bookmark, and a way back.
  await page.keyboard.press("y");
  const story = page.locator("#story-panel");
  await expect(story).toBeVisible();
  await expect(recap).toBeHidden();
  await story.getByRole("button", { name: "Bookmark this view" }).click();
  await expect(story.locator(".story-marks li")).toHaveCount(1);
  await expect(story.getByRole("checkbox", { name: /Fly to big moments/ })).not.toBeChecked();
  await expect(story.locator(".story-chapters li").first()).toBeVisible();
  await page.screenshot({ path: "test-results/story-panel.png", scale: "css" });
  await story.getByRole("button", { name: "Remove bookmark" }).first().click();
  await expect(story.locator(".story-marks li")).toHaveCount(0);

  // Photo mode hides every panel, and Escape brings them back.
  await page.keyboard.press("f");
  await expect(page.locator("body")).toHaveClass(/photo/);
  await expect(page.locator(".story-caption")).toContainText("CE");
  await expect(page.locator("#tools")).toBeHidden();
  await expect(page.locator("#story-panel")).toBeHidden();
  await page.screenshot({ path: "test-results/photo-mode.png", scale: "css" });
  await page.keyboard.press("Escape");
  await expect(page.locator("body")).not.toHaveClass(/photo/);
  await expect(page.locator("#tools")).toBeVisible();

  // The screensaver keeps the world running and any key ends it.
  await page.getByRole("button", { name: "Story and places" }).click();
  await page.getByRole("button", { name: "Screensaver" }).click();
  await expect(page.locator("body")).toHaveClass(/saver/);
  await expect(page.locator("#rate")).not.toHaveText("Paused");
  await page.keyboard.press("x");
  await expect(page.locator("body")).not.toHaveClass(/saver/);
});
