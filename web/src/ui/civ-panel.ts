import type { Civ, CivDetail, Relation } from "../contract";
import type { Store } from "../store";
import { formatYear } from "../year";
import { dot, element, make, refill } from "./dom";
import { banner, sparkline } from "./icons";
import { AGES, RELATIONS, STAGES, civColor, eventText, formatPeople, plural } from "./text";

interface Actions {
  close(): void;
  select(civ: number): void;
  fullHistory(civ: number): void;
  jump(region: number): void;
}

/** Everything about one civ. Opens with a click on the map. */
export class CivPanel {
  readonly #panel = element("civ-panel");
  readonly #body = element("civ-body");
  readonly #store: Store;
  readonly #actions: Actions;

  constructor(store: Store, actions: Actions) {
    this.#store = store;
    this.#actions = actions;
    element("civ-close").addEventListener("click", () => actions.close());
  }

  open(): void {
    this.#body.scrollTop = 0;
    this.#panel.hidden = false;
  }

  close(): void {
    this.#panel.hidden = true;
  }

  show(civ: Civ, detail: CivDetail): void {
    const color = civColor(civ);
    refill(element("civ-banner"), banner(color, civ.emblem));
    element("civ-rank").textContent = `${STAGES[civ.stage] ?? "Realm"} of`;
    element("civ-name").textContent = civ.name;
    element("civ-state").textContent =
      civ.endedYear === null
        ? `${AGES[civ.age]} Age · ${detail.trend[0]!.toUpperCase()}${detail.trend.slice(1)}`
        : `Ended ${formatYear(civ.endedYear)}`;
    refill(this.#body, this.#stats(civ, detail), ...this.#population(civ, detail), ...this.#events(civ, detail), ...this.#relations(detail));
  }

  #stats(civ: Civ, detail: CivDetail): HTMLElement {
    const ended = civ.endedYear;
    const capital = this.#store.settlements.get(civ.capital);
    const lasted = (ended ?? this.#store.year) - civ.foundedYear;
    const growth = Math.round(detail.growthPerDecade * 1000) / 10;
    const stat = (label: string, value: string, note: string, tone = "") =>
      make(
        "div",
        {},
        make("span", { class: "label" }, label),
        make("span", { class: "stat" }, value),
        make("span", { class: `caption ${tone}` }, note),
      );
    return make(
      "div",
      { class: "stats" },
      ended === null
        ? stat(
            "Population",
            formatPeople(civ.population),
            `${growth > 0 ? "+" : growth < 0 ? "−" : ""}${Math.abs(growth)}% per decade`,
            growth > 0 ? "good" : growth < 0 ? "bad" : "",
          )
        : stat("Population", "None", "this civilization is gone"),
      stat(
        civ.stage === 0 ? "Home" : "Capital",
        capital?.name ?? "None",
        capital ? `${formatPeople(capital.population)} people` : "",
      ),
      stat("Founded", formatYear(civ.foundedYear), ended === null ? `${plural(lasted, "year")} ago` : `lasted ${plural(lasted, "year")}`),
      stat("Settlements", String(detail.settlementCount), plural(detail.walledCount, "walled town")),
    );
  }

  /** One value per decade, plus today's number so it agrees with the one above. */
  #population(civ: Civ, { populationHistory }: CivDetail): HTMLElement[] {
    if (populationHistory.length < 2) return [];
    const ended = civ.endedYear !== null;
    const values = ended ? populationHistory : [...populationHistory, civ.population];
    const [first, last] = [values[0]!, values.at(-1)!];
    const years = (populationHistory.length - 1) * 10;
    const change = first > 0 ? `×${(last / first).toFixed(1)}` : "";
    const label = `Population over the last ${years} years, from ${formatPeople(first)} to ${formatPeople(last)}`;
    return [
      heading(`Population, last ${years} years`, make("span", { class: "caption brass" }, change)),
      make(
        "div",
        { class: "chart" },
        sparkline(values, label),
        make("span", { class: "caption" }, formatPeople(first)),
        make("span", { class: "caption" }, `${ended ? "At the end" : "Now"} ${formatPeople(last)}`),
      ),
    ];
  }

  #events(civ: Civ, detail: CivDetail): HTMLElement[] {
    const events = detail.keyEvents.flatMap((id) => this.#store.event(id) ?? []);
    const all = make("button", { type: "button", class: "link", "data-key": "history" }, "Full history");
    all.addEventListener("click", () => this.#actions.fullHistory(civ.id));
    const rows = events.map((event) => {
      const row = make(
        "button",
        { type: "button", class: "key-event", "data-key": `event-${event.id}`, title: "Show on the map" },
        make("span", { class: "caption when" }, formatYear(event.year)),
        eventText(event.text),
      );
      row.addEventListener("click", () => this.#actions.jump(event.region));
      return make("li", {}, row);
    });
    const list = rows.length
      ? make("ol", { class: "timeline" }, ...rows)
      : make("p", { class: "caption" }, "Nothing worth writing down yet.");
    return [heading("Key events", all), list];
  }

  #relations({ relations }: CivDetail): HTMLElement[] {
    if (relations.length === 0) return [];
    const count = make("span", { class: "caption brass" }, plural(relations.length, "neighbor"));
    return [heading("Relations", count), make("ul", { class: "relations" }, ...relations.map((one) => this.#relation(one)))];
  }

  #relation(relation: Relation): HTMLElement {
    const other = this.#store.civs.get(relation.civ);
    const row = make(
      "button",
      { type: "button", "data-key": `civ-${relation.civ}` },
      dot(civColor(other), "swatch"),
      make("span", { class: "who" }, make("strong", {}, other?.name ?? "Unknown"), make("span", { class: "caption" }, relation.note)),
      make("span", { class: `badge status-${relation.status}` }, RELATIONS[relation.status] ?? "Neutral"),
    );
    row.addEventListener("click", () => this.#actions.select(relation.civ));
    return make("li", {}, row);
  }
}

function heading(title: string, side: HTMLElement): HTMLElement {
  return make("div", { class: "heading" }, make("h3", { class: "label" }, title), side);
}
