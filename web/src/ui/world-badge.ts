import type { WorldSettings } from "../contract";
import { freshHistorySeed, parseSeed } from "../seed";
import { seedWords } from "../seed-words";
import { settingsSearch } from "../settings";
import type { Store } from "../store";
import { element, make } from "./dom";
import { WorldSettingsSection, settingsSummary } from "./world-settings";
import { CLIMATE_ERAS } from "./text";
import { runEstimate } from "./run-estimate";
import { seedOfTheDay } from "./seed-of-the-day";

/** World name and seed. Clicking it opens a small form to visit another seed. */
export function setUpWorldBadge(seed: number, settings: WorldSettings): void {
  const button = element<HTMLButtonElement>("world");
  const form = element<HTMLFormElement>("seed-form");
  const input = element<HTMLInputElement>("seed-input");

  const section = new WorldSettingsSection(settings);
  // 1108: the same seed for everyone on the same day.
  const daily = make("button", { type: "button", class: "settings-reset", title: "Everyone gets the same world today" }, "Seed of the day");
  daily.addEventListener("click", () => {
    input.value = String(seedOfTheDay(new Date()));
    input.focus();
  });
  // 1113: the same land and first peoples, played out again with another history seed.
  const mirror = make("button", { type: "button", class: "settings-reset", title: "Same map, a new history to compare" }, "Same map, new history");
  mirror.addEventListener("click", () => {
    location.search = mirrorSearch(seed, settings, freshHistorySeed());
  });
  // 1105: what this world was made with, in a line.
  const summary = settingsSummary(settings);
  button.title = `This world: ${summary}`;
  form.prepend(make("p", { class: "caption settings-summary" }, `This world: ${summary}.`));
  form.append(daily, mirror, section.element);
  form.append(make("p", { class: "caption run-estimate" }, runEstimate(5, "Chronicle"), " ", runEstimate(100, "Centuries")));

  const open = (show: boolean) => {
    form.hidden = !show;
    button.setAttribute("aria-expanded", String(show));
    if (show) {
      input.value = String(seed);
      input.title = `Also spelled ${seedWords(seed)}. Words work here too.`;
      input.select();
    }
  };
  button.addEventListener("click", () => open(form.hidden === true));
  form.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      open(false);
      button.focus();
    }
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const next = parseSeed(input.value.trim());
    input.setCustomValidity(next === null ? "Enter a whole number from 0 to 4294967295, or four seed words." : "");
    if (next === null) input.reportValidity();
    else location.search = `?seed=${next}${settingsSearch(section.value())}`;
  });
  input.addEventListener("input", () => input.setCustomValidity(""));
}

/** Names the climate era next to the seed when it is not the mild one. The temperature is in the title. */
export function showClimate(store: Store): void {
  const { era, temperature } = store.climate;
  const note = element("climate-note");
  note.textContent = era === 0 ? "" : (CLIMATE_ERAS[era] ?? "");
  note.title = era === 0 ? "" : `Temperature ${temperature >= 0 ? "+" : "−"}${Math.abs(temperature).toFixed(1)}`;
  note.hidden = era === 0;
  note.classList.toggle("hot", era === 1 || era === 4);
}

/** 1113: the address of the same map with its settings, under another history seed. */
export function mirrorSearch(seed: number, settings: WorldSettings, history: number): string {
  return `?seed=${seed}${settingsSearch({ ...settings, history })}`;
}
