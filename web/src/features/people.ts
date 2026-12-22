import type { Person } from "../contract";
import { armsIcon } from "../ui/coat-of-arms";
import type { Feature, World } from "../feature";
import { make, refill } from "../ui/dom";
import { civColor, eventText, plainText, plural } from "../ui/text";
import { CIV_COLORS } from "../map/palette";
import { formatYear } from "../year";
import { portrait } from "../sprites/face";
import {
  ageOf, buildTree, fullName, kindName, NO_ONE_YET, NO_RULERS_YET, noteSentence, PAGE, PeopleIndex, reignText, reignYears, type HouseRow,
} from "./people-logic";
import { PERSON_KINDS } from "../ui/text";
import { languageSection } from "./language-tree";
import "./people.css";

const ICON = "M9 8a2.6 2.6 0 1 0 0-5.2A2.6 2.6 0 0 0 9 8zM3.5 15.5c.4-3 2.5-4.7 5.5-4.7s5.1 1.7 5.5 4.7";
const SLOT = 52;
const ROW = 76;

type Tab = "now" | "great" | "houses";
type Page = { kind: "list" } | { kind: "person"; id: number } | { kind: "house"; name: string };

/** Rulers, families and great people. */
export function setUp(world: World): Feature {
  const { store } = world;
  const index = new PeopleIndex();
  let page: Page = { kind: "list" };
  let tab: Tab = "now";
  let kindFilter = -1;
  let query = "";
  let shown = PAGE;
  let year = store.year;
  let drawnKey = "";
  let open = false;
  let lastDraw = 0;
  const eventCache = new Map<number, { scanned: number; found: number[] }>();

  const look = (person: Person) => {
    const civ = store.civs.get(person.civ);
    return {
      id: person.id, parent: person.parent, kind: person.kind, age: ageOf(person, year), civAge: civ?.age ?? 0,
      folk: civ?.folk ?? 0, color: CIV_COLORS[civ?.color ?? 0] ?? CIV_COLORS[0],
    };
  };
  const face = (person: Person, size = 44) => portrait(look(person), size);

  const { panel, body, heading } = world.panels.make("people-panel", "People");
  const tool = world.addTool("People", "p", ICON, () => (open ? world.panels.close() : show()));
  const languages = languageSection(world);
  let languagesKey = "";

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

  const link = (label: string, press: () => void, className = "link") => {
    const button = make("button", { type: "button", class: className }, label);
    button.addEventListener("click", press);
    return button;
  };
  const civLine = (id: number) => {
    const civ = store.civs.get(id);
    const name = make("span", { class: "civ-name" }, civ ? civ.name : "Unknown realm");
    name.style.setProperty("--color", civColor(civ));
    return civ ? link(civ.name, () => world.openCiv(id), "link civ-link") : name;
  };
  const follow = (label: string, detail: { kind: string; name: string; civ: number }) => {
    const button = link(label, () => window.dispatchEvent(new CustomEvent("follow", { detail })), "follow");
    return button;
  };

  function personRow(person: Person, extra: string): HTMLElement {
    const civ = store.civs.get(person.civ);
    const button = make("button", { type: "button", class: "person-row", "data-key": `p${person.id}` });
    button.style.setProperty("--color", civColor(civ));
    const text = make("span", { class: "who" }, make("b", {}, fullName(person)), make("small", {}, extra));
    button.append(face(person), text);
    if (person.diedYear === null) button.classList.add("alive");
    button.addEventListener("click", () => go({ kind: "person", id: person.id }));
    return button;
  }

  // ---- Overview ----

  function renderList(): void {
    heading.textContent = "People";
    const tabs = make("div", { class: "chips", role: "tablist" });
    const names: [Tab, string][] = [["now", "Ruling now"], ["great", "Great people"], ["houses", "Great houses"]];
    for (const [id, label] of names) {
      const chip = link(label, () => { tab = id; shown = PAGE; query = ""; go({ kind: "list" }); }, "chip");
      chip.setAttribute("role", "tab");
      chip.setAttribute("aria-selected", String(tab === id && !query));
      tabs.append(chip);
    }
    const search = make("input", { type: "search", class: "search", placeholder: "Search names", "aria-label": "Search names", value: query });
    search.addEventListener("input", () => {
      query = search.value;
      shown = PAGE;
      renderResults(results);
    });
    const results = make("div", { class: "people-results" });
    refill(body, make("div", { class: "people" }, tabs, search, results, languages.element));
    syncLanguages();
    renderResults(results);
  }

  function renderResults(into: HTMLElement): void {
    if (query.trim()) return renderGreat(into, true);
    if (tab === "now") renderNow(into);
    else if (tab === "great") renderGreat(into, false);
    else renderHouses(into);
  }

  function renderNow(into: HTMLElement): void {
    const rows: HTMLElement[] = [];
    const realms = [...store.civs.values()].filter((civ) => civ.stage > 0 && civ.endedYear === null && civ.ruler && index.byId.has(civ.ruler));
    realms.sort((a, b) => b.population - a.population);
    for (const civ of realms) {
      const person = index.byId.get(civ.ruler)!;
      const reign = index.reigns.get(person.id);
      const years = reign ? reignYears(reign, year) : 0;
      const sub = `${civ.name} · age ${ageOf(person, year)}`;
      const row = personRow(person, sub);
      if (reign) row.append(make("small", { class: "reign" }, plainText(reignText(civ.name, years, true, reign.approx))));
      rows.push(row);
    }
    refill(into, ...(rows.length ? rows : [make("p", { class: "empty" }, store.year < 0 && index.size === 0 ? NO_ONE_YET : NO_RULERS_YET)]));
  }

  function renderGreat(into: HTMLElement, searching: boolean): void {
    const all = index.great(kindFilter, query);
    const chips = make("div", { class: "chips small" });
    for (const [i, label] of ["All", ...PERSON_KINDS].entries()) {
      const chip = link(label, () => { kindFilter = i - 1; shown = PAGE; renderResults(into); }, "chip");
      chip.setAttribute("aria-pressed", String(kindFilter === i - 1));
      chips.append(chip);
    }
    const list = all.slice(0, shown).map((person) => {
      const born = formatYear(person.bornYear);
      return personRow(person, `${kindName(person.kind)} · ${person.diedYear === null ? `born ${born}` : `${born} to ${formatYear(person.diedYear)}`}`);
    });
    const more = all.length > shown ? link(`Show more (${all.length - shown})`, () => { shown += PAGE; renderResults(into); }, "more") : null;
    refill(into, searching ? make("p", { class: "hint" }, `${plural(all.length, "match", "matches")}`) : null, chips, ...(list.length ? list : [make("p", { class: "empty" }, index.size === 0 ? NO_ONE_YET : "No one matches.")]), more);
  }

  function renderHouses(into: HTMLElement): void {
    const rows = index.houseRows(year);
    const items = rows.slice(0, shown).map((row: HouseRow) => {
      const civ = store.civs.get(row.civ);
      const [main, dark] = CIV_COLORS[civ?.color ?? 0] ?? CIV_COLORS[0];
      const button = make("button", { type: "button", class: "house-row", "data-key": `h${row.name}` },
        ...[armsIcon(row.name, main, dark)].filter((icon): icon is HTMLCanvasElement => icon !== null),
        make("b", {}, `House ${row.name}`),
        make("small", {}, `${civ?.name ?? "Unknown realm"} · ${plural(row.rulers, "ruler")} · ${formatYear(row.from)} to ${row.alive ? "now" : formatYear(row.to)}`));
      button.style.setProperty("--color", civColor(civ));
      button.addEventListener("click", () => go({ kind: "house", name: row.name }));
      return button;
    });
    const more = rows.length > shown ? link(`Show more (${rows.length - shown})`, () => { shown += PAGE; renderResults(into); }, "more") : null;
    refill(into, ...(items.length ? items : [make("p", { class: "empty" }, NO_ONE_YET)]), more);
  }

  // ---- One person ----

  function eventsOf(person: Person): number[] {
    const name = fullName(person);
    let entry = eventCache.get(person.id);
    if (!entry) eventCache.set(person.id, (entry = { scanned: 0, found: [] }));
    for (; entry.scanned < store.events.length; entry.scanned++) {
      if (plainText(store.events[entry.scanned]!.text).includes(name)) entry.found.push(entry.scanned);
    }
    return entry.found;
  }

  function renderPerson(id: number): void {
    const person = index.byId.get(id) ?? store.persons.get(id);
    const back = link("‹ All people", () => go({ kind: "list" }), "back");
    if (!person) {
      heading.textContent = "People";
      refill(body, make("div", { class: "people" }, back, make("p", { class: "empty" }, "No record of this person.")));
      return;
    }
    heading.textContent = fullName(person);
    const civ = store.civs.get(person.civ);
    const dead = person.diedYear !== null;
    const age = ageOf(person, year);
    const reign = index.reigns.get(person.id);
    const life = dead
      ? `Born ${formatYear(person.bornYear)}, died ${formatYear(person.diedYear!)}, aged ${age}.`
      : `Born ${formatYear(person.bornYear)}, now ${age} years old.`;
    const top = make("div", { class: "person-top" }, face(person, 96),
      make("div", {}, make("h3", {}, fullName(person)), make("p", { class: "kind" }, `${kindName(person.kind)} of `, civLine(person.civ)), make("p", {}, life)));
    top.style.setProperty("--color", civColor(civ));
    const parts: (Node | null)[] = [back, top];
    if (reign && civ) parts.push(make("p", { class: "reign-line" }, eventText(reignText(store.civs.get(reign.civ)?.name ?? civ.name, reignYears(reign, year), reign.to === null, reign.approx))));
    const note = noteSentence(person.note);
    if (note) parts.push(make("p", { class: "note" }, note));
    const kin = make("div", { class: "kin" });
    const relative = (label: string, other: number) => {
      const found = other ? index.byId.get(other) ?? store.persons.get(other) : undefined;
      if (found) kin.append(make("p", {}, `${label}: `, link(fullName(found), () => go({ kind: "person", id: found.id }))));
    };
    relative("Parent", person.parent);
    relative("Spouse", person.spouse);
    const kids = index.children.get(person.id) ?? [];
    if (kids.length) {
      const row = make("p", {}, "Children: ");
      for (const kid of kids) {
        const child = index.byId.get(kid)!;
        row.append(link(child.name, () => go({ kind: "person", id: kid })), " ");
      }
      kin.append(row);
    }
    parts.push(kin);
    const actions = make("div", { class: "actions" });
    if (person.house) {
      actions.append(link(`Family tree of House ${person.house}`, () => go({ kind: "house", name: person.house }), "chip"));
      actions.append(follow("Follow this family", { kind: "house", name: person.house, civ: person.civ }));
    }
    if (civ) actions.append(follow(`Follow ${civ.name}`, { kind: "civ", name: civ.name, civ: person.civ }));
    parts.push(actions);
    const found = eventsOf(person);
    parts.push(make("h4", {}, "In the chronicle"));
    if (found.length) {
      const list = make("ul", { class: "mentions" });
      for (const at of found.slice(-12).reverse()) {
        const event = store.events[at]!;
        const button = make("button", { type: "button" }, make("small", {}, formatYear(event.year)), eventText(event.text));
        button.addEventListener("click", () => world.showEvent(event));
        list.append(make("li", {}, button));
      }
      parts.push(list);
    } else parts.push(make("p", { class: "empty" }, "No chronicle entry names them yet."));
    refill(body, make("div", { class: "people" }, ...parts));
  }

  // ---- A house ----

  function houseArms(name: string, civ: number): HTMLCanvasElement | null {
    const [main, dark] = CIV_COLORS[store.civs.get(civ)?.color ?? 0] ?? CIV_COLORS[0];
    return armsIcon(name, main, dark);
  }

  function renderHouse(name: string): void {
    heading.textContent = `House ${name}`;
    const ids = index.houses.get(name) ?? [];
    const members = ids.map((id) => index.byId.get(id)!).filter(Boolean);
    const tree = buildTree(members, index.rulers);
    const w = tree.width * SLOT + 24;
    const h = tree.generations * ROW + 12;
    const holder = make("div", { class: "tree" });
    const inner = make("div", { class: "tree-inner" });
    inner.style.width = `${w}px`;
    inner.style.height = `${h}px`;
    const at = new Map(tree.nodes.map((n) => [n.id, n]));
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("width", String(w));
    svg.setAttribute("height", String(h));
    svg.setAttribute("class", "tree-lines");
    const cx = (x: number) => x * SLOT + SLOT / 2 + 6;
    for (const node of tree.nodes) {
      const up = at.get(node.parent);
      if (!up) continue;
      const path = document.createElementNS(NS, "path");
      const y1 = up.gen * ROW + 52;
      const y2 = node.gen * ROW + 4;
      const mid = (y1 + y2) / 2;
      path.setAttribute("d", `M${cx(up.x)} ${y1}V${mid}H${cx(node.x)}V${y2}`);
      svg.append(path);
    }
    inner.append(svg);
    for (const node of tree.nodes) {
      const person = index.byId.get(node.id)!;
      const cell = make("button", { type: "button", class: "node", title: `${fullName(person)}, ${formatYear(person.bornYear)}` });
      cell.style.left = `${cx(node.x) - 22}px`;
      cell.style.top = `${node.gen * ROW + 4}px`;
      cell.classList.toggle("alive", person.diedYear === null);
      cell.classList.toggle("ruler", node.ruler);
      cell.append(face(person, 44), make("small", {}, person.name));
      if (node.ruler) cell.append(make("i", { class: "crown", "aria-label": "Ruler" }, "♛"));
      cell.addEventListener("click", () => go({ kind: "person", id: person.id }));
      inner.append(cell);
    }
    holder.append(inner);
    const first = members[0];
    const rulers = members.filter((p) => index.rulers.has(p.id)).length;
    const parts: (Node | null)[] = [
      link("‹ All people", () => { tab = "houses"; go({ kind: "list" }); }, "back"),
      make("p", {}, ...[houseArms(name, first?.civ ?? 0)].filter((icon): icon is HTMLCanvasElement => icon !== null), `${plural(members.length, "person", "people")}, ${plural(rulers, "ruler")}.`),
      first ? make("div", { class: "actions" }, follow("Follow this family", { kind: "house", name, civ: first.civ })) : null,
      tree.collapsed ? make("p", { class: "hint" }, `${plural(tree.collapsed, "person", "people")} in branches without rulers are folded away.`) : null,
      members.length ? holder : make("p", { class: "empty" }, NO_ONE_YET),
    ];
    refill(body, make("div", { class: "people" }, ...parts));
  }

  /** Changes whenever the year or a people's name, tongue, colour or lifetime changes. */
  function languageKey(): string {
    let key = String(store.year);
    for (const folk of store.folks.values()) {
      key += `|${folk.id}:${folk.name}:${folk.language}:${folk.color}:${folk.foundedYear}:${folk.endedYear ?? ""}`;
    }
    return key;
  }

  /** Redraws the language section only when its data changed. */
  function syncLanguages(): void {
    const key = languageKey();
    if (key === languagesKey) return;
    languagesKey = key;
    languages.update();
  }

  function render(): void {
    if (page.kind === "person") renderPerson(page.id);
    else if (page.kind === "house") renderHouse(page.name);
    else renderList();
    drawnKey = `${index.version}|${year}|${store.events.length}`;
    lastDraw = performance.now();
  }

  world.openPerson = (id) => show({ kind: "person", id });

  return {
    key(key) {
      if (key !== "p") return false;
      if (open) world.panels.close();
      else show();
      return true;
    },
    frame(changes, now) {
      year = now.year;
      for (const person of changes ? changes.persons : store.persons.values()) index.add(person);
      for (const civ of changes ? changes.civs : store.civs.values()) {
        index.noteRuler(civ.id, civ.endedYear === null && civ.stage > 0 ? civ.ruler : 0, now.year, changes === null);
      }
      if (!open) return;
      const typing = document.activeElement instanceof HTMLInputElement && panel.contains(document.activeElement);
      const key = `${index.version}|${year}|${store.events.length}`;
      const quiet = performance.now() - lastDraw > 700 && !typing;
      if (key !== drawnKey && quiet) {
        const at = body.scrollTop;
        render();
        body.scrollTop = at;
      } else if (page.kind === "list" && languages.element.isConnected && quiet) {
        // The list stayed on screen; keep its language tree in step with the store.
        syncLanguages();
      }
    },
  };
}
