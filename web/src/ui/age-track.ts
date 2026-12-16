import type { Store } from "../store";
import { element, make, refill } from "./dom";
import { AGES, plural } from "./text";

/** One bar per age. Lit up to the furthest age reached, with how many realms live in each. */
export class AgeTrack {
  readonly #track = element("ages");
  #shown = "";

  update(store: Store): void {
    const counts = AGES.map(() => 0);
    for (const civ of store.realms()) counts[civ.age]!++;
    const key = `${store.furthestAge}|${counts.join()}`;
    if (key === this.#shown) return;
    this.#shown = key;
    refill(
      this.#track,
      ...AGES.map((name, age) =>
        make(
          "li",
          {
            class: age < store.furthestAge ? "past" : age === store.furthestAge ? "now" : "ahead",
            title: `${plural(counts[age]!, "civilization")} in the ${name} Age`,
            ...(age === store.furthestAge ? { "aria-current": "step" } : {}),
          },
          make("span", { class: "label" }, name),
          make("span", { class: "count caption" }, counts[age] ? String(counts[age]) : ""),
        ),
      ),
    );
  }
}
