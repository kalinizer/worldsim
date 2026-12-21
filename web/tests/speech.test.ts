import { describe, expect, it } from "vitest";
import { SPEAK_QUEUE, spokenText, toSpeak } from "../src/features/speech-logic";

describe("reading the chronicle aloud (1264)", () => {
  it("reads only big events, biggest first, without markup", () => {
    const lines = toSpeak([
      { text: "*Ash* founded a town.", importance: 20 },
      { text: "*Varrow*  fell to *Ash*.", importance: 90 },
      { text: "A plague reached *Oru*.", importance: 70 },
      { text: "A comet was seen.", importance: 65 },
    ]);
    expect(lines).toEqual(["Varrow fell to Ash.", "A plague reached Oru."]);
    expect(lines.length).toBe(SPEAK_QUEUE);
    expect(spokenText(" *A*\n b ")).toBe("A b");
  });
});
