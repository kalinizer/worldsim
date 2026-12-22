import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { FromWorker } from "../src/contract";
import { initSync } from "../src/core-pkg/world_sim_core";
import { chronicleFileName, chronicleMarkdown, type BookSource } from "../src/features/chronicle-markdown";
import { SimHost } from "../src/sim-host";
import { Store } from "../src/store";

// ---- A tiny DOM, enough for the Chronicle panel ----------------------------------------------

class FakeNode {
  readonly children: FakeNode[] = [];
  parent: FakeNode | null = null;
  readonly listeners = new Map<string, ((event: unknown) => void)[]>();
}

class FakeElement extends FakeNode {
  readonly tag: string;
  readonly attributes = new Map<string, string>();
  readonly styleValues = new Map<string, string>();
  readonly style = { setProperty: (name: string, value: string) => void this.styleValues.set(name, value) };
  #text = "";
  value = "";
  get textContent(): string {
    return this.#text + this.children.map((child) => (child instanceof FakeElement ? child.textContent : "")).join("");
  }
  set textContent(value: string) {
    this.#text = value;
    this.children.length = 0;
  }
  hidden = false;
  scrollTop = 0;
  clientHeight = 0;
  scrollHeight = 0;
  readonly dataset: Record<string, string> = {};
  constructor(tag: string) {
    super();
    this.tag = tag;
  }
  get lastElementChild(): FakeElement | null {
    return (this.children[this.children.length - 1] as FakeElement | undefined) ?? null;
  }
  get childElementCount(): number {
    return this.children.length;
  }
  addEventListener(type: string, fn: (event: unknown) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
    if (name.startsWith("data-")) this.dataset[name.slice(5)] = value;
    if (name === "hidden") this.hidden = true;
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  // `href` and `download` are plain properties on an anchor, not attributes.
  get href(): string {
    return this.attributes.get("href") ?? "";
  }
  set href(value: string) {
    this.attributes.set("href", value);
  }
  get download(): string {
    return this.attributes.get("download") ?? "";
  }
  set download(value: string) {
    this.attributes.set("download", value);
  }
  append(...nodes: (FakeNode | string)[]): void {
    for (const node of nodes) {
      const child = typeof node === "string" ? textNode(node) : node;
      child.parent = this;
      this.children.push(child);
    }
  }
  prepend(...nodes: FakeNode[]): void {
    for (const node of nodes) node.parent = this;
    this.children.unshift(...nodes);
  }
  replaceChildren(...nodes: FakeNode[]): void {
    this.children.length = 0;
    this.append(...nodes);
  }
  remove(): void {
    if (!this.parent) return;
    const at = this.parent.children.indexOf(this);
    if (at >= 0) this.parent.children.splice(at, 1);
    this.parent = null;
  }
  contains(node: FakeNode): boolean {
    for (let at: FakeNode | null = node; at; at = at.parent) if (at === this) return true;
    return false;
  }
  closest(selector: string): FakeElement | null {
    const cls = selector.slice(1);
    for (let at: FakeNode | null = this; at; at = at.parent) {
      if (at instanceof FakeElement && (at.attributes.get("class") ?? "").split(/\s+/).includes(cls)) return at;
    }
    return null;
  }
  querySelector(selector: string): FakeElement | null {
    return this.#walk(selector)[0] ?? null;
  }
  querySelectorAll(selector: string): FakeElement[] {
    return this.#walk(selector);
  }
  #walk(selector: string): FakeElement[] {
    const found: FakeElement[] = [];
    const visit = (el: FakeElement) => {
      for (const child of el.children) {
        if (!(child instanceof FakeElement)) continue;
        if (matches(child, selector)) found.push(child);
        visit(child);
      }
    };
    visit(this);
    return found;
  }
  focus(): void {
    fakeDoc.activeElement = this;
  }
  click(): void {
    if (this.tag === "a") {
      // The real anchor downloads when clicked: record the file it pointed at (`href` and `download` are properties).
      const url = this.getAttribute("href") ?? "";
      const blob = savedBlobs.get(url);
      if (blob) created.push({ name: this.getAttribute("download") ?? "", url, blob });
      return;
    }
    for (const fn of this.listeners.get("click") ?? []) fn({ target: this });
  }
  scrollIntoView(): void {}
}

function textNode(value: string): FakeElement {
  const made = new FakeElement("#text");
  made.textContent = value;
  return made;
}

function matches(el: FakeElement, selector: string): boolean {
  const attr = /^\[([a-z-]+)="([^"]*)"\]$/.exec(selector);
  if (attr) return el.attributes.get(attr[1]!) === attr[2];
  return el.tag === selector;
}

const fakeDoc = {
  activeElement: null as FakeElement | null,
  ids: new Map<string, FakeElement>(),
  listeners: new Map<string, ((event: unknown) => void)[]>(),
  createElement(tag: string): FakeElement {
    return new FakeElement(tag);
  },
  createElementNS(_ns: string, tag: string): FakeElement {
    return new FakeElement(tag);
  },
  getElementById(id: string): FakeElement | null {
    return this.ids.get(id) ?? null;
  },
  addEventListener(type: string, fn: (event: unknown) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  },
  make(tag: string, id: string, text = ""): FakeElement {
    const el = new FakeElement(tag);
    el.attributes.set("id", id);
    el.textContent = text;
    this.ids.set(id, el);
    return el;
  },
};

interface Saved {
  readonly name: string;
  readonly url: string;
  readonly blob: Blob;
}

const created: Saved[] = [];
const revoked: string[] = [];
const savedBlobs = new Map<string, Blob>();
const anyGlobal = globalThis as unknown as Record<string, unknown>;
const realURL = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };

function installFakeDom(): void {
  anyGlobal.document = fakeDoc;
  anyGlobal.Node = FakeNode;
  anyGlobal.HTMLElement = FakeElement;
  anyGlobal.CSS = { escape: (value: string) => value };
  URL.createObjectURL = (blob: Blob) => {
    const url = `blob:fake/${savedBlobs.size}`;
    savedBlobs.set(url, blob);
    return url;
  };
  URL.revokeObjectURL = (url: string) => void revoked.push(url);
}

function uninstallFakeDom(): void {
  for (const key of ["document", "Node", "HTMLElement", "CSS"]) delete anyGlobal[key];
  URL.createObjectURL = realURL.createObjectURL;
  URL.revokeObjectURL = realURL.revokeObjectURL;
}

/** The file the last clicked anchor carried, by the name it suggested. */
async function lastSaved(): Promise<{ name: string; text: string }> {
  const saved = created[created.length - 1]!;
  return { name: saved.name, text: await saved.blob.text() };
}

// ---- Real contract data ------------------------------------------------------------------------

let memory: WebAssembly.Memory;
beforeAll(() => {
  memory = initSync({ module: readFileSync(new URL("../src/core-pkg/world_sim_core_bg.wasm", import.meta.url)) }).memory;
  installFakeDom();
});
afterAll(uninstallFakeDom);

function realWorld(): { store: Store; info: { name: string; seed: number } } {
  const store = new Store();
  let info: { name: string; seed: number } | null = null;
  const host = new SimHost(memory, (message: FromWorker) => {
    if (message.kind === "ready") info = { name: message.world.name, seed: message.world.seed };
    else if (message.kind === "frame") store.apply(message.changes);
  }, () => 0);
  host.handle({ kind: "init", seed: 42 });
  // A handful of years is enough: the export must carry what the core wrote, not made-up rows.
  for (let year = 0; year < 60; year++) host.handle({ kind: "step" });
  if (!info) throw new Error("the core never said ready");
  return { store, info };
}

/** Builds the elements the panel reads, with the badge text `main.ts` fills before it is built. Returns the export row. */
function page(info: { name: string; seed: number }): FakeElement {
  fakeDoc.ids.clear();
  fakeDoc.make("span", "world-name", info.name);
  fakeDoc.make("span", "seed", `Seed ${info.seed}`);
  const drawer = fakeDoc.make("section", "chronicle");
  drawer.hidden = true;
  const actions = new FakeElement("span");
  actions.setAttribute("class", "found-actions");
  actions.append(fakeDoc.make("button", "sort"), fakeDoc.make("button", "export-log"));
  const foundBar = new FakeElement("div");
  foundBar.setAttribute("class", "found-bar");
  foundBar.append(fakeDoc.make("span", "found"), actions);
  drawer.append(
    fakeDoc.make("button", "chronicle-close"),
    fakeDoc.make("input", "search"),
    fakeDoc.make("div", "type-chips"),
    fakeDoc.make("div", "civ-chips"),
    foundBar,
    fakeDoc.make("div", "chronicle-span"),
    fakeDoc.make("div", "chronicle-scroll"),
  );
  return actions;
}

describe("the chronicle panel exports the Markdown book", () => {
  it("offers Markdown next to the plain-text log and saves this world's real chronicle", async () => {
    const { store, info } = realWorld();
    expect(store.events.length).toBeGreaterThan(0);
    const actions = page(info);

    const { Chronicle } = await import("../src/ui/chronicle");
    const chronicle = new Chronicle(store, ["", ""], () => {}, () => {});
    chronicle.open();
    expect(chronicle.isOpen).toBe(true);

    const exportButton = fakeDoc.getElementById("export-log")!;
    expect(exportButton.textContent).toBe("Export");
    expect(exportButton.getAttribute("aria-expanded")).toBe("false");

    // Open the menu: the Markdown choice sits next to the plain-text one.
    exportButton.click();
    expect(exportButton.getAttribute("aria-expanded")).toBe("true");
    const textItem = actions.querySelector('[data-key="export-text"]');
    const markdownItem = actions.querySelector('[data-key="export-markdown"]');
    expect(textItem?.textContent).toContain("Plain text");
    expect(markdownItem?.textContent).toContain("Markdown");

    // Markdown: the file is exactly what the helper makes of the real store and world info.
    vi.useFakeTimers();
    markdownItem!.click();
    expect(created).toHaveLength(1);
    const source: BookSource = { info, store };
    const markdown = await lastSaved();
    expect(markdown.name).toBe(chronicleFileName(source, "markdown"));
    expect(markdown.text).toBe(chronicleMarkdown(source));
    expect(markdown.text).toContain(`# ${info.name}: A Chronicle`);
    expect(markdown.text).toContain(`_Seed ${info.seed}`);
    expect(markdown.text).toMatch(/^## /m);
    expect(markdown.text.endsWith("_Here ends the chronicle._\n")).toBe(true);
    expect(exportButton.getAttribute("aria-expanded")).toBe("false");
    vi.advanceTimersByTime(1001);
    expect(revoked).toHaveLength(1);
    vi.useRealTimers();

    // Plain text still works and keeps its old name and lines.
    textItem!.click();
    expect(created).toHaveLength(2);
    const text = await lastSaved();
    expect(text.name).toBe("chronicle.txt");
    expect(text.text.startsWith("Chronicle\n")).toBe(true);
    expect(text.text).toContain(store.events[0]!.text.replaceAll("*", ""));
  });

  it("wires the panel to chronicle-markdown rather than re-implementing the book", () => {
    const panel = readFileSync("src/ui/chronicle.ts", "utf8");
    const exportFile = readFileSync("src/ui/chronicle-export.ts", "utf8");
    expect(panel).toContain('from "./chronicle-export"');
    expect(exportFile).toContain('from "../features/chronicle-markdown"');
    for (const name of ["chronicleMarkdown", "chronicleFileName"]) expect(exportFile).toContain(name);
    expect(panel).not.toContain("chronicle.txt");
  });
});
