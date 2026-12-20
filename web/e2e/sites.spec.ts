import { expect, test } from "@playwright/test";
import { LOOKS, VOLCANO_FRAMES } from "../src/features/sites-art";
import { CIV_COLORS } from "../src/map/palette";
import { paintSprite } from "../src/sprites/paint";

test("contact sheet of every site look", async ({ page }) => {
  const names = [...Object.keys(LOOKS), "smoke0", "smoke2"];
  const sheets = names.map((name) => {
    const grid = name.startsWith("smoke") ? VOLCANO_FRAMES[Number(name.slice(5))]! : LOOKS[name]!;
    return { name, pixels: [...paintSprite(grid, CIV_COLORS[1][0], CIV_COLORS[1][1])], w: grid[0]!.length, h: grid.length };
  });
  await page.goto("about:blank");
  await page.setContent('<body style="margin:0;background:#AEB57D"><canvas id="c" width="680" height="300" style="image-rendering:pixelated"></canvas></body>');
  await page.evaluate((items) => {
    const context = (document.getElementById("c") as HTMLCanvasElement).getContext("2d")!;
    items.forEach((item, i) => {
      const small = document.createElement("canvas");
      small.width = item.w;
      small.height = item.h;
      small.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(item.pixels), item.w, item.h), 0, 0);
      context.imageSmoothingEnabled = false;
      context.drawImage(small, (i % 9) * 74 + 4, Math.floor(i / 9) * 74 + 4, item.w * 4, item.h * 4);
    });
  }, sheets);
  await page.locator("#c").screenshot({ path: "test-results/sites-sheet.png" });
});

test("the list of wonders and ruins opens, jumps, and the map shows them", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/?seed=42&history=42");
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "2");
  await page.mouse.click(1756, 49);
  await page.waitForTimeout(70_000);
  await page.keyboard.press("Space");
  await page.keyboard.press("d");
  const panel = page.locator("#sites-panel");
  await expect(panel).toBeVisible();
  await expect(panel.locator("h3").first()).toContainText("Wonders");
  const first = panel.locator("button").first();
  if (await first.count()) await first.click();
  await page.locator("#zoom-in").click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "test-results/sites-map.png" });
});
