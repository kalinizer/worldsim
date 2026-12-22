import type { Folk } from "../contract";
import type { World } from "../feature";
import { dot, make, refill } from "../ui/dom";
import { paletteColor, plural } from "../ui/text";
import { formatYear } from "../year";
import "./language-tree.css";

/**
 * Pure helpers for the language family tree: turns the peoples in `store.folks`
 * into a cycle-safe forest and lays it out with time on the horizontal axis.
 */

/** Shown when the store has no peoples yet. */
export const NO_LANGUAGES_YET = "No tongue has yet been named.";

/** A plain list of peoples, or the store's own map. */
export type FolkSource = Iterable<Folk> | ReadonlyMap<number, Folk>;

export interface LanguageNode {
  readonly id: number;
  readonly folk: Folk;
  readonly name: string;
  /** The tongue this people speaks, falling back to its name. */
  readonly language: string;
  /** Resolved parent id, or null for a family root. */
  readonly parent: number | null;
  /** Child ids, oldest split first. */
  readonly children: readonly number[];
  /** 0 for a root. */
  readonly depth: number;
  readonly foundedYear: number;
  readonly endedYear: number | null;
}

export interface LanguageTree {
  readonly roots: readonly number[];
  readonly nodes: ReadonlyMap<number, LanguageNode>;
  /** Depth-first order, roots oldest first and siblings oldest first. */
  readonly order: readonly number[];
}

export interface LanguageSplit {
  readonly id: number;
  readonly parent: number | null;
  readonly year: number;
  readonly language: string;
  readonly name: string;
  readonly parentLanguage: string | null;
}

export interface LanguageFamily {
  readonly root: number;
  readonly name: string;
  readonly language: string;
  readonly color: number;
  /** Every language in this family. */
  readonly languages: number;
  /** Languages still spoken in `year`, or still alive when no year is given. */
  readonly living: number;
  readonly foundedYear: number;
  /** Latest split year in the family. */
  readonly lastSplitYear: number;
}

export interface LanguageLayoutOptions {
  /** Total width of the drawing, default 320. */
  width?: number;
  /** Vertical distance between rows, default 24. */
  rowHeight?: number;
  /** Space at each edge, default 12. */
  padding?: number;
  /** Left edge of the time scale. Defaults to the oldest language. */
  minYear?: number;
  /** Right edge of the time scale. Defaults to the newest split. */
  maxYear?: number;
}

export interface LanguagePoint {
  readonly x: number;
  readonly y: number;
}

export interface LanguageBox extends LanguagePoint {
  readonly id: number;
  readonly row: number;
  readonly depth: number;
  readonly year: number;
}

export interface LanguageEdge {
  readonly parent: number;
  readonly child: number;
  readonly from: LanguagePoint;
  readonly to: LanguagePoint;
  /** An elbow SVG path from the parent to the child. */
  readonly path: string;
}

export interface LanguageLayout {
  readonly width: number;
  readonly height: number;
  readonly minYear: number;
  readonly maxYear: number;
  readonly boxes: readonly LanguageBox[];
  readonly byId: ReadonlyMap<number, LanguageBox>;
  readonly edges: readonly LanguageEdge[];
}

/** The name shown for a people's tongue. */
export function languageOf(folk: Pick<Folk, "id" | "name" | "language">): string {
  const language = folk.language.trim();
  if (language) return language;
  const name = folk.name.trim();
  if (name) return name;
  return `Language ${folk.id}`;
}

/** Was this language spoken during `year`? End years are exclusive, like sites. */
export function isSpokenAt(folk: Pick<Folk, "foundedYear" | "endedYear">, year: number): boolean {
  return folk.foundedYear <= year && (folk.endedYear === null || folk.endedYear > year);
}

function collect(source: FolkSource): Folk[] {
  const byId = new Map<number, Folk>();
  for (const entry of source as Iterable<Folk | readonly [number, Folk]>) {
    const folk = Array.isArray(entry) ? (entry[1] as Folk) : (entry as Folk);
    byId.set(folk.id, folk);
  }
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

/**
 * Turns parent links into a forest. Missing, self and cyclic links become a root
 * instead; in a cycle the smallest id is cut so input order never matters.
 */
function resolveParents(byId: ReadonlyMap<number, Folk>): Map<number, number | null> {
  const parents = new Map<number, number | null>();
  for (const [id, folk] of byId) {
    const candidate = folk.parent;
    parents.set(id, candidate !== id && candidate !== 0 && byId.has(candidate) ? candidate : null);
  }
  const done = new Set<number>();
  for (const start of byId.keys()) {
    if (done.has(start)) continue;
    const path: number[] = [];
    const seenAt = new Map<number, number>();
    let current: number | null = start;
    while (current !== null && !done.has(current)) {
      const at = seenAt.get(current);
      if (at !== undefined) {
        const cycle = path.slice(at);
        let cut = cycle[0]!;
        for (const member of cycle) if (member < cut) cut = member;
        parents.set(cut, null);
        break;
      }
      seenAt.set(current, path.length);
      path.push(current);
      current = parents.get(current) ?? null;
    }
    for (const id of path) done.add(id);
  }
  return parents;
}

/** Builds the language family forest from the store's peoples. */
export function buildLanguageTree(source: FolkSource): LanguageTree {
  const folks = collect(source);
  const byId = new Map<number, Folk>();
  for (const folk of folks) byId.set(folk.id, folk);
  const parents = resolveParents(byId);
  const childMap = new Map<number, number[]>();
  const rootIds: number[] = [];
  for (const folk of folks) {
    const parent = parents.get(folk.id) ?? null;
    if (parent === null) {
      rootIds.push(folk.id);
    } else {
      let list = childMap.get(parent);
      if (!list) {
        list = [];
        childMap.set(parent, list);
      }
      list.push(folk.id);
    }
  }
  const byTime = (a: number, b: number): number => {
    const first = byId.get(a)!;
    const second = byId.get(b)!;
    return first.foundedYear - second.foundedYear || a - b;
  };
  rootIds.sort(byTime);
  for (const list of childMap.values()) list.sort(byTime);

  const nodes = new Map<number, LanguageNode>();
  const order: number[] = [];
  const stack: { id: number; parent: number | null; depth: number }[] = [];
  for (let i = rootIds.length - 1; i >= 0; i--) stack.push({ id: rootIds[i]!, parent: null, depth: 0 });
  while (stack.length > 0) {
    const item = stack.pop()!;
    if (nodes.has(item.id)) continue;
    const folk = byId.get(item.id)!;
    const children = childMap.get(item.id) ?? [];
    nodes.set(item.id, {
      id: item.id,
      folk,
      name: folk.name,
      language: languageOf(folk),
      parent: item.parent,
      children,
      depth: item.depth,
      foundedYear: folk.foundedYear,
      endedYear: folk.endedYear,
    });
    order.push(item.id);
    for (let i = children.length - 1; i >= 0; i--) stack.push({ id: children[i]!, parent: item.id, depth: item.depth + 1 });
  }
  return { roots: rootIds, nodes, order };
}

/** The tree as it stood in `year`: only splits that had already happened. Dead branches stay, for context. */
export function treeAt(tree: LanguageTree, year: number): LanguageTree {
  const shown: Folk[] = [];
  for (const id of tree.order) {
    const node = tree.nodes.get(id)!;
    if (node.foundedYear <= year) shown.push(node.folk);
  }
  return buildLanguageTree(shown);
}

/** Every origin and split, oldest first. A split is a node with a parent; its year is its founding. */
export function splitEvents(tree: LanguageTree): LanguageSplit[] {
  return [...tree.nodes.values()]
    .sort((a, b) => a.foundedYear - b.foundedYear || a.id - b.id)
    .map((node): LanguageSplit => {
      const parent = node.parent === null ? undefined : tree.nodes.get(node.parent);
      return {
        id: node.id,
        parent: node.parent,
        year: node.foundedYear,
        language: node.language,
        name: node.name,
        parentLanguage: parent ? parent.language : null,
      };
    });
}

/** One entry per root family, in the tree's root order. */
export function languageFamilies(tree: LanguageTree, year?: number): LanguageFamily[] {
  const out: LanguageFamily[] = [];
  for (const rootId of tree.roots) {
    const root = tree.nodes.get(rootId);
    if (!root) continue;
    let languages = 0;
    let living = 0;
    let lastSplitYear = root.foundedYear;
    const stack = [rootId];
    while (stack.length > 0) {
      const node = tree.nodes.get(stack.pop()!);
      if (!node) continue;
      languages++;
      if (year === undefined ? node.endedYear === null : isSpokenAt(node, year)) living++;
      if (node.foundedYear > lastSplitYear) lastSplitYear = node.foundedYear;
      for (const child of node.children) stack.push(child);
    }
    out.push({
      root: rootId,
      name: root.name,
      language: root.language,
      color: root.folk.color,
      languages,
      living,
      foundedYear: root.foundedYear,
      lastSplitYear,
    });
  }
  return out;
}

const round2 = (value: number): number => Math.round(value * 100) / 100;
const num = (value: number): string => String(round2(value));

/**
 * Lays the tree out with time on the x axis and one row per leaf. Parents sit
 * between their first and last child; siblings keep their oldest-first order.
 */
export function layoutLanguageTree(tree: LanguageTree, options: LanguageLayoutOptions = {}): LanguageLayout {
  const width = Number.isFinite(options.width) && options.width! > 0 ? options.width! : 320;
  const rowHeight = Number.isFinite(options.rowHeight) && options.rowHeight! > 0 ? options.rowHeight! : 24;
  const wantedPadding = Number.isFinite(options.padding) && options.padding! >= 0 ? options.padding! : 12;
  const padding = Math.min(wantedPadding, width / 2);

  let dataMin = Infinity;
  let dataMax = -Infinity;
  for (const id of tree.order) {
    const node = tree.nodes.get(id);
    if (!node) continue;
    if (node.foundedYear < dataMin) dataMin = node.foundedYear;
    if (node.foundedYear > dataMax) dataMax = node.foundedYear;
  }
  const minYear = Number.isFinite(options.minYear) ? options.minYear! : Number.isFinite(dataMin) ? dataMin : 0;
  const maxYear = Number.isFinite(options.maxYear) ? Math.max(minYear, options.maxYear!) : Number.isFinite(dataMax) ? Math.max(minYear, dataMax) : minYear;
  const yearSpan = maxYear - minYear;
  const xSpan = Math.max(0, width - padding * 2);
  const xAt = (year: number): number => {
    const t = yearSpan === 0 ? 0.5 : Math.min(1, Math.max(0, (year - minYear) / yearSpan));
    return padding + t * xSpan;
  };

  const rows = new Map<number, number>();
  let leafRow = 0;
  for (const id of tree.order) {
    const node = tree.nodes.get(id);
    if (node && node.children.length === 0) rows.set(id, leafRow++);
  }
  for (let i = tree.order.length - 1; i >= 0; i--) {
    const node = tree.nodes.get(tree.order[i]!);
    if (!node || node.children.length === 0) continue;
    const first = rows.get(node.children[0]!) ?? 0;
    const last = rows.get(node.children[node.children.length - 1]!) ?? first;
    rows.set(node.id, (first + last) / 2);
  }

  const boxes: LanguageBox[] = [];
  const byId = new Map<number, LanguageBox>();
  for (const id of tree.order) {
    const node = tree.nodes.get(id);
    if (!node) continue;
    const row = rows.get(id) ?? 0;
    const box: LanguageBox = {
      id,
      x: round2(xAt(node.foundedYear)),
      y: round2(padding + row * rowHeight),
      row,
      depth: node.depth,
      year: node.foundedYear,
    };
    boxes.push(box);
    byId.set(id, box);
  }

  const edges: LanguageEdge[] = [];
  for (const id of tree.order) {
    const node = tree.nodes.get(id);
    if (!node || node.parent === null) continue;
    const from = byId.get(node.parent);
    const to = byId.get(id);
    if (!from || !to) continue;
    const midX = round2(from.x + (to.x - from.x) / 2);
    edges.push({
      parent: node.parent,
      child: id,
      from: { x: from.x, y: from.y },
      to: { x: to.x, y: to.y },
      path: `M${num(from.x)} ${num(from.y)} H${num(midX)} V${num(to.y)} H${num(to.x)}`,
    });
  }

  const height = round2(padding * 2 + Math.max(0, leafRow - 1) * rowHeight);
  return { width, height, minYear, maxYear, boxes, byId, edges };
}

/** 0464: where a people's life sits on the world's time line, as left and width percentages. */
export function lifeSpan(founded: number, ended: number | null, start: number, now: number): { left: number; width: number } {
  const total = Math.max(1, now - start);
  const from = Math.min(Math.max(founded, start), now);
  const to = Math.min(ended ?? now, now);
  const left = ((from - start) / total) * 100;
  return { left, width: Math.max(0.5, ((to - from) / total) * 100) };
}

/** One language in a family view. */
export interface LanguageMember {
  readonly id: number;
  readonly language: string;
  readonly year: number;
  readonly parent: string | null;
  readonly living: boolean;
}

/** A root family and every language in it, depth first. */
export interface LanguageFamilyView {
  readonly family: LanguageFamily;
  readonly members: readonly LanguageMember[];
}

/** The root families of `tree`, each with its languages in the tree's depth-first order, dead branches kept for context. */
export function languageFamilyViews(tree: LanguageTree, year?: number): LanguageFamilyView[] {
  const views: LanguageFamilyView[] = [];
  for (const family of languageFamilies(tree, year)) {
    const members: LanguageMember[] = [];
    const stack = [family.root];
    while (stack.length > 0) {
      const node = tree.nodes.get(stack.pop()!);
      if (!node) continue;
      const parent = node.parent === null ? undefined : tree.nodes.get(node.parent);
      members.push({
        id: node.id,
        language: node.language,
        year: node.foundedYear,
        parent: parent ? parent.language : null,
        living: year === undefined ? node.endedYear === null : isSpokenAt(node, year),
      });
      for (let i = node.children.length - 1; i >= 0; i--) stack.push(node.children[i]!);
    }
    views.push({ family, members });
  }
  return views;
}

const NS = "http://www.w3.org/2000/svg";
const ROW = 24;
let panelCount = 0;

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string> = {}): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  return node;
}

/**
 * A collapsible "Language families" section for a side panel: the tree drawn
 * with time across, and one list per family beneath it. Reads the store only.
 */
export function languageSection(world: World, title = "Language families"): { element: HTMLDetailsElement; update(): void } {
  const { store } = world;
  const id = `language-tree-${++panelCount}`;
  const count = make("span", { class: "language-count" });
  const asOf = make("p", { class: "language-as-of caption" });
  const frame = make("div", { class: "language-frame" });
  const keys = make(
    "p",
    { class: "language-keys caption" },
    make("span", {}, make("i", { class: "language-key living", "aria-hidden": "true" }), "Still spoken"),
    make("span", {}, make("i", { class: "language-key dead", "aria-hidden": "true" }), "No longer spoken"),
  );
  const parts = make("div", { class: "language-parts" });
  const caption = make("p", { class: "language-caption caption" }, "Each line is a tongue. A split is a tongue that grew out of its parent.");
  const empty = make("p", { class: "language-empty" }, NO_LANGUAGES_YET);
  const element = make("details", { class: "language-section", "data-key": "languages" }, make("summary", {}, title, count), asOf, empty, frame, keys, parts, caption);

  function draw(full: LanguageTree, year: number): void {
    const tree = treeAt(full, year);
    const width = Math.max(260, Math.floor(Math.min(frame.clientWidth || 260, 320)));
    const layout = layoutLanguageTree(tree, { width, rowHeight: ROW });
    const chart = svg("svg", {
      id: `${id}-chart`,
      class: "language-svg",
      width: String(layout.width),
      height: String(layout.height),
      viewBox: `0 0 ${layout.width} ${layout.height}`,
      role: "img",
      "aria-label": `Languages by year of first split, as of ${formatYear(year)}`,
    });
    for (const edge of layout.edges) chart.append(svg("path", { class: "language-edge", d: edge.path }));
    for (const nodeId of tree.order) {
      const node = tree.nodes.get(nodeId);
      const point = layout.byId.get(nodeId);
      if (!node || !point) continue;
      const alive = isSpokenAt(node, year);
      const mark = svg("circle", { cx: String(point.x), cy: String(point.y), r: "3", class: alive ? "language-mark" : "language-mark dead" });
      mark.style.setProperty("--color", paletteColor(node.folk.color));
      chart.append(mark);
    }
    refill(frame, chart);
  }

  function apply(tree: LanguageTree, year: number): void {
    const views = languageFamilyViews(tree, year);
    count.textContent = views.length ? ` ${views.length}` : "";
    asOf.hidden = !views.length;
    empty.hidden = views.length > 0;
    frame.hidden = !views.length;
    keys.hidden = !views.length;
    if (!views.length) {
      refill(parts);
      return;
    }
    asOf.textContent = `As of ${formatYear(year)}`;
    refill(
      parts,
      ...views.map(({ family, members }) => {
        const color = paletteColor(family.color);
        const row = make("div", { class: "language-family", "data-family": `f${family.root}` });
        row.style.setProperty("--color", color);
        row.append(
          make(
            "div",
            { class: "language-head" },
            dot(color, "language-dot"),
            make("b", { class: "language-root" }, family.language),
            make("span", { class: "caption language-stat" }, `${plural(family.languages, "language")} · ${family.living} spoken`),
          ),
        );
        for (const member of members) {
          const item = make(
            "p",
            { class: member.living ? "language-row" : "language-row dead", "data-language": `l${member.id}` },
            make("span", { class: "language-name" }, member.language),
            member.parent ? make("span", { class: "caption language-from" }, `from ${member.parent}`) : null,
            make("span", { class: "caption language-year" }, `${formatYear(member.year)}${member.living ? "" : " · gone"}`),
          );
          row.append(item);
        }
        return row;
      }),
    );
  }

  function update(): void {
    const year = store.year;
    const tree = buildLanguageTree(store.folks);
    apply(tree, year);
    if (element.open) draw(tree, year);
  }

  element.addEventListener("toggle", () => {
    if (element.open) draw(buildLanguageTree(store.folks), store.year);
    else refill(frame);
  });
  if ("ResizeObserver" in window) {
    // The side panel can change width at 700 px; redraw the chart to fit it.
    new ResizeObserver(() => {
      if (element.open) draw(buildLanguageTree(store.folks), store.year);
    }).observe(frame);
  }
  update();
  return { element, update };
}
