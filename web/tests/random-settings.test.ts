import { describe, expect, it } from "vitest";
import { LIMITS } from "../src/settings";
import { randomSettings } from "../src/ui/world-settings";
import { seedOfTheDay } from "../src/ui/seed-of-the-day";

describe("random settings (1104) and seed of the day (1108)", () => {
  it("keeps random settings inside their limits, at the ends too", () => {
    for (const r of [0, 0.37, 0.999999]) {
      const s = randomSettings(() => r);
      for (const [name, { min, max }] of Object.entries(LIMITS)) {
        const v = s[name as keyof typeof s];
        expect(v).toBeGreaterThanOrEqual(min);
        expect(v).toBeLessThanOrEqual(max);
      }
    }
    expect(randomSettings(() => 0).continents).toBe(1);
    expect(randomSettings(() => 0.999999).continents).toBe(8);
  });
  it("gives one seed per UTC day", () => {
    const a = seedOfTheDay(new Date(Date.UTC(2026, 11, 21, 1)));
    expect(seedOfTheDay(new Date(Date.UTC(2026, 11, 21, 23)))).toBe(a);
    expect(seedOfTheDay(new Date(Date.UTC(2026, 11, 22, 1)))).not.toBe(a);
    expect(Number.isInteger(a) && a >= 0 && a <= 0xffffffff).toBe(true);
  });
});

describe("named presets (1095)", () => {
  it("adds, replaces by name, caps the list and survives bad storage", async () => {
    const { addPreset, readPresets, writePresets, MOST_PRESETS } = await import("../src/ui/world-settings");
    let list = addPreset([], "Wet", { rain: 0.5 });
    list = addPreset(list, "Cold", { temperature: -0.5 });
    list = addPreset(list, "Wet", { rain: 1 });
    expect(list.map((p) => p.name)).toEqual(["Cold", "Wet"]);
    expect(list[1]!.settings.rain).toBe(1);
    for (let i = 0; i < 20; i++) list = addPreset(list, `P${i}`, {});
    expect(list.length).toBe(MOST_PRESETS);
    const box = new Map<string, string>();
    writePresets(list, { setItem: (k, v) => void box.set(k, v) });
    expect(readPresets({ getItem: (k) => box.get(k) ?? null }).length).toBe(MOST_PRESETS);
    expect(readPresets({ getItem: () => "{oops" })).toEqual([]);
    expect(readPresets({ getItem: () => JSON.stringify([{ name: 3 }, { name: "Ok", settings: { land: 9 } }]) })).toEqual([{ name: "Ok", settings: { land: 0.6 } }]);
  });
});

describe("world templates (0056)", () => {
  it("names shapes inside the setting limits", async () => {
    const { WORLD_TEMPLATES } = await import("../src/ui/world-settings");
    const { cleanSettings } = await import("../src/settings");
    expect(WORLD_TEMPLATES.map((t) => t.name)).toEqual(["Pangaea", "Continents", "Archipelago", "Inland sea", "Single island"]);
    for (const t of WORLD_TEMPLATES) expect(cleanSettings(t.settings as Record<string, number>)).toEqual(t.settings);
  });
});
