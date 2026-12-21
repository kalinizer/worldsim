import { readFileSync } from "node:fs";
import { afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import type { Civ, CivDetail, FromWorker } from "../src/contract";
import { initSync } from "../src/core-pkg/world_sim_core";
import { TRADITIONS } from "../src/map/deep/traditions";
import { SimHost } from "../src/sim-host";
import { Store } from "../src/store";
import { CivPanel } from "../src/ui/civ-panel";
import { cultureRow, proverbCount, realmCulture, realmProverbs } from "../src/features/proverbs";

let memory: WebAssembly.Memory;
beforeAll(() => {
  memory = initSync({ module: readFileSync(new URL("../src/core-pkg/world_sim_core_bg.wasm", import.meta.url)) }).memory;
});

// ---- A tiny DOM: enough for CivPanel and the helpers it calls. Text is always text, never HTML. ----

abstract class FakeNode {
  readonly children: FakeNode[] = [];
  abstract get textContent(): string;
  append(...nodes: (FakeNode | string | null | false)[]): void {
    for (const node of nodes) {
      if (node !== null && node !== false) this.children.push(typeof node === "string" ? new FakeText(node) : node);
    }
  }
  replaceChildren(...nodes: (FakeNode | string | null | false)[]): void {
    this.children.length = 0;
    this.append(...nodes);
  }
}

class FakeText extends FakeNode {
  constructor(readonly data: string) {
    super();
  }
  get textContent(): string {
    return this.data;
  }
}

class FakeElement extends FakeNode {
  readonly attributes = new Map<string, string>();
  readonly style = { setProperty: (name: string, value: string) => void this.attributes.set(`style:${name}`, value) };
  hidden = false;
  scrollTop = 0;
  readonly dataset: Record<string, string> = {};
  constructor(readonly tag: string) {
    super();
  }
  get textContent(): string {
    return this.children.map((child) => child.textContent).join("");
  }
  set textContent(value: string) {
    this.replaceChildren(value);
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
    if (name.startsWith("data-")) this.dataset[name.slice(5)] = value;
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
  addEventListener(): void {}
  contains(): boolean {
    return false;
  }
  querySelector(): null {
    return null;
  }
  /** Every element below this one, in document order. */
  all(): FakeElement[] {
    const found: FakeElement[] = [];
    const walk = (node: FakeNode) => {
      if (node instanceof FakeElement) {
        found.push(node);
        node.children.forEach(walk);
      }
    };
    walk(this);
    return found;
  }
}

const ids = new Map<string, FakeElement>();
const byClass = (root: FakeElement, name: string) =>
  root.all().filter((one) => (one.getAttribute("class") ?? "").split(/\s+/).includes(name));
const textOf = (root: FakeNode): string => root.children.map((child) => (child instanceof FakeText ? child.data : textOf(child))).join("");

beforeEach(() => {
  ids.clear();
  for (const id of ["civ-panel", "civ-body", "civ-close", "civ-banner", "civ-rank", "civ-name", "civ-state"]) {
    ids.set(id, new FakeElement("div"));
  }
  const documentStub = {
    getElementById: (id: string) => ids.get(id) ?? null,
    createElement: (tag: string) => new FakeElement(tag),
    createElementNS: (_ns: string, tag: string) => new FakeElement(tag),
    activeElement: null,
    body: new FakeElement("body"),
  };
  Object.assign(globalThis, {
    document: documentStub,
    HTMLElement: FakeElement,
    CSS: { escape: (text: string) => text },
    window: { dispatchEvent: () => true },
    CustomEvent: class {
      constructor(readonly type: string, readonly init?: unknown) {}
    },
  });
});

afterEach(() => {
  for (const key of ["document", "HTMLElement", "CSS", "window", "CustomEvent"]) delete (globalThis as Record<string, unknown>)[key];
});

// ---- Real contract data straight from the core. ----

interface World {
  store: Store;
  civ: Civ;
  detail: CivDetail;
  /** What the core said about the last realm asked for. */
  detailFor(id: number): CivDetail;
}

/** Runs a seed for a while, then asks the core for a living realm past the tribe stage and its details. */
function world(seed: number, years: number): World {
  const store = new Store();
  let detail: CivDetail | null = null;
  const host = new SimHost(memory, (message: FromWorker) => {
    if (message.kind === "frame") store.apply(message.changes);
    else if (message.kind === "civ") detail = message.detail;
  }, () => 0);
  host.handle({ kind: "init", seed });
  for (let year = 1; year <= years; year++) host.handle({ kind: "step" });
  const realms = store.realms();
  expect(realms.length).toBeGreaterThan(0);
  expect(realms[0]!.folk).toBeGreaterThan(0);
  const civ = realms[0]!;
  let request = 0;
  const detailFor = (id: number): CivDetail => {
    detail = null;
    host.handle({ kind: "getCiv", requestId: ++request, id });
    expect(detail).not.toBeNull();
    return detail!;
  };
  return { store, civ, detail: detailFor(civ.id), detailFor };
}

function openPanel(one: Pick<World, "store" | "civ"> & { detail: CivDetail }): FakeElement {
  const panel = new CivPanel(one.store, {
    close: () => {},
    select: () => {},
    fullHistory: () => {},
    jump: () => {},
    showEvent: () => {},
    person: () => {},
  });
  panel.show(one.civ, one.detail);
  return ids.get("civ-body")!;
}

describe("proverbs wired into the civ panel", () => {
  test("the adapter picks a realm's culture from its leading people and stays stable", () => {
    const { store, civ } = world(42, 900);
    const folk = store.folks.get(civ.folk);
    expect(folk).toBeDefined();
    expect(realmCulture(civ, store.folks)).toBe(cultureRow(folk!.culture));
    // Same realm id gives the same lines every time; a small count stays within the culture's set.
    const lines = realmProverbs(civ, store.folks, 3);
    expect(lines).toEqual(realmProverbs(civ, store.folks, 3));
    expect(lines).toHaveLength(3);
    expect(new Set(lines).size).toBe(3);
    const culture = realmCulture(civ, store.folks);
    expect(proverbCount(culture)).toBeGreaterThanOrEqual(3);
    expect(realmProverbs(civ, store.folks, 999)).toHaveLength(proverbCount(culture));
    // A culture number out of range wraps instead of failing.
    expect(realmCulture({ id: 1, folk: 0 }, new Map())).toBeGreaterThanOrEqual(0);
    expect(realmCulture({ id: 1, folk: 0 }, new Map())).toBeLessThan(TRADITIONS.length);
  });

  test("the civ panel shows the culture's proverbs with its name, from the real record", () => {
    const one = world(42, 900);
    const body = openPanel(one);
    const headings = byClass(body, "heading").map((heading) => heading.textContent);
    expect(headings.some((text) => text.startsWith("Proverbs"))).toBe(true);
    const lists = byClass(body, "proverbs");
    expect(lists).toHaveLength(1);
    // An accessible list, styled with the palette's brass and serif, no new colors.
    expect(lists[0]!.getAttribute("aria-label")).toBe("Proverbs of this people");
    expect(lists[0]!.attributes.get("style:border-left")).toBe("2px solid var(--brass)");
    const shown = lists[0]!.children.map((item) => textOf(item));
    const first = lists[0]!.children[0]!;
    expect(first instanceof FakeElement && first.attributes.get("style:font")).toContain("var(--serif)");
    // The panel renders exactly what the helper returns for this realm.
    expect(shown).toEqual(realmProverbs(one.civ, one.store.folks, 3));
    const culture = realmCulture(one.civ, one.store.folks);
    const heading = byClass(body, "heading").find((one) => one.textContent.startsWith("Proverbs"))!;
    expect(heading.textContent).toContain(TRADITIONS[culture]!.name);
    // Every line is prose from the culture's table, and the leading people are named.
    expect(body.textContent).toMatch(/Sayings of the /);
    for (const line of shown) {
      expect(line).toMatch(/^[A-Z].*\.$/);
      expect(heading.textContent.length).toBeGreaterThan("Proverbs".length);
    }
  });

  test("realms of different cultures show their own proverbs, and a realm keeps the same lines", () => {
    const one = world(42, 900);
    const realms = one.store.realms();
    const cultures = new Set(realms.map((civ) => realmCulture(civ, one.store.folks)));
    expect(cultures.size).toBeGreaterThan(1);
    const linesOf = (civ: Civ) => realmProverbs(civ, one.store.folks, 3);
    const first = realms[0]!;
    const other = realms.find((civ) => realmCulture(civ, one.store.folks) !== realmCulture(first, one.store.folks))!;
    expect(other).toBeDefined();
    const [a, b] = [linesOf(first), linesOf(other)];
    expect(a.some((line) => b.includes(line))).toBe(false);
    // Opening each realm's panel puts that realm's own lines on screen.
    for (const civ of [first, other]) {
      const body = openPanel({ store: one.store, civ, detail: one.detailFor(civ.id) });
      expect(byClass(body, "proverbs")[0]!.children.map((item) => textOf(item))).toEqual(linesOf(civ));
    }
  });

  test("the panel does not add HTML or a clock to what it shows", () => {
    const source = readFileSync(new URL("../src/ui/civ-panel.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
    expect(source).not.toMatch(/Math\.random|Date\.now|new Date\(/);
    expect(source).toContain('from "../features/proverbs"');
  });
});
