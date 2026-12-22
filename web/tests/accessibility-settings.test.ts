import { describe, expect, it } from "vitest";
import {
  cleanAccessibilitySettings,
  cssVariables,
  DEFAULT_SETTINGS,
  DYSLEXIA_FONT_STACK,
  HIGH_CONTRAST_TOKENS,
  loadAccessibilitySettings,
  MOTION_LABEL,
  MOTION_SETTINGS,
  nextMotion,
  nextTextSize,
  reducesMotion,
  rootAttributes,
  saveAccessibilitySettings,
  STORAGE_KEY,
  TEXT_SIZE_LABEL,
  TEXT_SIZE_SCALE,
  TEXT_SIZES,
} from "../src/features/accessibility-settings";

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const value = hex.replace("#", "");
  return (
    0.2126 * channel(parseInt(value.slice(0, 2), 16)) +
    0.7152 * channel(parseInt(value.slice(2, 4), 16)) +
    0.0722 * channel(parseInt(value.slice(4, 6), 16))
  );
}

function contrast(a: string, b: string): number {
  const [bright, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (bright! + 0.05) / (dark! + 0.05);
}

describe("accessibility settings", () => {
  it("starts with normal text, the regular theme, system motion and the serif chronicle", () => {
    expect(DEFAULT_SETTINGS).toEqual({
      textSize: "normal",
      highContrast: false,
      motion: "auto",
      dyslexiaFont: false,
      panels: "normal",
      bigCursor: false,
      pauseOnBlur: false,
      autoSpeed: false,
    });
    expect(Object.isFrozen(DEFAULT_SETTINGS)).toBe(true);
  });

  it("cleans missing, wrong and unknown fields without touching the input", () => {
    expect(cleanAccessibilitySettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(cleanAccessibilitySettings("large")).toEqual(DEFAULT_SETTINGS);
    expect(cleanAccessibilitySettings([])).toEqual(DEFAULT_SETTINGS);
    expect(
      cleanAccessibilitySettings({
        textSize: "huge",
        highContrast: "yes",
        motion: "fast",
        dyslexiaFont: 1,
        invented: true,
      }),
    ).toEqual(DEFAULT_SETTINGS);

    const input = { textSize: "largest", highContrast: true, motion: "reduce", dyslexiaFont: true, panels: "solid", extra: 3 };
    const clean = cleanAccessibilitySettings(input);
    expect(clean).toEqual({ textSize: "largest", highContrast: true, motion: "reduce", dyslexiaFont: true, panels: "solid", bigCursor: false, pauseOnBlur: false, autoSpeed: false });
    expect(clean).not.toBe(input);
    expect(Object.keys(clean).sort()).toEqual(["autoSpeed", "bigCursor", "dyslexiaFont", "highContrast", "motion", "panels", "pauseOnBlur", "textSize"]);

    for (const textSize of TEXT_SIZES) {
      expect(cleanAccessibilitySettings({ textSize }).textSize).toBe(textSize);
    }
    for (const motion of MOTION_SETTINGS) {
      expect(cleanAccessibilitySettings({ motion }).motion).toBe(motion);
    }
  });

  it("saves and reloads the preferences, and falls back on bad or blocked storage", () => {
    const store = memoryStorage();
    expect(loadAccessibilitySettings(store)).toEqual(DEFAULT_SETTINGS);

    const chosen = { textSize: "large", highContrast: true, motion: "reduce", dyslexiaFont: true, panels: "clear", bigCursor: true, pauseOnBlur: true, autoSpeed: true } as const;
    saveAccessibilitySettings(chosen, store);
    expect(loadAccessibilitySettings(store)).toEqual(chosen);
    expect(JSON.parse(store.items.get(STORAGE_KEY)!)).toEqual(chosen);

    store.items.set(STORAGE_KEY, "not json");
    expect(loadAccessibilitySettings(store)).toEqual(DEFAULT_SETTINGS);
    store.items.set(STORAGE_KEY, "null");
    expect(loadAccessibilitySettings(store)).toEqual(DEFAULT_SETTINGS);
    store.items.set(
      STORAGE_KEY,
      JSON.stringify({ textSize: "big", highContrast: "on", motion: 3, dyslexiaFont: null, extra: 1 }),
    );
    expect(loadAccessibilitySettings(store)).toEqual(DEFAULT_SETTINGS);

    const blocked = {
      getItem: (): string => {
        throw new Error("blocked");
      },
      setItem: (): void => {
        throw new Error("blocked");
      },
    };
    expect(loadAccessibilitySettings(blocked)).toEqual(DEFAULT_SETTINGS);
    expect(() => saveAccessibilitySettings(chosen, blocked)).not.toThrow();
    expect(loadAccessibilitySettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(() => saveAccessibilitySettings(chosen, null)).not.toThrow();
  });

  it("cycles text size and motion, with a label for every option", () => {
    expect(TEXT_SIZES).toEqual(["normal", "large", "largest"]);
    expect(nextTextSize("normal")).toBe("large");
    expect(nextTextSize("large")).toBe("largest");
    expect(nextTextSize("largest")).toBe("normal");
    for (const size of TEXT_SIZES) expect(TEXT_SIZE_LABEL[size].length).toBeGreaterThan(0);

    expect(MOTION_SETTINGS).toEqual(["auto", "reduce", "off"]);
    expect(nextMotion("auto")).toBe("reduce");
    expect(nextMotion("reduce")).toBe("off");
    expect(nextMotion("off")).toBe("auto");
    for (const motion of MOTION_SETTINGS) expect(MOTION_LABEL[motion].length).toBeGreaterThan(0);

    expect(TEXT_SIZE_SCALE.normal).toBe(1);
    expect(TEXT_SIZE_SCALE.large).toBeGreaterThan(TEXT_SIZE_SCALE.normal);
    expect(TEXT_SIZE_SCALE.largest).toBeGreaterThan(TEXT_SIZE_SCALE.large);
    expect(TEXT_SIZE_SCALE.largest).toBeLessThanOrEqual(1.5);
  });

  it("combines the motion setting with the system preference", () => {
    expect(reducesMotion({ motion: "auto" }, false)).toBe(false);
    expect(reducesMotion({ motion: "auto" }, true)).toBe(true);
    expect(reducesMotion({ motion: "reduce" }, false)).toBe(true);
    expect(reducesMotion({ motion: "reduce" }, true)).toBe(true);
    expect(reducesMotion({ motion: "off" }, false)).toBe(false);
    expect(reducesMotion({ motion: "off" }, true)).toBe(false);
  });

  it("describes the active settings as root attributes and CSS variables", () => {
    expect(rootAttributes(DEFAULT_SETTINGS)).toEqual({
      "data-text-size": "normal",
      "data-high-contrast": "false",
      "data-reduced-motion": "auto",
      "data-dyslexia-font": "false",
      "data-big-cursor": "false",
    });
    expect(cssVariables(DEFAULT_SETTINGS)).toEqual({ "--ui-text-scale": "1", "--panel-opacity": "88%" });

    const all = { textSize: "largest", highContrast: true, motion: "reduce", dyslexiaFont: true, panels: "solid", bigCursor: true, pauseOnBlur: false, autoSpeed: false } as const;
    expect(rootAttributes(all)).toEqual({
      "data-text-size": "largest",
      "data-high-contrast": "true",
      "data-reduced-motion": "reduce",
      "data-dyslexia-font": "true",
      "data-big-cursor": "true",
    });
    const vars = cssVariables(all);
    expect(vars["--ui-text-scale"]).toBe(String(TEXT_SIZE_SCALE.largest));
    expect(vars["--chronicle-font"]).toBe(DYSLEXIA_FONT_STACK);
    for (const [name, value] of Object.entries(HIGH_CONTRAST_TOKENS)) expect(vars[name]).toBe(value);

    const onlyFont = cssVariables({ ...DEFAULT_SETTINGS, dyslexiaFont: true });
    expect(onlyFont["--chronicle-font"]).toBe(DYSLEXIA_FONT_STACK);
    expect(onlyFont["--surface"]).toBeUndefined();
    const onlyContrast = cssVariables({ ...DEFAULT_SETTINGS, highContrast: true });
    expect(onlyContrast["--surface"]).toBe(HIGH_CONTRAST_TOKENS["--surface"]);
    expect(onlyContrast["--chronicle-font"]).toBeUndefined();
  });

  it("high contrast uses existing palette colors and reaches readable contrast", () => {
    const palette = new Set(["#11100e", "#1b1a17", "#26241f", "#3a3730", "#f3eee4", "#b3ac9f", "#7d776c", "#d4a85a"]);
    for (const color of Object.values(HIGH_CONTRAST_TOKENS)) expect(palette.has(color)).toBe(true);

    const surface = HIGH_CONTRAST_TOKENS["--surface"]!;
    expect(contrast(HIGH_CONTRAST_TOKENS["--text-primary"]!, surface)).toBeGreaterThanOrEqual(7);
    expect(contrast(HIGH_CONTRAST_TOKENS["--text-secondary"]!, surface)).toBeGreaterThanOrEqual(7);
    expect(contrast(HIGH_CONTRAST_TOKENS["--text-muted"]!, surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(HIGH_CONTRAST_TOKENS["--brass"]!, surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(HIGH_CONTRAST_TOKENS["--border"]!, surface)).toBeGreaterThanOrEqual(4.5);
    // Muted text and borders are stronger than the default theme.
    expect(contrast(HIGH_CONTRAST_TOKENS["--text-muted"]!, surface)).toBeGreaterThan(contrast("#7d776c", "#1b1a17"));
    expect(contrast(HIGH_CONTRAST_TOKENS["--border"]!, surface)).toBeGreaterThan(contrast("#3a3730", "#1b1a17"));
  });

  it("offers a local dyslexia-friendly chronicle font stack with fallbacks", () => {
    expect(DYSLEXIA_FONT_STACK).toContain("OpenDyslexic");
    expect(DYSLEXIA_FONT_STACK).toContain("Atkinson Hyperlegible");
    expect(DYSLEXIA_FONT_STACK.endsWith("sans-serif")).toBe(true);
    expect(DYSLEXIA_FONT_STACK).not.toContain("url(");
  });
});

describe("pause in the background (1261)", () => {
  it("stops the clock on blur and brings back the same speed on focus, only when asked", async () => {
    const { blurSpeed } = await import("../src/features/accessibility-settings");
    const on = { pauseOnBlur: true };
    expect(blurSpeed({ pauseOnBlur: false }, false, 5, null)).toEqual({ speed: null, held: null });
    const away = blurSpeed(on, false, 5, null);
    expect(away).toEqual({ speed: 0, held: 5 });
    expect(blurSpeed(on, true, 0, away.held)).toEqual({ speed: 5, held: null });
    // Already paused: nothing to bring back.
    expect(blurSpeed(on, false, 0, null)).toEqual({ speed: null, held: null });
    // The watcher changed the speed meanwhile: leave it.
    expect(blurSpeed(on, true, 25, 5)).toEqual({ speed: null, held: null });
  });
});
