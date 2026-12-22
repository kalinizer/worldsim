// Accessibility preferences: text size, high contrast, reduced motion and the chronicle font.
// Plain data and storage only; the page feature wires these values into the DOM and CSS.

export type TextSize = "normal" | "large" | "largest";
export type MotionSetting = "auto" | "reduce" | "off";
/** 0972: how much of the map shows through the panels. */
export type PanelOpacity = "clear" | "normal" | "solid";

export interface AccessibilitySettings {
  readonly textSize: TextSize;
  readonly highContrast: boolean;
  /** `auto` follows the system's prefers-reduced-motion setting. */
  readonly motion: MotionSetting;
  /** A wider, heavier, locally installed font for chronicle entries. */
  readonly dyslexiaFont: boolean;
  readonly panels: PanelOpacity;
  /** 1268: a cursor about twice the usual size. */
  readonly bigCursor: boolean;
  /** 1261: the clock stops while the window is in the background, and runs again on return. */
  readonly pauseOnBlur: boolean;
  /** 0009: the clock follows the age until the watcher picks a speed. */
  readonly autoSpeed: boolean;
}

export const PANEL_OPACITIES: readonly PanelOpacity[] = ["clear", "normal", "solid"];
export const PANEL_OPACITY_LABEL: Readonly<Record<PanelOpacity, string>> = { clear: "See-through", normal: "Normal", solid: "Solid" };
/** How much of the panel color covers the map, in percent. */
export const PANEL_OPACITY_PERCENT: Readonly<Record<PanelOpacity, number>> = { clear: 70, normal: 88, solid: 100 };

export const TEXT_SIZES: readonly TextSize[] = ["normal", "large", "largest"];
export const TEXT_SIZE_LABEL: Readonly<Record<TextSize, string>> = {
  normal: "Normal",
  large: "Large",
  largest: "Largest",
};
/** How much UI text grows at each step. */
export const TEXT_SIZE_SCALE: Readonly<Record<TextSize, number>> = { normal: 1, large: 1.15, largest: 1.3 };

export const MOTION_SETTINGS: readonly MotionSetting[] = ["auto", "reduce", "off"];
export const MOTION_LABEL: Readonly<Record<MotionSetting, string>> = {
  auto: "Follow system",
  reduce: "Reduce motion",
  off: "Full motion",
};

export const DEFAULT_SETTINGS: AccessibilitySettings = Object.freeze({
  textSize: "normal",
  highContrast: false,
  motion: "auto",
  dyslexiaFont: false,
  panels: "normal",
  bigCursor: false,
  pauseOnBlur: false,
  autoSpeed: false,
});

export const STORAGE_KEY = "world-history.accessibility";

/**
 * Interface colors for the high-contrast theme, all from docs/art-direction.md.
 * Panels use Canvas, borders and muted text move up to Text secondary or primary.
 */
export const HIGH_CONTRAST_TOKENS: Readonly<Record<string, string>> = Object.freeze({
  "--canvas": "#11100e",
  "--surface": "#11100e",
  "--surface-raised": "#26241f",
  "--border": "#b3ac9f",
  "--text-primary": "#f3eee4",
  "--text-secondary": "#f3eee4",
  "--text-muted": "#b3ac9f",
  "--brass": "#d4a85a",
});

/** Local fonts if installed, with broad fallbacks. Nothing is downloaded. */
export const DYSLEXIA_FONT_STACK =
  '"Atkinson Hyperlegible", "OpenDyslexic", "Comic Sans MS", Verdana, sans-serif';

export function isTextSize(value: unknown): value is TextSize {
  return typeof value === "string" && (TEXT_SIZES as readonly string[]).includes(value);
}

export function isMotionSetting(value: unknown): value is MotionSetting {
  return typeof value === "string" && (MOTION_SETTINGS as readonly string[]).includes(value);
}

/** Keeps only the known settings, replacing missing or wrong values with the defaults. */
export function cleanAccessibilitySettings(raw: unknown): AccessibilitySettings {
  const saved = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    textSize: isTextSize(saved.textSize) ? saved.textSize : DEFAULT_SETTINGS.textSize,
    highContrast: typeof saved.highContrast === "boolean" ? saved.highContrast : DEFAULT_SETTINGS.highContrast,
    motion: isMotionSetting(saved.motion) ? saved.motion : DEFAULT_SETTINGS.motion,
    dyslexiaFont: typeof saved.dyslexiaFont === "boolean" ? saved.dyslexiaFont : DEFAULT_SETTINGS.dyslexiaFont,
    panels: typeof saved.panels === "string" && (PANEL_OPACITIES as readonly string[]).includes(saved.panels) ? (saved.panels as PanelOpacity) : DEFAULT_SETTINGS.panels,
    bigCursor: typeof saved.bigCursor === "boolean" ? saved.bigCursor : DEFAULT_SETTINGS.bigCursor,
    pauseOnBlur: typeof saved.pauseOnBlur === "boolean" ? saved.pauseOnBlur : DEFAULT_SETTINGS.pauseOnBlur,
    autoSpeed: typeof saved.autoSpeed === "boolean" ? saved.autoSpeed : DEFAULT_SETTINGS.autoSpeed,
  };
}

/** Reads the saved preferences. Broken, blocked or missing storage gives the defaults. */
export function loadAccessibilitySettings(
  storage: Pick<Storage, "getItem"> | null = safeStorage(),
): AccessibilitySettings {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (raw === null || raw === undefined) return { ...DEFAULT_SETTINGS };
    return cleanAccessibilitySettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Saves only the known preferences. Storage errors leave the current session working. */
export function saveAccessibilitySettings(
  settings: AccessibilitySettings,
  storage: Pick<Storage, "setItem"> | null = safeStorage(),
): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(cleanAccessibilitySettings(settings)));
  } catch {
    // Private mode or a full disk: the settings last until the page closes.
  }
}

function safeStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function nextTextSize(current: TextSize): TextSize {
  const at = TEXT_SIZES.indexOf(current);
  return TEXT_SIZES[(at + 1) % TEXT_SIZES.length]!;
}

export function nextMotion(current: MotionSetting): MotionSetting {
  const at = MOTION_SETTINGS.indexOf(current);
  return MOTION_SETTINGS[(at + 1) % MOTION_SETTINGS.length]!;
}

/** Whether animations should stop, combining the saved setting with the system preference. */
export function reducesMotion(
  settings: Pick<AccessibilitySettings, "motion">,
  systemPrefersReduced: boolean,
): boolean {
  if (settings.motion === "reduce") return true;
  if (settings.motion === "off") return false;
  return systemPrefersReduced;
}

/** Data attributes for the document root, for CSS to key on. */
export function rootAttributes(settings: AccessibilitySettings): Readonly<Record<string, string>> {
  const clean = cleanAccessibilitySettings(settings);
  return {
    "data-text-size": clean.textSize,
    "data-high-contrast": String(clean.highContrast),
    "data-reduced-motion": clean.motion,
    "data-dyslexia-font": String(clean.dyslexiaFont),
    "data-big-cursor": String(clean.bigCursor),
  };
}

/**
 * CSS custom properties to set on the document root.
 * Removed properties should be cleared when the related setting is switched off.
 */
export function cssVariables(settings: AccessibilitySettings): Readonly<Record<string, string>> {
  const clean = cleanAccessibilitySettings(settings);
  const vars: Record<string, string> = {
    "--ui-text-scale": String(TEXT_SIZE_SCALE[clean.textSize]),
    "--panel-opacity": `${PANEL_OPACITY_PERCENT[clean.panels]}%`,
  };
  if (clean.highContrast) Object.assign(vars, HIGH_CONTRAST_TOKENS);
  if (clean.dyslexiaFont) vars["--chronicle-font"] = DYSLEXIA_FONT_STACK;
  return vars;
}

/** 1261: what to do with the clock when the window's focus changes: the speed to set, or null to leave it. */
export function blurSpeed(settings: Pick<AccessibilitySettings, "pauseOnBlur">, focused: boolean, speed: number, held: number | null): { speed: number | null; held: number | null } {
  if (!settings.pauseOnBlur) return { speed: null, held: null };
  if (!focused) return speed !== 0 ? { speed: 0, held: speed } : { speed: null, held };
  return held !== null && speed === 0 ? { speed: held, held: null } : { speed: null, held: null };
}
