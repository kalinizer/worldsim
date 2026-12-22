import type { Bloc, BuildProject, Changes, Civ, Climate, Faith, Folk, HistoryEvent, Person, Route, Settlement, Site, Stat, StoryChanges } from "./contract";
import { StoryBook } from "./story-book";

/** A story part that says nothing, for frames made by hand in tests. */
export function emptyStory(): StoryChanges {
  return { prologue: null, notes: [], arcs: [], tensions: [], chapters: [], cast: null, moments: [] };
}

/** What the map needs to know about one moment, now or in the past. */
export interface Moment {
  readonly year: number;
  readonly civs: ReadonlyMap<number, Civ>;
  /** Settlements that stand at this moment. */
  readonly standing: ReadonlyMap<number, Settlement>;
  isCapital(settlement: Settlement): boolean;
  /** 0228: trade routes, where known, so harbors can grow with the ships that call. */
  readonly routes?: ReadonlyMap<number, Route>;
}

/** Everything the page has been told so far. A read-only copy of what the core owns. */
export class Store implements Moment {
  year = 0;
  /** Every civ and settlement ever, including dead ones. */
  readonly civs = new Map<number, Civ>();
  readonly settlements = new Map<number, Settlement>();
  /** In id order, so event `id` sits at index `id - 1`. */
  readonly events: HistoryEvent[] = [];
  /** Living settlements only. */
  readonly standing = new Map<number, Settlement>();
  /** These hold every record ever, including ended ones. */
  readonly faiths = new Map<number, Faith>();
  readonly folks = new Map<number, Folk>();
  readonly persons = new Map<number, Person>();
  readonly routes = new Map<number, Route>();
  readonly sites = new Map<number, Site>();
  readonly blocs = new Map<number, Bloc>();
  /** One per decade, oldest first. */
  readonly stats: Stat[] = [];
  climate: Climate = { temperature: 0, era: 0, warming: 0 };
  readonly #realms = new Map<number, Civ>();
  /** The furthest age any realm has reached. */
  furthestAge = 0;
  /** Works being built right now (0006). */
  projects: BuildProject[] = [];
  /** What the story layer has told so far. */
  readonly story = new StoryBook();

  apply(changes: Changes): void {
    this.year = changes.year;
    for (const civ of changes.civs) {
      this.civs.set(civ.id, civ);
      if (civ.stage > 0 && civ.endedYear === null) {
        this.#realms.set(civ.id, civ);
        this.furthestAge = Math.max(this.furthestAge, civ.age);
      } else {
        this.#realms.delete(civ.id);
      }
    }
    for (const settlement of changes.settlements) {
      this.settlements.set(settlement.id, settlement);
      if (settlement.endedYear === null) this.standing.set(settlement.id, settlement);
      else this.standing.delete(settlement.id);
    }
    this.events.push(...changes.events);
    keep(this.faiths, changes.faiths);
    keep(this.folks, changes.folks);
    keep(this.persons, changes.persons);
    keep(this.routes, changes.routes);
    keep(this.sites, changes.sites);
    keep(this.blocs, changes.blocs);
    this.stats.push(...changes.stats);
    this.climate = changes.climate;
    this.story.apply(changes.story ?? emptyStory());
    if (changes.projects) this.projects = changes.projects;
  }

  event(id: number): HistoryEvent | undefined {
    return this.events[id - 1];
  }

  /** Living civs past the tribe stage, most people first. */
  realms(): Civ[] {
    return [...this.#realms.values()].sort((a, b) => b.population - a.population || a.id - b.id);
  }

  isCapital(settlement: Settlement): boolean {
    const civ = this.civs.get(settlement.civ);
    return civ !== undefined && civ.stage > 0 && civ.capital === settlement.id;
  }
}

function keep<T extends { id: number }>(map: Map<number, T>, records: readonly T[]): void {
  for (const record of records) map.set(record.id, record);
}
