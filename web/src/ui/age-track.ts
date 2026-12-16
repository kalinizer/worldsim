import type { Store } from "../store";
import { element, make, refill } from "./dom";
import { AGES, plural } from "./text";

/** One bar per age. Lit up to the furthest age reached. Only the current, previous and next age show a name. */
export class AgeTrack {
  readonly #track = element("ages");
  #shown = "";

  update(store: Store): void {
    const counts = AGES.map(() => 0);
    for (const civ of store.realms()) counts[civ.age]!++;
    const key = `${store.furthestAge}|${counts.join()}`;
    if (key === this.#shown) return;
    this.#shown = key;
    const current = store.furthestAge;
    refill(
      this.#track,
      ...AGES.map((name, age) => {
        const count = counts[age]!;
        const named = Math.abs(age - current) <= 1;
        const state = age < current ? "past" : age === current ? "now" : "ahead";
        const text = `${name} Age: ${count ? plural(count, "civilization") : "no civilizations"}`;
        return make(
          "li",
          {
            class: `${state}${named ? " named" : ""}${count ? " busy" : ""}`,
            title: text,
            "aria-label": text,
            tabindex: "0",
            ...(age === current ? { "aria-current": "step" } : {}),
          },
          make("span", { class: "label" }, named ? name : ""),
          make("span", { class: "count caption" }, count ? String(count) : "0"),
        );
      }),
    );
  }
}
