import { SPIRAL } from "../story-book";
import type { Civ, CivDetail, HistoryEvent, Lands, Relation } from "../contract";
import type { Store } from "../store";
import { learningOf } from "./civ-learning";
import { mascotIcon, mascotOf } from "./mascots";
import { CIV_COLORS } from "../map/palette";
import { formatYear } from "../year";
import { TRADITIONS } from "../map/deep/traditions";
import { realmCulture, realmProverbs } from "./proverbs";
import { dot, element, make, refill } from "./dom";
import { formatWealth, lifespan, ordinal, subjectsOf, blocsOf, wealthOf } from "./facts";
import { banner, sparkline } from "./icons";
import { whyLine } from "./why";
import { topThree } from "./civ-mix";
import { proverbOf } from "./proverbs";
import { bannerPattern } from "./culture-flags";
import { calendarText } from "./calendar";
import { pinnedLines } from "./pinned-civ";
import { PHASE_TEXT, phaseOf } from "./civ-phase";
import { relationHistory, spanShares } from "./relation-history";
import { AGES, BLOC_KINDS, GOVERNMENTS, PATHS, RELATIONS, STAGES, civColor, eventText, formatPeople, paletteColor, plural } from "./text";

interface Actions {
  close(): void;
  select(civ: number): void;
  fullHistory(civ: number): void;
  jump(region: number): void;
  /** Shows an event on the map, as the chronicle does. */
  showEvent(event: HistoryEvent): void;
  person(id: number): void;
  /** Who owns, believes and lives where, as the map shows it now. */
  lands(): Lands;
}

/** Everything about one civ. Opens with a click on the map. */
export class CivPanel {
  readonly #panel = element("civ-panel");
  readonly #body = element("civ-body");
  readonly #store: Store;
  readonly #actions: Actions;

  /** 0965: the realm last shown, and the one pinned to stay in view while others are open. */
  #shown = 0;
  #pinned = 0;
  readonly #pin = make("button", { type: "button", class: "close civ-pin", "aria-pressed": "false", title: "Keep this realm in view while you look at others" }, "Pin");
  readonly #card = make("button", { type: "button", class: "panel pinned-civ", hidden: true, title: "Open the pinned realm" });

  constructor(store: Store, actions: Actions) {
    this.#store = store;
    this.#actions = actions;
    element("civ-close").addEventListener("click", () => actions.close());
    element("civ-close").before(this.#pin);
    document.body.append(this.#card);
    this.#pin.addEventListener("click", () => {
      this.#pinned = this.#pinned === this.#shown ? 0 : this.#shown;
      this.#pin.setAttribute("aria-pressed", String(this.#pinned !== 0 && this.#pinned === this.#shown));
      this.tick();
    });
    this.#card.addEventListener("click", () => {
      if (this.#pinned) actions.select(this.#pinned);
    });
  }

  /** Brings the pinned card up to date. Cheap enough for every frame. */
  tick(): void {
    const civ = this.#pinned ? this.#store.civs.get(this.#pinned) : undefined;
    this.#card.hidden = !civ;
    if (!civ) return;
    const { title, facts } = pinnedLines(civ, this.#store.year);
    this.#card.style.setProperty("--color", civColor(civ));
    if (this.#card.dataset.text !== title + facts) {
      this.#card.dataset.text = title + facts;
      this.#card.replaceChildren(make("strong", {}, title), make("small", {}, facts));
    }
  }

  open(): void {
    this.#body.scrollTop = 0;
    this.#panel.hidden = false;
  }

  close(): void {
    this.#panel.hidden = true;
  }

  show(civ: Civ, detail: CivDetail): void {
    this.#shown = civ.id;
    this.#pin.setAttribute("aria-pressed", String(this.#pinned === civ.id));
    const color = civColor(civ);
    refill(element("civ-banner"), banner(color, civ.emblem, bannerPattern(this.#store.folks.get(civ.folk)?.culture, civ.flag)));
    element("civ-rank").textContent = `${STAGES[civ.stage] ?? "Realm"} of`;
    element("civ-name").textContent = civ.name;
    element("civ-state").textContent =
      civ.endedYear === null
        ? `${AGES[civ.age]} Age · ${detail.trend[0]!.toUpperCase()}${detail.trend.slice(1)}${civ.golden ? " · Golden age" : ""}`
        : `Ended ${formatYear(civ.endedYear)}`;
    refill(
      this.#body,
      this.#stats(civ, detail),
      ...this.#spiral(civ.id),
      ...this.#troubles(detail),
      ...this.#enemies(civ.id),
      ...this.#people(civ, detail),
      ...this.#sayings(civ),
      ...this.#population(civ, detail),
      ...this.#weariness(civ, detail),
      ...this.#treasury(civ, detail),
      ...this.#grain(civ, detail),
      ...this.#learning(civ),
      ...this.#politics(civ),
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
    const phaseStat = (phase: keyof typeof PHASE_TEXT) => stat("Phase", PHASE_TEXT[phase].label, PHASE_TEXT[phase].note, phase === "growth" || phase === "recovery" ? "good" : phase === "crisis" ? "bad" : "");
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
      ...(ended === null && civ.stage > 0 ? [phaseStat(phaseOf(detail))] : []),
    );
  }

  /** Short warnings, one line each. Nothing at all when all is well. */
  /** 0786: a plain warning when the story layer sees a realm close to breaking. */
  #spiral(civ: number): HTMLElement[] {
    const tension = this.#store.story.tensionOf(civ);
    if (!tension || tension.level < SPIRAL) return [];
    const reasons = tension.reasons.join(", ");
    return [make("p", { class: "spiral", role: "note" }, make("strong", {}, "Collapse spiral. "), `Trouble is building: ${reasons}.`)];
  }

  /** 0706: realms this one has fought again and again, from the story layer's war arcs. */
  #enemies(civ: number): HTMLElement[] {
    const counts = new Map<number, number>();
    for (const arc of this.#store.story.arcsOf(civ)) {
      if (arc.kind !== 0) continue;
      for (const other of arc.civs) if (other !== civ) counts.set(other, (counts.get(other) ?? 0) + 1);
    }
    const top = [...counts].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 3);
    if (top.length === 0) return [];
    const names = top.map(([id, n]) => `${this.#store.civs.get(id)?.name ?? "a lost realm"} (${n} wars)`);
    return [make("p", { class: "enemies" }, make("strong", {}, "Old enemies: "), names.join(", "))];
  }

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
    // 0452: how old the people is, from the year it split off or first appeared.
    if (folk) row("Leading people", dot(paletteColor(folk.color), "dot"), folk.name, make("span", { class: "caption" }, ` · a people since ${formatYear(folk.foundedYear)}`));
    // 0204: when a realm holds more than one people or faith, the three biggest with their shares.
    if (civ.endedYear === null) {
      const lands = this.#actions.lands();
      for (const [label, key, names] of [["Peoples", "folk", store.folks], ["Faiths", "faith", store.faiths]] as const) {
        const top = topThree(lands, civ.id, key);
        if (top.length < 2) continue;
        row(label, top.map((s) => `${names.get(s.id)?.name ?? "Others"} ${s.share}%`).join(", "));
      }
    }
    if (folk) row("Builds with", TRADITIONS[folk.culture]?.name ?? "");
    // 0011: the realm's own count of years, with the global year beside it.
    const own = folk ? calendarText(folk.culture, civ.foundedYear, civ.endedYear ?? store.year) : null;
    if (own) row("Their calendar", own, make("span", { class: "caption" }, ` · ${formatYear(civ.endedYear ?? store.year)}`));
    if (folk) {
      // 0469: the people's animal, drawn in the realm's colors.
      const [main, dark] = CIV_COLORS[civ.color] ?? CIV_COLORS[0];
      row("Sign", mascotIcon(folk.id, main, dark), ` ${mascotOf(folk.id).name}`);
    }
    if (folk) row("A saying", make("q", { class: "civ-saying" }, proverbOf(folk.culture, folk.id)));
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
    if (civ.endedYear === null && civ.stage > 0 && detail.stability !== undefined) {
      const pct = Math.round(detail.stability * 100);
      const bar = make("span", { class: "stability-bar", role: "img", "aria-label": `Stability ${pct} in 100` }, make("span", { class: `stability-fill ${pct < 35 ? "bad" : ""}` }));
      (bar.firstChild as HTMLElement).style.width = `${pct}%`;
      row("Stability", bar, ` ${stabilityWord(detail.stability)}`);
    }
    if (detail.goods.length) row("Goods", detail.goods.join(", "));
    if (detail.exports?.length) row("Sells", detail.exports.join(", "));
    if (detail.imports?.length) row("Buys", detail.imports.join(", "));
    if (detail.court?.length) row("Court", detail.court.join(", "));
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

  /** 0675: how tired of war the realm has been, once per decade. Left out for a realm that never fought. */
  #weariness(civ: Civ, { wearinessHistory }: CivDetail): HTMLElement[] {
    const values = wearinessHistory ?? [];
    if (values.length < 2 || !values.some((v) => v > 0)) return [];
    const years = (values.length - 1) * 10;
    const peak = Math.max(...values);
    const last = values.at(-1)!;
    const label = `War weariness over the last ${years} years, at most ${peak} in 100, now ${last}`;
    return [
      heading(`War weariness, last ${years} years`, make("span", { class: "caption brass" }, wearyWord(last))),
      make(
        "div",
        { class: "chart" },
        sparkline(values, label),
        make("span", { class: "caption" }, `Worst ${wearyWord(peak).toLowerCase()}`),
        make("span", { class: "caption" }, `${civ.endedYear !== null ? "At the end" : "Now"} ${wearyWord(last).toLowerCase()}`),
      ),
    ];
  }

  /** 0354: what the realm had saved, or owed, once per decade, in years of its income. */
  #treasury(civ: Civ, { treasuryHistory }: CivDetail): HTMLElement[] {
    const values = treasuryHistory ?? [];
    if (civ.stage === 0 || values.length < 2 || values.every((v) => v === 0)) return [];
    const years = (values.length - 1) * 10;
    const low = Math.min(0, ...values);
    const last = values.at(-1)!;
    const label = `Treasury over the last ${years} years, now ${purseText(last)}`;
    return [
      heading(`Treasury, last ${years} years`, make("span", { class: `caption ${last < 0 ? "bad" : "brass"}` }, last < 0 ? "In debt" : "Saving")),
      make(
        "div",
        { class: "chart" },
        // The line sits on the deepest debt, so a realm that only ever saved starts from the floor.
        sparkline(values.map((v) => v - low), label),
        make("span", { class: "caption" }, low < 0 ? `Deepest debt ${purseText(low)}` : "Never in debt"),
        make("span", { class: "caption" }, `${civ.endedYear !== null ? "At the end" : "Now"} ${purseText(last)}`),
      ),
    ];
  }

  /** 0364: the price of grain over the last centuries. */
  #grain(civ: Civ, { grainPriceHistory, inflation }: CivDetail): HTMLElement[] {
    const values = (grainPriceHistory ?? []).filter((v) => v > 0);
    if (civ.stage === 0 || values.length < 2) return [];
    const years = (values.length - 1) * 10;
    const last = values.at(-1)!;
    const word = grainWord(last);
    return [
      heading(`Price of grain, last ${years} years`, make("span", { class: `caption ${last >= 150 ? "bad" : last <= 90 ? "good" : "brass"}` }, word)),
      make(
        "div",
        { class: "chart" },
        sparkline(values, `Price of grain over the last ${years} years, now ${last} where 100 is a fair year`),
        make("span", { class: "caption" }, `Highest ${Math.max(...values)}`),
        make("span", { class: "caption" }, `Now ${last}, where 100 is a fair year`),
      ),
      ...(inflationText(inflation) ? [make("p", { class: "caption bad" }, inflationText(inflation)!)] : []),
    ];
  }

  /** 0377: what the realm learned, and when. */
  #learning(civ: Civ): HTMLElement[] {
    const learned = learningOf(this.#store.events, civ.id);
    if (learned.length === 0) return [];
    const rows = learned.map((event) => {
      const row = make(
        "button",
        { type: "button", class: "key-event", "data-key": `learned-${event.id}`, title: "Show on the map" },
        make("span", { class: "caption when" }, formatYear(event.year)),
        eventText(event.text),
      );
      row.addEventListener("click", () => this.#actions.jump(event.region));
      return make("li", {}, row);
    });
    return [heading("What it learned", make("span", { class: "caption brass" }, plural(learned.length, "step"))), make("ol", { class: "timeline" }, ...rows)];
  }

  /** 0558: the realm's politics up close: its newest coronations, councils, plots and reforms. */
  #politics(civ: Civ): HTMLElement[] {
    const recent = politicsOf(this.#store.events, civ.id, 6);
    if (recent.length === 0) return [];
    return [
      heading("Politics lately", make("span", { class: "caption brass" }, plural(recent.length, "event"))),
      make(
        "ul",
        { class: "events" },
        ...recent.map((event) => {
          const row = make("button", { type: "button", "data-key": `pol-${event.id}` }, make("span", { class: "caption" }, formatYear(event.year)), eventText(event.text));
          row.addEventListener("click", () => this.#actions.showEvent(event));
          return make("li", {}, row);
        }),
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

  #relations({ id, relations }: CivDetail): HTMLElement[] {
    if (relations.length === 0) return [];
    const count = make("span", { class: "caption brass" }, plural(relations.length, "neighbor"));
    return [heading("Relations", count), make("ul", { class: "relations" }, ...relations.map((one) => this.#relation(id, one)))];
  }

  #relation(self: number, relation: Relation): HTMLElement {
    const other = this.#store.civs.get(relation.civ);
    const row = make(
      "button",
      { type: "button", "data-key": `civ-${relation.civ}` },
      dot(civColor(other), "swatch"),
      make("span", { class: "who" }, make("strong", {}, other?.name ?? "Unknown"), make("span", { class: "caption" }, relation.note), this.#history(self, relation.civ)),
      make("span", { class: `badge status-${relation.status}` }, RELATIONS[relation.status] ?? "Neutral"),
    );
    row.addEventListener("click", () => this.#actions.select(relation.civ));
    return make("li", {}, row);
  }

  /** 0719: what the two realms were to each other over time, as a thin colored strip. */
  #history(self: number, other: number): HTMLElement {
    const spans = relationHistory(this.#store.events, self, other, this.#store.year);
    const strip = make("span", { class: "relation-history", "aria-hidden": "true" });
    if (spans.length < 2) return strip;
    const shares = spanShares(spans);
    strip.title = spans.map((s) => `${formatYear(s.from)} to ${formatYear(s.to)}: ${RELATIONS[s.status] ?? "Neutral"}`).join("\n");
    strip.append(
      ...spans.map((s, i) => {
        const part = make("span", { class: `status-${s.status}` });
        part.style.width = `${shares[i]!.toFixed(2)}%`;
        return part;
      }),
    );
    return strip;
  }
}

function heading(title: string, side: HTMLElement): HTMLElement {
  return make("div", { class: "heading" }, make("h3", { class: "label" }, title), side);
}

/** 0675: war weariness, 0 to 100, in a word. */
export function wearyWord(weariness: number): string {
  return weariness < 10 ? "Rested" : weariness < 30 ? "Strained" : weariness < 50 ? "Tired" : weariness < 70 ? "Weary" : "Exhausted";
}

/** 0553: how firmly a realm holds together, in a word. */
export function stabilityWord(stability: number): string {
  return stability < 0.2 ? "Breaking apart" : stability < 0.35 ? "Shaky" : stability < 0.55 ? "Uneasy" : stability < 0.75 ? "Steady" : "Firm";
}

/** 0354: a treasury in years of income: "2.5 years of income saved" or "1.2 years of income owed". */
export function purseText(years: number): string {
  const amount = Math.abs(years).toFixed(1).replace(/\.0$/, "");
  if (years === 0) return "nothing saved";
  return `${amount} ${amount === "1" ? "year" : "years"} of income ${years < 0 ? "owed" : "saved"}`;
}

/** 0364: the price of grain in a word, 100 being a fair year. */
export function grainWord(price: number): string {
  return price >= 200 ? "Hunger prices" : price >= 150 ? "Dear" : price > 110 ? "Rising" : price >= 90 ? "Fair" : "Cheap";
}

/** 0322: a line about debased coin, or null for honest money. */
export function inflationText(inflation: number | undefined): string | null {
  if (!inflation || inflation < 0.1) return null;
  return inflation >= 0.45 ? "The coin was debased lately, and prices are climbing." : "Prices still feel an old debasement of the coin.";
}

const POLITICS = 9;

/** 0558: a realm's newest political events (type Politics), newest first. */
export function politicsOf(events: readonly HistoryEvent[], civ: number, most: number): HistoryEvent[] {
  const out: HistoryEvent[] = [];
  for (let i = events.length - 1; i >= 0 && out.length < most; i--) {
    const e = events[i]!;
    if (e.type === POLITICS && e.civs[0] === civ) out.push(e);
  }
  return out;
}
