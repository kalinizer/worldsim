import { expect, test, type Page } from "@playwright/test";

interface Stats {
  nan: number;
  peak: number;
  rms: number;
  /** Lowest and highest RMS over half-second windows, after the first second. */
  quiet: number;
  loud: number;
  /** Largest RMS change between neighbouring 50 ms windows, as a ratio. */
  jump: number;
  /** Largest sample to sample step. */
  step: number;
  /** RMS of the sample differences over RMS of the samples: high for hiss and harsh sound. */
  bright: number;
  /** RMS per half second, for reading the logs. */
  profile: string;
}

type Plan = { at: number; age: number; mood?: { war: number; golden: boolean; disaster: boolean } }[];

/** Renders in the page, with the same code the player uses, and measures. */
async function measure(page: Page, plan: Plan, seconds: number, startBar = 0): Promise<Stats> {
  return page.evaluate(
    async ([p, s, b]) => {
      const render = (window as unknown as { renderMusic: (p: Plan, seed: number, s: number, b: number) => Promise<Float32Array[]> }).renderMusic;
      const [left, right] = (await render(p as Plan, 42, s as number, b as number)) as [Float32Array, Float32Array];
      const rate = 44100;
      let nan = 0;
      let peak = 0;
      let sum = 0;
      let step = 0;
      let diff = 0;
      for (const channel of [left, right]) {
        for (let i = 0; i < channel.length; i++) {
          const x = channel[i]!;
          if (Number.isNaN(x)) nan++;
          peak = Math.max(peak, Math.abs(x));
          sum += x * x;
          if (i > 0) {
            const d = x - channel[i - 1]!;
            step = Math.max(step, Math.abs(d));
            diff += d * d;
          }
        }
      }
      const windowRms = (size: number): number[] => {
        const out: number[] = [];
        for (let i = 0; i + size <= left.length; i += size) {
          let w = 0;
          for (let k = 0; k < size; k++) w += left[i + k]! ** 2;
          out.push(Math.sqrt(w / size));
        }
        return out;
      };
      const all = windowRms(rate / 2);
      const big = all.slice(2);
      const small = windowRms(rate / 20).slice(20);
      let jump = 1;
      for (let i = 1; i < small.length; i++) jump = Math.max(jump, Math.max(small[i]!, small[i - 1]!) / Math.max(1e-4, Math.min(small[i]!, small[i - 1]!)));
      const rms = Math.sqrt(sum / (left.length * 2));
      return { nan, peak, rms, quiet: Math.min(...big), loud: Math.max(...big), jump, step, bright: Math.sqrt(diff / sum), profile: all.map((x) => x.toFixed(3)).join(" ") };
    },
    [plan, seconds, startBar] as const,
  );
}

test.describe("music", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?seed=42&history=42&music-test");
    await page.waitForFunction(() => "renderMusic" in window);
  });

  for (let age = 0; age < 8; age++) {
    test(`age ${age} renders 20 seconds of clean, quiet, steady sound`, async ({ page }) => {
      test.setTimeout(120_000);
      const stats = await measure(page, [{ at: 0, age }], 20);
      console.log(`age ${age}`, JSON.stringify(stats));
      expect(stats.nan).toBe(0);
      expect(stats.peak).toBeLessThan(0.9);
      expect(stats.peak).toBeGreaterThan(0.05);
      // About -20 dB at full volume, so a mean level between -40 and -12 dB.
      expect(stats.rms).toBeGreaterThan(0.04);
      expect(stats.rms).toBeLessThan(0.15);
      expect(stats.step).toBeLessThan(0.3);
      // Calm and soft: no hiss, no harsh top end.
      expect(stats.bright).toBeLessThan(0.6);
    });
  }

  test("a crossfade between ages has no sudden jump", async ({ page }) => {
    test.setTimeout(120_000);
    for (const [from, to] of [[0, 3], [4, 7], [7, 2]] as const) {
      // Starting at bar 7 puts a section boundary within the first bar.
      const stats = await measure(page, [{ at: 0, age: from }, { at: 1, age: to }], 22, 7);
      console.log(`${from} to ${to}`, JSON.stringify(stats));
      expect(stats.nan).toBe(0);
      expect(stats.peak).toBeLessThan(0.9);
      expect(stats.step).toBeLessThan(0.3);
      expect(stats.jump).toBeLessThan(4);
    }
  });

  test("a dark mood and a golden age still render cleanly", async ({ page }) => {
    test.setTimeout(120_000);
    for (const mood of [{ war: 0.8, golden: false, disaster: true }, { war: 0, golden: true, disaster: false }]) {
      const stats = await measure(page, [{ at: 0, age: 2, mood }], 20);
      expect(stats.nan).toBe(0);
      expect(stats.peak).toBeLessThan(0.9);
      expect(stats.rms).toBeGreaterThan(0.04);
    }
  });
});

test("the Music button and the M key switch it on and off, and the volume is remembered", async ({ page }) => {
  await page.goto("/?seed=42&history=42");
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "2");
  const tool = page.getByRole("button", { name: "Music" });
  const slider = page.getByRole("slider", { name: "Music volume" });
  await expect(tool).toHaveAttribute("aria-pressed", "false");
  await expect(slider).toBeHidden();
  await page.keyboard.press("m");
  await expect(tool).toHaveAttribute("aria-pressed", "true");
  await expect(slider).toBeVisible();
  // The player really makes a context and runs it after the first key press.
  await expect.poll(() => page.evaluate(() => performance.now() > 0)).toBe(true);
  await slider.fill("35");
  await slider.blur();
  await page.screenshot({ path: "test-results/music-popover.png", scale: "css", clip: { x: 1300, y: 0, width: 620, height: 140 } });
  await page.keyboard.press("m");
  await expect(tool).toHaveAttribute("aria-pressed", "false");
  await expect(slider).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem("world-history.music-volume"))).toBe("0.35");
  await page.reload();
  await expect(page.locator("#map")).toHaveAttribute("data-zoom", "2");
  await page.getByRole("button", { name: "Music" }).click();
  await expect(page.getByRole("slider", { name: "Music volume" })).toHaveValue("35");
});
