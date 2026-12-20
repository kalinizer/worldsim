import { expect, test } from "vitest";
import { CHIME_KEY, CHIME_NOTES, loadChime, playChime, saveChime } from "../src/features/alerts-chime";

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
