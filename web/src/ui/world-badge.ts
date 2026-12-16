import { parseSeed } from "../seed";
import type { Store } from "../store";
import { element } from "./dom";
import { CLIMATE_ERAS } from "./text";

/** World name and seed. Clicking it opens a small form to visit another seed. */
export function setUpWorldBadge(seed: number): void {
  const button = element<HTMLButtonElement>("world");
  const form = element<HTMLFormElement>("seed-form");
  const input = element<HTMLInputElement>("seed-input");

  const open = (show: boolean) => {
    form.hidden = !show;
    button.setAttribute("aria-expanded", String(show));
    if (show) {
      input.value = String(seed);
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
    input.setCustomValidity(next === null ? "Enter a whole number from 0 to 4294967295." : "");
    if (next === null) input.reportValidity();
    else location.search = `?seed=${next}`;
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
