import { describe, expect, it } from "vitest";
import { ageOf, clampVolume, loadVolume, moodOf, saveVolume, VOLUME_KEY } from "../src/features/music-logic";
import { barSeconds, CALM, composeBar, HIGHEST, LOWEST, type Mood, type Note, PADS, PERCUSSION, scaleOf } from "../src/features/music-score";

const MOODS: Record<string, Mood> = {
  calm: CALM,
  war: { war: 0.6, golden: false, disaster: false },
  golden: { war: 0, golden: true, disaster: false },
  disaster: { war: 0, golden: false, disaster: true },
};
const BARS = Array.from({ length: 40 }, (_, i) => i);
const MAX_OVERLAP = 12;

function overlap(notes: Note[]): number {
  let most = 0;
  for (const a of notes) most = Math.max(most, notes.filter((b) => b.time <= a.time + 1e-9 && b.time + b.length > a.time + 1e-9).length);
  return most;
}

describe("the composer", () => {
  for (let age = 0; age < 8; age++) {
    for (const [name, mood] of Object.entries(MOODS)) {
      it(`age ${age}, ${name}: notes inside the bar, in the scale and in range`, () => {
        const scale = scaleOf(age, mood, 42);
        const length = barSeconds(age);
        let total = 0;
        for (const bar of BARS) {
          const notes = composeBar(age, mood, bar, 42);
          total += notes.length;
          expect(overlap(notes)).toBeLessThanOrEqual(MAX_OVERLAP);
          for (const note of notes) {
            expect(note.time).toBeGreaterThanOrEqual(0);
            expect(note.length).toBeGreaterThan(0);
            expect(note.time + note.length).toBeLessThanOrEqual(length + 1e-9);
            expect(note.loudness).toBeGreaterThan(0);
            expect(note.loudness).toBeLessThanOrEqual(1);
            if (PERCUSSION.has(note.voice)) continue;
            expect(note.pitch).toBeGreaterThanOrEqual(LOWEST);
            expect(note.pitch).toBeLessThanOrEqual(HIGHEST);
            expect(scale.steps).toContain((((note.pitch - scale.tonic) % 12) + 12) % 12);
          }
        }
        expect(total).toBeGreaterThan(20);
      });
    }

    it(`age ${age}: same input gives the same notes, other seeds differ, pads exist`, () => {
      const run = (seed: number): Note[][] => BARS.map((bar) => composeBar(age, CALM, bar, seed));
      expect(run(42)).toEqual(run(42));
      expect(run(42)).not.toEqual(run(43));
      expect(run(7)).not.toEqual(run(42));
      expect(composeBar(age, CALM, 3, 42).some((n) => PADS.has(n.voice))).toBe(true);
    });
  }

  it("has rests and sections that differ, so the music does not loop at once", () => {
    const bars = BARS.map((bar) => JSON.stringify(composeBar(2, CALM, bar, 42)));
    expect(new Set(bars).size).toBeGreaterThan(20);
    expect(composeBar(2, CALM, 7, 42).some((n) => n.voice === "recorder")).toBe(false);
    expect(JSON.stringify(composeBar(2, CALM, 1, 42))).not.toEqual(JSON.stringify(composeBar(2, CALM, 9, 42)));
  });

  it("a dark world plays lower and in another scale", () => {
    const mean = (mood: Mood): number => {
      const pitches = BARS.flatMap((b) => composeBar(3, mood, b, 42)).filter((n) => n.voice === "fiddle").map((n) => n.pitch);
      return pitches.reduce((a, b) => a + b, 0) / pitches.length;
    };
    expect(mean(MOODS.war!)).toBeLessThan(mean(CALM));
    expect(scaleOf(3, MOODS.war!, 42).steps).not.toEqual(scaleOf(3, CALM, 42).steps);
    expect(scaleOf(3, MOODS.war!, 42).tonic).toBe(scaleOf(3, CALM, 42).tonic);
  });
});

describe("what the music listens to", () => {
  it("takes the mood from wars, golden ages and disasters", () => {
    expect(moodOf({ wars: 0, civs: 10 }, false, 1000, null)).toEqual(CALM);
    expect(moodOf({ wars: 4, civs: 10 }, false, 1000, null).war).toBe(0.8);
    expect(moodOf({ wars: 1, civs: 0 }, true, 1000, null).golden).toBe(true);
    expect(moodOf(undefined, false, 1000, 990).disaster).toBe(true);
    expect(moodOf(undefined, false, 1000, 900).disaster).toBe(false);
  });

  it("keeps the age and the volume in range", () => {
    expect(ageOf(-1)).toBe(0);
    expect(ageOf(3.9)).toBe(3);
    expect(ageOf(12)).toBe(7);
    expect(clampVolume(2)).toBe(1);
    expect(clampVolume(Number.NaN)).toBe(0.7);
  });

  it("remembers the volume, and survives blocked storage", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(loadVolume(storage)).toBe(0.7);
    saveVolume(0.3, storage);
    expect(store.get(VOLUME_KEY)).toBe("0.3");
    expect(loadVolume(storage)).toBe(0.3);
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadVolume(blocked)).toBe(0.7);
    expect(() => saveVolume(0.5, blocked)).not.toThrow();
  });
});
