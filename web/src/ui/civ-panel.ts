import type { Civ, CivDetail, HistoryEvent, Relation } from "../contract";
import type { Store } from "../store";
import { formatYear } from "../year";
import { TRADITIONS } from "../map/deep/traditions";
import { realmCulture, realmProverbs } from "../features/proverbs";
import { dot, element, make, refill } from "./dom";
import { formatWealth, lifespan, ordinal, subjectsOf, blocsOf, wealthOf } from "./facts";
import { banner, sparkline } from "./icons";
import { whyLine } from "./why";
import { AGES, BLOC_KINDS, GOVERNMENTS, PATHS, RELATIONS, STAGES, civColor, eventText, formatPeople, paletteColor, plural } from "./text";

interface Actions {
  close(): void;
  select(civ: number): void;
  fullHistory(civ: number): void;
  jump(region: number): void;
  /** Shows an event on the map, as the chronicle does. */
  showEvent(event: HistoryEvent): void;
  person(id: number): void;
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
    refill(element("civ-banner"), banner(color, civ.emblem, civ.flag));
    element("civ-rank").textContent = `${STAGES[civ.stage] ?? "Realm"} of`;
    element("civ-name").textContent = civ.name;
    element("civ-state").textContent =
      civ.endedYear === null
        ? `${AGES[civ.age]} Age · ${detail.trend[0]!.toUpperCase()}${detail.trend.slice(1)}${civ.golden ? " · Golden age" : ""}`
        : `Ended ${formatYear(civ.endedYear)}`;
    refill(
      this.#body,
      this.#stats(civ, detail),
      ...this.#troubles(detail),
      ...this.#people(civ, detail),
      ...this.#sayings(civ),
      ...this.#population(civ, detail),
      ...this.#events(civ, detail),
      ...this.#relations(detail),
    );
  }

  #stats(civ: Civ, detail: CivDetail): HTMLElement {
    const ended = civ.endedYear;
    const capital = this.#store.settlements.get(civ.capital);
    const lasted = lifespan(civ, this.#store.year).years;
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
      ended === null
        ? stat("Founded", formatYear(civ.foundedYear), `${plural(lasted, "year")} ago`)
        : stat("Lived", `${formatYear(civ.foundedYear)} to ${formatYear(ended)}`, `lasted ${plural(lasted, "year")}`),
      stat("Settlements", String(detail.settlementCount), plural(detail.walledCount, "walled town")),
    );
  }

  /** Short warnings, one line each. Nothing at all when all is well. */
  #troubles({ troubles }: CivDetail): HTMLElement[] {
    if (troubles.length === 0) return [];
    return [make("ul", { class: "troubles", "aria-label": "Troubles" }, ...troubles.map((text) => make("li", {}, make("span", { class: "mark", "aria-hidden": "true" }, "!"), text)))];
  }

  /** Government, ruler, faith, people, ties and wealth. Rows that have nothing to say are left out. */
  #people(civ: Civ, detail: CivDetail): HTMLElement[] {
    const store = this.#store;
    const rows: HTMLElement[] = [];
    const row = (label: string, ...value: (Node | string | null | false)[]) =>
      rows.push(make("div", { class: "fact" }, make("dt", { class: "label" }, label), make("dd", {}, ...value)));
    const link = (text: string, key: string, act: () => void, title: string) => {
      const button = make("button", { type: "button", class: "link", "data-key": key, title }, text);
      button.addEventListener("click", act);
      return button;
    };
    if (civ.stage > 0 || civ.government > 0) row("Government", GOVERNMENTS[civ.government] ?? "");
    if (detail.plan) row("Plan", eventText(detail.plan));
    const ruler = civ.ruler ? store.persons.get(civ.ruler) : undefined;
    if (ruler) {
      row("Ruler", link(ruler.name, `person-${ruler.id}`, () => this.#actions.person(ruler.id), "Open this person"), ruler.house && ` of ${ruler.house}`);
    }
    const faith = civ.faith ? store.faiths.get(civ.faith) : undefined;
    if (faith) {
      const open = link(faith.name, `faith-${faith.id}`, () => window.dispatchEvent(new CustomEvent("open-faith", { detail: { id: faith.id } })), "Open this faith");
      row("State faith", dot(paletteColor(faith.color), "dot"), open);
    }
    const folk = civ.folk ? store.folks.get(civ.folk) : undefined;
    if (folk) row("Leading people", dot(paletteColor(folk.color), "dot"), folk.name);
    if (folk) row("Builds with", TRADITIONS[folk.culture]?.name ?? "");
    if (PATHS[civ.path]) row("Tech path", PATHS[civ.path]!);
    const lord = civ.overlord ? store.civs.get(civ.overlord) : undefined;
    if (lord) row("Status", "Colony of ", link(lord.name, `civ-${lord.id}`, () => this.#actions.select(lord.id), "Open this civilization"));
    const subjects = subjectsOf(store, civ);
    if (subjects.length) {
      row("Subjects", ...subjects.flatMap((one, index) => [index > 0 && ", ", link(one.name, `civ-${one.id}`, () => this.#actions.select(one.id), "Open this civilization")]));
    }
    const blocs = blocsOf(store, civ);
    if (blocs.length) row("Member of", blocs.map((bloc) => `${bloc.name} (${BLOC_KINDS[bloc.kind] ?? "Bloc"})`).join(", "));
    const wealth = wealthOf(store, civ);
    if (wealth) row("Wealth per head", `${formatWealth(wealth.value)}`, wealth.of > 1 && ` · ${ordinal(wealth.rank)} of ${wealth.of}`);
    if (detail.goods.length) row("Goods", detail.goods.join(", "));
    return rows.length ? [make("dl", { class: "facts" }, ...rows)] : [];
  }

  /** A few proverbs of the realm's culture, chosen from the templates by its id alone. */
  #sayings(civ: Civ): HTMLElement[] {
    const folk = this.#store.folks.get(civ.folk);
    const lines = realmProverbs(civ, this.#store.folks, 3);
    if (lines.length === 0) return [];
    const culture = TRADITIONS[realmCulture(civ, this.#store.folks)]?.name ?? "";
    // Serif, slightly indented lines, like the "As they tell it" sayings under key events.
    const items = lines.map((line) => {
      const item = make("li", {}, line);
      item.style.setProperty("font", "italic 400 16px/22px var(--serif)");
      item.style.setProperty("color", "var(--text-secondary)");
      return item;
    });
    const list = make("ul", { class: "proverbs", "aria-label": "Proverbs of this people" }, ...items);
    list.style.setProperty("display", "grid");
    list.style.setProperty("gap", "6px");
    list.style.setProperty("margin", "0 0 4px");
    list.style.setProperty("padding", "0 0 0 12px");
    list.style.setProperty("border-left", "2px solid var(--brass)");
    return [
      heading("Proverbs", make("span", { class: "caption brass" }, culture)),
      list,
      folk ? make("p", { class: "caption" }, `Sayings of the ${folk.name}.`) : null,
    ].filter((part): part is HTMLElement => part !== null);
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
    const tellings = new Map(detail.tellings.map((telling) => [telling.event, telling.text]));
    const rows = events.map((event) => {
      const row = make(
        "button",
        { type: "button", class: "key-event", "data-key": `event-${event.id}`, title: "Show on the map" },
        make("span", { class: "caption when" }, formatYear(event.year)),
        eventText(event.text),
      );
      row.addEventListener("click", () => this.#actions.jump(event.region));
      const told = tellings.get(event.id);
      return make(
        "li",
        {},
        row,
        whyLine(event, this.#store, (earlier) => this.#actions.showEvent(earlier)),
        told ? make("p", { class: "telling" }, make("span", { class: "caption" }, "As they tell it: "), told) : null,
      );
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
