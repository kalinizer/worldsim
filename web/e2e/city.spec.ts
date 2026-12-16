import { test } from "@playwright/test";
import { paintTown } from "../src/features/city-paint";
import type { PlanInput } from "../src/features/city-plan";
import { CIV_COLORS } from "../src/map/palette";

const COLS = 6;

test("contact sheet of towns over sizes, ages and biomes", async ({ page }) => {
  const picks: { input: PlanInput; ruined: boolean; color: number }[] = [];
  for (let size = 0; size <= 7; size++) {
    const age = [0, 0, 1, 2, 2, 4, 5, 6][size]!;
    for (const variant of [0, 1, 2]) {
      picks.push({
        input: { id: size * 13 + variant * 5 + 3, size, age: Math.min(7, age + (variant === 2 ? 1 : 0)), river: variant === 1, coast: variant === 2 || size === 5, biome: [4, 2, 3, 6, 8, 5, 9, 4][(size + variant * 3) % 8]! },
        ruined: size === 3 && variant === 2,
        color: 1 + ((size * 3 + variant) % 12),
      });
    }
  }
  const sheets = picks.map(({ input, ruined, color }) => {
    const [civ, dark] = CIV_COLORS[color]!;
    const picture = paintTown(input, { civ, civDark: dark, faith: CIV_COLORS[(color + 4) % 12 + 1]![0], faithDark: CIV_COLORS[(color + 4) % 12 + 1]![1] }, { frame: 3, ruined, owners: size2(input), population: 100 * 2 ** input.size });
    return [...picture.pixels];
  });
  function size2(input: PlanInput): number { return input.id % 3; }
  await page.goto("about:blank");
  const width = COLS * 200;
  const height = Math.ceil(picks.length / COLS) * 124;
  await page.setContent(`<body style="margin:0;background:#11100E"><canvas id="c" width="${width}" height="${height}"></canvas></body>`);
  await page.evaluate(({ items, cols }) => {
    const context = (document.getElementById("c") as HTMLCanvasElement).getContext("2d")!;
    items.forEach((pixels, i) => {
      context.putImageData(new ImageData(new Uint8ClampedArray(pixels), 196, 120), (i % cols) * 200 + 2, Math.floor(i / cols) * 124 + 2);
    });
  }, { items: sheets, cols: COLS });
  await page.locator("#c").screenshot({ path: "test-results/city-sheet.png" });
});
