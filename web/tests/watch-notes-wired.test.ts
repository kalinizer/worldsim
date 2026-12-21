import { expect, test } from "vitest";
import type { Changes, Civ, HistoryEvent, RegionInfo, WorldInfo } from "../src/contract";
import type { Feature, View, World } from "../src/feature";
import { setUp } from "../src/features/story";
import { loadNotes, MAX_NOTES, saveNotes, watchNotesKey, type NoteStorage } from "../src/features/watch-notes";
import { Store } from "../src/store";

// The page feature is plain DOM. This test is not a browser, so a small element tree stands in
// for the few nodes the story panel builds with make() and refill().

type Listener = (event: unknown) => void;

interface FakeElement {
  tag: string;
  attrs: Map<string, string>;
  children: (FakeElement | string)[];
  listeners: Map<string, Listener[]>;
  value: string;
  hidden: boolean;
  disabled: boolean;
  textContent: string;
  dataset: Record<string, string>;
  style: { setProperty(name: string, value: string): void; removeProperty(name: string): void };
  classList: { toggle(name: string, on: boolean): void; contains(name: string): boolean };
  setAttribute(name: string, value: string): void;
  getAttribute(name: string): string | null;
  append(...children: (FakeElement | string | null | false)[]): void;
  replaceChildren(...children: (FakeElement | string | null | false)[]): void;
  addEventListener(type: string, fn: Listener): void;
  querySelectorAll(selector: string): FakeElement[];

  focus(): void;
  click(): void;
}

function fakeElement(tag: string, attributes: Record<string, string | boolean> = {}): FakeElement {
  const el: FakeElement = {
    tag,
    attrs: new Map(),
    children: [],
    listeners: new Map(),
    value: "",
    hidden: false,
    disabled: false,
    get textContent() {
      return el.children.map((child) => (typeof child === "string" ? child : child.textContent)).join("");
    },
    set textContent(value: string) {
      el.children = value === "" ? [] : [value];
    },
    dataset: {},
    style: (() => {
      const props = new Map<string, string>();
      return {
        setProperty(name: string, value: string) {
          props.set(name, value);
        },
        removeProperty(name: string) {
          props.delete(name);
        },
      };
    })(),
    setAttribute(name, value) {
      el.attrs.set(name, value);
      if (name === "hidden") el.hidden = true;
      if (name.startsWith("data-")) el.dataset[name.slice(5)] = value;
    },
    getAttribute: (name) => el.attrs.get(name) ?? null,
    append(...children) {
      for (const child of children) if (child !== null && child !== false) el.children.push(child);
    },
    replaceChildren(...children) {
      el.children = [];
      el.append(...children);
    },
    addEventListener(type, fn) {
      const list = el.listeners.get(type) ?? [];
      list.push(fn);
      el.listeners.set(type, list);
    },
    classList: {
      toggle(name, on) {
        const set = new Set((el.attrs.get("class") ?? "").split(/\s+/).filter(Boolean));
        if (on) set.add(name);
        else set.delete(name);
        el.attrs.set("class", [...set].join(" "));
      },
      contains: (name) => (el.attrs.get("class") ?? "").split(/\s+/).includes(name),
    },
    querySelectorAll(selector) {
      const found: FakeElement[] = [];
      const matches = (one: FakeElement): boolean => (selector.startsWith(".") ? one.classList.contains(selector.slice(1)) : one.tag === selector);
      const walk = (one: FakeElement): void => {
        for (const child of one.children) {
          if (typeof child === "string") continue;
          if (matches(child)) found.push(child);
          walk(child);
        }
      };
      walk(el);
      return found;
    },
    focus: () => {},
    click() {
      if (el.disabled) return;
      for (const fn of el.listeners.get("click") ?? []) fn({ target: el });
    },
  };
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, String(value));
  return el;
}

const civ = (id: number): Civ => ({
  id, name: `Civ${id}`, stage: 1, age: 0, color: 1, emblem: 0, capital: 0, population: 1, foundedYear: 0, endedYear: null,
  government: 0, flag: 0, ruler: 0, faith: 0, folk: 0, path: 0, overlord: 0, wealth: 1, golden: false,
});
const event = (id: number, year: number): HistoryEvent => ({
  id, year, type: 0, civs: [1], region: 1, major: false, epoch: false, text: `Something happened in ${year}.`,
});
const changes = (year: number, events: HistoryEvent[] = []): Changes => ({
  year, civs: [civ(1)], settlements: [], events, faiths: [], folks: [], persons: [], routes: [], sites: [], blocs: [], stats: [], battles: [],
  climate: { temperature: 0, era: 0, warming: 0 },
});

const REGIONS: RegionInfo[] = [
  { id: 1, name: "Ostra Vale", x: 100, y: 100 },
  { id: 2, name: "Nym Reach", x: 400, y: 100 },
];

function memoryStorage(): NoteStorage & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return { items, getItem: (key) => items.get(key) ?? null, setItem: (key, value) => void items.set(key, value) };
}

interface Panel extends FakeElement {
  body: FakeElement;
  heading: FakeElement;
}

interface Harness {
  store: Store;
  body: FakeElement;
  camera: { center: { x: number; y: number } };
  tools: Map<string, FakeElement>;
  /** The open story panel. */
  panel(): FakeElement;
  /** The button in the open panel whose text is exactly `label`. */
  button(label: string): FakeElement;
  text(): FakeElement;
  /** The notes list in the open panel, as its rows' text. */
  rows(): string[];
  /** Applies a frame at a new year, as the page does as the world runs. */
  advance(year: number): void;
}

/** Starts the story feature on a fake page with a store at `year`, runs `run`, then puts the page back. */
function withStory(seed: number, year: number, run: (h: Harness) => void): void {
  const store = new Store();
  store.apply(changes(year, [event(1, year)]));
  const body = fakeElement("body");
  const doc = { body, activeElement: null, createElement: (tag: string) => fakeElement(tag), addEventListener: () => {} };
  const win = {
    matchMedia: () => ({ matches: true }),
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    addEventListener: () => {},
  };

  class FakeHTMLElement {}
  const saved = { document: globalThis.document, window: globalThis.window, HTMLElement: globalThis.HTMLElement, CSS: globalThis.CSS };
  Object.assign(globalThis, { document: doc, window: win, HTMLElement: FakeHTMLElement, CSS: { escape: (text: string) => text } });

  let current: Panel | null = null;
  const panels = {
    make(id: string, title: string): { panel: Panel; heading: FakeElement; body: FakeElement } {
      const panel = fakeElement("section", { id, hidden: true }) as Panel;
      const heading = fakeElement("h2", { class: "name" });
      heading.textContent = title;
      const panelBody = fakeElement("div", { class: "side-body", tabindex: "-1" });
      panel.heading = heading;
      panel.body = panelBody;
      panel.append(heading, panelBody);
      body.append(panel);
      return { panel, heading, body: panelBody };
    },
    open(panel: Panel) {
      if (current) current.hidden = true;
      current = panel;
      panel.hidden = false;
    },
    close() {
      if (current) current.hidden = true;
      current = null;
    },
  };
  const tools = new Map<string, FakeElement>();
  const camera = { center: { x: 100, y: 100 } };
  const info = {
    seed, name: "Testworld", width: 960, height: 540, startYear: -3000, regionCount: REGIONS.length, regions: REGIONS,
    labels: [], plates: [], settings: {}, retries: 0,
  } as WorldInfo;
  const world = {
    store,
    info,
    cells: { biome: new Uint8Array(0), elevation: new Uint8Array(0), plate: new Uint8Array(0), flags: new Uint8Array(0), cellRegion: new Uint16Array(0) },
    map: { camera, centerOn: (x: number, y: number) => void (camera.center = { x, y }), animate: () => {}, zoom: 1, step: () => false },
    panels,
    addTool(label: string, key: string, _icon: string, press: () => void) {
      const button = fakeElement("button", { type: "button", title: `${label} (${key})` });
      button.textContent = label;
      button.addEventListener("click", press);
      tools.set(label, button);
      return button;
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
  const feature: Feature = setUp(world);
  const lands = { owner: new Uint16Array(0), population: new Uint32Array(0), faith: new Uint16Array(0), folk: new Uint16Array(0), state: new Uint8Array(0), development: new Uint8Array(0) };
  const view = (): View => ({ year: store.year, moment: store, lands, live: true });
  const advance = (next: number): void => {
    const made = changes(next);
    store.apply(made);
    feature.frame?.(made, view());
  };
  feature.frame?.(null, view());
  const harness: Harness = {
    store,
    body,
    camera,
    tools,
    advance,
    panel() {
      if (!current) throw new Error("No panel is open");
      return current;
    },
    button(name) {
      // A button answers to its accessible name: the aria-label when there is one, else its text.
      const found = harness.panel().querySelectorAll("button").find((button) => (button.getAttribute("aria-label") ?? button.textContent) === name);
      if (!found) throw new Error(`No button "${name}" in the open panel`);
      return found;
    },
    text() {
      return harness.panel().querySelectorAll("textarea")[0]!;
    },
    rows() {
      const list = harness.panel().querySelectorAll("ul").find((el) => el.getAttribute("aria-label") === "Notes")!;
      return list.querySelectorAll("li").map((li) => li.textContent);
    },
  };
  try {
    harness.tools.get("Story and places")!.click();
    run(harness);
  } finally {
    for (const [name, value] of Object.entries(saved)) (globalThis as unknown as Record<string, unknown>)[name] = value;
  }
}

/** Runs `run` with localStorage pointing at a fresh in-memory shelf. */
function withStorage(run: (storage: NoteStorage & { items: Map<string, string> }) => void): void {
  const storage = memoryStorage();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true, writable: true });
  try {
    run(storage);
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete (globalThis as unknown as { localStorage?: unknown }).localStorage;
  }
}

test("the story tool opens a notes group that adds notes on the store's year and on the place in the middle of the map", () => {
  withStorage((storage) => {
    withStory(42, -2999, (h) => {
      expect(h.tools.has("Story and places")).toBe(true);
      const yearButton = h.button("This year");
      const placeButton = h.button("Ostra Vale");
      const addButton = h.button("Add note");

      // The note takes the store's current year; the camera middle is the first region, Ostra Vale.
      expect(yearButton.getAttribute("aria-pressed")).toBe("true");
      expect(placeButton.getAttribute("aria-pressed")).toBe("false");
      h.text().value = "  The first year  ";
      addButton.click();
      expect(loadNotes(42, storage)).toEqual([{ id: 1, year: -2999, region: 0, text: "The first year" }]);
      expect(h.text().value).toBe("");
      // The note is shown under its year, in the words the year module makes; 0 is 1 BCE, so -2999 is 3,000 BCE.
      expect(h.rows()).toEqual(["3,000 BCE", "The first year×"]);

      // No year, the place in the middle of the map: the region name comes from WorldInfo.
      yearButton.click();
      expect(yearButton.getAttribute("aria-pressed")).toBe("false");
      placeButton.click();
      expect(placeButton.getAttribute("aria-pressed")).toBe("true");
      h.text().value = "Watchtower";
      addButton.click();
      expect(loadNotes(42, storage)).toEqual([
        { id: 1, year: -2999, region: 0, text: "The first year" },
        { id: 2, year: null, region: 1, text: "Watchtower" },
      ]);
      expect(h.rows()).toEqual(["3,000 BCE", "The first year×", "Places only", "WatchtowerOstra Vale×"]);

      // With the place still on, moving the map moves the place it pins to, and the year follows the world.
      yearButton.click();
      h.camera.center = { x: 400, y: 100 };
      h.advance(-2998);
      // Still on, but now at the region in the middle of the map: the name and place come from WorldInfo.
      const moved = h.button("Nym Reach");
      expect(moved.getAttribute("aria-pressed")).toBe("true");
      h.text().value = "Rivers meet here.";
      addButton.click();
      expect(loadNotes(42, storage)[2]).toEqual({ id: 3, year: -2998, region: 2, text: "Rivers meet here." });
      expect(h.rows()).toEqual([
        "2,999 BCE", "Rivers meet here.Nym Reach×",
        "3,000 BCE", "The first year×",
        "Places only", "WatchtowerOstra Vale×",
      ]);

      // Removing a note drops only that note and keeps the rest saved.
      h.button("Remove note Watchtower").click();
      expect(loadNotes(42, storage).map((note) => note.text)).toEqual(["The first year", "Rivers meet here."]);
    });
  });
});

test("the place label follows the map even while the year is turned off", () => {
  withStorage(() => {
    withStory(42, -2999, (h) => {
      h.button("This year").click();
      h.button("Ostra Vale").click();
      h.camera.center = { x: 400, y: 100 };
      h.advance(-2998);
      // A frame redraws the target for the new camera middle, not only for a new year.
      expect(h.button("Nym Reach").getAttribute("aria-pressed")).toBe("true");
    });
  });
});

test("notes are read from localStorage for this seed and stay saved for the next visit", () => {
  withStorage((storage) => {
    saveNotes(42, [{ id: 1, year: -2998, region: 0, text: "Kept from the past" }], storage);
    saveNotes(7, [{ id: 1, year: -100, region: 0, text: "Another world" }], storage);
    expect(storage.items.get(watchNotesKey(42))).toBeTruthy();
    withStory(42, -2999, (h) => {
      expect(h.rows().some((row) => row.includes("Kept from the past"))).toBe(true);
      expect(h.rows().some((row) => row.includes("Another world"))).toBe(false);
    });
  });
});

test("a full shelf refuses new notes, and a note with no target cannot be added, without losing the words", () => {
  withStorage((storage) => {
    withStory(42, -2999, (h) => {
      // The year follows the world until the viewer clears it.
      h.advance(-2980);
      h.text().value = "Later note";
      h.button("Add note").click();
      expect(loadNotes(42, storage)).toEqual([{ id: 1, year: -2980, region: 0, text: "Later note" }]);

      // Cleared both ways, there is nothing to pin the note to: the button is off and no note is saved.
      h.button("This year").click();
      expect(h.button("Add note").disabled).toBe(true);
      h.text().value = "Nowhere yet";
      h.button("Add note").click();
      expect(h.text().value).toBe("Nowhere yet");
      expect(loadNotes(42, storage)).toHaveLength(1);
    });
    const full = Array.from({ length: MAX_NOTES }, (_, i) => ({ id: i + 1, year: i, region: 0, text: `T${i}` }));
    saveNotes(42, full, storage);
    withStory(42, -2999, (h) => {
      expect(h.button("Add note").disabled).toBe(true);
      h.text().value = "One too many";
      h.button("Add note").click();
      expect(h.text().value).toBe("One too many");
      expect(loadNotes(42, storage)).toEqual(full);
    });
  });
});

test("a saved note shows its year and place, and empty text is refused with the draft left as typed", () => {
  withStorage((storage) => {
    const saved = [{ id: 1, year: 0, region: 2, text: "Line one\nLine two" }];
    saveNotes(99, saved, storage);
    withStory(99, -50, (h) => {
      // 0 is 1 BCE, and the region name comes from WorldInfo, not from the note.
      expect(h.rows()).toEqual(["1 BCE", "Line one\nLine twoNym Reach×"]);

      // Empty text is refused by addNote() and the draft stays as typed.
      h.text().value = "   ";
      h.button("Add note").click();
      expect(h.text().value).toBe("   ");
      expect(loadNotes(99, storage)).toEqual(saved);
    });
  });
});
