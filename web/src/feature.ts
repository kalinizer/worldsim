import type { Changes, CityDetail, CivDetail, HistoryEvent, Lands, PersonTies, Speed, WorldInfo } from "./contract";
import type { GodLink } from "./god-link";
import type { Save } from "./god-saves";
import type { MapView } from "./map/view";
import type { Moment, Store } from "./store";
import { make } from "./ui/dom";

/** What the map should show: now, or a moment in the past. */
export interface View {
  readonly year: number;
  readonly moment: Moment;
  readonly lands: Lands;
  /** False while looking at the past. */
  readonly live: boolean;
}

/** Everything a feature may use. Features never import main.ts or each other. */
export interface World {
  readonly store: Store;
  readonly info: WorldInfo;
  /** Cell arrays. Never change them. */
  readonly cells: { biome: Uint8Array; elevation: Uint8Array; plate: Uint8Array; flags: Uint8Array; cellRegion: Uint16Array };
  readonly map: MapView;
  /** Panels on the right, one at a time. */
  readonly panels: SidePanels;
  /** Adds a button at the top. `path` is an 18 x 18 line icon. Set its aria-pressed yourself. */
  addTool(label: string, key: string, path: string, press: () => void): HTMLButtonElement;
  /** Adds a button to the map mode switch. React to it with `map.onMode`. */
  addMode(name: string, label: string): void;
  openCiv(id: number): void;
  /** The city and people features replace these two with their own. */
  openCity: (id: number) => void;
  openPerson: (id: number) => void;
  /** 0937: the region panel replaces this with its own. */
  openRegion: (region: number) => void;
  /** Jumps to an event and marks it on the map. */
  showEvent(event: HistoryEvent): void;
  jumpTo(region: number): void;
  speed(): Speed;
  setSpeed(speed: Speed): void;
  /** Shows the past, or the present again with null. */
  showPast(view: View | null): void;
  askCity(id: number): Promise<CityDetail | null>;
  /** What the core says about a realm, without opening its panel. */
  askCiv(id: number): Promise<CivDetail | null>;
  /** Family, allies and rivals of one person, from the core's story layer. */
  askTies(id: number): Promise<PersonTies | null>;
  /** 0160: what a region yields, best first, as names. */
  askRegionGoods(region: number): Promise<string[]>;
  /** The god game: what the core says about it, and how to ask for something. */
  readonly god: GodLink;
  /** The saved game this page started from, or null. */
  readonly loaded: Save | null;
  /** Waits for a click on land and returns the place, or null when the player changed their mind. */
  pickPlace(prompt: string): Promise<Place | null>;
}

export interface Place {
  region: number;
  civ: number;
}

export interface Feature {
  /** New data arrived. `changes` is null once, at the start, when the store already holds the first frame.
   * Called up to 30 times per second, also while the map shows the past. */
  frame?(changes: Changes | null, now: View): void;
  /** Draw this on the map. Called after `frame`, and whenever the timeline moves. Skip work when nothing changed. */
  draw?(view: View): void;
  /** A key was pressed outside text fields, in lower case. Return true if it was yours. */
  key?(key: string): boolean;
}

export type SetUp = (world: World) => Feature;

/** A panel on the right side. Only one is open at a time, and it takes the place of the civ panel. */
export class SidePanels {
  #open: { panel: HTMLElement; closed: () => void } | null = null;
  readonly #changed: () => void;

  constructor(changed: () => void) {
    this.#changed = changed;
  }

  get isOpen(): boolean {
    return this.#open !== null;
  }

  get current(): HTMLElement | null {
    return this.#open?.panel ?? null;
  }

  /** Makes a hidden panel with a title and a close button. Fill the returned body. */
  make(id: string, title: string): { panel: HTMLElement; heading: HTMLElement; body: HTMLElement } {
    const heading = make("h2", { class: "name", id: `${id}-title` }, title);
    const close = make("button", { type: "button", class: "close", "aria-label": `Close ${title}` }, "×");
    close.addEventListener("click", () => this.close());
    const body = make("div", { class: "side-body", tabindex: "-1" });
    const panel = make(
      "section",
      { id, class: "panel side-panel", "aria-labelledby": `${id}-title`, hidden: true },
      make("header", {}, heading, close),
      body,
    );
    document.body.append(panel);
    return { panel, heading, body };
  }

  /** Opens a panel and closes the one that was open. `closed` runs when it goes away. */
  open(panel: HTMLElement, closed: () => void = () => {}): void {
    if (this.#open?.panel === panel) return;
    this.#shut();
    this.#open = { panel, closed };
    panel.hidden = false;
    this.#changed();
  }

  close(): void {
    if (!this.#open) return;
    this.#shut();
    this.#changed();
  }

  #shut(): void {
    const before = this.#open;
    this.#open = null;
    if (!before) return;
    before.panel.hidden = true;
    before.closed();
  }
}
