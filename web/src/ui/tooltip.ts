import type { Lands, Settlement } from "../contract";
import type { Store } from "../store";
import { formatYear } from "../year";
import { dot, element, make, refill } from "./dom";
import { DEV_WORDS, SIZES, aboutPeople, civColor, formatPeople } from "./text";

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

  /** A card for a stretch of land: its name, who holds it, its people, faith and population. */
  showRegion(region: number, name: string, lands: Lands, at: { x: number; y: number }, store: Store): boolean {
    const line = regionLine(region, lands, store);
    if (!line) {
      this.hide();
      return false;
    }
    const owner = store.civs.get(lands.owner[region] ?? 0);
    refill(this.#box, make("div", { class: "tooltip-title" }, make("strong", {}, name)), make("div", { class: "tooltip-line caption" }, dot(civColor(owner)), line));
    this.#place(at);
    return true;
  }

  #place(at: { x: number; y: number }): void {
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

/** "Kesh · 12,400 people · Ura folk · Sun Path", or null for empty, unheld land. */
export function regionLine(region: number, lands: Pick<Lands, "owner" | "population" | "folk" | "faith"> & Partial<Pick<Lands, "development">>, store: Pick<Store, "civs" | "folks" | "faiths">): string | null {
  const owner = lands.owner[region] ?? 0;
  const people = lands.population[region] ?? 0;
  if (!region || (owner === 0 && people === 0)) return null;
  const parts = [owner ? (store.civs.get(owner)?.name ?? "Unknown") : "No one's land", `${aboutPeople(people)} people`];
  const folk = store.folks.get(lands.folk[region] ?? 0);
  if (folk) parts.push(folk.name);
  const faith = store.faiths.get(lands.faith[region] ?? 0);
  if (faith) parts.push(faith.name);
  // 0293: how built up the land is, from its development.
  const built = lands.development?.[region] ?? 0;
  if (owner && built > 0) parts.push(`${DEV_WORDS[Math.min(DEV_WORDS.length - 1, Math.floor((built * DEV_WORDS.length) / 256))]} land`);
  return parts.join(" · ");
}
