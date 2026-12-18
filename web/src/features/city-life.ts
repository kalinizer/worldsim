import type { CityDetail, Livelihood, Settlement } from "../contract";
import type { World } from "../feature";
import { CIV_COLORS } from "../map/palette";
import { make } from "../ui/dom";
import { sparkline } from "../ui/icons";
import { formatYear } from "../year";
import { buildLife, meetingYear, townContext } from "./city-life-build";
import { memorable } from "./city-life-facts";
import type { Item, Life, TownContext } from "./city-life-types";
import { portrait } from "../sprites/face";
import "./city-life.css";

const WORLD_WIDTH = 960;

/** The part of the town panel where you meet an ordinary person and read about daily life. */
export function lifeView(world: World): { element: HTMLElement; update(s: Settlement, detail: CityDetail): void } {
  const root = make("section", { class: "life", "aria-label": "Ordinary life" });
  const open = new Set<string>();
  let nth = 0;
  let chosen: number | null = null;
  let town = -1;
  let signature = "";
  let last: { s: Settlement; detail: CityDetail } | null = null;
  let base: TownContext | null = null;
  let baseSignature = "";
  const lives = new Map<number, { year: number; life: Livelihood }>();
  const asking = new Set<number>();

  /** The core's record of a realm's ordinary life, asked for once and again every 25 years. */
  const livesOf = (civ: number): Livelihood | null => {
    const have = lives.get(civ);
    if ((!have || world.store.year - have.year > 25) && !asking.has(civ)) {
      const at = world.store.year;
      asking.add(civ);
      void world.askCiv(civ).then((answer) => {
        asking.delete(civ);
        if (!answer) return;
        lives.set(civ, { year: at, life: answer.life });
        signature = "";
        if (last) update(last.s, last.detail);
      });
    }
    return have?.life ?? null;
  };

  const render = (ctx: TownContext, life: Life, at: number): void => {
    const { person } = life;
    const civ = world.store.civs.get(ctx.civId);
    const colors = CIV_COLORS[civ?.color ?? 0] ?? CIV_COLORS[0]!;
    const face = portrait({ id: person.look.id, parent: 0, kind: 7, age: person.age, civAge: ctx.civAge, folk: civ?.folk ?? 0, color: colors }, 64);
    face.setAttribute("role", "img");
    face.setAttribute("aria-label", `Portrait of ${person.name}`);
    const again = make("button", { type: "button", class: "life-button", "data-key": "again" }, "Meet someone else");
    again.addEventListener("click", () => {
      nth++;
      signature = "";
      if (last) update(last.s, last.detail);
    });
    const times = timeChoices(ctx);
    const select = make("select", { class: "life-select", "aria-label": "Meet someone from this year", "data-key": "when" });
    select.append(make("option", { value: "now" }, ctx.endedYear === null ? "Now" : "At the end"));
    for (const time of times) select.append(make("option", { value: String(time) }, formatYear(time)));
    select.value = chosen === null ? "now" : String(chosen);
    select.addEventListener("change", () => {
      chosen = select.value === "now" ? null : Number(select.value);
      nth = 0;
      signature = "";
      if (last) update(last.s, last.detail);
    });
    const facts = person.facts.map((fact) => {
      const button = make("button", { type: "button", class: "life-fact", "data-key": `f${fact.id}` }, make("span", {}, fact.text), make("time", {}, formatYear(fact.year)));
      button.addEventListener("click", () => {
        const event = world.store.event(fact.id);
        if (event) world.showEvent(event);
      });
      return make("li", {}, button);
    });
    const card = make(
      "div",
      { class: "life-person" },
      face,
      make("div", { class: "life-who" }, make("h3", {}, "Meet someone in ", ctx.name), make("p", { class: "life-name" }, person.name), make("p", { class: "life-job" }, `${person.age} years old, ${person.job}, in ${formatYear(at)}`)),
    );
    const sections = life.sections.map((section) => {
      const details = make("details", { class: "life-section", "data-key": `s-${section.key}` }, make("summary", {}, section.title), ...section.items.map(renderItem));
      if (open.has(section.key)) details.open = true;
      details.addEventListener("toggle", () => (details.open ? open.add(section.key) : open.delete(section.key)));
      return details;
    });
    root.replaceChildren(
      card,
      ...person.story.map((line) => make("p", { class: "life-story" }, line)),
...(facts.length > 0 ? [make("ul", { class: "life-facts", "aria-label": "Events behind this story" }, ...facts)] : []),
      make("div", { class: "life-controls" }, again, select),
      ...sections,
    );
  };

  const update = (s: Settlement, detail: CityDetail): void => {
    last = { s, detail };
    if (s.id !== town) {
      town = s.id;
      nth = 0;
      chosen = null;
      open.clear();
      signature = "";
    }
    const at = chosen ?? meetingYear(world.store.year, s.endedYear, s.foundedYear);
    const sees = JSON.stringify([
      s.id, s.name, s.civ, s.size, s.population, s.foundedYear, s.endedYear, s.formerNames,
      at, detail.biome, detail.river, detail.coast, detail.faith, detail.folk, detail.goods,
      detail.events.length, detail.owners.length, detail.populationHistory.length,
      Math.floor(world.store.year / 10),
    ]);
    if (base === null || sees !== baseSignature) {
      baseSignature = sees;
      base = townContext(world.store, s, detail, WORLD_WIDTH, world.store.year);
    }
    const life = livesOf(base.civId);
    const foreignLife = base.foreign ? livesOf(base.foreign.civId) : null;
    const next = [sees, nth, lives.get(base.civId)?.year, lives.get(base.foreign?.civId ?? 0)?.year].join("|");
    if (next === signature) return;
    signature = next;
    const civ = world.store.civs.get(base.civId);
    const ctx: TownContext = { ...base, life, foreignLife, lifeYear: civ?.endedYear ?? lives.get(base.civId)?.year ?? world.store.year };
    render(ctx, buildLife(ctx, { nth, year: at }), at);
  };

  return { element: root, update };
}

/** Years a visitor may jump to: a little after each thing that really happened. */
function timeChoices(ctx: TownContext): number[] {
  const years = memorable(ctx.facts, 8).map((fact) => fact.year + 3).filter((year) => year <= ctx.nowYear && year > ctx.foundedYear);
  return [...new Set(years)].sort((a, b) => a - b);
}

function renderItem(item: Item): HTMLElement {
  switch (item.kind) {
    case "label":
      return make("h4", {}, item.text);
    case "quote":
      return make("blockquote", { class: "life-quote" }, make("p", {}, item.text), make("footer", {}, item.by));
    case "spark":
      return make("figure", { class: "life-spark" }, sparkline(item.values, item.text), make("figcaption", {}, item.text));
    default:
      return make("p", { class: "life-text" }, item.text);
  }
}
