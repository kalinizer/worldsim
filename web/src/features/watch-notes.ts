/**
 * Watcher notes: the viewer's own words, pinned to a year, a place, or both.
 *
 * Pure data, query and storage helpers. A note holds only the target ids the viewer chose and
 * the text they typed; it never copies or invents simulation state. The page looks up region
 * names, years and event text from the world when it displays a note.
 */

/** A note the viewer wrote. */
export interface WatchNote {
  /** Local id, 1 and up. */
  id: number;
  /** Exact sim year (0 is 1 BCE), or null for a place-only note. */
  year: number | null;
  /** Region id (1 to 65,535), or 0 for a year-only note. */
  region: number;
  /** The viewer's own words, trimmed and at most MAX_NOTE_TEXT characters. */
  text: string;
}

/** Where a note sits. At least one of the two must be set. */
export interface NoteTarget {
  year: number | null;
  region: number;
}

/** What a new note carries. Omitted fields mean no year and no place. */
export interface NoteDraft {
  text: string;
  year?: number | null;
  region?: number;
}

/** How many notes one world keeps. */
export const MAX_NOTES = 200;
/** Longest note, counted in characters (Unicode code points). */
export const MAX_NOTE_TEXT = 500;
const KEY_PREFIX = "watch-notes-";

/** A shelf that can read and write strings, such as localStorage. */
export type NoteStorage = Pick<Storage, "getItem" | "setItem">;

const MIN_YEAR = -2_147_483_648;
const MAX_YEAR = 2_147_483_647;
const MAX_REGION = 65_535;

const isInt = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value);
const isYear = (value: unknown): value is number => isInt(value) && value >= MIN_YEAR && value <= MAX_YEAR;
const isRegion = (value: unknown): value is number => isInt(value) && value >= 0 && value <= MAX_REGION;
const isId = (value: unknown): value is number => isInt(value) && value >= 1 && Number.isSafeInteger(value);

function cleanText(value: unknown): string {
  if (typeof value !== "string") return "";
  const text = value.replace(/\r\n?/g, "\n").trim();
  const chars = Array.from(text);
  if (chars.length <= MAX_NOTE_TEXT) return text;
  return chars.slice(0, MAX_NOTE_TEXT).join("").trimEnd();
}

function cleanTarget(rawYear: unknown, rawRegion: unknown): NoteTarget | null {
  let year: number | null;
  if (rawYear === undefined || rawYear === null) year = null;
  else if (isYear(rawYear)) year = rawYear;
  else return null;

  let region: number;
  if (rawRegion === undefined || rawRegion === null) region = 0;
  else if (isRegion(rawRegion)) region = rawRegion;
  else return null;

  if (year === null && region === 0) return null;
  return { year, region };
}

function cleanNote(raw: unknown): WatchNote | null {
  if (typeof raw !== "object" || raw === null) return null;
  const one = raw as Record<string, unknown>;
  if (!isId(one.id)) return null;
  const target = cleanTarget(one.year, one.region);
  if (!target) return null;
  const text = cleanText(one.text);
  if (text === "") return null;
  return { id: one.id, year: target.year, region: target.region, text };
}

/** Keeps valid notes only, drops duplicate ids, orders by id and caps the list. */
function cleanList(rawList: readonly unknown[]): WatchNote[] {
  const seen = new Set<number>();
  const out: WatchNote[] = [];
  for (const raw of rawList) {
    const note = cleanNote(raw);
    if (!note || seen.has(note.id)) continue;
    seen.add(note.id);
    out.push(note);
  }
  return out.sort((a, b) => a.id - b.id).slice(0, MAX_NOTES);
}

/** Reads notes from JSON. Missing, broken or wrong-shaped data gives an empty list. */
export function parseNotes(raw: string | null | undefined): WatchNote[] {
  if (raw === null || raw === undefined || raw.trim() === "") return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? cleanList(value) : [];
  } catch {
    return [];
  }
}

/** Writes notes as JSON in a canonical order, with only the known fields. */
export function serializeNotes(notes: readonly WatchNote[]): string {
  return JSON.stringify(cleanList(notes));
}

/** The storage key for one world seed. */
export function watchNotesKey(seed: number): string {
  return `${KEY_PREFIX}${seed}`;
}

function safeStorage(): NoteStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Reads the notes kept for this seed. Missing or blocked storage gives an empty list. */
export function loadNotes(seed: number, storage: NoteStorage | null = safeStorage()): WatchNote[] {
  try {
    return parseNotes(storage?.getItem(watchNotesKey(seed)) ?? null);
  } catch {
    return [];
  }
}

/** Saves the notes for this seed. Storage errors are ignored, as with the other small settings. */
export function saveNotes(seed: number, notes: readonly WatchNote[], storage: NoteStorage | null = safeStorage()): void {
  try {
    storage?.setItem(watchNotesKey(seed), serializeNotes(notes));
  } catch {
    // A full disk or private mode: notes then last until the page closes.
  }
}

/** The next free local id. */
export function nextNoteId(notes: readonly WatchNote[]): number {
  let top = 0;
  for (const note of notes) if (isId(note.id) && note.id > top) top = note.id;
  return top + 1;
}

/** Adds a note with the next free id. Empty text or a note with no year or place is refused. */
export function addNote(notes: readonly WatchNote[], draft: NoteDraft): WatchNote[] {
  const current = cleanList(notes);
  if (current.length >= MAX_NOTES) return current;
  const target = cleanTarget(draft.year, draft.region);
  const text = cleanText(draft.text);
  if (!target || text === "") return current;
  return [...current, { id: nextNoteId(current), year: target.year, region: target.region, text }];
}

/** Changes a note's text and keeps its year and place. Empty text or an unknown id changes nothing. */
export function editNote(notes: readonly WatchNote[], id: number, text: string): WatchNote[] {
  const current = cleanList(notes);
  const clean = cleanText(text);
  if (clean === "") return current;
  return current.map((note) => (note.id === id ? { ...note, text: clean } : note));
}

/** Removes one note. */
export function removeNote(notes: readonly WatchNote[], id: number): WatchNote[] {
  return cleanList(notes).filter((note) => note.id !== id);
}

/** Notes pinned to a year, oldest id first. A note on both a year and a place counts. */
export function notesForYear(notes: readonly WatchNote[], year: number): WatchNote[] {
  if (!isYear(year)) return [];
  return cleanList(notes).filter((note) => note.year === year);
}

/** Notes pinned to a region, oldest id first. Region 0 is not a place and gives an empty list. */
export function notesForRegion(notes: readonly WatchNote[], region: number): WatchNote[] {
  if (!isRegion(region) || region === 0) return [];
  return cleanList(notes).filter((note) => note.region === region);
}

/** Years that have a note, oldest first. Place-only notes are left out. */
export function yearsWithNotes(notes: readonly WatchNote[]): number[] {
  const years = new Set<number>();
  for (const note of cleanList(notes)) if (note.year !== null) years.add(note.year);
  return [...years].sort((a, b) => a - b);
}

/** Regions that have a note, lowest id first. Year-only notes are left out. */
export function regionsWithNotes(notes: readonly WatchNote[]): number[] {
  const regions = new Set<number>();
  for (const note of cleanList(notes)) if (note.region > 0) regions.add(note.region);
  return [...regions].sort((a, b) => a - b);
}

/** 1249: a template for a playtest session's notes, to fill in while watching. */
export const PLAYTEST_TEMPLATE = [
  "Seed and settings:",
  "Speed I watched at:",
  "Years watched, from and to:",
  "What held my attention:",
  "Where I got bored:",
  "What I did not understand:",
  "Anything that looked wrong:",
  "One change I would make:",
].join("\n");
