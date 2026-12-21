import { afterAll, expect, test } from "vitest";
import type { Changes, Civ, HistoryEvent, RegionInfo, Stat } from "../src/contract";
import type { Feature, World } from "../src/feature";
import { setUp as recapSetUp } from "../src/features/recap";
import { setUp as storySetUp } from "../src/features/story";
import {
  cardFor,
  chaptersOf,
  chapterNumbersLine,
  chapterView,
  civNamer,
  currentChapter,
  eventColorOf,
  NO_CHAPTER_YET,
  originalOf,
  showChapter,
  stepChapter,
  wireCard,
  type ChapterSource,
} from "../src/features/story-cards";
import { CIV_COLORS } from "../src/map/palette";
import { Store } from "../src/store";

// ---- A small DOM, enough for the panels ----
// Vitest runs in node here (the project has no jsdom), and the point is to drive the real panels through
// their own keys and clicks. This stub holds only what make(), refill() and the two panels touch.

interface FakeEvent {
  type: string;
  key?: string;
  target: FakeElement;
  defaultPrevented: boolean;
  stopped: boolean;
  preventDefault(): void;
  stopPropagation(): void;
}

function fakeEvent(type: string, target: FakeElement, key?: string): FakeEvent {
  const event: FakeEvent = {
    type,
    key,
    target,
    defaultPrevented: false,
    stopped: false,
    preventDefault() {
      event.defaultPrevented = true;
    },
    stopPropagation() {
      event.stopped = true;
    },
  };
  return event;
}

type Listener = (event: FakeEvent) => void;

/** A selector matcher for the simple selectors the tests use: tag, .class, #id, [attr], [attr="v"], :not(...), and descendant chains. */
function compile(selector: string): (node: FakeElement) => boolean {
  const parts = selector.trim().split(/\s+/);
  const simple = parts.map((part) => {
    const checks: ((node: FakeElement) => boolean)[] = [];
    const tag = /^[a-zA-Z][\w-]*/.exec(part);
    if (tag) checks.push((node) => node.tagName === tag[0]!.toUpperCase());
    for (const match of part.matchAll(/\.([\w-]+)/g)) checks.push((node) => node.classList.contains(match[1]!));
    for (const match of part.matchAll(/#([\w-]+)/g)) checks.push((node) => node.getAttribute("id") === match[1]);
    for (const match of part.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)) {
      const name = match[1]!;
      const value = match[2];
      checks.push((node) => (value === undefined ? node.hasAttribute(name) : node.getAttribute(name) === value));
    }
    for (const match of part.matchAll(/:not\(([^)]+)\)/g)) {
      const without = compile(match[1]!);
      checks.push((node) => !without(node));
    }
    return (node: FakeElement): boolean => checks.every((check) => check(node));
  });
  return (node) => {
    if (!simple.at(-1)!(node)) return false;
    let at = node.parentNode;
    for (let i = simple.length - 2; i >= 0; i--) {
      while (at && !simple[i]!(at)) at = at.parentNode;
      if (!at) return false;
      at = at.parentNode;
    }
    return true;
  };
}

class FakeElement {
  readonly tagName: string;
  readonly attributes = new Map<string, string>();
  readonly listeners = new Map<string, Listener[]>();
  readonly children: FakeElement[] = [];
  readonly style = { values: new Map<string, string>(), setProperty: (name: string, value: string) => void this.style.values.set(name, value) };
  parentNode: FakeElement | null = null;
  hidden = false;
  disabled = false;
  checked = false;
  value = "";
  scrollTop = 0;
  tabIndex = -1;
  className = "";
  dataset: Record<string, string> = {};
  private text = "";

  constructor(readonly ownerDocument: FakeDocument, tag: string) {
    this.tagName = tag.toUpperCase();
  }
  get textContent(): string {
    return this.text + this.children.map((child) => child.textContent).join("");
  }
  set textContent(value: string) {
    this.children.length = 0;
    this.text = String(value);
  }
  get childElementCount(): number {
    return this.children.length;
  }
  get firstChild(): FakeElement | null {
    return this.children[0] ?? null;
  }
  get firstElementChild(): FakeElement | null {
    return this.children[0] ?? null;
  }
  append(...nodes: (FakeElement | string | null | false | undefined)[]): void {
    for (const node of nodes) {
      if (node === null || node === undefined || node === false) continue;
      if (typeof node === "string") {
        this.text += node;
        continue;
      }
      node.parentNode = this;
      this.children.push(node);
    }
  }
  replaceChildren(...nodes: (FakeElement | string | null | false | undefined)[]): void {
    for (const child of this.children) child.parentNode = null;
    this.children.length = 0;
    this.text = "";
    this.append(...nodes);
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, String(value));
    if (name === "hidden") this.hidden = true;
    if (name === "disabled") this.disabled = true;
    if (name === "class") this.className = String(value);
    if (name === "tabindex") this.tabIndex = Number(value);
    if (name === "data-key") this.dataset.key = String(value);
  }
  getAttribute(name: string): string | null {
    if (name === "class") return this.className;
    return this.attributes.get(name) ?? null;
  }
  hasAttribute(name: string): boolean {
    return this.attributes.has(name) || (name === "class" && this.className !== "");
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
    if (name === "hidden") this.hidden = false;
  }
  get classList() {
    const list = (): string[] => this.className.split(/\s+/).filter(Boolean);
    const set = (next: string[]): void => {
      this.className = next.join(" ");
    };
    return {
      toggle: (name: string, force?: boolean): void => {
        const has = list().includes(name);
        const want = force ?? !has;
        if (want && !has) set([...list(), name]);
        if (!want && has) set(list().filter((one) => one !== name));
      },
      contains: (name: string): boolean => list().includes(name),
      add: (name: string): void => {
        if (!list().includes(name)) set([...list(), name]);
      },
      remove: (name: string): void => set(list().filter((one) => one !== name)),
    };
  }
  addEventListener(type: string, listener: Listener): void {
    const all = this.listeners.get(type) ?? [];
    all.push(listener);
    this.listeners.set(type, all);
  }
  removeEventListener(type: string, listener: Listener): void {
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter((one) => one !== listener));
  }
  dispatchEvent(event: FakeEvent): boolean {
    for (let node: FakeElement | null = this; node && !event.stopped; node = node.parentNode) {
      for (const listener of node.listeners.get(event.type) ?? []) {
        if (event.stopped) break;
        listener(event);
      }
    }
    return !event.defaultPrevented;
  }
  click(): void {
    if (this.disabled) return;
    if (this.tagName === "INPUT" && this.hasAttribute("type") && this.getAttribute("type") === "checkbox") this.checked = !this.checked;
    this.dispatchEvent(fakeEvent("click", this));
  }
  focus(): void {
    this.ownerDocument.activeElement = this;
  }
  contains(other: FakeElement | null): boolean {
    for (let node = other; node; node = node.parentNode) if (node === this) return true;
    return false;
  }
  closest(selector: string): FakeElement | null {
    const match = compile(selector);
    for (let node: FakeElement | null = this; node; node = node.parentNode) if (match(node)) return node;
    return null;
  }
  matches(selector: string): boolean {
    return compile(selector)(this);
  }
  querySelectorAll(selector: string): FakeElement[] {
    const match = compile(selector);
    const out: FakeElement[] = [];
    const walk = (node: FakeElement): void => {
      for (const child of node.children) {
        if (match(child)) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  getBoundingClientRect(): { top: number; right: number; bottom: number; left: number; width: number; height: number } {
    return { top: 0, right: 0, bottom: 0, left: 0, width: 0, height: 0 };
  }
  getContext(): null {
    return null;
  }
}

class FakeDocument {
  readonly body = new FakeElement(this, "body");
  activeElement: FakeElement | null = null;
  hidden = false;
  visibilityState = "visible";
  createElement(tag: string): FakeElement {
    return new FakeElement(this, tag);
  }
  createElementNS(_ns: string, tag: string): FakeElement {
    return new FakeElement(this, tag);
  }
  getElementById(id: string): FakeElement | null {
    return this.body.querySelector(`#${id}`);
  }
  querySelector(selector: string): FakeElement | null {
    return this.body.querySelector(selector);
  }
  querySelectorAll(selector: string): FakeElement[] {
    return this.body.querySelectorAll(selector);
  }
  addEventListener(): void {}
}

/** The stub elements type-check as `Element` (the real DOM the adapters are written against), so narrow back. */
const el = (node: unknown): FakeElement => node as FakeElement;

const activeRestores: (() => void)[] = [];

/** The browser bits the story and recap panels touch, shared by both tests. */
function makeBrowser(): { document: FakeDocument; storage: Map<string, string>; press: (type: string, key?: string) => void } {
  const document = new FakeDocument();
  const storage = new Map<string, string>();
  const windowListeners = new Map<string, Listener[]>();
  const window = {
    addEventListener(type: string, listener: Listener): void {
      const all = windowListeners.get(type) ?? [];
      all.push(listener);
      windowListeners.set(type, all);
    },
    removeEventListener(): void {},
    setTimeout: (fn: () => void, ms?: number): number => Number(setTimeout(fn, ms)),
    clearTimeout: (id: number): void => clearTimeout(id),
    setInterval: (): number => 0,
    clearInterval: (): void => {},
    matchMedia: (): { matches: boolean } => ({ matches: true }),
    innerWidth: 1920,
    innerHeight: 1080,
  };
  const localStorage = {
    getItem: (key: string): string | null => storage.get(key) ?? null,
    setItem: (key: string, value: string): void => void storage.set(key, value),
  };
  const navigator = { clipboard: { writeText: async (): Promise<void> => {} } };
  const stubs: Record<string, unknown> = {
    document,
    window,
    localStorage,
    navigator,
    Element: FakeElement,
    HTMLElement: FakeElement,
    // refill() escapes data-key values with CSS.escape when focus is inside the host.
    CSS: { escape: (value: string): string => value.replace(/["\\]/g, "\\$&") },
  };
  const previous: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(stubs)) {
    previous[name] = (globalThis as Record<string, unknown>)[name];
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  const restore = (): void => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete (globalThis as Record<string, unknown>)[name];
      else Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    }
  };
  activeRestores.push(restore);
  return {
    document,
    storage,
    press(type: string, key?: string): void {
      for (const listener of windowListeners.get(type) ?? []) listener(fakeEvent(type, document.body, key));
    },
  };
}

// The DOM stubs go in for the whole file: the adapter's helpers draw elements too, not only the panels.
const browser = makeBrowser();
afterAll(() => {
  for (const restore of activeRestores.splice(0)) restore();
});

/** Clears the page between panels so each test starts from an empty body. */
function resetPage(): void {
  browser.document.body.replaceChildren();
  browser.storage.clear();
}

// ---- Records that look like the core's ----

const civ = (id: number, over: Partial<Civ> = {}): Civ => ({
  id, name: `Civ${id}`, stage: 2, age: 1, color: id, emblem: 0, capital: id * 10, population: 1000 * id, foundedYear: 0, endedYear: null,
  government: 0, flag: 0, ruler: 0, faith: 0, folk: 0, path: 0, overlord: 0, wealth: 1, golden: false, ...over,
});
const event = (id: number, over: Partial<HistoryEvent> = {}): HistoryEvent => ({
  id, year: 150, type: 0, civs: [1], region: 1, major: false, epoch: false, text: `*Civ1* did thing ${id}.`, ...over,
});
const stat = (year: number, over: Partial<Stat> = {}): Stat => ({
  year, population: 1000, civs: 3, settlements: 4, wars: 0, richest: 0, poorest: 0, temperature: 0, furthestAge: 1, ...over,
});
const changes = (year: number, over: Partial<Changes> = {}): Changes => ({
  year, civs: [], settlements: [], events: [], faiths: [], folks: [], persons: [], routes: [], sites: [], blocs: [], stats: [], battles: [],
  climate: { temperature: 0, era: 0, warming: 0 }, ...over,
});

/**
 * A store at 260 CE with three chapters: the 2nd century BCE (events only, Aster against Brine),
 * the 2nd CE (three things Aster and Brine did, one a world first) and the 3rd CE so far (one temple and stats).
 */
function worldStore(): Store {
  const store = new Store();
  store.apply(changes(-150, {
    civs: [civ(1, { name: "Aster" }), civ(2, { name: "Brine" })],
    events: [
      event(1, { year: -150, type: 0, civs: [1], major: true, text: "*Aster* won the first war." }),
      event(2, { year: -120, type: 0, civs: [1, 2], text: "*Brine* raided *Aster*." }),
      event(3, { year: -110, type: 0, civs: [2], text: "*Brine* took land." }),
    ],
  }));
  store.apply(changes(150, {
    events: [
      event(4, { year: 110, type: 3, civs: [1], text: "*Aster* found bronze." }),
      event(5, { year: 130, type: 3, civs: [1], epoch: true, text: "*Aster* made the first wheel." }),
      event(6, { year: 140, type: 3, civs: [2], text: "*Brine* built a road." }),
    ],
  }));
  store.apply(changes(260, {
    events: [event(7, { year: 250, type: 5, civs: [1], text: "*Aster* raised a temple." })],
    stats: [stat(210, { population: 3000 }), stat(250, { population: 5000, wars: 2, civs: 2, settlements: 5, furthestAge: 3 })],
  }));
  return store;
}

const sourceOf = (store: Store, year = store.year): ChapterSource => ({ events: store.events, stats: store.stats, year, civs: store.civs });

// ---- The adapter's helpers on real store-shaped data ----

test("the panel's source is the store: chapters come from the module's storyCards", () => {
  const store = worldStore();
  const source = sourceOf(store, 260);
  const cards = chaptersOf(source);
  expect(cards.map((card) => card.century)).toEqual([-2, 2, 3]);
  expect(cards.map((card) => card.eventCount)).toEqual([3, 3, 1]);
  expect(cards[2]!.numbers).toMatchObject({ populationPeak: 5000, mostWars: 2, furthestAge: 3 });
  expect(civNamer(store.civs)(1)).toBe("Aster");
  expect(civNamer(store.civs)(99)).toBe("an unknown realm");
  // Names come from the store's realms, not from a stand-in.
  expect(cards[1]!.subtitle).toMatch(/Aster|Brine/);
  // The card for the year being lived is the current one.
  expect(currentChapter(cards, 260)!.century).toBe(3);
  // In a century with nothing written yet the last written chapter is what the panel opens on.
  expect(currentChapter(cards, 350)!.century).toBe(3);
  // Nothing written at all gives no card, never a made-up one.
  expect(currentChapter([], 0)).toBeNull();
  expect(chaptersOf({ ...source, events: [], stats: [] })).toEqual([]);
});

test("the pager steps through chapters oldest to newest and wraps at both ends", () => {
  const cards = chaptersOf(sourceOf(worldStore(), 260));
  const first = cards[0]!;
  const last = cards.at(-1)!;
  expect(stepChapter(cards, first, 1)!.century).toBe(2);
  expect(stepChapter(cards, last, 1)!.century).toBe(first.century);
  expect(stepChapter(cards, first, -1)!.century).toBe(last.century);
  expect(stepChapter(cards, null, 1)!.century).toBe(first.century);
  expect(stepChapter(cards, null, -1)!.century).toBe(last.century);
  // No chapters, no move.
  expect(stepChapter([], null, 1)).toBeNull();
  // One chapter stays on itself.
  expect(stepChapter([first], first, 1)!.century).toBe(first.century);
});

test("chapter numbers read as one line from the stats, and say nothing without a record", () => {
  const cards = chaptersOf(sourceOf(worldStore(), 260));
  // The 250 CE record gives the most wars, the most settlements and the furthest age; the 210 CE one has more civs (3).
  expect(chapterNumbersLine(cards[2]!.numbers)).toBe("Peak population 5,000 in 250 CE · 2 wars at the worst · 3 realms · 5 settlements · furthest age: Sail");
  expect(chapterNumbersLine(null)).toBe("");
  expect(chapterNumbersLine(cards[0]!.numbers)).toBe("");
});

test("the drawn card uses the module's key events, names and numbers, with no HTML in the text", () => {
  const store = worldStore();
  const cards = chaptersOf(sourceOf(store, 260));
  const card = cards[1]!;
  const drawn = el(cardFor(card, 260, store.civs));
  expect(drawn.getAttribute("class")).toBe("sc-card");
  expect(drawn.querySelector(".sc-title")!.textContent).toBe(card.title);
  const rows = drawn.querySelectorAll(".sc-event");
  expect(rows.map((row) => row.querySelector(".sc-year")!.textContent)).toEqual(["110 CE", "130 CE", "140 CE"]);
  expect(rows.map((row) => row.querySelector(".sc-text")!.textContent)).toEqual(card.keyEvents.map((key) => key.text));
  expect(rows.every((row) => !row.textContent.includes("*"))).toBe(true);
  expect(rows[1]!.querySelector(".sc-mark")!.textContent).toBe("World first");
  expect(rows[0]!.querySelector(".sc-mark")).toBeNull();
  // The dot color follows the first realm in the event that the store knows.
  expect(eventColorOf(card.keyEvents[0]!, store.civs)).toBe(CIV_COLORS[1]![0]);
  expect(rows[0]!.style.values.get("--color")).toBe(CIV_COLORS[1]![0]);
  // A century being lived says so; one long over does not.
  expect(drawn.querySelector(".caption")!.textContent).toContain("101 CE to 200 CE");
  expect(drawn.textContent).not.toContain("so far");
  const live = el(cardFor(cards[2]!, 260, store.civs));
  expect(live.textContent).toContain("so far");
  expect(live.querySelector(".sc-numbers")!.textContent).toContain("5,000");
});

test("only real fields are read: an event's cause and why pass through, and opening one hands back the store's event", () => {
  const store = new Store();
  const cause = event(1, { year: 50, text: "*Aster* lost a war." });
  const effect = event(2, { year: 60, cause: 1, why: "a lost war", text: "*Aster* fell." });
  store.apply(changes(60, { civs: [civ(1, { name: "Aster" })], events: [cause, effect] }));
  const cards = chaptersOf(sourceOf(store, 60));
  const key = cards[0]!.keyEvents.find((one) => one.id === 2)!;
  expect(key.cause).toBe(1);
  expect(key.why).toBe("a lost war");
  expect(originalOf(key, store)).toBe(store.event(2));
  expect(originalOf({ ...key, id: 999 }, store)).toBeUndefined();
});

test("the card view draws once per change and skips a frame where nothing changed", () => {
  const store = worldStore();
  const view = chapterView();
  const host = el(view.host);
  const empty = el(view.empty);
  const cards = chaptersOf(sourceOf(store, 260));
  const card = cards[2]!;
  let drawn = showChapter(view, card, 260, store.civs, "", () => {});
  expect(host.querySelector(".sc-card")).not.toBeNull();
  const first = host.firstElementChild;
  // Same card, same century being lived: the element is not rebuilt.
  expect(showChapter(view, card, 260, store.civs, drawn, () => {})).toBe(drawn);
  expect(host.firstElementChild).toBe(first);
  // A new century in the same slot ("so far" comes and goes) changes the key and redraws.
  drawn = showChapter(view, card, 360, store.civs, drawn, () => {});
  expect(host.querySelector(".sc-card")!.textContent).not.toContain("so far");
  // No card shows the empty message, whose text is the shared constant.
  drawn = showChapter(view, null, 360, store.civs, drawn, () => {});
  expect(host.querySelector(".sc-empty")!.textContent).toBe(NO_CHAPTER_YET);
  // The empty message is the same element every time, and is not the card.
  expect(host.querySelector(".sc-empty")).toBe(empty);
});

test("a key event row opens its event on click, Enter and Space, and nowhere else", () => {
  const store = worldStore();
  const view = chapterView();
  const cards = chaptersOf(sourceOf(store, 260));
  const card = cards[1]!;
  const opened: number[] = [];
  showChapter(view, card, 260, store.civs, "", (one) => opened.push(one.id));
  const rows = el(view.host).querySelectorAll(".sc-event");
  expect(rows.every((row) => row.getAttribute("role") === "button" && row.getAttribute("tabindex") === "0")).toBe(true);
  rows[1]!.click();
  for (const key of ["Enter", " "]) {
    const keyEvent = fakeEvent("keydown", rows[0]!, key);
    rows[0]!.dispatchEvent(keyEvent);
    expect(keyEvent.defaultPrevented).toBe(true);
  }
  const other = fakeEvent("keydown", rows[2]!, "Tab");
  rows[2]!.dispatchEvent(other);
  expect(other.defaultPrevented).toBe(false);
  expect(opened).toEqual([card.keyEvents[1]!.id, card.keyEvents[0]!.id, card.keyEvents[0]!.id]);
  // wireCard alone wires the rows it is given, and draws nothing itself.
  const drawn = el(cardFor(card, 260, store.civs));
  const again: number[] = [];
  wireCard(drawn as unknown as HTMLElement, card.keyEvents, (one) => again.push(one.id));
  drawn.querySelectorAll(".sc-event")[0]!.click();
  expect(again).toEqual([card.keyEvents[0]!.id]);
});

// ---- The panels, driven through their own keys and clicks ----

interface PanelWorld {
  world: World;
  shown: HistoryEvent[];
  tools: Map<string, FakeElement>;
  panels: { isOpen: boolean; current: FakeElement | null };
}

function panelWorld(store: Store): PanelWorld {
  const shown: HistoryEvent[] = [];
  const tools = new Map<string, FakeElement>();
  let closed: (() => void) | null = null;
  const state = { isOpen: false, current: null as FakeElement | null };
  const panels = {
    get isOpen() {
      return state.isOpen;
    },
    get current() {
      return state.current;
    },
    make(id: string, title: string) {
      const heading = browser.document.createElement("h2");
      heading.textContent = title;
      const close = browser.document.createElement("button");
      close.addEventListener("click", () => panels.close());
      const body = browser.document.createElement("div");
      body.setAttribute("class", "side-body");
      body.setAttribute("tabindex", "-1");
      const panel = browser.document.createElement("section");
      panel.setAttribute("id", id);
      panel.setAttribute("class", "panel side-panel");
      panel.hidden = true;
      panel.append(heading, close, body);
      browser.document.body.append(panel);
      return { panel, heading, body };
    },
    open(panel: FakeElement, onClose: () => void): void {
      if (state.current === panel) return;
      if (state.current) state.current.hidden = true;
      state.current = panel;
      state.isOpen = true;
      closed = onClose;
      panel.hidden = false;
    },
    close(): void {
      if (!state.current) return;
      state.current.hidden = true;
      state.current = null;
      state.isOpen = false;
      const run = closed;
      closed = null;
      run?.();
    },
  };
  const info = {
    seed: 42, name: "Test World", width: 960, height: 540, startYear: -3000, regionCount: 1,
    regions: [{ id: 1, name: "Home", x: 10, y: 10 }] as RegionInfo[], labels: [], plates: [], settings: {}, retries: 0,
  };
  const world = {
    store,
    info,
    cells: { biome: new Uint8Array(0), elevation: new Uint8Array(0), plate: new Uint8Array(0), flags: new Uint8Array(0), cellRegion: new Uint16Array(0) },
    map: { camera: { center: { x: 0, y: 0 }, map: { width: 960 }, zoom: 2, step: () => false }, centerOn: () => {}, animate: () => {} },
    panels,
    addTool(label: string) {
      const button = browser.document.createElement("button");
      button.setAttribute("aria-label", label);
      button.setAttribute("aria-pressed", "false");
      tools.set(label, button);
      return button;
    },
    addMode: () => {},
    openCiv: () => {},
    openCity: () => {},
    openPerson: () => {},
    showEvent(one: HistoryEvent) {
      shown.push(one);
    },
    jumpTo: () => {},
    speed: () => 0,
    setSpeed: () => {},
    showPast: () => {},
    askCity: async () => null,
    askCiv: async () => null,
    god: { skipping: false },
    loaded: null,
    pickPlace: async () => null,
  } as unknown as World;
  return { world, shown, tools, panels: state };
}

function openWithKey(feature: Feature, key: string): void {
  // The page sends every unhandled key to the features in order, as a lower-case letter.
  browser.press("keydown", key);
  expect(feature.key?.(key)).toBe(true);
}

test("the story panel shows the chapter for the current year and pages through the rest", () => {
  const store = worldStore();
  resetPage();
  const panel = panelWorld(store);
  const feature = storySetUp(panel.world);
  openWithKey(feature, "y");
  const tool = panel.tools.get("Story and places")!;
  expect(tool.getAttribute("aria-pressed")).toBe("true");
  const panelEl = el(browser.document.getElementById("story-panel"));
  expect(panelEl.hidden).toBe(false);

  // The panel holds the chapter card for the year the world is at (260 CE, the 3rd century).
  const card = panelEl.querySelector(".sc-card")!;
  expect(card).not.toBeNull();
  expect(card.getAttribute("data-century")).toBe("3");
  expect(card.querySelector(".sc-title")!.textContent).toBe(chaptersOf(sourceOf(store, 260)).at(-1)!.title);
  expect(panelEl.querySelector(".story-chapter-now")!.textContent).toContain("chapter 3 of 3");
  // Its one key event is the temple, and opening it shows the store's own event.
  const rows = card.querySelectorAll(".sc-event");
  expect(rows).toHaveLength(1);
  expect(rows[0]!.querySelector(".sc-text")!.textContent).toBe("Aster raised a temple.");
  rows[0]!.click();
  expect(panel.shown).toEqual([store.event(7)]);
  // Enter opens it too, and the key is consumed so it does not also do something else on the page.
  const enter = fakeEvent("keydown", rows[0]!, "Enter");
  rows[0]!.dispatchEvent(enter);
  expect(enter.defaultPrevented).toBe(true);
  expect(panel.shown.map((one) => one.id)).toEqual([7, 7]);

  // Previous chapter goes back one century, to 101-200 CE.
  const [prev, next] = panelEl.querySelectorAll(".story-page");
  expect(prev!.disabled).toBe(false);
  expect(next!.disabled).toBe(false);
  prev!.click();
  expect(panelEl.querySelector(".sc-card")!.getAttribute("data-century")).toBe("2");
  expect(panelEl.querySelector(".story-chapter-now")!.textContent).toContain("chapter 2 of 3");
  expect(panelEl.querySelector(".story-chapter-now")!.textContent).toContain("paged back");
  // Its key events are the module's choice, in year order, with the world first marked.
  expect(panelEl.querySelectorAll(".sc-event").map((row) => row.querySelector(".sc-text")!.textContent)).toEqual(
    chaptersOf(sourceOf(store, 260))[1]!.keyEvents.map((one) => one.text),
  );
  expect(panelEl.querySelector(".sc-mark")!.textContent).toBe("World first");
  // Back again reaches the oldest century, and once more wraps to the present.
  prev!.click();
  expect(panelEl.querySelector(".sc-card")!.getAttribute("data-century")).toBe("-2");
  expect(panelEl.querySelector(".story-chapter-now")!.textContent).toContain("chapter 1 of 3");
  prev!.click();
  expect(panelEl.querySelector(".sc-card")!.getAttribute("data-century")).toBe("3");
  expect(panelEl.querySelector(".story-chapter-now")!.textContent).not.toContain("paged back");
  // Next walks forward again, wrapping from the last to the first.
  next!.click();
  expect(panelEl.querySelector(".sc-card")!.getAttribute("data-century")).toBe("-2");
  // A century paged to stays put while the world's year has not moved, even when a frame arrives.
  feature.frame?.(changes(store.year), { year: store.year, moment: store, lands: {} as never, live: false });
  expect(panelEl.querySelector(".sc-card")!.getAttribute("data-century")).toBe("-2");
  // The old duplicate chapter list is gone; the card is the one chapter view.
  expect(panelEl.querySelectorAll("ol.story-chapters")).toEqual([]);
  // Closing and opening the panel again starts on the chapter the world is living.
  expect(feature.key?.("y")).toBe(true);
  openWithKey(feature, "y");
  expect(panelEl.querySelector(".sc-card")!.getAttribute("data-century")).toBe("3");
  expect(panelEl.querySelector(".story-chapter-now")!.textContent).not.toContain("paged back");
});

test("with nothing written yet the story panel shows the shared empty message and no pager", () => {
  resetPage();
  const panel = panelWorld(new Store());
  const feature = storySetUp(panel.world);
  openWithKey(feature, "y");
  const panelEl = el(browser.document.getElementById("story-panel"));
  expect(panelEl.querySelector(".sc-empty")!.textContent).toBe(NO_CHAPTER_YET);
  expect(panelEl.querySelector(".sc-card")).toBeNull();
  expect(panelEl.querySelector(".story-chapter-now")!.textContent).toBe("");
  const buttons = panelEl.querySelectorAll(".story-page");
  expect(buttons).toHaveLength(2);
  expect(buttons.every((button) => button.disabled)).toBe(true);
  // Pressing does nothing, and nothing was invented.
  for (const button of buttons) button.click();
  expect(panelEl.querySelector(".sc-empty")!.textContent).toBe(NO_CHAPTER_YET);
});

test("the card follows the world as years, events and realms arrive while the panel is open", () => {
  const store = worldStore();
  resetPage();
  const panel = panelWorld(store);
  const feature = storySetUp(panel.world);
  openWithKey(feature, "y");
  const panelEl = el(browser.document.getElementById("story-panel"));
  expect(panelEl.querySelector(".sc-card")!.getAttribute("data-century")).toBe("3");
  // A new century with a stat and an event moves the card to it on the next frame.
  const at410 = changes(410, {
    events: [event(8, { year: 410, type: 1, civs: [1], text: "*Aster* founded a town." })],
    stats: [stat(410, { population: 9000, furthestAge: 4 })],
  });
  store.apply(at410);
  feature.frame?.(at410, { year: store.year, moment: store, lands: {} as never, live: false });
  const moved = panelEl.querySelector(".sc-card")!;
  expect(moved.getAttribute("data-century")).toBe("5");
  expect(moved.querySelector(".sc-title")!.textContent).toBe(chaptersOf(sourceOf(store, 410)).at(-1)!.title);
  expect(moved.textContent).toContain("so far");
  expect(panelEl.querySelector(".story-chapter-now")!.textContent).toContain("chapter 4 of 4");
  // A new event in the century being lived updates the card too, still on the same century.
  const at470 = changes(470, { events: [event(9, { year: 470, type: 0, civs: [1], major: true, text: "*Aster* held the pass." })] });
  store.apply(at470);
  feature.frame?.(at470, { year: store.year, moment: store, lands: {} as never, live: false });
  expect(panelEl.querySelector(".sc-card")!.getAttribute("data-century")).toBe("5");
  expect(panelEl.querySelectorAll(".sc-event").map((row) => row.querySelector(".sc-text")!.textContent)).toContain("Aster held the pass.");
  // A new realm only changes a subtitle or a dot, never adds a row that the store has not got.
  expect(panelEl.querySelectorAll(".sc-event").every((row) => {
    const text = row.querySelector(".sc-text")!.textContent;
    return store.events.some((one) => one.text.replaceAll("*", "") === text);
  })).toBe(true);
});

test("rendering does not touch the store or invent records", () => {
  const store = worldStore();
  const snapshot = (): string => JSON.stringify({ year: store.year, events: store.events, stats: store.stats, civs: [...store.civs.values()] });
  const before = snapshot();
  resetPage();
  const panel = panelWorld(store);
  const feature = storySetUp(panel.world);
  openWithKey(feature, "y");
  const panelEl = el(browser.document.getElementById("story-panel"));
  const [prev] = panelEl.querySelectorAll(".story-page");
  prev!.click();
  prev!.click();
  feature.frame?.(changes(store.year), { year: store.year, moment: store, lands: {} as never, live: false });
  expect(snapshot()).toBe(before);
  // Every row shown comes from an event in the store.
  for (const row of panelEl.querySelectorAll(".sc-event")) {
    expect(store.events.some((one) => one.text.replaceAll("*", "") === row.querySelector(".sc-text")!.textContent)).toBe(true);
  }
});

test("the recap does not show chapter cards; they live in the story panel", () => {
  const store = worldStore();
  resetPage();
  const panel = panelWorld(store);
  const feature = recapSetUp(panel.world);
  openWithKey(feature, "r");
  expect(panel.tools.get("Recap")!.getAttribute("aria-pressed")).toBe("true");
  const recapEl = el(browser.document.getElementById("recap-panel"));
  expect(recapEl.hidden).toBe(false);
  expect(recapEl.querySelector(".sc-card")).toBeNull();
  expect(recapEl.textContent).not.toContain(NO_CHAPTER_YET);
});
