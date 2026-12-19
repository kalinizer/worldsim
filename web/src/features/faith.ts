import type { Civ, Faith, Lands } from "../contract";
import type { Feature, View, World } from "../feature";
import { TRADITIONS } from "../map/deep/traditions";
import { dot, make, refill } from "../ui/dom";
import { FAITH_KINDS, civColor, formatPeople, paletteColor, plural } from "../ui/text";
import { formatYear } from "../year";
import "./faith.css";

const ICON = "M9 2.2c2 2.5 3.8 4.4 3.8 6.8a3.8 3.8 0 0 1-7.6 0c0-1.4.6-2.5 1.6-3.7.2 1 .7 1.6 1.3 2 .3-1.9.6-3.5.9-5.1zM4 16.2h10";

export const NO_FAITHS_YET = "No faith has taken hold yet.";

export interface Branch {
  faith: Faith;
  depth: number;
}

export interface FaithSummary {
  faith: Faith;
  parent: Faith | null;
  branches: Branch[];
  followers: number;
  realms: Civ[];
  living: boolean;
}

export const faithKind = (kind: number): string => FAITH_KINDS[kind] ?? FAITH_KINDS[0]!;

export const isFaithAlive = (faith: Faith, year: number): boolean =>
  faith.foundedYear <= year && (faith.endedYear === null || faith.endedYear > year);

export function faithDates(faith: Faith): string {
  const start = formatYear(faith.foundedYear);
  return faith.endedYear === null ? `${start} to now` : `${start} to ${formatYear(faith.endedYear)}`;
}

/** People of each faith, added up from the regions they live in. */
export function followersByFaith(lands: Lands): Map<number, number> {
  const counts = new Map<number, number>();
  const count = Math.min(lands.faith.length, lands.population.length);
  for (let region = 1; region < count; region++) {
    const id = lands.faith[region]!;
    if (!id) continue;
    counts.set(id, (counts.get(id) ?? 0) + lands.population[region]!);
  }
  return counts;
}

/** Realms that hold this faith as their state faith in the given year, most people first. */
export function realmsOfFaith(faithId: number, civs: Iterable<Civ>, year: number): Civ[] {
  if (!faithId) return [];
  const found: Civ[] = [];
  for (const civ of civs) {
    if (civ.faith !== faithId) continue;
    if (civ.foundedYear > year) continue;
    if (civ.endedYear !== null && civ.endedYear <= year) continue;
    found.push(civ);
  }
  found.sort((a, b) => b.population - a.population || a.id - b.id);
  return found;
}

export function parentOf(byId: ReadonlyMap<number, Faith>, faith: Faith): Faith | null {
  if (!faith.parent || faith.parent === faith.id) return null;
  return byId.get(faith.parent) ?? null;
}

/** Ancestors from the oldest down to the direct parent. Never repeats an id. */
export function ancestryOf(byId: ReadonlyMap<number, Faith>, id: number): Faith[] {
  const line: Faith[] = [];
  const seen = new Set<number>([id]);
  let current = byId.get(id);
  while (current) {
    const parent = parentOf(byId, current);
    if (!parent || seen.has(parent.id)) break;
    seen.add(parent.id);
    line.unshift(parent);
    current = parent;
  }
  return line;
}

/** Direct child branches, oldest first. */
export function childrenOf(byId: ReadonlyMap<number, Faith>, id: number): Faith[] {
  const children: Faith[] = [];
  for (const faith of byId.values()) {
    if (faith.id === id || faith.parent !== id) continue;
    children.push(faith);
  }
  children.sort((a, b) => a.foundedYear - b.foundedYear || a.id - b.id);
  return children;
}

/** Every branch and sect under a faith, depth first, with the depth of each step. Safe against loops. */
export function branchesOf(byId: ReadonlyMap<number, Faith>, id: number): Branch[] {
  const children = new Map<number, Faith[]>();
  for (const faith of byId.values()) {
    if (!faith.parent || faith.parent === faith.id) continue;
    const list = children.get(faith.parent);
    if (list) list.push(faith);
    else children.set(faith.parent, [faith]);
  }
  for (const list of children.values()) list.sort((a, b) => a.foundedYear - b.foundedYear || a.id - b.id);
  const out: Branch[] = [];
  const seen = new Set<number>([id]);
  const visit = (parent: number, depth: number): void => {
    for (const child of children.get(parent) ?? []) {
      if (seen.has(child.id)) continue;
      seen.add(child.id);
      out.push({ faith: child, depth });
      visit(child.id, depth + 1);
    }
  };
  visit(id, 1);
  return out;
}

export function summarizeFaith(
  faith: Faith,
  byId: ReadonlyMap<number, Faith>,
  civs: Iterable<Civ>,
  year: number,
  followers: ReadonlyMap<number, number>,
): FaithSummary {
  return {
    faith,
    parent: parentOf(byId, faith),
    branches: branchesOf(byId, faith.id),
    followers: followers.get(faith.id) ?? 0,
    realms: realmsOfFaith(faith.id, civs, year),
    living: isFaithAlive(faith, year),
  };
}

const EMPTY_LANDS: Lands = {
  owner: new Uint16Array(0),
  population: new Uint32Array(0),
  faith: new Uint16Array(0),
  folk: new Uint16Array(0),
  state: new Uint8Array(0),
  development: new Uint8Array(0),
};

type Page = { kind: "list" } | { kind: "faith"; id: number };

/** Faiths, their dates and followers, and the branches and sects that broke away from them. */
export function setUp(world: World): Feature {
  const { store, info } = world;
  const { panel, body, heading } = world.panels.make("faith-panel", "Faiths");
  const tool = world.addTool("Faiths", "i", ICON, () => (open ? world.panels.close() : show()));
  let page: Page = { kind: "list" };
  let kindFilter = -1;
  let view: View | null = null;
  let drawnKey = "";
  let open = false;
  let lastDraw = 0;

  const link = (label: string, press: () => void, className = "link") => {
    const button = make("button", { type: "button", class: className }, label);
    button.addEventListener("click", press);
    return button;
  };

  function show(next?: Page): void {
    if (next) page = next;
    open = true;
    tool.setAttribute("aria-pressed", "true");
    drawnKey = "";
    render();
    world.panels.open(panel, () => {
      open = false;
      tool.setAttribute("aria-pressed", "false");
    });
  }

  function go(next: Page): void {
    page = next;
    drawnKey = "";
    render();
    body.scrollTop = 0;
  }

  function faithRow(faith: Faith, followers: number, year: number, depth = 0): HTMLElement {
    const button = make("button", { type: "button", class: "faith-row", "data-key": `f${faith.id}` });
    button.style.setProperty("--color", paletteColor(faith.color));
    if (depth > 1) button.style.setProperty("--indent", `${(depth - 1) * 14}px`);
    if (!isFaithAlive(faith, year)) button.classList.add("ended");
    const parent = depth === 0 && faith.parent ? store.faiths.get(faith.parent) : undefined;
    const sub = `${faithKind(faith.kind)} · ${faithDates(faith)}${parent && parent.id !== faith.id ? ` · branch of ${parent.name}` : ""}`;
    button.append(
      dot(paletteColor(faith.color)),
      make("span", { class: "faith-name" }, make("b", {}, faith.name), make("small", {}, sub)),
      make("small", { class: "faith-count" }, followers > 0 ? plural(followers, "follower") : "no followers"),
    );
    button.addEventListener("click", () => go({ kind: "faith", id: faith.id }));
    return button;
  }

  function renderList(followers: ReadonlyMap<number, number>, year: number): void {
    heading.textContent = "Faiths";
    const all = [...store.faiths.values()];
    const living = all.filter((faith) => isFaithAlive(faith, year)).length;
    const chips = make("div", { class: "chips", role: "tablist", "aria-label": "Faith kinds" });
    const filters: [number, string][] = [[-1, "All"], ...FAITH_KINDS.map((label, kind): [number, string] => [kind, label])];
    for (const [kind, label] of filters) {
      const chip = link(label, () => {
        kindFilter = kind;
        go({ kind: "list" });
      }, "chip");
      chip.setAttribute("role", "tab");
      chip.setAttribute("aria-selected", String(kindFilter === kind));
      chips.append(chip);
    }
    const list = all
      .filter((faith) => kindFilter < 0 || faith.kind === kindFilter)
      .sort((a, b) => (followers.get(b.id) ?? 0) - (followers.get(a.id) ?? 0) || a.foundedYear - b.foundedYear || a.id - b.id);
    const rows = list.map((faith) => faithRow(faith, followers.get(faith.id) ?? 0, year));
    const summary = all.length > 0
      ? make("p", { class: "caption faith-summary" }, `${plural(all.length, "faith")} · ${living} living in ${formatYear(year)}`)
      : null;
    const empty = kindFilter >= 0 && all.length > 0 ? "No faith of this kind yet." : NO_FAITHS_YET;
    refill(body, make("div", { class: "faith" }, chips, summary, ...(rows.length ? rows : [make("p", { class: "empty" }, empty)])));
  }

  function renderFaith(faith: Faith, followers: ReadonlyMap<number, number>, year: number, civs: Iterable<Civ>): void {
    heading.textContent = faith.name;
    const summary = summarizeFaith(faith, store.faiths, civs, year, followers);
    const back = link("‹ All faiths", () => go({ kind: "list" }), "back");
    const top = make(
      "div",
      { class: "faith-top" },
      dot(paletteColor(faith.color)),
      make(
        "div",
        { class: "faith-head" },
        make("h3", {}, faith.name),
        make("p", { class: "caption" }, `${faithKind(faith.kind)} · ${summary.living ? "Living" : "Ended"}`),
        faith.creed ? make("p", { class: "faith-creed" }, faith.creed) : null,
      ),
    );
    top.style.setProperty("--color", paletteColor(faith.color));

    const facts: HTMLElement[] = [];
    const fact = (label: string, ...value: (Node | string | null | false)[]) =>
      facts.push(make("div", { class: "fact" }, make("dt", { class: "label" }, label), make("dd", {}, ...value)));
    fact("Kind", faithKind(faith.kind));
    fact("Founded", formatYear(faith.foundedYear));
    fact("Ended", faith.endedYear === null ? "Still living" : formatYear(faith.endedYear));
    fact(
      "Followers",
      summary.followers > 0 ? formatPeople(summary.followers) : "No followers",
      make("span", { class: "caption" }, ` in ${formatYear(year)}`),
    );
    const founder = faith.founder ? store.persons.get(faith.founder) : undefined;
    if (founder) {
      const name = founder.house ? `${founder.name} ${founder.house}` : founder.name;
      fact("Founder", link(name, () => world.openPerson(founder.id)));
    }
    const culture = TRADITIONS[faith.culture]?.name;
    if (culture) fact("Culture", culture);
    const home = faith.holyRegion ? info.regions.find((region) => region.id === faith.holyRegion) : undefined;
    if (home) fact("Holy place", link(home.name, () => world.jumpTo(home.id)));
    const line = ancestryOf(store.faiths, faith.id);
    if (line.length > 0) {
      const chain: (Node | string)[] = [];
      line.forEach((ancestor, index) => {
        if (index > 0) chain.push(" › ");
        chain.push(link(ancestor.name, () => go({ kind: "faith", id: ancestor.id })));
      });
      fact(line.length === 1 ? "Parent" : "Lineage", ...chain);
    }

    const parts: (Node | null)[] = [back, top, facts.length > 0 ? make("dl", { class: "facts" }, ...facts) : null];
    parts.push(make("h4", {}, summary.branches.length > 0 ? `Branches and sects (${summary.branches.length})` : "Branches and sects"));
    if (summary.branches.length > 0) {
      parts.push(
        make(
          "div",
          { class: "faith-branches" },
          ...summary.branches.map((branch) => faithRow(branch.faith, followers.get(branch.faith.id) ?? 0, year, branch.depth)),
        ),
      );
    } else parts.push(make("p", { class: "empty" }, "No branches or sects."));

    const realms = summary.realms;
    const shownRealms = realms.slice(0, 8);
    parts.push(
      make(
        "div",
        { class: "faith-subhead" },
        make("h4", {}, "Main realms"),
        realms.length > 0 ? make("span", { class: "caption" }, plural(realms.length, "realm")) : null,
      ),
    );
    if (shownRealms.length > 0) {
      parts.push(
        make(
          "div",
          { class: "faith-realms" },
          ...shownRealms.map((civ) => {
            const button = make(
              "button",
              { type: "button", class: "faith-realm", "data-key": `civ-${civ.id}` },
              dot(civColor(civ)),
              make("span", { class: "who" }, make("b", {}, civ.name), make("small", {}, formatPeople(civ.population))),
            );
            button.style.setProperty("--color", civColor(civ));
            button.addEventListener("click", () => world.openCiv(civ.id));
            return button;
          }),
        ),
      );
      if (realms.length > shownRealms.length) {
        parts.push(make("p", { class: "hint" }, `And ${plural(realms.length - shownRealms.length, "more realm")}.`));
      }
    } else parts.push(make("p", { class: "empty" }, "No realm has taken it as its state faith."));
    refill(body, make("div", { class: "faith" }, ...parts));
  }

  function render(): void {
    const current = view;
    const year = current?.year ?? store.year;
    const followers = followersByFaith(current?.lands ?? EMPTY_LANDS);
    if (page.kind === "faith") {
      const faith = store.faiths.get(page.id);
      if (faith) renderFaith(faith, followers, year, current?.moment.civs.values() ?? store.civs.values());
      else {
        heading.textContent = "Faiths";
        refill(body, make("div", { class: "faith" }, link("‹ All faiths", () => go({ kind: "list" }), "back"), make("p", { class: "empty" }, "No record of this faith.")));
      }
    } else renderList(followers, year);
    drawnKey = dataKey();
    lastDraw = performance.now();
  }

  function dataKey(): string {
    const year = view?.year ?? store.year;
    return `${year}|${store.faiths.size}|${page.kind}|${page.kind === "faith" ? page.id : ""}|${kindFilter}`;
  }

  window.addEventListener("open-faith", (event) => {
    const detail = (event as CustomEvent<{ id?: number } | number>).detail;
    const id = typeof detail === "number" ? detail : detail?.id ?? 0;
    if (id && store.faiths.has(id)) show({ kind: "faith", id });
  });

  return {
    frame(_changes, now) {
      view = now;
      if (!open) return;
      if (dataKey() !== drawnKey && performance.now() - lastDraw > 700) {
        const at = body.scrollTop;
        render();
        body.scrollTop = at;
      }
    },
    key(key) {
      if (key !== "i") return false;
      if (open) world.panels.close();
      else show();
      return true;
    },
  };
}
