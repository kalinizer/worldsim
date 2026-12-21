import { make } from "./dom";

/** Keys the page itself knows, as shown in the shortcuts list. Tools add their own from their buttons. */
export const PAGE_KEYS: readonly (readonly [string, string])[] = [
  ["Space", "Pause or play"],
  [", and .", "Slower and faster"],
  ["1 to 5", "Half a year, 1, 5, 25 or 100 years a second"],
  ["Hold Z", "Slow down to watch, while held"],
  ["J", "Skip the quiet years"],
  ["V, Shift+V", "Next and previous map mode"],
  ["Arrow keys", "Move the map, faster with Shift"],
  ["+ and -", "Zoom in and out"],
  ["H", "Open or close the history log"],
  ["/", "Search the history log"],
  ["U", "Screenshot mode"],
  ["F", "Photo mode"],
  ["Esc", "Close what is open"],
  ["?", "This list"],
];

/** 0941: words the panels use, in plain terms, alphabetical. */
export const GLOSSARY: readonly (readonly [string, string])[] = [
  ["Age", "How far a realm's knowledge has reached, from Tribal to Space."],
  ["Bloc", "Realms that stand together: a coalition, an alliance, a union or a trade league."],
  ["Chiefdom, kingdom, empire", "The stages a realm passes through as it grows."],
  ["Golden age", "A run of good years, often brought by great people."],
  ["History seed", "Picks how history plays out on the map. A new run gets a new one."],
  ["Importance", "A score from 0 to 100 each event gets. The speed, alerts and history log read it."],
  ["Map seed", "Makes the land, rivers and first peoples. The same map seed gives the same map."],
  ["Overreach", "Holding more land than the rulers can govern. It wears stability down."],
  ["Puppet", "A realm that answers to an overlord. The map shows it striped in some modes."],
  ["Realm", "A people that has become a chiefdom or more."],
  ["Stability", "How firmly a realm holds together. When it falls low, revolts and breakups follow."],
  ["Treasury", "What a state has saved, in years of its income. Below zero is debt."],
  ["Tribe", "A people that has not yet become a realm."],
  ["Turning point", "An event that changed the whole world. There are only a handful in each age."],
  ["War weariness", "How tired a realm is of fighting. It makes peace look better."],
];

/** The next map mode after `current`, going `step` places along, round the end. */
export function nextMode(modes: readonly string[], current: string, step: 1 | -1): string | undefined {
  if (modes.length === 0) return undefined;
  const at = modes.indexOf(current);
  const from = at < 0 ? (step > 0 ? -1 : 0) : at;
  return modes[(from + step + modes.length) % modes.length];
}

/** "Graphs (g)" gives ["G", "Graphs"]. Titles without a key give nothing. */
export function toolKey(title: string): readonly [string, string] | null {
  const found = /^(.*) \((.)\)$/.exec(title);
  return found ? [found[2]!.toUpperCase(), found[1]!] : null;
}

/** All keys, page keys first, then tools in the order of their buttons, each key once. */
export function allKeys(toolTitles: readonly string[]): (readonly [string, string])[] {
  const rows: (readonly [string, string])[] = [...PAGE_KEYS];
  const taken = new Set(PAGE_KEYS.map(([key]) => key));
  for (const title of toolTitles) {
    const row = toolKey(title);
    if (row && !taken.has(row[0])) {
      taken.add(row[0]);
      rows.push(row);
    }
  }
  return rows;
}

/** A small panel listing every key, opened with "?". */
export class ShortcutsPanel {
  readonly element = make("section", { id: "shortcuts", class: "panel shortcuts", role: "dialog", "aria-label": "Keyboard shortcuts", hidden: true });

  constructor() {
    document.body.append(this.element);
  }

  get isOpen(): boolean {
    return !this.element.hidden;
  }

  toggle(): void {
    if (this.isOpen) return this.close();
    const titles = [...document.querySelectorAll<HTMLButtonElement>("#tools button[title]")].map((button) => button.title);
    const list = make("dl", { class: "shortcuts-list" });
    for (const [key, what] of allKeys(titles)) list.append(make("dt", {}, make("kbd", {}, key)), make("dd", {}, what));
    const words = make("dl", { class: "shortcuts-list shortcuts-words" });
    for (const [word, meaning] of GLOSSARY) words.append(make("dt", {}, word), make("dd", {}, meaning));
    this.element.replaceChildren(make("h2", {}, "Keyboard shortcuts"), list, make("h2", {}, "Words used here"), words);
    this.element.hidden = false;
  }

  close(): void {
    this.element.hidden = true;
  }
}
