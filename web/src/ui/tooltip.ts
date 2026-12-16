import type { Settlement } from "../contract";
import type { Store } from "../store";
import { formatYear } from "../year";
import { dot, element, make, refill } from "./dom";
import { SIZES, civColor, formatPeople } from "./text";

/** A small card next to the pointer that describes a settlement. */
export class Tooltip {
  readonly #box = element("tooltip");

  show(settlement: Settlement, at: { x: number; y: number }, store: Store): void {
    const civ = store.civs.get(settlement.civ);
    const people = `${formatPeople(settlement.population)} people`;
    // A camp already carries the name of its tribe.
    const former = settlement.formerNames.at(-1);
    const size = SIZES[settlement.size] ?? "Settlement";
    const owner = settlement.size === 0 ? "Wandering tribe" : (civ?.name ?? "Nobody");
    refill(
      this.#box,
      make(
        "div",
        { class: "tooltip-title" },
        make("strong", {}, settlement.name),
        store.isCapital(settlement) && make("span", { class: "tag" }, "Capital"),
      ),
      former ? make("div", { class: "tooltip-line caption" }, `once ${former}`) : null,
      make(
        "div",
        { class: "tooltip-line caption" },
        dot(civColor(civ)),
        `${size} · ${owner} · ${people} · founded ${formatYear(settlement.foundedYear)}`,
      ),
    );
    this.#box.hidden = false;
    const { offsetWidth, offsetHeight } = this.#box;
    const x = at.x + 18 + offsetWidth > window.innerWidth ? at.x - 18 - offsetWidth : at.x + 18;
    const y = Math.min(at.y + 12, window.innerHeight - offsetHeight - 8);
    this.#box.style.translate = `${Math.max(8, x)}px ${y}px`;
  }

  hide(): void {
    this.#box.hidden = true;
  }
}
