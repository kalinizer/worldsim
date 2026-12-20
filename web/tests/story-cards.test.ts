import { expect, test } from "vitest";
import type { HistoryEvent, Stat } from "../src/contract";
import {
  centuryYears,
  chapterCard,
  chapterNumbersOf,
  DEFAULT_KEY_EVENTS,
  keyEventsOf,
  storyCards,
} from "../src/features/story-cards";

const event = (id: number, over: Partial<HistoryEvent> = {}): HistoryEvent => ({
  id, year: 150, type: 0, civs: [1], region: 1, major: false, epoch: false, importance: 20, text: `*Civ1* did thing ${id}.`, ...over,
});
const stat = (year: number, over: Partial<Stat> = {}): Stat => ({
  year, population: 1000, civs: 3, settlements: 4, wars: 0, richest: 0, poorest: 0, temperature: 0, furthestAge: 1, laggingAge: 0, plagueDead: 0, ...over,
});
const name = (id: number): string => `Civ${id}`;

test("century year spans use the no-gap year count", () => {
  expect(centuryYears(1)).toEqual({ fromYear: 1, toYear: 100 });
  expect(centuryYears(2)).toEqual({ fromYear: 101, toYear: 200 });
  expect(centuryYears(-1)).toEqual({ fromYear: -99, toYear: 0 });
  expect(centuryYears(-2)).toEqual({ fromYear: -199, toYear: -100 });
});

test("key events favour epochs and major events, keep the limit and read in order", () => {
  const events = [
    event(1, { year: 110 }),
    event(2, { year: 140, major: true }),
    event(3, { year: 170, epoch: true }),
    event(4, { year: 120 }),
    event(5, { year: 160, major: true }),
    event(6, { year: 101, epoch: true }),
  ];
  const keys = keyEventsOf(events, 3);
  expect(keys.map((e) => e.id)).toEqual([6, 2, 3]);
  expect(keys.map((e) => e.year)).toEqual([101, 140, 170]);
  expect(keys.every((e) => !e.text.includes("*"))).toBe(true);
  // The caller's list stays as it was.
  expect(events.map((e) => e.id)).toEqual([1, 2, 3, 4, 5, 6]);
  expect(keyEventsOf(events, 0)).toEqual([]);
  expect(keyEventsOf([], DEFAULT_KEY_EVENTS)).toEqual([]);
  expect(keyEventsOf(events, -2)).toEqual([]);
  expect(keyEventsOf(events)).toHaveLength(DEFAULT_KEY_EVENTS);
});

test("ties in importance go to the earlier year and then the lower id", () => {
  const events = [
    event(9, { year: 150 }),
    event(8, { year: 150 }),
    event(7, { year: 160 }),
    event(1, { year: 120 }),
  ];
  expect(keyEventsOf(events, 2).map((e) => e.id)).toEqual([1, 8]);
});

test("a story event keeps the fields needed to open it and drops unknown extras", () => {
  const raw = event(4, { major: true, cause: 3, why: "a lost war", text: "*Aster* fell." });
  const [key] = keyEventsOf([raw], 1);
  expect(key).toEqual({
    id: 4, year: 150, type: 0, civs: [1], region: 1, major: true, epoch: false,
    text: "Aster fell.", cause: 3, why: "a lost war",
  });
  expect(keyEventsOf([event(5)], 1)[0]).toMatchObject({ cause: null, why: "" });
});

test("chapter numbers take the peaks of the decade stats in that century only", () => {
  const stats = [
    stat(150, { population: 5000, wars: 1, civs: 5, settlements: 10, furthestAge: 2 }),
    stat(110, { population: 3000, wars: 4, civs: 4, settlements: 12, furthestAge: 3 }),
    stat(140, { population: 5000, wars: 2, civs: 6, settlements: 9, furthestAge: 1 }),
    stat(210, { population: 99999, wars: 99, civs: 99, settlements: 99, furthestAge: 7 }),
  ];
  expect(chapterNumbersOf(stats, 2)).toEqual({
    populationPeak: 5000, populationPeakYear: 140, mostWars: 4, mostCivs: 6, mostSettlements: 12, furthestAge: 3,
  });
  expect(chapterNumbersOf(stats, 1)).toBeNull();
  expect(chapterNumbersOf([], 2)).toBeNull();
});

test("a chapter card names its century, carries its span and shows only its own events", () => {
  const events = [
    event(1, { year: 110, type: 3 }),
    event(2, { year: 130, type: 3, major: true }),
    event(3, { year: 140, type: 3, epoch: true }),
    event(4, { year: 170, type: 3 }),
    event(5, { year: 250, type: 3 }),
  ];
  const card = chapterCard(2, events, [stat(140, { population: 7000 })], name, 3);
  expect(card.century).toBe(2);
  expect(card.fromYear).toBe(101);
  expect(card.toYear).toBe(200);
  expect(card.title).toMatch(/Bright Ideas|The Curious Hands|A Century of Firsts/);
  expect(card.subtitle).toBe("Most often in the news: Civ1.");
  expect(card.eventCount).toBe(4);
  expect(card.keyEvents.map((e) => e.id)).toEqual([1, 2, 3]);
  expect(card.keyEvents.every((e) => e.year >= 101 && e.year <= 200)).toBe(true);
  expect(card.numbers?.populationPeak).toBe(7000);
});

test("a century with little news gets a quiet title, and stats alone are not news", () => {
  expect(chapterCard(1, [], [], name).title).toMatch(/Quiet|Calm|Without News/);
  expect(chapterCard(1, [], [], name).subtitle).toBe("Nothing was written down.");
  const one = chapterCard(1, [event(1, { year: 50 })], [], name);
  expect(one.title).toMatch(/Quiet|Calm|Without News/);
  expect(one.subtitle).toBe("Little was written down.");
  expect(one.numbers).toBeNull();
});

test("story cards cover every century with an event or stat, oldest first, and stay deterministic", () => {
  const events = [
    event(1, { year: 150 }),
    event(2, { year: -20 }),
    event(3, { year: 250, epoch: true }),
    event(4, { year: 160 }),
    event(5, { year: 170 }),
  ];
  const stats = [stat(410, { population: 3000 }), stat(150), stat(-20)];
  const cards = storyCards(events, stats, name);
  expect(cards.map((card) => card.century)).toEqual([-1, 2, 3, 5]);
  expect(cards.map((card) => card.eventCount)).toEqual([1, 3, 1, 0]);
  expect(cards[2]!.keyEvents.map((e) => e.id)).toEqual([3]);
  expect(cards[3]!.numbers).toMatchObject({ populationPeak: 3000 });
  expect(cards[3]!.title).toMatch(/Quiet|Calm|Without News/);
  expect(storyCards(events, stats, name)).toEqual(cards);
  // Inputs are not reordered or changed.
  expect(events.map((e) => e.id)).toEqual([1, 2, 3, 4, 5]);
  expect(stats.map((s) => s.year)).toEqual([410, 150, -20]);
});

test("the lead in the news counts major events twice", () => {
  const events = [
    event(1, { year: 110, civs: [2], major: true }),
    event(2, { year: 120, civs: [2], major: true }),
    event(3, { year: 130, civs: [3] }),
    event(4, { year: 140, civs: [3] }),
    event(5, { year: 145, civs: [3] }),
    event(6, { year: 150, civs: [3] }),
    event(7, { year: 155, civs: [3] }),
  ];
  // Civ2 scores 4, Civ3 scores 5.
  expect(chapterCard(2, events, [], name).subtitle).toBe("Most often in the news: Civ3.");
  const tie = [
    event(1, { year: 110, civs: [2], major: true }),
    event(2, { year: 120, civs: [2], major: true }),
    event(3, { year: 130, civs: [3] }),
    event(4, { year: 140, civs: [3] }),
    event(5, { year: 145, civs: [3] }),
    event(6, { year: 150, civs: [3] }),
  ];
  // Both score 4; the lower id wins.
  expect(chapterCard(2, tie, [], name).subtitle).toBe("Most often in the news: Civ2.");
});
