import type { HistoryEvent } from "../contract";
import { nextReading, type Reading, readingClasses, readingLabel } from "./reading-logic";
import { EVENT_COLORS } from "../map/palette";
import type { Store } from "../store";
import { centuryOf, formatCentury, formatYear } from "../year";
import { centuryStart, emptyTally, headlineOf, tallyEvent, voiceLine, voiceOf, type Tally } from "./chronicle-voice";
import { BIG_EVENTS, firstMet, matches, type Filter } from "./chronicle-filter";
import { dot, element, make, refill } from "./dom";
import { eventIcon, pinIcon } from "./icons";
import { EVENT_TYPES, civColor, eventText, plural } from "./text";
import { chronicleText, lineText } from "./chronicle-export";
import { whyLine } from "./why";
import { Bookmarks } from "./chronicle-bookmarks";

/** Rows added at a time while scrolling. */
const PAGE = 100;
const CIV_CHIPS = 5;

interface Century {
  section: HTMLElement;
  list: HTMLElement;
  count: HTMLElement;
  /** 0875: the voice line and what the century's events felt like. */
  voice: HTMLElement;
  said: string;
  tally: Tally;
}

/** The full log: search, filters, centuries and a jump to where each event happened. */
export class Chronicle {
  readonly #drawer = element("chronicle");
  readonly #scroll = element("chronicle-scroll");
  readonly #search = element<HTMLInputElement>("search");
  readonly #sort = element<HTMLButtonElement>("sort");
  readonly #store: Store;
  readonly #places: readonly string[];
  readonly #jump: (event: HistoryEvent) => void;
  readonly #filter: Filter = { type: null, civ: null, search: "" };
  readonly #centuries = new Map<number, Century>();
  readonly #counts = new Map<number, number>();
  /** Matching events, oldest first. */
  #found: HistoryEvent[] = [];
  /** How many stored events have been checked against the filter. */
  #read = 0;
  #newestFirst = true;
  /** The part of #found that has rows, from `#from` up to but not including `#to`. */
  #from = 0;
  #to = 0;
  #allCivs = false;
  #chips = "";
  #picked = 0;
  readonly #marks: Bookmarks;

  constructor(store: Store, places: readonly string[], jump: (event: HistoryEvent) => void, close: () => void, world = "") {
    this.#store = store;
    this.#marks = new Bookmarks(world);
    this.#places = places;
    this.#jump = jump;
    element("chronicle-close").addEventListener("click", close);
    this.#search.addEventListener("input", () => {
      this.#filter.search = this.#search.value;
      this.#rebuild();
    });
    this.#sort.addEventListener("click", () => {
      this.#newestFirst = !this.#newestFirst;
      this.#sort.textContent = this.#newestFirst ? "Newest first" : "Oldest first";
      this.#rebuild();
    });
    element("export-log").addEventListener("click", () => {
      const blob = new Blob([chronicleText(this.#store.events)], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "chronicle.txt";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    // 0858: reading mode: the log in large serif type in the middle, the map dimmed behind it.
    // 0873 and 0926: further presses give an old book page, then a watch party layout.
    const reading = element("reading-mode");
    let mode: Reading = "off";
    reading.addEventListener("click", () => {
      mode = nextReading(mode);
      document.body.classList.remove("reading", "book", "party");
      document.body.classList.add(...readingClasses(mode));
      reading.setAttribute("aria-pressed", String(mode !== "off"));
      reading.textContent = readingLabel(mode);
    });
    this.#scroll.addEventListener("scroll", () => {
      const { scrollTop, clientHeight, scrollHeight } = this.#scroll;
      if (scrollTop + clientHeight > scrollHeight - 600) this.#addPage();
    });
    this.#drawTypes();
  }

  get isOpen(): boolean {
    return !this.#drawer.hidden;
  }

  open(civ?: number): void {
    if (civ !== undefined) {
      this.#filter.civ = civ;
      delete this.#filter.knownBy;
      this.#filter.type = null;
      this.#filter.turning = false;
      this.#filter.search = this.#search.value = "";
      this.#drawTypes();
    }
    this.#drawer.hidden = false;
    this.#chips = "";
    this.#rebuild();
  }

  close(): void {
    this.#drawer.hidden = true;
  }

  focusSearch(): void {
    this.#search.focus();
    this.#search.select();
  }

  /** Call after new events arrived. Does nothing while closed. */
  update(): void {
    if (!this.isOpen) return;
    const before = this.#found.length;
    this.#readNew();
    if (this.#newestFirst) {
      for (const event of this.#found.slice(before)) this.#addRow(event, "top");
      this.#to = this.#found.length;
      this.#trim();
    } else if (this.#to === before) {
      this.#addPage();
    }
    this.#drawCounts();
    this.#drawCivs();
  }

  /** While watching the top of a live log, drops old rows at the bottom. Scrolling brings them back. */
  #trim(): void {
    if (this.#scroll.scrollTop > 50) return;
    while (this.#to - this.#from > 3 * PAGE) {
      const number = centuryOf(this.#found[this.#from++]!.year);
      const century = this.#centuries.get(number)!;
      century.list.lastElementChild?.remove();
      if (century.list.childElementCount > 0) continue;
      century.section.remove();
      this.#centuries.delete(number);
    }
  }

  #readNew(): void {
    const { events } = this.#store;
    for (; this.#read < events.length; this.#read++) {
      const event = events[this.#read]!;
      if (!matches(event, this.#filter, this.#store, this.#places)) continue;
      this.#found.push(event);
      const century = centuryOf(event.year);
      this.#counts.set(century, (this.#counts.get(century) ?? 0) + 1);
    }
  }

  #rebuild(): void {
    this.#found = [];
    this.#read = 0;
    this.#counts.clear();
    this.#centuries.clear();
    this.#scroll.replaceChildren();
    this.#scroll.scrollTop = 0;
    this.#readNew();
    this.#from = this.#to = this.#newestFirst ? this.#found.length : 0;
    this.#addPage();
    this.#drawCounts();
    this.#drawCivs();
  }

  /** Adds older rows below, or newer ones when the oldest come first. */
  #addPage(): void {
    if (this.#newestFirst) {
      const end = Math.max(0, this.#from - PAGE);
      while (this.#from > end) this.#addRow(this.#found[--this.#from]!, "bottom");
    } else {
      const end = Math.min(this.#found.length, this.#to + PAGE);
      while (this.#to < end) this.#addRow(this.#found[this.#to++]!, "bottom");
    }
  }

  #addRow(event: HistoryEvent, side: "top" | "bottom"): void {
    const number = centuryOf(event.year);
    let century = this.#centuries.get(number);
    if (!century) {
      const count = make("span", { class: "caption" });
      const list = make("ul");
      const said = voiceOf(this.#store.stats, centuryStart(number));
      const voice = make("span", { class: "caption log-voice" }, said);
      const section = make("section", {}, make("h3", {}, formatCentury(number), " ", count, " ", voice), list);
      century = { section, list, count, voice, said, tally: emptyTally() };
      this.#centuries.set(number, century);
      if (side === "top") this.#scroll.prepend(section);
      else this.#scroll.append(section);
    }
    tallyEvent(century.tally, event);
    const line = voiceLine(century.said, century.tally);
    if (century.voice.textContent !== line) century.voice.textContent = line;
    // 1070: newspaper headlines over major events once the record comes from the press.
    const headline = headlineOf(century.said, event);
    const row = make(
      "button",
      { type: "button", class: event.epoch ? "log-row epoch" : "log-row", title: "Show on the map", "data-id": String(event.id), "aria-pressed": String(event.id === this.#picked) },
      make("span", { class: "caption when" }, formatYear(event.year)),
      eventIcon(event.type),
      ...(headline ? [make("b", { class: "log-headline" }, headline)] : []),
      eventText(event.text),
      pinIcon() as unknown as HTMLElement,
    );
    row.addEventListener("click", () => this.#pick(event));
    const copy = make("button", { type: "button", class: "log-copy", title: "Copy this line as text", "aria-label": "Copy this line as text" }, "Copy");
    copy.addEventListener("click", () => {
      void navigator.clipboard?.writeText(lineText(event)).then(() => {
        copy.textContent = "Copied";
        window.setTimeout(() => (copy.textContent = "Copy"), 1_500);
      });
    });
    const marked = this.#marks.has(event.id);
    const mark = make("button", { type: "button", class: "log-mark", "aria-pressed": String(marked), title: "Bookmark this line", "aria-label": "Bookmark this line" }, marked ? "★" : "☆");
    mark.addEventListener("click", () => {
      const on = this.#marks.toggle(event.id);
      mark.setAttribute("aria-pressed", String(on));
      mark.textContent = on ? "★" : "☆";
    });
    const item = make("li", { class: "log-item" }, row, mark, copy, whyLine(event, this.#store, (earlier) => this.#pick(earlier, true), event.id === this.#picked));
    if (side === "top") century.list.prepend(item);
    else century.list.append(item);
  }

  /** Marks the row of an event and shows the event on the map. `scroll` also brings its row into view, if it has one. */
  #pick(event: HistoryEvent, scroll = false): void {
    this.#picked = event.id;
    for (const other of this.#scroll.querySelectorAll('[aria-pressed="true"]')) other.setAttribute("aria-pressed", "false");
    const row = this.#scroll.querySelector<HTMLElement>(`[data-id="${event.id}"]`);
    row?.setAttribute("aria-pressed", "true");
    if (scroll) row?.scrollIntoView({ block: "center" });
    this.#jump(event);
  }

  #drawCounts(): void {
    for (const [number, { count }] of this.#centuries) {
      count.textContent = plural(this.#counts.get(number) ?? 0, "entry", "entries");
    }
    const { events, year } = this.#store;
    const total = events.length.toLocaleString("en-US");
    element("chronicle-span").textContent = events.length
      ? `${plural(events.length, "entry", "entries")} from ${formatYear(events[0]!.year)} to ${formatYear(year)}`
      : "Nothing has happened yet. Press play.";
    element("found").textContent =
      this.#found.length === events.length
        ? `Showing all ${total}`
        : `Showing ${this.#found.length.toLocaleString("en-US")} of ${total}`;
  }

  #drawTypes(): void {
    const set = (type: number | null) => {
      this.#filter.type = type;
      this.#filter.turning = false;
      this.#drawTypes();
      this.#rebuild();
    };
    refill(
      element("type-chips"),
      chip("All", "type-all", this.#filter.type === null && !this.#filter.turning, () => set(null)),
      chip("Turning points", "type-turning", this.#filter.turning === true, () => {
        this.#filter.type = null;
        this.#filter.turning = true;
        this.#drawTypes();
        this.#rebuild();
      }),
      chip("Big events only", "type-big", this.#filter.least !== undefined, () => {
        this.#filter.least = this.#filter.least === undefined ? BIG_EVENTS : undefined;
        this.#drawTypes();
        this.#rebuild();
      }),
      chip("Bookmarked", "type-marked", this.#filter.marked !== undefined, () => {
        this.#filter.marked = this.#filter.marked === undefined ? this.#marks.ids : undefined;
        this.#drawTypes();
        this.#rebuild();
      }),
      ...EVENT_TYPES.map((name, type) =>
        chip(name, `type-${type}`, this.#filter.type === type && !this.#filter.turning, () => set(type), EVENT_COLORS[type]),
      ),
    );
  }

  /** The most populous realms, plus the picked one even if it is long gone. */
  #drawCivs(): void {
    const realms = this.#store.realms();
    const shown = this.#allCivs ? realms : realms.slice(0, CIV_CHIPS);
    const picked = this.#filter.civ === null ? undefined : this.#store.civs.get(this.#filter.civ);
    if (picked && !shown.includes(picked)) shown.unshift(picked);
    const more = realms.filter((civ) => !shown.includes(civ)).length;
    const key = `${this.#filter.civ}|${this.#filter.knownBy ? 1 : 0}|${more}|${shown.map((civ) => civ.id).join()}`;
    if (key === this.#chips) return;
    this.#chips = key;
    const set = (civ: number | null) => {
      this.#filter.civ = civ;
      delete this.#filter.knownBy;
      this.#rebuild();
    };
    // 0919: the chronicle as the picked realm knew it.
    const eyes = () => {
      if (this.#filter.civ === null) return;
      if (this.#filter.knownBy) delete this.#filter.knownBy;
      else this.#filter.knownBy = { civ: this.#filter.civ, met: firstMet(this.#store.events, this.#filter.civ) };
      this.#chips = "";
      this.#rebuild();
    };
    const toggle = (all: boolean) => {
      this.#allCivs = all;
      this.#drawCivs();
    };
    refill(
      element("civ-chips"),
      chip("All civs", "civ-all", this.#filter.civ === null, () => set(null)),
      ...shown.map((civ) => chip(civ.name, `civ-${civ.id}`, this.#filter.civ === civ.id, () => set(civ.id), civColor(civ))),
      picked !== undefined && chip(`As ${picked.name} knew it`, "civ-eyes", this.#filter.knownBy !== undefined, eyes),
      more > 0 && chip(`+ ${more} more`, "civ-more", null, () => toggle(true)),
      this.#allCivs && realms.length > CIV_CHIPS && chip("Show fewer", "civ-fewer", null, () => toggle(false)),
    );
  }
}

/** A filter button. `pressed` is null for buttons that do not stay pressed. */
function chip(text: string, key: string, pressed: boolean | null, act: () => void, color?: string): HTMLElement {
  const made = make(
    "button",
    { type: "button", class: "chip", "data-key": key, ...(pressed === null ? {} : { "aria-pressed": String(pressed) }) },
    color ? dot(color) : null,
    text,
  );
  made.addEventListener("click", act);
  return made;
}
