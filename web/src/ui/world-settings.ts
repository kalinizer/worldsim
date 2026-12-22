import type { WorldSettings } from "../contract";
import {
  ACCESSIBILITY_CHOICES,
  ACCESSIBILITY_CHOICE_LABEL,
  ACCESSIBILITY_SHORTCUT,
  type AccessibilityChoice,
  type AccessibilitySettings,
  applyAccessibilitySettings,
  changeAccessibilitySettings,
  choiceAriaLabel,
  choiceLabel,
  cleanAccessibilitySettings,
  DEFAULT_SETTINGS,
  loadAccessibilitySettings,
  saveAccessibilitySettings,
} from "../features/accessibility-settings";
import { cleanSettings, DEFAULTS, LIMITS, type SettingName } from "../settings";
import { make } from "./dom";

/** Id of the small stylesheet the page root needs to honour the accessibility settings. */
const STYLE_ID = "accessibility-styles";
/** The switch rows read as pressed or not to assistive tech; the stepping lists do not. */
const SWITCHES = new Set<AccessibilityChoice>(["highContrast", "dyslexiaFont"]);

/**
 * Styles keyed on the attributes and variables put on the page root by `applyAccessibilitySettings`.
 * They live here because the accessibility wiring owns them, and are added once per page.
 */
export const ACCESSIBILITY_CSS = `
:root[data-reduced-motion-effective="true"] *,
:root[data-reduced-motion-effective="true"] *::before,
:root[data-reduced-motion-effective="true"] *::after {
  animation-duration: 0s !important;
  animation-iteration-count: 1 !important;
  transition-duration: 0s !important;
  scroll-behavior: auto !important;
}
:root[data-reduced-motion-effective="true"] .story-card,
:root[data-reduced-motion-effective="true"] .alert-banner {
  animation: none !important;
}
:root[data-text-size]:not([data-text-size="normal"]) body {
  font-size: calc(14px * var(--ui-text-scale, 1));
  line-height: calc(20px * var(--ui-text-scale, 1));
}
:root[data-text-size]:not([data-text-size="normal"]) .caption {
  font-size: calc(12px * var(--ui-text-scale, 1));
  line-height: calc(16px * var(--ui-text-scale, 1));
}
:root[data-text-size]:not([data-text-size="normal"]) .label {
  font-size: calc(11px * var(--ui-text-scale, 1));
  line-height: calc(14px * var(--ui-text-scale, 1));
}
:root[data-text-size]:not([data-text-size="normal"]) .settings-row,
:root[data-text-size]:not([data-text-size="normal"]) .world-accessibility {
  font-size: calc(13px * var(--ui-text-scale, 1));
  line-height: calc(18px * var(--ui-text-scale, 1));
}
:root[data-high-contrast="true"] .panel {
  background: var(--surface);
  border-color: var(--border);
}
:root[data-dyslexia-font="true"] #chronicle,
:root[data-dyslexia-font="true"] #chronicle * {
  font-family: var(--chronicle-font) !important;
}
.world-accessibility {
  grid-column: 1 / -1;
  display: grid;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px solid var(--border);
  font-size: 13px;
  line-height: 18px;
}
.a11y-row {
  display: grid;
  grid-template-columns: 150px minmax(80px, 1fr);
  align-items: center;
  gap: 8px;
  margin-top: 2px;
}
.a11y-choice,
.a11y-reset {
  justify-self: start;
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: transparent;
  color: var(--text-primary);
  font: inherit;
  cursor: pointer;
}
.a11y-choice:hover,
.a11y-reset:hover {
  border-color: var(--brass);
}
.a11y-choice[aria-pressed="true"] {
  border-color: var(--brass);
  color: var(--brass);
}
.a11y-reset {
  justify-self: start;
  background: transparent;
  color: var(--brass);
}
`;

/** Adds the stylesheet that reads the root attributes and variables, once. */
function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = make("style", { id: STYLE_ID });
  style.textContent = ACCESSIBILITY_CSS;
  document.head.append(style);
}

interface Row {
  name: SettingName;
  label: string;
  /** Land and continents start as "the seed's own", until the slider is touched. */
  open: boolean;
  /** Text for the current position. */
  show: (value: number) => string;
  hint: string;
}

const ROWS: Row[] = [
  { name: "land", label: "Land", open: true, show: (v) => `${Math.round(v * 100)}%`, hint: "Share of the map that is land" },
  { name: "continents", label: "Continents", open: true, show: (v) => String(v), hint: "Number of large landmasses" },
  { name: "temperature", label: "Temperature", open: false, show: (v) => (v === 0 ? "As the seed" : `${v > 0 ? "Warmer" : "Colder"} ${Math.abs(Math.round(v * 100))}`), hint: "Colder or warmer than the seed gives" },
  { name: "rain", label: "Rain", open: false, show: (v) => (v === 0 ? "As the seed" : `${v > 0 ? "Wetter" : "Drier"} ${Math.abs(Math.round(v * 100))}`), hint: "Drier or wetter than the seed gives" },
  { name: "age", label: "World age", open: false, show: (v) => (v < 0.35 ? "Young" : v > 0.65 ? "Old" : "Middle-aged"), hint: "Young land has sharp mountains, old land low hills" },
  // 1090, 1091, 1093: sliders for the history itself.
  { name: "disasters", label: "Disasters", open: false, show: (v) => (v === 1 ? "As usual" : `${v}x as often`), hint: "How often quakes, waves, swarms and great fires strike" },
  { name: "plagues", label: "Plagues", open: false, show: (v) => (v === 1 ? "As usual" : `${v}x as deadly`), hint: "How many a plague kills" },
  { name: "tribes", label: "First tribes", open: false, show: (v) => String(v), hint: "How many tribes the world starts with" },
  { name: "discovery", label: "Discovery", open: false, show: (v) => (v === 1 ? "As usual" : `${v}x as fast`), hint: "How fast realms learn new things" },
];

/** Puts the chosen preferences on the page root, removes leftovers and adds the stylesheet once. */
export function applyToDocument(settings: AccessibilitySettings): void {
  ensureStyles();
  applyAccessibilitySettings(document.documentElement, settings);
}

/**
 * The section on the page, if there is one. The shortcut lives in main.ts, which has no
 * handle on the form made inside the world badge, so the section offers itself here.
 */
let current: AccessibilitySection | null = null;

/** Opens the accessibility controls from the page shortcut. Does nothing before the form exists. */
export function showAccessibilitySettings(): void {
  current?.reveal();
}

/**
 * The small form for the accessibility preferences. Each row is one button that steps the choice,
 * so the form works with the keyboard alone. Changes apply to the page root at once and are saved.
 */
export class AccessibilitySection {
  readonly element: HTMLDivElement;
  #buttons = new Map<AccessibilityChoice, HTMLButtonElement>();
  #choices = new Map<AccessibilityChoice, HTMLOutputElement>();
  #settings: AccessibilitySettings;

  constructor(settings: AccessibilitySettings = loadAccessibilitySettings()) {
    this.#settings = cleanAccessibilitySettings(settings);
    const reset = make("button", { type: "button", class: "a11y-reset" }, "Reset accessibility");
    reset.addEventListener("click", () => this.set(DEFAULT_SETTINGS));
    this.element = make(
      "div",
      { class: "world-accessibility", role: "group", "aria-label": "Accessibility" },
      make("p", { class: "caption" }, "Accessibility ", make("kbd", {}, ACCESSIBILITY_SHORTCUT)),
      ...ACCESSIBILITY_CHOICES.map((name) => this.#row(name)),
      reset,
    );
    current = this;
    this.#show();
  }

  /** The settings in force, after any change the watcher made. */
  get value(): AccessibilitySettings {
    return this.#settings;
  }

  /** Applies, saves and shows a new choice. */
  set(settings: AccessibilitySettings): void {
    this.#settings = cleanAccessibilitySettings(settings);
    saveAccessibilitySettings(this.#settings);
    applyToDocument(this.#settings);
    this.#show();
  }

  /** Applies the saved choice at page start, before anyone touches the form. */
  start(): void {
    applyToDocument(this.#settings);
  }

  /** Opens the form around the section and puts focus on the first control, for the page shortcut. */
  reveal(): void {
    const form = this.element.closest("form");
    if (form) form.hidden = false;
    const panel = this.element.closest("details");
    if (panel) panel.open = true;
    document.getElementById("world")?.setAttribute("aria-expanded", "true");
    this.focus();
  }

  /** Puts keyboard focus on the first accessibility control. */
  focus(): void {
    this.#buttons.get(ACCESSIBILITY_CHOICES[0]!)?.focus({ preventScroll: true });
  }

  #row(name: AccessibilityChoice): HTMLElement {
    const button = make("button", { type: "button", class: "a11y-choice", "data-setting": name });
    const choice = make("output", { class: "a11y-value" });
    button.append(choice);
    button.addEventListener("click", () => this.set(changeAccessibilitySettings(this.#settings, name)));
    this.#buttons.set(name, button);
    this.#choices.set(name, choice);
    return make("div", { class: "a11y-row" }, make("span", { class: "a11y-name" }, ACCESSIBILITY_CHOICE_LABEL[name]), button);
  }

  #show(): void {
    for (const name of ACCESSIBILITY_CHOICES) {
      const button = this.#buttons.get(name)!;
      const label = choiceLabel(this.#settings, name);
      this.#choices.get(name)!.textContent = label;
      button.setAttribute("aria-label", choiceAriaLabel(this.#settings, name));
      if (SWITCHES.has(name)) button.setAttribute("aria-pressed", String(label === "On"));
    }
  }
}

/** The "World settings" part of the form that visits another seed, with the accessibility preferences under it. */
export class WorldSettingsSection {
  readonly element: HTMLDetailsElement;
  readonly accessibility: AccessibilitySection;
  #inputs = new Map<SettingName, HTMLInputElement>();
  #outputs = new Map<SettingName, HTMLOutputElement>();
  /** Land and continents the watcher has not chosen. */
  #unset = new Set<SettingName>();

  constructor(settings: WorldSettings) {
    const reset = make("button", { type: "button", class: "settings-reset" }, "Reset to defaults");
    reset.addEventListener("click", () => this.#fill({}));
    // 0056: named shapes of world, as land share and landmass count.
    const shapes = make(
      "div",
      { class: "settings-buttons" },
      ...WORLD_TEMPLATES.map((t) => {
        const chip = make("button", { type: "button", class: "settings-reset", title: t.hint }, t.name);
        chip.addEventListener("click", () => this.#fill({ ...this.value(), ...t.settings }));
        return chip;
      }),
    );
    // 1104: a surprise: every slider somewhere random within its range.
    const random = make("button", { type: "button", class: "settings-reset" }, "Random settings");
    random.addEventListener("click", () => this.#fill(randomSettings(Math.random)));
    const rows = ROWS.map((row) => this.#row(row));
    // 1095: settings kept under a name, to use again.
    const presets = make("div", { class: "settings-buttons settings-presets" });
    const name = make("input", { type: "text", placeholder: "Name these settings", "aria-label": "Name for these settings", maxlength: "32" }) as HTMLInputElement;
    const keep = make("button", { type: "button", class: "settings-reset" }, "Keep");
    const drawPresets = () => {
      presets.replaceChildren(
        ...readPresets().map((preset) => {
          const use = make("button", { type: "button", class: "settings-reset", title: "Use these settings" }, preset.name);
          use.addEventListener("click", () => this.#fill(preset.settings));
          return use;
        }),
      );
    };
    keep.addEventListener("click", () => {
      const label = name.value.trim();
      if (!label) return name.focus();
      writePresets(addPreset(readPresets(), label, this.value()));
      name.value = "";
      drawPresets();
    });
    drawPresets();
    this.element = make(
      "details",
      { class: "world-settings" },
      make("summary", { class: "caption" }, "World settings"),
      shapes,
      ...rows,
      make("div", { class: "settings-buttons" }, reset, random),
      make("div", { class: "settings-buttons" }, name, keep),
      presets,
    );
    this.accessibility = new AccessibilitySection();
    this.element.append(this.accessibility.element);
    this.element.open = Object.keys(settings).length > 0;
    this.#fill(settings);
    this.accessibility.start();
    // If the watcher changes the system's motion preference, the combined answer follows again.
    if (typeof matchMedia === "function") {
      const query = matchMedia("(prefers-reduced-motion: reduce)");
      query.addEventListener?.("change", () => applyToDocument(this.accessibility.value));
    }
  }

  #row(row: Row): HTMLElement {
    const { min, max, step } = LIMITS[row.name];
    const id = `setting-${row.name}`;
    const input = make("input", { id, type: "range", min: String(min), max: String(max), step: String(step), title: row.hint });
    const output = make("output", { for: id, class: "settings-value" });
    input.addEventListener("input", () => {
      this.#unset.delete(row.name);
      this.#show(row);
    });
    this.#inputs.set(row.name, input);
    this.#outputs.set(row.name, output);
    return make("div", { class: "settings-row" }, make("label", { for: id }, row.label), input, output);
  }

  #fill(settings: WorldSettings): void {
    for (const row of ROWS) {
      const input = this.#inputs.get(row.name)!;
      const given = settings[row.name];
      const fallback = (DEFAULTS as Partial<Record<SettingName, number>>)[row.name];
      if (given === undefined && fallback === undefined) this.#unset.add(row.name);
      else this.#unset.delete(row.name);
      const value = given ?? fallback ?? (row.name === "land" ? 0.35 : 4);
      input.value = String(value);
      this.#show(row);
    }
  }

  #show(row: Row): void {
    const input = this.#inputs.get(row.name)!;
    this.#outputs.get(row.name)!.textContent = this.#unset.has(row.name) ? "Seed's own" : row.show(Number(input.value));
  }

  /** What was chosen. Anything left alone is missing, so the seed decides. */
  value(): WorldSettings {
    const raw: Partial<Record<SettingName, number>> = {};
    for (const [name, input] of this.#inputs) if (!this.#unset.has(name)) raw[name] = Number(input.value);
    return cleanSettings(raw);
  }
}

/** 1104: each setting at a random point of its range, on its own step. `rand` gives numbers from 0 to 1. */
export function randomSettings(rand: () => number): WorldSettings {
  const raw: Partial<Record<SettingName, number>> = {};
  for (const row of ROWS) {
    const { min, max, step } = LIMITS[row.name];
    const steps = Math.round((max - min) / step);
    raw[row.name] = Number((min + Math.min(steps, Math.floor(rand() * (steps + 1))) * step).toFixed(6));
  }
  return cleanSettings(raw);
}

export interface Preset {
  name: string;
  settings: WorldSettings;
}

const PRESET_KEY = "worldsim.presets";
/** Presets kept at most; the oldest goes first. */
export const MOST_PRESETS = 8;

/** 1095: adds or replaces a preset by name, newest last. */
export function addPreset(presets: readonly Preset[], name: string, settings: WorldSettings): Preset[] {
  const rest = presets.filter((p) => p.name !== name);
  return [...rest, { name, settings: cleanSettings(settings) }].slice(-MOST_PRESETS);
}

export function readPresets(storage: Pick<Storage, "getItem"> | null = safe()): Preset[] {
  try {
    const raw = JSON.parse(storage?.getItem(PRESET_KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((p): p is { name: string; settings: unknown } => typeof p === "object" && p !== null && typeof (p as { name?: unknown }).name === "string")
      .slice(-MOST_PRESETS)
      .map((p) => ({ name: p.name.slice(0, 32), settings: cleanSettings((p.settings ?? {}) as Record<string, number>) }));
  } catch {
    return [];
  }
}

export function writePresets(presets: readonly Preset[], storage: Pick<Storage, "setItem"> | null = safe()): void {
  try {
    storage?.setItem(PRESET_KEY, JSON.stringify(presets));
  } catch {
    // Storage blocked: the presets last until the page closes.
  }
}

function safe(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** 0056: world shapes by name. Only land and continents change; the rest stays as chosen. */
export const WORLD_TEMPLATES: readonly { name: string; hint: string; settings: WorldSettings }[] = [
  { name: "Pangaea", hint: "One great landmass", settings: { land: 0.42, continents: 1 } },
  { name: "Continents", hint: "A few large landmasses", settings: { land: 0.35, continents: 4 } },
  { name: "Archipelago", hint: "Many small islands", settings: { land: 0.24, continents: 8 } },
  { name: "Inland sea", hint: "Much land around enclosed water", settings: { land: 0.58, continents: 1 } },
  { name: "Single island", hint: "One island in a wide ocean", settings: { land: 0.2, continents: 1 } },
];

/** 1105: the settings of a world in a line, such as "Land 40%, Continents 3, Disasters 2x as often". */
export function settingsSummary(settings: WorldSettings): string {
  const parts = ROWS.filter((row) => settings[row.name] !== undefined).map((row) => `${row.label} ${row.show(settings[row.name]!)}`);
  if (settings.history !== undefined) parts.push(`History seed ${settings.history}`);
  return parts.length > 0 ? parts.join(", ") : "The seed's own world, every setting as it comes";
}
