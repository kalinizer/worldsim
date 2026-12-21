// Accessibility preferences: text size, high contrast, reduced motion and the chronicle font.
// Plain data and storage only; the page feature wires these values into the DOM and CSS.

export type TextSize = "normal" | "large" | "largest";
export type MotionSetting = "auto" | "reduce" | "off";

export interface AccessibilitySettings {
  readonly textSize: TextSize;
  readonly highContrast: boolean;
  /** `auto` follows the system's prefers-reduced-motion setting. */
  readonly motion: MotionSetting;
  /** A wider, heavier, locally installed font for chronicle entries. */
  readonly dyslexiaFont: boolean;
}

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

/** Saves only the four known preferences. Storage errors leave the current session working. */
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
  };
  if (clean.highContrast) Object.assign(vars, HIGH_CONTRAST_TOKENS);
  if (clean.dyslexiaFont) vars["--chronicle-font"] = DYSLEXIA_FONT_STACK;
  return vars;
}

// ---- Wiring the settings into the page ----

/** The parts of the document root that the settings touch. */
export interface SettingsRoot {
  setAttribute(name: string, value: string): void;
  style: { setProperty(name: string, value: string): void; removeProperty(name: string): void };
}

/** The name of the attribute that tells CSS whether motion is actually reduced. */
export const REDUCED_MOTION_ATTRIBUTE = "data-reduced-motion-effective";

/** True when the system asks for less motion. A page without matchMedia says no. */
export function systemPrefersReducedMotion(): boolean {
  return typeof globalThis.matchMedia === "function" && globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Writes the chosen settings to the page root as data attributes and CSS variables.
 * Variables left over from an earlier choice are removed, so only what is on is written.
 */
export function applyAccessibilitySettings(root: SettingsRoot, settings: AccessibilitySettings): void {
  const clean = cleanAccessibilitySettings(settings);
  for (const [name, value] of Object.entries(rootAttributes(clean))) root.setAttribute(name, value);
  const vars = cssVariables(clean);
  for (const name of ["--ui-text-scale", ...Object.keys(HIGH_CONTRAST_TOKENS), "--chronicle-font"]) {
    const value = vars[name];
    if (value === undefined) root.style.removeProperty(name);
    else root.style.setProperty(name, value);
  }
  // CSS cannot read the saved motion choice, so the combined answer goes on the root too.
  root.setAttribute(REDUCED_MOTION_ATTRIBUTE, String(reducesMotion(clean, systemPrefersReducedMotion())));
}

/** The setting one control in the accessibility form changes. */
export type AccessibilityChoice = keyof AccessibilitySettings;

/**
 * What one activation of a control does: text size and motion step through their lists,
 * the two switches flip. Everything else stays as it was.
 */
export function changeAccessibilitySettings(settings: AccessibilitySettings, name: AccessibilityChoice): AccessibilitySettings {
  const clean = cleanAccessibilitySettings(settings);
  switch (name) {
    case "textSize":
      return { ...clean, textSize: nextTextSize(clean.textSize) };
    case "motion":
      return { ...clean, motion: nextMotion(clean.motion) };
    case "highContrast":
      return { ...clean, highContrast: !clean.highContrast };
    case "dyslexiaFont":
      return { ...clean, dyslexiaFont: !clean.dyslexiaFont };
  }
}

/** The short text beside a control: the option's name for the lists, On or Off for the switches. */
export function choiceLabel(settings: AccessibilitySettings, name: AccessibilityChoice): string {
  const clean = cleanAccessibilitySettings(settings);
  switch (name) {
    case "textSize":
      return TEXT_SIZE_LABEL[clean.textSize];
    case "motion":
      return MOTION_LABEL[clean.motion];
    case "highContrast":
      return clean.highContrast ? "On" : "Off";
    case "dyslexiaFont":
      return clean.dyslexiaFont ? "On" : "Off";
  }
}

/** The names of the controls, in the order they are shown. */
export const ACCESSIBILITY_CHOICES: readonly AccessibilityChoice[] = ["textSize", "highContrast", "motion", "dyslexiaFont"];

/** What each control is called to a reader. */
export const ACCESSIBILITY_CHOICE_LABEL: Readonly<Record<AccessibilityChoice, string>> = {
  textSize: "Text size",
  highContrast: "High contrast",
  motion: "Motion",
  dyslexiaFont: "Dyslexia-friendly chronicle font",
};

/** The name a screen reader reads for a control: its label and its current choice. */
export function choiceAriaLabel(settings: AccessibilitySettings, name: AccessibilityChoice): string {
  const how = name === "highContrast" || name === "dyslexiaFont" ? "Switch" : "Change";
  return `${ACCESSIBILITY_CHOICE_LABEL[name]}: ${choiceLabel(settings, name)}. ${how}`;
}

/** The page shortcut, written for people. Alt keeps it apart from the single-letter map keys. */
export const ACCESSIBILITY_SHORTCUT = "Alt+A";

/** True for Alt+A, which opens the accessibility controls. Ctrl and Meta are left to the browser. */
export function isAccessibilityShortcut(
  event: Pick<KeyboardEvent, "key" | "code" | "altKey" | "ctrlKey" | "metaKey">,
): boolean {
  // The code keeps the shortcut working where Alt changes the letter, as Option+A does on a Mac.
  return event.altKey && !event.ctrlKey && !event.metaKey && (event.code === "KeyA" || event.key.toLowerCase() === "a");
}
