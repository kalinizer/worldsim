import { expect, test } from "vitest";
import type { Civ, HistoryEvent, RegionInfo } from "../src/contract";
import {
  addMark, ageCard, chapterCard, Chapters, chapterOf, DEFAULT_STORY, flightTarget, loadMarks, loadSeen, loadStory, MARK_LIMIT, nearestRegion, pick,
  removeMark, saveMarks, saveSeen, saveStory,
} from "../src/features/story-logic";

const event = (id: number, over: Partial<HistoryEvent> = {}): HistoryEvent => ({
  id, year: 150, type: 0, civs: [1], region: 1, major: false, epoch: false, importance: 20, text: `*Civ1* did thing ${id}.`, ...over,
});
const name = (id: number): string => `Civ${id}`;
const memory = (): { getItem(k: string): string | null; setItem(k: string, v: string): void } => {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};

// ---- Chapters ----

test("a century is named after what mostly happened in it", () => {
  const war = [1, 2, 3, 4].map((i) => event(i));
  expect(chapterOf(2, war, name).title).toMatch(/Swords and Banners|The Iron Years|Fire on the Borders/);
  const faith = [1, 2, 3, 4].map((i) => event(i, { type: 5 }));
  expect(chapterOf(2, faith, name).title).toMatch(/Gods and Pilgrims|Temples Rising|The Faithful/);
});

test("big events weigh more than many small ones", () => {
  const events = [event(1, { type: 3, epoch: true }), event(2), event(3), event(4)];
  // One epoch weighs 5, three plain wars weigh 3.
  expect(chapterOf(2, events, name).title).toMatch(/Bright Ideas|The Curious Hands|A Century of Firsts/);
});

test("a century with little news is a quiet one", () => {
  expect(chapterOf(2, [], name)).toMatchObject({ title: expect.stringMatching(/Quiet|Calm|Without News/), subtitle: "Nothing was written down." });
  expect(chapterOf(2, [event(1)], name).subtitle).toBe("Little was written down.");
});

test("the chapter names the realm most in the news", () => {
  const events = [event(1, { civs: [2] }), event(2, { civs: [2, 3] }), event(3, { civs: [3] }), event(4, { civs: [2], major: true })];
  expect(chapterOf(2, events, name).subtitle).toBe("Most often in the news: Civ2.");
});

test("the same century always gets the same name, and names vary between centuries", () => {
  const events = [1, 2, 3].map((i) => event(i));
  expect(chapterOf(5, events, name)).toEqual(chapterOf(5, events, name));
  const titles = new Set(Array.from({ length: 12 }, (_, c) => chapterOf(c, events, name).title));
  expect(titles.size).toBe(3);
  expect(chapterOf(5, events, name).title).not.toBe(chapterOf(6, events, name).title);
  for (let c = -50; c < 50; c++) expect([0, 1, 2]).toContain(pick(c));
});

test("chapters group events by century and renew a name when news arrives", () => {
  const chapters = new Chapters();
  chapters.add(event(1, { year: 50 }));
  chapters.add(event(2, { year: -20 }));
  chapters.add(event(3, { year: 120 }));
  expect(chapters.centuries()).toEqual([-1, 1, 2]);
  expect(chapters.get(1, name).subtitle).toBe("Little was written down.");
  for (let i = 4; i < 8; i++) chapters.add(event(i, { year: 60 }));
  expect(chapters.get(1, name).title).not.toMatch(/Quiet|Calm|Without News/);
});

test("cards read plainly", () => {
  expect(ageCard(2, "Aster", -300)).toEqual({ title: "The Medieval Age", line: "Aster was the first to reach it, in 301 BCE." });
  expect(ageCard(3, null, 1500).line).toBe("1,500 CE");
  const card = chapterCard({ century: 4, title: "The Makers", subtitle: "Most often in the news: Aster." });
  expect(card.line).toBe("The 4th century CE closes. Most often in the news: Aster.");
});

// ---- Settings, bookmarks and the last thing seen ----

test("settings start with cards on and flights off", () => {
  expect(loadStory(memory())).toEqual(DEFAULT_STORY);
  expect(DEFAULT_STORY).toEqual({ cards: true, fly: false });
  const store = memory();
  saveStory({ cards: false, fly: true }, store);
  expect(loadStory(store)).toEqual({ cards: false, fly: true });
  expect(loadStory({ getItem: () => "{broken" })).toEqual(DEFAULT_STORY);
  expect(loadStory({ getItem: () => '{"cards":"yes","fly":true}' })).toEqual({ cards: true, fly: true });
});

test("bookmarks get new ids, are named, and have a limit", () => {
  let marks = addMark([], "  ", 10.4, 20.6, 2);
  expect(marks).toEqual([{ id: 1, name: "A place", x: 10, y: 21, zoom: 2 }]);
  marks = addMark(marks, "Harbor", 5, 5, 4);
  marks = removeMark(marks, 1);
  marks = addMark(marks, "Pass", 1, 1, 1);
  expect(marks.map((m) => m.id)).toEqual([2, 3]);
  for (let i = 0; i < 20; i++) marks = addMark(marks, `M${i}`, 0, 0, 1);
  expect(marks).toHaveLength(MARK_LIMIT);
});

test("bookmarks are kept per world and bad data is dropped", () => {
  const store = memory();
  saveMarks(7, addMark([], "Harbor", 5, 5, 2), store);
  expect(loadMarks(7, store)).toHaveLength(1);
  expect(loadMarks(8, store)).toEqual([]);
  expect(loadMarks(9, { getItem: () => '[{"id":1,"name":"ok","x":1,"y":2,"zoom":2},{"id":"x"},5]' })).toHaveLength(1);
  expect(loadMarks(9, { getItem: () => "nope" })).toEqual([]);
});

test("the nearest region goes the short way round the world", () => {
  const regions: RegionInfo[] = [{ id: 1, name: "West Edge", x: 5, y: 100, fertility: 1 }, { id: 2, name: "Middle", x: 480, y: 100, fertility: 1 }];
  expect(nearestRegion(regions, 955, 100, 960)!.name).toBe("West Edge");
  expect(nearestRegion(regions, 400, 90, 960)!.name).toBe("Middle");
  expect(nearestRegion([], 1, 1, 960)).toBeNull();
});

test("the last thing seen survives a reload, and only if it makes sense", () => {
  const store = memory();
  expect(loadSeen(1, store)).toBeNull();
  saveSeen(1, { kind: "event", id: 12, text: "Aster fell." }, store);
  expect(loadSeen(1, store)).toEqual({ kind: "event", id: 12, text: "Aster fell." });
  saveSeen(1, { kind: "spot", x: 1, y: 2, zoom: 4, text: "Harbor" }, store);
  expect(loadSeen(1, store)).toMatchObject({ kind: "spot", zoom: 4 });
  expect(loadSeen(2, store)).toBeNull();
  expect(loadSeen(1, { getItem: () => '{"kind":"event","text":"x"}' })).toBeNull();
});

// ---- Flying ----

test("the camera flies to a world first before a big event, and never to a place that is unknown", () => {
  const big = event(1, { major: true });
  const first = event(2, { epoch: true });
  expect(flightTarget([big, first])).toBe(first);
  expect(flightTarget([big])).toBe(big);
  expect(flightTarget([event(3)])).toBeNull();
  expect(flightTarget([event(4, { major: true, region: 0 })])).toBeNull();
  expect(flightTarget([])).toBeNull();
});

test("a civ record shape is unused here but the contract still has what the cards need", () => {
  const civ: Pick<Civ, "age" | "name"> = { age: 2, name: "Aster" };
  expect(ageCard(civ.age, civ.name, 1).title).toBe("The Medieval Age");
});
