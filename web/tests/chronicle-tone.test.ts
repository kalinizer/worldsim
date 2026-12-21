import { describe, expect, it } from "vitest";
import { emptyTally, tallyEvent, toneOf, voiceLine } from "../src/ui/chronicle-voice";

describe("chronicle tone by century (0875)", () => {
  const add = (n: number, e: { type: number; major: boolean; text: string }) => {
    const t = emptyTally();
    for (let i = 0; i < n; i++) tallyEvent(t, e);
    return t;
  };
  it("writes proud, bitter or anxious, or plain", () => {
    const proud = add(3, { type: 7, major: true, text: "A golden age began in *Ash*." });
    for (let i = 0; i < 3; i++) tallyEvent(proud, { type: 1, major: false, text: "A town." });
    expect(toneOf(proud)).toBe("in a proud hand");
    expect(toneOf(add(6, { type: 4, major: true, text: "*Ash* fell." }))).toBe("in a bitter hand");
    expect(toneOf(add(6, { type: 0, major: true, text: "War." }))).toBe("in an anxious hand");
    expect(toneOf(add(6, { type: 1, major: false, text: "A town." }))).toBeNull();
    expect(toneOf(add(2, { type: 4, major: true, text: "*Ash* fell." }))).toBeNull();
    expect(voiceLine("from the monks' chronicles", add(6, { type: 4, major: true, text: "x" }))).toBe("from the monks' chronicles, in a bitter hand");
  });
});
