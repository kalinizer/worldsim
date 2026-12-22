import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ACCESSIBILITY_CHOICES,
  ACCESSIBILITY_CHOICE_LABEL,
  ACCESSIBILITY_SHORTCUT,
  applyAccessibilitySettings,
  changeAccessibilitySettings,
  choiceAriaLabel,
  choiceLabel,
  DEFAULT_SETTINGS,
  DYSLEXIA_FONT_STACK,
  HIGH_CONTRAST_TOKENS,
  isAccessibilityShortcut,
  loadAccessibilitySettings,
  REDUCED_MOTION_ATTRIBUTE,
  rootAttributes,
  saveAccessibilitySettings,
  STORAGE_KEY,
  systemPrefersReducedMotion,
  TEXT_SIZE_SCALE,
  type AccessibilitySettings,
  type SettingsRoot,
} from "../src/features/accessibility-settings";
import { ACCESSIBILITY_CSS } from "../src/ui/world-settings";

interface FakeRoot extends SettingsRoot {
  attributes: Map<string, string>;
  properties: Map<string, string>;
}

/** A page root that records what was written, standing in for the document element. */
function fakeRoot(): FakeRoot {
  const attributes = new Map<string, string>();
  const properties = new Map<string, string>();
  return {
    attributes,
    properties,
    setAttribute: (name, value) => void attributes.set(name, value),
    style: {
      setProperty: (name, value) => void properties.set(name, value),
      removeProperty: (name) => void properties.delete(name),
    },
  };
}

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

/** Makes the page believe the system asks for less motion, or stops asking. */
function systemReducedMotion(reduced: boolean): void {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduced && query.includes("prefers-reduced-motion"), media: query }));
}

afterEach(() => vi.unstubAllGlobals());

describe("accessibility settings wired into the page", () => {
  it("writes the chosen settings to the page root and clears what is switched off", () => {
    const root = fakeRoot();
    const all: AccessibilitySettings = { textSize: "largest", highContrast: true, motion: "reduce", dyslexiaFont: true };
    applyAccessibilitySettings(root, all);
    expect(Object.fromEntries(root.attributes)).toEqual({ ...rootAttributes(all), [REDUCED_MOTION_ATTRIBUTE]: "true" });
    expect(root.properties.get("--ui-text-scale")).toBe(String(TEXT_SIZE_SCALE.largest));
    expect(root.properties.get("--chronicle-font")).toBe(DYSLEXIA_FONT_STACK);
    for (const [name, value] of Object.entries(HIGH_CONTRAST_TOKENS)) expect(root.properties.get(name)).toBe(value);

    applyAccessibilitySettings(root, DEFAULT_SETTINGS);
    expect(root.properties.get("--chronicle-font")).toBeUndefined();
    for (const name of Object.keys(HIGH_CONTRAST_TOKENS)) expect(root.properties.has(name)).toBe(false);
    expect(root.properties.get("--ui-text-scale")).toBe("1");
    expect(root.attributes.get(REDUCED_MOTION_ATTRIBUTE)).toBe("false");
  });

  it("follows the system's reduced motion wish until the watcher chooses otherwise", () => {
    systemReducedMotion(true);
    expect(systemPrefersReducedMotion()).toBe(true);
    const root = fakeRoot();
    const effective = () => root.attributes.get(REDUCED_MOTION_ATTRIBUTE);

    applyAccessibilitySettings(root, { ...DEFAULT_SETTINGS, motion: "auto" });
    expect(effective()).toBe("true");
    applyAccessibilitySettings(root, { ...DEFAULT_SETTINGS, motion: "off" });
    expect(effective()).toBe("false");
    applyAccessibilitySettings(root, { ...DEFAULT_SETTINGS, motion: "reduce" });
    expect(effective()).toBe("true");

    vi.unstubAllGlobals();
    expect(systemPrefersReducedMotion()).toBe(false);
    applyAccessibilitySettings(root, { ...DEFAULT_SETTINGS, motion: "auto" });
    expect(effective()).toBe("false");
  });

  it("steps text size and motion through their choices and flips the switches", () => {
    let settings: AccessibilitySettings = { ...DEFAULT_SETTINGS };
    const textSizes: string[] = [];
    for (let step = 0; step < 3; step++) {
      textSizes.push(settings.textSize);
      settings = changeAccessibilitySettings(settings, "textSize");
    }
    expect(textSizes).toEqual(["normal", "large", "largest"]);
    expect(settings.textSize).toBe("normal");

    const motions: string[] = [];
    for (let step = 0; step < 3; step++) {
      motions.push(settings.motion);
      settings = changeAccessibilitySettings(settings, "motion");
    }
    expect(motions).toEqual(["auto", "reduce", "off"]);
    expect(settings.motion).toBe("auto");

    expect(changeAccessibilitySettings(settings, "highContrast").highContrast).toBe(true);
    const flipped = changeAccessibilitySettings(settings, "dyslexiaFont");
    expect(flipped.dyslexiaFont).toBe(true);
    expect(changeAccessibilitySettings(flipped, "dyslexiaFont").dyslexiaFont).toBe(false);
    expect(settings).toEqual(DEFAULT_SETTINGS);
  });

  it("names every control and reads out its current choice", () => {
    expect(ACCESSIBILITY_CHOICES).toEqual(["textSize", "highContrast", "motion", "dyslexiaFont"]);
    for (const name of ACCESSIBILITY_CHOICES) {
      expect(ACCESSIBILITY_CHOICE_LABEL[name].length).toBeGreaterThan(0);
      expect(choiceAriaLabel(DEFAULT_SETTINGS, name)).toContain(ACCESSIBILITY_CHOICE_LABEL[name]);
      expect(choiceAriaLabel(DEFAULT_SETTINGS, name)).toContain(choiceLabel(DEFAULT_SETTINGS, name));
    }
    expect(choiceLabel(DEFAULT_SETTINGS, "textSize")).toBe("Normal");
    expect(choiceLabel({ ...DEFAULT_SETTINGS, highContrast: true }, "highContrast")).toBe("On");
    expect(choiceAriaLabel({ ...DEFAULT_SETTINGS, motion: "reduce" }, "motion")).toContain("Change");
    expect(choiceAriaLabel(DEFAULT_SETTINGS, "highContrast")).toContain("Switch");
  });

  it("keeps the choice between visits and applies what was saved", () => {
    const storage = memoryStorage();
    const chosen = { textSize: "large", highContrast: true, motion: "reduce", dyslexiaFont: false } as const;
    saveAccessibilitySettings(chosen, storage);
    expect(JSON.parse(storage.items.get(STORAGE_KEY)!)).toEqual(chosen);

    const root = fakeRoot();
    applyAccessibilitySettings(root, loadAccessibilitySettings(storage));
    expect(root.attributes.get("data-text-size")).toBe("large");
    expect(root.attributes.get("data-high-contrast")).toBe("true");
    expect(root.attributes.get(REDUCED_MOTION_ATTRIBUTE)).toBe("true");
    expect(root.properties.get("--surface")).toBe(HIGH_CONTRAST_TOKENS["--surface"]);
    expect(root.properties.get("--chronicle-font")).toBeUndefined();

    storage.items.set(STORAGE_KEY, "{broken");
    expect(loadAccessibilitySettings(storage)).toEqual(DEFAULT_SETTINGS);
  });

  it("opens on Alt+A only, never with the browser's own modifiers", () => {
    const press = (key: string, more: { altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; code?: string } = {}) =>
      isAccessibilityShortcut({ key, code: more.code ?? "", altKey: more.altKey ?? false, ctrlKey: more.ctrlKey ?? false, metaKey: more.metaKey ?? false });
    expect(press("a", { altKey: true })).toBe(true);
    expect(press("A", { altKey: true })).toBe(true);
    // Option+A gives a different letter on a Mac, but the physical key is still the same.
    expect(press("å", { altKey: true, code: "KeyA" })).toBe(true);
    expect(press("a")).toBe(false);
    expect(press("a", { altKey: true, ctrlKey: true })).toBe(false);
    expect(press("a", { altKey: true, metaKey: true })).toBe(false);
    expect(press("b", { altKey: true })).toBe(false);
    expect(ACCESSIBILITY_SHORTCUT).toBe("Alt+A");
  });

  it("styles every switch the adapter writes, including the combined motion answer", () => {
    for (const name of ["data-text-size", "data-high-contrast", "data-dyslexia-font"]) {
      expect(ACCESSIBILITY_CSS).toContain(`[${name}`);
    }
    expect(ACCESSIBILITY_CSS).toContain(`[${REDUCED_MOTION_ATTRIBUTE}="true"]`);
    expect(ACCESSIBILITY_CSS).toContain("var(--ui-text-scale");
    expect(ACCESSIBILITY_CSS).toContain("var(--chronicle-font)");
    expect(ACCESSIBILITY_CSS).toContain("var(--surface)");
    expect(ACCESSIBILITY_CSS).toContain("var(--border)");
  });
});
