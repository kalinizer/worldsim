import { expect, test } from "vitest";
import type { Changes, Folk } from "../src/contract";
import { Store } from "../src/store";
import type { World } from "../src/feature";
import { buildLanguageTree, languageFamilyViews, languageOf, layoutLanguageTree, treeAt } from "../src/features/language-tree";
import { setUp } from "../src/features/people";

const folk = (id: number, over: Partial<Folk> = {}): Folk => ({
  id, name: `Folk${id}`, language: `Tongue${id}`, culture: 0, parent: 0, color: 1, foundedYear: 0, endedYear: null, ...over,
});

const changes = (folks: Folk[], year: number): Changes => ({
  year, civs: [], settlements: [], events: [], faiths: [], folks, persons: [], routes: [], sites: [], blocs: [], stats: [], battles: [],
  climate: { temperature: 0, era: 0, warming: 0 },
});

/** A small DOM stub: the language section is the only feature under test, so it only needs make(), a click and a text walk. */
class Node {
  readonly tag: string;
  readonly attributes = new Map<string, string>();
  readonly children: (Node | string)[] = [];
  readonly listeners = new Map<string, (() => void)[]>();
  parent: Node | null = null;
  hidden = false;
  open = false;
  textContent = "";
  content = "";
  scrollTop = 0;
  clientWidth = 300;
  readonly dataset: Record<string, string> = {};
  readonly style = { setProperty: () => {} };

  readonly #classes = new Set<string>();

  constructor(tag: string) {
    this.tag = tag;
  }

  get className(): string {
    return [...this.#classes].join(" ");
  }

  get text(): string {
    return this.content || this.textContent;
  }

  set text(value: string) {
    this.textContent = value;
    this.content = value;
  }

  set className(value: string) {
    this.#classes.clear();
    for (const name of value.split(/\s+/)) if (name) this.#classes.add(name);
  }

  get classList() {
    return {
      add: (...names: string[]) => names.forEach((name) => this.#classes.add(name)),
      remove: (...names: string[]) => names.forEach((name) => this.#classes.delete(name)),
      toggle: (name: string, on?: boolean) => ((on ?? !this.#classes.has(name)) ? this.#classes.add(name) : this.#classes.delete(name)),
      contains: (name: string) => this.#classes.has(name),
    };
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
    if (name === "hidden") this.hidden = true;
    if (name === "class") this.className = value;
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  append(...nodes: (Node | string)[]): void {
    for (const node of nodes) {
      if (typeof node !== "string") node.parent = this;
      this.children.push(node);
    }
  }

  replaceChildren(...nodes: (Node | string)[]): void {
    this.children.length = 0;
    this.append(...nodes);
  }

  addEventListener(type: string, listener: () => void): void {
    const list = this.listeners.get(type);
    if (list) list.push(listener);
    else this.listeners.set(type, [listener]);
  }

  dispatch(type: string): void {
    for (const listener of this.listeners.get(type) ?? []) listener();
  }

  contains(node: unknown): boolean {
    return node === this;
  }

  walk(): Node[] {
    return this.children.flatMap((child) => (typeof child === "string" ? [] : [child, ...child.walk()]));
  }
}

const textOf = (node: Node): string => node.children.map((child) => (typeof child === "string" ? child : textOf(child))).join("");

/** Elements that are visible: the start of a tree minus the hidden branches. */
const shown = (node: Node): string => (node.hidden ? "" : node.children.map((child) => (typeof child === "string" ? child : shown(child))).join(""));

function openPeople(folks: Folk[], year: number) {
  const env = globalThis as unknown as { document?: unknown; window?: unknown; HTMLElement?: unknown; HTMLInputElement?: unknown };
  const previous = { document: env.document, window: env.window, HTMLElement: env.HTMLElement, HTMLInputElement: env.HTMLInputElement };
  const document = {
    createElement: (tag: string) => new Node(tag),
    createElementNS: (_ns: string, tag: string) => new Node(tag),
    body: new Node("body"),
    activeElement: null as unknown,
  };
  const window = { addEventListener: () => {}, dispatchEvent: () => true };
  env.document = document;
  env.window = window;
  env.HTMLElement = Node;
  env.HTMLInputElement = class extends Node {};
  const store = new Store();
  store.apply(changes(folks, year));
  const tools = new Map<string, () => void>();
  let openPanel: Node | null = null;
  let onClose: (() => void) | null = null;
  const panels = {
    current: () => openPanel,
    make(id: string, title: string) {
      const panel = new Node("section");
      panel.setAttribute("id", id);
      panel.hidden = true;
      const heading = new Node("h2");
      heading.text = title;
      const body = new Node("div");
      panel.append(heading, body);
      document.body.append(panel);
      return { panel, heading, body };
    },
    open(panel: Node, close?: () => void) {
      openPanel = panel;
      onClose = close ?? null;
      panel.hidden = false;
    },
    close() {
      if (openPanel) openPanel.hidden = true;
      openPanel = null;
      onClose?.();
      onClose = null;
    },
  };
  const world = {
    store,
    info: { regions: [] },
    panels,
    addTool: (label: string, _key: string, _path: string, press: () => void) => {
      tools.set(label, press);
      return new Node("button");
    },
    openCiv: () => {},
    openCity: () => {},
    openPerson: () => {},
    showEvent: () => {},
    jumpTo: () => {},
    speed: () => "paused",
    setSpeed: () => {},
    showPast: () => {},
    askCity: () => Promise.resolve(null),
    askCiv: () => Promise.resolve(null),
    loaded: null,
    pickPlace: () => Promise.resolve(null),
  } as unknown as World;
  const featureRef = setUp(world);
  tools.get("People")!();
  const panel = openPanel!;
  const section = panel.walk().find((node) => node.tag === "details")!;
  return {
    store,
    panel,
    section,
    tools,
    feature: featureRef,
    restore() {
      env.document = previous.document;
      env.window = previous.window;
      env.HTMLElement = previous.HTMLElement;
      env.HTMLInputElement = previous.HTMLInputElement;
    },
  };
}

test("the people panel shows a collapsible language tree built from the store's peoples", () => {
  const peoples = [
    folk(1, { name: "River Folk", language: "Old Tongue", color: 3, foundedYear: -200 }),
    folk(2, { parent: 1, name: "Hill Folk", language: "Hill Speech", color: 3, foundedYear: -100 }),
    folk(3, { parent: 1, name: "Sea Folk", language: "Sea Speech", color: 3, foundedYear: 10 }),
    folk(4, { parent: 2, name: "Far Folk", language: "", color: 5, foundedYear: 25, endedYear: 40 }),
    folk(5, { name: "", language: "  ", color: 7, foundedYear: 0 }),
  ];
  const page = openPeople(peoples, 30);
  try {
    // The panel exposes the module's tree: one section, a native disclosure, in the document.
    expect(page.section.parent).not.toBeNull();
    expect(page.section.tag).toBe("details");
    expect(page.section.getAttribute("data-key")).toBe("languages");
    expect(page.section.hidden).toBe(false);
    const summary = page.section.children[0] as Node;
    expect(summary.tag).toBe("summary");
    expect(textOf(summary)).toContain("Language families");

    // Every language in the list comes from buildLanguageTree + languageFamilyViews.
    const tree = treeAt(buildLanguageTree(page.store.folks), 30);
    const views = languageFamilyViews(tree, 30);
    expect(views.map((view) => view.family.language)).toEqual(["Old Tongue", "Language 5"]);
    expect(views[0]!.family.languages).toBe(4);
    // Far Folk ended in 40, so at 30 all four languages are still spoken and only the dead list marks it.
    expect(views[0]!.family.living).toBe(4);
    const asOf = page.section.walk().find((node) => node.className.split(" ").includes("language-as-of"))!;
    expect(asOf.hidden).toBe(false);
    expect(asOf.text).toBe("As of 30 CE");
    expect(page.section.walk().find((node) => node.className.includes("language-empty"))!.hidden).toBe(true);
    for (const view of views) {
      for (const member of view.members) expect(textOf(page.section)).toContain(member.language);
    }
    // The stored language falls back to the people's name, then to a label.
    expect(languageOf(page.store.folks.get(4)!)).toBe("Far Folk");
    expect(languageOf(page.store.folks.get(5)!)).toBe("Language 5");
    expect(textOf(page.section)).toContain("4 languages · 4 spoken");
    const rows = page.section.walk().filter((node) => node.className.includes("language-row"));
    expect(rows.map((row) => textOf(row))).toEqual(expect.arrayContaining([expect.stringContaining("from Old Tongue")]));

    // Opening the disclosure draws the layout as SVG, one mark per language and one edge per split.
    const frame = page.section.walk().find((node) => node.className.includes("language-frame"))!;
    page.section.open = true;
    page.section.hidden = false;
    frame.hidden = false;
    page.section.dispatch("toggle");
    const layout = layoutLanguageTree(tree, { width: 300, rowHeight: 24 });
    const svg = frame.walk().find((node) => node.tag === "svg")!;
    expect(svg.getAttribute("role")).toBe("img");
    expect(svg.getAttribute("viewBox")).toBe(`0 0 ${layout.width} ${layout.height}`);
    const marks = frame.walk().filter((node) => node.tag === "circle");
    expect(marks).toHaveLength(layout.boxes.length);
    expect(marks.map((mark) => mark.getAttribute("cx"))).toEqual(layout.boxes.map((box) => String(box.x)));
    expect(frame.walk().filter((node) => node.tag === "path")).toHaveLength(layout.edges.length);
    // Closing it again drops the drawing.
    page.section.open = false;
    page.section.dispatch("toggle");
    expect(frame.walk()).toHaveLength(0);

    // A later year from the worker reaches the section: Far Folk has died and the tree redraws on demand.
    page.store.apply(changes([], 50));
    const atFifty = treeAt(buildLanguageTree(page.store.folks), 50);
    expect(languageFamilyViews(atFifty, 50)[0]!.family.living).toBe(3);
    page.section.open = true;
    page.section.dispatch("toggle");
    const dead = frame.walk().filter((node) => node.tag === "circle").map((node) => node.className);
    expect(dead.filter((name) => name.includes("dead"))).toHaveLength(1);
    // Closing and reopening the panel re-renders the list, and the section follows the new year.
    page.tools.get("People")!();
    page.tools.get("People")!();
    const asOfAgain = page.section.walk().find((node) => node.className.split(" ").includes("language-as-of"))!;
    expect(asOfAgain.text).toBe("As of 50 CE");
  } finally {
    page.restore();
  }
});

test("the language section says so plainly when there are no peoples yet", () => {
  const page = openPeople([], -3000);
  try {
    const empty = page.section.walk().find((node) => node.className.includes("language-empty"))!;
    expect(empty.hidden).toBe(false);
    expect(shown(page.section)).toContain("No tongue has yet been named.");
    expect(shown(page.section)).not.toContain("Still spoken");
    expect(page.section.walk().filter((node) => node.tag === "svg")).toHaveLength(0);
  } finally {
    page.restore();
  }
});

test("the language tree is styled from the palette variables only", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../src/features/language-tree.css", import.meta.url), "utf8");
  expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  expect(css).not.toMatch(/rgba?\(/);
  for (const name of ["--brass", "--border", "--surface", "--text-primary", "--text-secondary", "--text-muted", "--sans", "--serif"]) {
    expect(css).toContain(`var(${name}`);
  }
});
