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
    // 1104: a surprise: every slider somewhere random within its range.
    const random = make("button", { type: "button", class: "settings-reset" }, "Random settings");
    random.addEventListener("click", () => this.#fill(randomSettings(Math.random)));
    const rows = ROWS.map((row) => this.#row(row));
    this.element = make("details", { class: "world-settings" }, make("summary", { class: "caption" }, "World settings"), ...rows, make("div", { class: "settings-buttons" }, reset, random));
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
