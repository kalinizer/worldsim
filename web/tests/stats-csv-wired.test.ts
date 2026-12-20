import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Changes, Civ, Stat } from "../src/contract";
import { initSync, Sim } from "../src/core-pkg/world_sim_core";
import type { World } from "../src/feature";
import { setUp as setUpGraphs } from "../src/features/graphs";
import { EXPORT_NAMES, exportText, saveFile } from "../src/features/stats-csv";
import { Store } from "../src/store";

/** A node the fake DOM can give graphs.setUp: enough of an Element for its wiring, and nothing more. */
interface Fake {
  tag: string;
  attrs: Map<string, string>;
  children: Fake[];
  kids: Fake[];
  listeners: Map<string, (() => void)[]>;
  style: Record<string, string>;
  dataset: Record<string, string>;
  className: string;
  id: string;
  hidden: boolean;
  clientWidth: number;
  setAttribute(name: string, value: string): void;
  getAttribute(name: string): string | null;
  addEventListener(name: string, act: () => void): void;
  append(...kids: (Fake | string)[]): void;
  replaceChildren(...kids: (Fake | string)[]): void;
  focus(): void;
  contains(other: unknown): boolean;
  getBoundingClientRect(): { left: number; top: number; width: number; height: number };
  textContent: string;
  text: string;
  remove(): void;
  click(): void;
}

let body: Fake;
/** What document.body.append() and the panels' make() were given, in order. */
let appended: Fake[] = [];
let saved: { filename: string; text: string }[] = [];
let revoked: string[] = [];

function node(tag: string): Fake {
  const made: Fake = {
    tag,
    attrs: new Map(),
    children: [],
    kids: [],
    listeners: new Map(),
    style: {},
    text: "",
    dataset: {},
    clientWidth: 0,
    get className() {
      return made.attrs.get("class") ?? "";
    },
    set className(value: string) {
      made.attrs.set("class", value);
    },
    get id() {
      return made.attrs.get("id") ?? "";
    },
    set id(value: string) {
      made.attrs.set("id", value);
    },
    get textContent() {
      // Like a real node: text that was appended as strings counts too.
      return made.kids.length ? made.kids.map((kid) => kid.textContent).join("") : made.text;
    },
    set textContent(value: string) {
      made.text = value;
      made.kids.length = 0;
    },
    get hidden() {
      return made.attrs.has("hidden");
    },
    set hidden(value: boolean) {
      if (value) made.attrs.set("hidden", "");
      else made.attrs.delete("hidden");
    },
    setAttribute(name, value) {
      made.attrs.set(name, value);
    },
    getAttribute(name) {
      return made.attrs.get(name) ?? null;
    },
    addEventListener(name, act) {
      made.listeners.set(name, [...(made.listeners.get(name) ?? []), act]);
    },
    append(...kids) {
      for (const kid of kids) {
        const child = typeof kid === "string" ? Object.assign(node("#text"), { text: kid }) : kid;
        made.children.push(child);
        made.kids.push(child);
      }
    },
    replaceChildren(...kids) {
      made.children.length = 0;
      made.kids.length = 0;
      made.append(...kids);
    },
    focus() {},
    contains() {
      return false;
    },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }),
    remove() {},
    click() {
      // The browser saves the linked file before anything else hears the click.
      if (made.tag === "a" && made.attrs.get("download")) {
        saved.push({ filename: made.attrs.get("download")!, text: made.attrs.get("href") ?? "" });
      }
      for (const act of made.listeners.get("click") ?? []) act();
    },
  };
  return made;
}

let blobs = new Map<string, string>();
let nextBlob = 0;

function tree(root: Fake): Fake[] {
  return [root, ...root.children.flatMap(tree)];
}

function installPage(): void {
  blobs = new Map();
  revoked = [];
  nextBlob = 0;
  body = node("body");
  appended = [];
  body.append = (...kids: (Fake | string)[]) => {
    for (const kid of kids) if (typeof kid !== "string") appended.push(kid);
  };
  const document = {
    body,
    activeElement: null,
    createElement: (tag: string) => node(tag),
    createElementNS: (_ns: string, tag: string) => node(tag),
    createTextNode: (text: string) => Object.assign(node("#text"), { text }),
  };
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", { addEventListener: () => {}, matchMedia: () => ({ matches: false }) });
  // A blob is kept as its text, so a test can read what a download held.
  class Blob {
    readonly parts: string[];
    constructor(parts: string[]) {
      this.parts = parts;
    }
    text(): Promise<string> {
      return Promise.resolve(this.parts.join(""));
    }
  }
  vi.stubGlobal("Blob", Blob);
  // The text of a blob settles in a microtask; tests read it back through downloads().
  URL.createObjectURL = (blob: object) => {
    const url = `blob:test/${++nextBlob}`;
    blobs.set(url, "");
    void (blob as Blob).text().then((text) => blobs.set(url, text));
    return url;
  };
  URL.revokeObjectURL = (href: string) => void revoked.push(href);
}

beforeEach(() => {
  installPage();
});

function worldOf(store: Store): World {
  let opened: Fake | null = null;
  const panels = {
    make(id: string, title: string) {
      const panel = node("section");
      panel.id = id;
      const heading = node("h2");
      heading.textContent = title;
      const inner = node("div");
      panel.append(heading, inner);
      appended.push(panel);
      return { panel, heading, body: inner };
    },
    open(panel: Fake) {
      opened = panel;
    },
    close() {
      if (opened) opened.hidden = true;
      opened = null;
    },
    get isOpen() {
      return opened !== null;
    },
    get current() {
      return opened;
    },
  };
  const world = {
    store,
    info: { seed: 42, regions: [] },
    cells: { biome: new Uint8Array(), elevation: new Uint8Array(), plate: new Uint8Array(), flags: new Uint8Array(), cellRegion: new Uint16Array() },
    map: {},
    panels: panels as unknown as World["panels"],
    addTool(): HTMLButtonElement {
      return node("button") as unknown as HTMLButtonElement;
    },
    addMode: () => {},
    openCiv: () => {},
    openCity: () => {},
    openPerson: () => {},
    showEvent: () => {},
    jumpTo: () => {},
    speed: () => 0,
    setSpeed: () => {},
    showPast: () => {},
    askCity: async () => null,
    askCiv: async () => null,
    god: {} as World["god"],
    loaded: null,
    pickPlace: async () => null,
  } as unknown as World;
  return world;
}

const reading = (year: number, extra: Partial<Stat> = {}): Stat => ({
  year,
  population: 100,
  civs: 2,
  settlements: 3,
  wars: 0,
  richest: 4,
  poorest: 1,
  temperature: 0.5,
  furthestAge: 1,
  ...extra,
});

const civ = (id: number, extra: Partial<Civ> = {}): Civ => ({
  id,
  name: `Civ ${id}`,
  stage: 1,
  age: 20,
  color: 3,
  emblem: 2,
  capital: 10,
  population: 50,
  foundedYear: 0,
  endedYear: null,
  government: 1,
  flag: 0,
  ruler: 7,
  faith: 0,
  folk: 0,
  path: 0,
  overlord: 0,
  wealth: 1,
  golden: false,
  ...extra,
});

function changes(more: Partial<Changes>): Changes {
  return {
    year: 0,
    civs: [],
    settlements: [],
    events: [],
    faiths: [],
    folks: [],
    persons: [],
    routes: [],
    sites: [],
    blocs: [],
    stats: [],
    battles: [],
    climate: { temperature: 0, era: 0, warming: 0 },
    ...more,
  };
}

function storeWith(stats: Stat[], civs: Civ[]): Store {
  const store = new Store();
  store.apply(changes({ year: stats[stats.length - 1]?.year ?? 0, civs, stats }));
  return store;
}

// (The store is a plain object; only the frames the test applies change it.)

/** The saved files, with the text of the blob each link pointed at. */
async function downloads(): Promise<{ filename: string; text: string }[]> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  return saved.map(({ filename, text }) => ({ filename, text: blobs.get(text) ?? "" }));
}

/** Finds the export buttons the graphs panel put on the page. */
function exports(): Fake[] {
  return [...appended, ...appended.flatMap(tree)].filter((one) => one.attrs.get("data-export") !== undefined);
}

describe("the graphs panel's CSV export", () => {
  it("puts a World stats and a Civilizations savable button in the panel", async () => {
    saved = [];
    const store = storeWith([reading(-2990), reading(-2980)], [civ(1)]);
    const feature = setUpGraphs(worldOf(store));
    expect(exports().map((one) => one.textContent)).toEqual(["World stats (CSV)", "Civilizations (CSV)"]);
    expect(exports().map((one) => one.tag)).toEqual(["button", "button"]);
    for (const button of exports()) expect(button.attrs.get("type")).toBe("button");
    exports()[0]!.click();
    exports()[1]!.click();
    // Each button saves the stats-csv module's own output under its own name.
    expect(await downloads()).toEqual([
      { filename: EXPORT_NAMES.stats, text: exportText(store, "stats") },
      { filename: EXPORT_NAMES.civs, text: exportText(store, "civs") },
    ]);
    // The regular graphs feature frame still runs without touching the store.
    feature.frame?.(null, { year: -2980, moment: store, lands: {} as never, live: true });
  });

  it("reads the store at the moment a button is pressed, not when the panel was built", async () => {
    saved = [];
    const store = storeWith([reading(-2990)], [civ(1)]);
    // Not the readings of the panel's test above: this store starts with one decade only.
    expect(store.stats).toHaveLength(1);
    setUpGraphs(worldOf(store));
    // One more decade passes after the panel was built.
    store.apply(changes({ year: -2970, stats: [reading(-2970, { population: 900 })], civs: [civ(3, { name: 'Late, "Quoted"' })] }));
    exports()[0]!.click();
    exports()[1]!.click();
    const files = await downloads();
    const stats = exportText(store, "stats");
    expect(files[0]).toEqual({ filename: "world-stats.csv", text: stats });
    expect(stats.split("\r\n")).toEqual([
      "year,population,civs,settlements,wars,richest,poorest,temperature,furthestAge",
      "-2990,100,2,3,0,4,1,0.5,1",
      "-2970,900,2,3,0,4,1,0.5,1",
      "",
    ]);
    const civs = exportText(store, "civs");
    expect(files[1]).toEqual({ filename: "civilizations.csv", text: civs });
    expect(civs).toContain('3,"Late, ""Quoted"""');
  });

  it("exports the wasm core's own readings and civs", async () => {
    initSync({ module: readFileSync(new URL("../src/core-pkg/world_sim_core_bg.wasm", import.meta.url)) });
    const sim = new Sim(42);
    const store = new Store();
    // The first few frames, as the page sees them: tribes and settlements appear.
    const take = (): void => {
      const changes = JSON.parse(sim.take_changes_json()) as Changes;
      store.apply(changes);
    };
    take();
    for (let i = 0; i < 4; i++) {
      sim.tick();
      take();
    }
    expect(store.civs.size).toBeGreaterThan(0);
    expect(store.stats.length).toBeGreaterThan(0);
    saved = [];
    setUpGraphs(worldOf(store));
    exports()[0]!.click();
    exports()[1]!.click();
    const files = await downloads();
    expect(files[0]!.filename).toBe("world-stats.csv");
    expect(files[0]!.text.split("\r\n")[0]).toBe("year,population,civs,settlements,wars,richest,poorest,temperature,furthestAge");
    expect(files[1]!.filename).toBe("civilizations.csv");
    const rows = files[1]!.text.split("\r\n").slice(1, -1);
    expect(rows).toHaveLength(store.civs.size);
    const first = store.civs.get(1)!;
    expect(rows[0]!.startsWith(`${first.id},${first.name},`)).toBe(true);
  });

  it("saveFile hands the blob's URL to a hidden link and revokes it", async () => {
    saved = [];
    revoked = [];
    saveFile("example.csv", "a,b\r\n");
    expect(saved).toHaveLength(1);
    expect(saved[0]!.filename).toBe("example.csv");
    expect(revoked).toHaveLength(0);
    const href = saved[0]!.text;
    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect(revoked).toContain(href);
    installPage();
  });
});
