import { describe, expect, it, test } from "vitest";
import { CHIME_KEY, CHIME_NOTES, CUES, loadChime, playChime, saveChime, TOLL_SPREAD, tolls } from "../src/features/alerts-chime";

test("the chime volume is saved, read back and kept between 0 and 1", () => {
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  expect(loadChime(storage)).toBe(0);
  saveChime(0.4, storage);
  expect(loadChime(storage)).toBe(0.4);
  data.set(CHIME_KEY, "7");
  expect(loadChime(storage)).toBe(1);
  data.set(CHIME_KEY, "loud");
  expect(loadChime(storage)).toBe(0);
});

test("the chime plays one tone per note, and nothing when off", () => {
  const started: number[] = [];
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = () => ({ connect: (next: unknown) => next });
  const ctx = {
    currentTime: 10,
    destination: {},
    createOscillator: () => ({ ...node(), type: "", frequency: param(), start: (at: number) => started.push(at), stop() {} }),
    createGain: () => ({ ...node(), gain: param() }),
  } as unknown as BaseAudioContext;
  playChime(ctx, 0);
  expect(started).toEqual([]);
  playChime(ctx, 0.5);
  expect(started).toEqual(CHIME_NOTES.map(([, at]) => 10 + at));
});

test("every cue has notes that start in order and stay quiet", () => {
  for (const [name, notes] of Object.entries(CUES)) {
    expect(notes.length, name).toBeGreaterThan(0);
    for (const n of notes) {
      expect(n.level, name).toBeLessThanOrEqual(0.2);
      expect(n.length, name).toBeGreaterThan(0);
    }
    const starts = notes.map((n) => n.at);
    expect([...starts].sort((a, b) => a - b), name).toEqual(starts);
  }
});

test("the bell tolls when a sickness first appears or spreads far", () => {
  expect(tolls(0, 1)).toBe(true);
  expect(tolls(0, 0)).toBe(false);
  expect(tolls(3, 3 + TOLL_SPREAD - 1)).toBe(false);
  expect(tolls(3, 3 + TOLL_SPREAD)).toBe(true);
  expect(tolls(20, 2)).toBe(false);
});

describe("city growth cue (0262)", () => {
  it("fires only when a living settlement grows into a city or beyond", async () => {
    const { grownCities, GROW_SIZE, CUES: cues } = await import("../src/features/alerts-chime");
    const known = new Map<number, number>();
    // First sight only records sizes.
    expect(grownCities([{ id: 1, size: 4, endedYear: null }, { id: 2, size: 2, endedYear: null }], known)).toEqual([]);
    expect(grownCities([{ id: 1, size: GROW_SIZE, endedYear: null }, { id: 2, size: 3, endedYear: null }], known)).toEqual([1]);
    // Same size again, a shrink, or a ruin: nothing.
    expect(grownCities([{ id: 1, size: GROW_SIZE, endedYear: null }], known)).toEqual([]);
    expect(grownCities([{ id: 1, size: 6, endedYear: 900 }], known)).toEqual([]);
    // Very quiet: every note softer than the click's neighbors.
    for (const n of cues.grow) expect(n.level).toBeLessThanOrEqual(0.05);
  });
});

describe("disaster rumble (0790)", () => {
  it("rumbles for a big quake or eruption only", async () => {
    const { rumbles, CUES: cues } = await import("../src/features/alerts-chime");
    expect(rumbles([{ type: 6, major: true, text: "An earthquake leveled Ash." }])).toBe(true);
    expect(rumbles([{ type: 6, major: true, text: "The mountain above Varrow erupted." }])).toBe(true);
    expect(rumbles([{ type: 6, major: false, text: "An earthquake shook Ash." }])).toBe(false);
    expect(rumbles([{ type: 6, major: true, text: "A great flood drowned the lowlands." }])).toBe(false);
    for (const n of cues.rumble) expect(n.frequency).toBeLessThan(80);
  });
});

describe("rumble ignores places named Ash", () => {
  it("does not take a town called Ash for a volcano", async () => {
    const { rumbles } = await import("../src/features/alerts-chime");
    expect(rumbles([{ type: 6, major: true, text: "A great flood drowned Ash." }])).toBe(false);
    expect(rumbles([{ type: 6, major: true, text: "Fire and ash from Mount Varr struck the valley." }])).toBe(true);
  });
});
