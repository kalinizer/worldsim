import type { WorldSettings } from "../contract";
import { cleanSettings, DEFAULTS, LIMITS, type SettingName } from "../settings";
import { make } from "./dom";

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

/** The "World settings" part of the form that visits another seed. */
export class WorldSettingsSection {
  readonly element: HTMLDetailsElement;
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
    this.element.open = Object.keys(settings).length > 0;
    this.#fill(settings);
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
