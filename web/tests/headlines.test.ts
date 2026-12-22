import { describe, expect, it } from "vitest";
import { headlineOf } from "../src/ui/chronicle-voice";

describe("newspaper headlines (1070)", () => {
  it("puts a headline over major events once the press keeps the record", () => {
    expect(headlineOf("from the newspapers", { type: 4, major: true, text: "*Old Hesker* fell to *Vara*." })).toBe("OLD HESKER FALLS");
    expect(headlineOf("from the wire services, in an anxious hand", { type: 0, major: true, text: "*Vara* declared war." })).toBe("WAR! VARA UNDER ARMS");
  });
  it("leaves older records, minor events and lines with no realm alone", () => {
    expect(headlineOf("from the monks' chronicles", { type: 4, major: true, text: "*Vara* fell." })).toBeNull();
    expect(headlineOf("from the newspapers", { type: 4, major: false, text: "*Vara* fell." })).toBeNull();
    expect(headlineOf("from the newspapers", { type: 4, major: true, text: "A town fell." })).toBeNull();
  });
});
