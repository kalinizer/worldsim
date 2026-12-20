import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

test("saves the chronicle as a text file", async ({ page }) => {
  await page.goto("/?seed=42&history=42");
  await page.getByRole("button", { name: "1 year per second" }).click();
  await page.waitForTimeout(3_000);
  await page.getByRole("button", { name: "Pause" }).click();
  await page.keyboard.press("h");
  const waiting = page.waitForEvent("download");
  await page.locator("#export-log").click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe("chronicle.txt");
  const text = readFileSync((await download.path())!, "utf8");
  expect(text.startsWith("Chronicle\n")).toBe(true);
  expect(text).toContain("BCE");
  expect(text).not.toMatch(/[<>*]/);
});
