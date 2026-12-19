import { expect, test } from "vitest";
import {
  addNote, editNote, loadNotes, MAX_NOTE_TEXT, MAX_NOTES, nextNoteId, notesForRegion, notesForYear,
  parseNotes, regionsWithNotes, removeNote, saveNotes, serializeNotes, watchNotesKey, yearsWithNotes,
  type WatchNote,
} from "../src/features/watch-notes";

const memory = (): { getItem(k: string): string | null; setItem(k: string, v: string): void } => {
  const data = new Map<string, string>();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
};

test("a note can sit on a year, a place, or both", () => {
  let notes = addNote([], { year: -2500, text: "  The first camp  " });
  notes = addNote(notes, { region: 12, text: "Rivers meet here." });
  notes = addNote(notes, { year: 0, region: 4, text: "Line one\r\nLine two" });
  expect(notes).toEqual([
    { id: 1, year: -2500, region: 0, text: "The first camp" },
    { id: 2, year: null, region: 12, text: "Rivers meet here." },
    { id: 3, year: 0, region: 4, text: "Line one\nLine two" },
  ]);
});

test("empty notes and notes with no year or place are refused", () => {
  const start = addNote([], { year: 10, text: "One" });
  expect(addNote(start, { year: 11, text: "   " })).toEqual(start);
  expect(addNote(start, { region: 0, text: "Nowhere" })).toEqual(start);
  expect(addNote(start, { year: Number.NaN, text: "Bad year" })).toEqual(start);
  expect(addNote(start, { year: 5, region: 70_000, text: "Bad region" })).toEqual(start);
  expect(addNote(start, { year: 1.5, text: "Fractional year" })).toEqual(start);
  expect(start).toHaveLength(1);
});

test("ids count up, editing keeps the target, removing drops only that note", () => {
  let notes = addNote([], { year: 10, region: 2, text: "First" });
  notes = addNote(notes, { year: 20, text: "Second" });
  expect(nextNoteId(notes)).toBe(3);
  notes = editNote(notes, 1, "  First, fixed  ");
  expect(notes[0]).toEqual({ id: 1, year: 10, region: 2, text: "First, fixed" });
  expect(editNote(notes, 1, "   ")).toEqual(notes);
  expect(editNote(notes, 99, "Nope")).toEqual(notes);
  notes = removeNote(notes, 1);
  expect(notes).toEqual([{ id: 2, year: 20, region: 0, text: "Second" }]);
  notes = addNote(notes, { region: 3, text: "New" });
  expect(notes.map((note) => note.id)).toEqual([2, 3]);
});

test("text is capped by characters, not UTF-16 units, and the list has a limit", () => {
  const emoji = "😀".repeat(MAX_NOTE_TEXT + 5);
  const note = addNote([], { year: 1, text: emoji })[0]!;
  expect(note.text).toBe("😀".repeat(MAX_NOTE_TEXT));
  expect(Array.from(note.text)).toHaveLength(MAX_NOTE_TEXT);
  let notes: WatchNote[] = [];
  for (let i = 0; i < MAX_NOTES + 5; i++) notes = addNote(notes, { year: i, text: `Note ${i}` });
  expect(notes).toHaveLength(MAX_NOTES);
  expect(addNote(notes, { year: 999, text: "Too many" })).toEqual(notes);
});

test("serialization is canonical and parsing drops bad rows", () => {
  const notes: WatchNote[] = [
    { id: 2, year: null, region: 7, text: " Place " },
    { id: 1, year: 0, region: 0, text: "Year zero" },
  ];
  const text = serializeNotes(notes);
  expect(text).toBe('[{"id":1,"year":0,"region":0,"text":"Year zero"},{"id":2,"year":null,"region":7,"text":"Place"}]');
  expect(serializeNotes(notes)).toBe(text);
  expect(parseNotes(text)).toEqual([
    { id: 1, year: 0, region: 0, text: "Year zero" },
    { id: 2, year: null, region: 7, text: "Place" },
  ]);
  expect(parseNotes("not json")).toEqual([]);
  expect(parseNotes(null)).toEqual([]);
  expect(parseNotes('{"id":1}')).toEqual([]);
  const messy = JSON.stringify([
    { id: 1, year: 5, region: 0, text: "ok", extra: true },
    { id: 1, year: 6, region: 0, text: "duplicate id" },
    { id: 2, year: 0, region: 0, text: "real year zero" },
    { id: 3, year: null, region: 0, text: "no target" },
    { id: 4, year: 1.5, region: 0, text: "bad year" },
    { id: 5, year: 1, region: 65_536, text: "bad region" },
    { id: 6, year: 1, region: 0, text: "   " },
    { id: "7", year: 1, region: 0, text: "bad id" },
    42,
  ]);
  expect(parseNotes(messy)).toEqual([
    { id: 1, year: 5, region: 0, text: "ok" },
    { id: 2, year: 0, region: 0, text: "real year zero" },
  ]);
  const many = Array.from({ length: MAX_NOTES + 3 }, (_, i) => ({ id: i + 1, year: i, region: 0, text: `T${i}` }));
  expect(parseNotes(JSON.stringify(many))).toHaveLength(MAX_NOTES);
});

test("notes are kept per seed, and broken or blocked storage never throws", () => {
  const store = memory();
  const notes = addNote(addNote([], { year: 12, text: "Harbor" }), { region: 3, text: "Watchtower" });
  saveNotes(7, notes, store);
  expect(loadNotes(7, store)).toEqual(notes);
  expect(loadNotes(8, store)).toEqual([]);
  expect(store.getItem(watchNotesKey(7))).toBe(serializeNotes(notes));
  expect(watchNotesKey(7)).toBe("watch-notes-7");
  expect(loadNotes(7, { getItem: () => "{broken", setItem: () => {} })).toEqual([]);
  expect(loadNotes(7, { getItem: () => { throw new Error("blocked"); }, setItem: () => {} })).toEqual([]);
  expect(() => saveNotes(7, notes, { getItem: () => null, setItem: () => { throw new Error("full"); } })).not.toThrow();
  expect(loadNotes(7, null)).toEqual([]);
});

test("queries find notes by year and place, including year zero, and list anchors in order", () => {
  let notes = addNote([], { year: 0, region: 4, text: "Both" });
  notes = addNote(notes, { year: 0, text: "Year zero only" });
  notes = addNote(notes, { region: 4, text: "Place only" });
  notes = addNote(notes, { year: -50, region: 9, text: "Older" });
  expect(notesForYear(notes, 0).map((note) => note.text)).toEqual(["Both", "Year zero only"]);
  expect(notesForYear(notes, 1)).toEqual([]);
  expect(notesForYear(notes, 1.5)).toEqual([]);
  expect(notesForRegion(notes, 4).map((note) => note.text)).toEqual(["Both", "Place only"]);
  expect(notesForRegion(notes, 0)).toEqual([]);
  expect(notesForRegion(notes, -1)).toEqual([]);
  expect(yearsWithNotes(notes)).toEqual([-50, 0]);
  expect(regionsWithNotes(notes)).toEqual([4, 9]);
});
