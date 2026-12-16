import type { Changes, Civ, HistoryEvent, Settlement } from "./contract";

/** Everything the page has been told so far. A read-only copy of what the core owns. */
export class Store {
  year = 0;
  /** Every civ and settlement ever, including dead ones. */
  readonly civs = new Map<number, Civ>();
  readonly settlements = new Map<number, Settlement>();
  /** In id order, so event `id` sits at index `id - 1`. */
  readonly events: HistoryEvent[] = [];
  /** Living settlements only. */
  readonly standing = new Map<number, Settlement>();
  readonly #realms = new Map<number, Civ>();
  /** The furthest age any realm has reached. */
  furthestAge = 0;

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
