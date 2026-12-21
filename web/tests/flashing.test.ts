import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** 1262: nothing on the page may flash more than three times a second (WCAG 2.3.1). */
const LIMIT_MS = 1000 / 3;

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? cssFiles(path) : path.endsWith(".css") ? [path] : [];
  });
}

describe("flashing stays below seizure thresholds (1262)", () => {
  it("no repeating CSS animation cycles faster than three times a second", () => {
    for (const file of cssFiles(join(__dirname, "../src"))) {
      const css = readFileSync(file, "utf8");
      for (const [, rule] of css.matchAll(/animation:\s*([^;]+);/g)) {
        const repeats = /\binfinite\b|\b([2-9]|\d{2,})\b(?!\s*m?s)/.test(rule!);
        if (!repeats) continue;
        const time = /(\d*\.?\d+)(ms|s)\b/.exec(rule!);
        const ms = time ? Number(time[1]) * (time[2] === "s" ? 1000 : 1) : 0;
        expect(ms, `${file}: ${rule}`).toBeGreaterThanOrEqual(LIMIT_MS);
      }
    }
  });

  it("the map's own blinking parts stay slow", async () => {
    const { GLINT_GAP, GLINT_SPEED } = await import("../src/features/river-flow-logic");
    // A glint passes one river cell every GLINT_GAP / GLINT_SPEED seconds.
    expect((GLINT_GAP / GLINT_SPEED) * 1000).toBeGreaterThanOrEqual(LIMIT_MS);
  });
});
