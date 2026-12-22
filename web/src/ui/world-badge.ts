import type { WorldSettings } from "../contract";
import { decodeSeedShare, encodeSeedShare, seedShareLink, seedShareSearch, type SharedWorld } from "../features/seed-share";
import { freshHistorySeed, parseSeed } from "../seed";
import { seedWords } from "../seed-words";
import { settingsSearch } from "../settings";
import type { Store } from "../store";
import { element, make } from "./dom";
import { WorldSettingsSection, settingsSummary } from "./world-settings";
import { CLIMATE_ERAS } from "./text";
import { runEstimate } from "./run-estimate";
import { seedOfTheDay } from "./seed-of-the-day";

/** What submitting the seed field does: the world to open and the `?seed=…` part that loads it. */
export interface Visit {
  world: SharedWorld;
  /** The address part in the form the page already reads at startup. Null for a seed that cannot be shared. */
  search: string | null;
  /** True when the text was a share code, so opening it keeps the address's other parts. */
  code: boolean;
}

/** A plain seed keeps whatever the sliders say. Null when the text is not a seed. */
export function planVisit(text: string, sliders: WorldSettings): Visit | null {
  const seed = parseSeed(text.trim());
  return seed === null ? null : { world: { seed, settings: sliders }, search: seedShareSearch(seed, sliders), code: false };
}

/**
 * The address to open for a visit, given the address the page is at now. A share code keeps the
 * unrelated parts of `base` like a shared link; a plain seed keeps the old whole-search replacement.
 */
export function visitAddress(visit: Visit, base: string): string | null {
  if (visit.search === null) return null;
  return visit.code ? seedShareLink(visit.world.seed, visit.world.settings, base) : visit.search;
}

/** The share code for a world. Empty for a seed that cannot be shared. */
export function shareCode(world: SharedWorld): string {
  return encodeSeedShare(world.seed, world.settings) ?? "";
}

/**
 * The visit from a share code: its seed and settings, and the `?seed=…` address part the page
 * already reads at startup. Null when the text is not a share code.
 */
export function sharedVisit(code: string): Visit | null {
  const world = decodeSeedShare(code);
  if (world === null) return null;
  return { world, search: seedShareSearch(world.seed, world.settings), code: true };
}

/**
 * What the seed form does for the text typed in it: a share code opens its own seed and settings
 * as they are, a plain seed opens that seed with the sliders. Null when the text is neither.
 */
export function visitFor(text: string, sliders: WorldSettings): Visit | null {
  return sharedVisit(text) ?? planVisit(text, sliders);
}

const SHARED_PLACEHOLDER = "Seed or share code";
const BAD_ENTRY = "Enter a share code such as W16, or a whole number from 0 to 4294967295.";

/**
 * World name and seed. Clicking it opens a small form to visit another seed or open a shared code
 * (its seed and settings, as they are), and to copy this world's share code.
 */
export function setUpWorldBadge(world: SharedWorld): void {
  const button = element<HTMLButtonElement>("world");
  const form = element<HTMLFormElement>("seed-form");
  const input = element<HTMLInputElement>("seed-input");

  // 1108: the same seed for everyone on the same day.
  const daily = make("button", { type: "button", class: "settings-reset", title: "Everyone gets the same world today" }, "Seed of the day");
  daily.addEventListener("click", () => {
    input.value = String(seedOfTheDay(new Date()));
    input.focus();
  });
  // 1113: the same land and first peoples, played out again with another history seed.
  const mirror = make("button", { type: "button", class: "settings-reset", title: "Same map, a new history to compare" }, "Same map, new history");
  mirror.addEventListener("click", () => {
    location.search = mirrorSearch(world.seed, world.settings, freshHistorySeed());
  });
  // 1105: what this world was made with, in a line.
  const summary = settingsSummary(world.settings);
  button.title = `This world: ${summary}`;
  form.prepend(make("p", { class: "caption settings-summary" }, `This world: ${summary}.`));
  const section = new WorldSettingsSection(world.settings);
  const share = make("div", { class: "world-share" });
  const code = make("input", { id: "share-code", type: "text", readonly: true, "aria-label": "Share code", spellcheck: "false", autocomplete: "off" });
  const copy = make("button", { type: "button", class: "share-copy" }, "Copy code");
  const note = make("span", { class: "share-note caption", role: "status" });
  const shareRow = make("div", { class: "share-row" }, code, copy);
  share.append(make("label", { for: "share-code", class: "caption" }, "Share this world"), shareRow, note);
  // The seed box now takes letters for share codes, so a numeric keyboard would get in the way.
  input.setAttribute("inputmode", "text");
  input.setAttribute("placeholder", SHARED_PLACEHOLDER);
  input.setAttribute("aria-label", "Visit another seed or open a share code");
  form.append(daily, mirror, section.element, share);
  form.append(make("p", { class: "caption run-estimate" }, runEstimate(5, "Chronicle"), " ", runEstimate(100, "Centuries")));
  // Both sit under the seed row, across the form's two columns (style.css is not ours to edit).
  for (const block of [section.element, share]) block.style.gridColumn = "1 / -1";
  share.style.display = "grid";
  share.style.gap = "8px";
  share.style.paddingTop = "8px";
  share.style.borderTop = "1px solid var(--border)";
  shareRow.style.display = "flex";
  shareRow.style.gap = "8px";
  code.style.flex = "1";
  code.style.minWidth = "0";

  const showCode = () => {
    code.value = shareCode(world);
    copy.disabled = code.value === "";
    note.textContent = "";
  };
  const selectCode = () => {
    code.focus();
    code.select();
    note.textContent = "Select the code and copy it.";
  };
  const visit = (plan: Visit) => {
    const next = visitAddress(plan, location.href);
    if (next === null) return;
    if (plan.code) location.assign(next);
    else location.search = next;
  };

  showCode();
  copy.addEventListener("click", () => {
    const clipboard = navigator.clipboard;
    if (!clipboard) selectCode();
    else clipboard.writeText(code.value).then(() => (note.textContent = "Copied"), selectCode);
  });

  const open = (show: boolean) => {
    form.hidden = !show;
    button.setAttribute("aria-expanded", String(show));
    if (show) {
      input.value = String(world.seed);
      input.title = `Also spelled ${seedWords(world.seed)}. Words and share codes work here too.`;
      input.select();
      showCode();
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
    const plan = visitFor(input.value, section.value());
    input.setCustomValidity(plan === null ? BAD_ENTRY : "");
    if (plan === null) input.reportValidity();
    else visit(plan);
  });
  input.addEventListener("input", () => input.setCustomValidity(""));
  // Enter in the read-only share code must not submit the seed form.
  code.addEventListener("keydown", (event) => {
    if (event.key === "Enter") event.preventDefault();
  });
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
