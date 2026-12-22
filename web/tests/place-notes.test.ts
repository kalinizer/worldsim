import { describe, expect, it } from "vitest";
import { MAX_NOTE_TEXT, PLAYTEST_TEMPLATE, addNote, notesForRegion } from "../src/features/watch-notes";

describe("notes on a place (0912) and a playtest template (1249)", () => {
  it("keeps notes on a place apart from notes on a year", () => {
    let notes = addNote([], { text: "Big famine here", region: 12, year: -400 });
    notes = addNote(notes, { text: "A quiet century", year: -300 });
    expect(notesForRegion(notes, 12).map((n) => n.text)).toEqual(["Big famine here"]);
    expect(notesForRegion(notes, 13)).toEqual([]);
  });
  it("has a template that fits in one note", () => {
    expect(Array.from(PLAYTEST_TEMPLATE).length).toBeLessThanOrEqual(MAX_NOTE_TEXT);
    expect(PLAYTEST_TEMPLATE.split("\n").length).toBeGreaterThanOrEqual(6);
  });
});
