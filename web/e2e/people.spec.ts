import { expect, test } from "@playwright/test";
import { renderFace, SIZE } from "../src/sprites/face";
import { CIV_COLORS } from "../src/map/palette";

test("contact sheet of 60 portraits", async ({ page }) => {
  const faces = Array.from({ length: 60 }, (_, i) => ({
    pixels: [...renderFace({ id: i * 7 + 3, parent: i % 3 ? 0 : i * 7 - 40, kind: i % 8, age: [8, 25, 40, 70][(i + Math.floor(i / 8)) % 4]!, civAge: Math.floor(i / 8), folk: i % 5, color: CIV_COLORS[1 + (i % 12)]! })],
  }));
  await page.goto("about:blank");
  await page.setContent('<body style="margin:0;background:#1B1A17"><canvas id="c" width="780" height="320" style="image-rendering:pixelated"></canvas></body>');
  await page.evaluate(({ faces, size }) => {
    const context = (document.getElementById("c") as HTMLCanvasElement).getContext("2d")!;
    context.imageSmoothingEnabled = false;
    faces.forEach((face, i) => {
      const small = document.createElement("canvas");
      small.width = small.height = size;
      small.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(face.pixels), size, size), 0, 0);
      context.drawImage(small, (i % 10) * 78 + 4, Math.floor(i / 10) * 52 + 2, 48, 48);
    });
  }, { faces, size: SIZE });
  await page.locator("#c").screenshot({ path: "test-results/people-sheet.png" });
});

test("the people panel opens, lists rulers and shows one person", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/?seed=42&history=42");
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "2");
  await page.mouse.click(1756, 49);
  await page.waitForTimeout(60_000);
  await page.keyboard.press("Space");
  await page.keyboard.press("p");
  const panel = page.locator("#people-panel");
  await expect(panel).toBeVisible();
  await expect(panel.locator(".person-row").first()).toBeVisible();
  await panel.locator(".person-row").first().click();
  await expect(panel.locator(".person-top canvas")).toBeVisible();
  await page.screenshot({ path: "test-results/people-person.png" });
  await panel.getByRole("button", { name: /Family tree of House/ }).click();
  await expect(panel.locator(".tree .node").first()).toBeVisible();
  await page.screenshot({ path: "test-results/people-tree.png" });
});
