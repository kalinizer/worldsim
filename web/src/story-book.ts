import type { Arc, CastEntry, Chapter, StoryChanges, StoryNote, Tension } from "./contract";

/** 0786: tension from which the civ panel warns of a collapse spiral. */
export const SPIRAL = 0.7;

/** Notes kept, newest last. Old ones fall off the front. */
const MOST_NOTES = 4_000;

/** Everything the core's story layer has said so far. A read-only copy, like the store. */
export class StoryBook {
  prologue = "";
  readonly notes: StoryNote[] = [];
  /** Every arc ever, by id. */
  readonly arcs = new Map<number, Arc>();
  /** Tension right now. */
  tensions: Tension[] = [];
  readonly chapters: Chapter[] = [];
  cast: CastEntry[] = [];
  /** Watch moments not yet handled by the director, oldest first. */
  readonly moments = new Set<number>();

  apply(story: StoryChanges): void {
    if (story.prologue !== null) this.prologue = story.prologue;
    this.notes.push(...story.notes);
    if (this.notes.length > MOST_NOTES) this.notes.splice(0, this.notes.length - MOST_NOTES);
    for (const arc of story.arcs) this.arcs.set(arc.id, arc);
    this.tensions = story.tensions;
    this.chapters.push(...story.chapters);
    if (story.cast !== null) this.cast = story.cast;
    for (const id of story.moments) this.moments.add(id);
  }

  /** Arcs still going, newest first. */
  openArcs(): Arc[] {
    return [...this.arcs.values()].filter((arc) => arc.endYear === null).sort((a, b) => b.startYear - a.startYear || b.id - a.id);
  }

  /** Arcs a realm or person takes part in, newest first. */
  arcsOf(civ: number, person = 0): Arc[] {
    return [...this.arcs.values()]
      .filter((arc) => arc.civs.includes(civ) || (person !== 0 && arc.persons.includes(person)))
      .sort((a, b) => b.startYear - a.startYear || b.id - a.id);
  }

  /** The tension inside one realm, or 0. */
  tensionOf(civ: number): Tension | undefined {
    return this.tensions.find((t) => t.civ === civ && t.other === 0);
  }
}
