import { expect, test } from "vitest";
import type { Chapter, HistoryEvent, Person } from "../src/contract";
import { addGrave, coverOf, graveText, loadGraves, loadPins, MOST_GRAVES, saveGraves, MOST_PINS, nextToFollow, Pins, previously, savePins, storms, tieLine, touchesPins } from "../src/features/saga-logic";

const person = (id: number, over: Partial<Person> = {}): Person => ({
  id, name: `P${id}`, house: "", kind: 0, civ: 1, region: 1, parent: 0, spouse: 0, note: "", bornYear: 0, diedYear: null, ...over,
});
const event = (id: number, over: Partial<HistoryEvent> = {}): HistoryEvent => ({
  id, year: 100, type: 1, civs: [1], region: 1, major: false, epoch: false, importance: 20, text: `Event ${id}.`, ...over,
});
const chapter = (index: number, over: Partial<Chapter> = {}): Chapter => ({
  index, startYear: index * 100 - 99, endYear: index * 100, title: `Title ${index}`, era: `Era ${index}`,
  summary: ["one", "two", "three", "four"], cast: [], picks: [], biggest: 0, arcs: [], ...over,
});

test("pins hold at most five and follow people to their realm", () => {
  const pins = new Pins();
  for (let id = 1; id <= MOST_PINS; id++) expect(pins.add({ kind: "civ", id })).toBe("added");
  expect(pins.add({ kind: "civ", id: 9 })).toBe("full");
  expect(pins.add({ kind: "civ", id: 1 })).toBe("already");
  pins.remove("civ", 1);
  expect(pins.add({ kind: "person", id: 7 })).toBe("added");
  const persons = new Map([[7, person(7, { civ: 4 })]]);
  expect([...pins.realms(persons)].sort()).toEqual([2, 3, 4, 5]);
  expect(touchesPins(event(1, { civs: [9], text: "P7 was crowned." }), pins, persons)).toBe(true);
  expect(touchesPins(event(2, { civs: [9], text: "Nothing." }), pins, persons)).toBe(false);
  pins.replace({ kind: "person", id: 7 }, { kind: "person", id: 8 });
  expect(pins.has("person", 8)).toBe(true);
});

test("pins are kept per seed", () => {
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const pins = new Pins([{ kind: "civ", id: 3 }]);
  savePins(42, pins, storage);
  expect(loadPins(42, storage).list).toEqual([{ kind: "civ", id: 3 }]);
  expect(loadPins(7, storage).list).toEqual([]);
  store.set("worldsim.pins.1", "[{\"kind\":\"civ\",\"id\":-1},{\"kind\":\"x\",\"id\":2}]");
  expect(loadPins(1, storage).list).toEqual([]);
});

test("a dead person's heir, children and killer are offered", () => {
  const dead = person(1, { civ: 1, diedYear: 100 });
  const persons = new Map([
    [1, dead],
    [2, person(2, { civ: 1 })],
    [3, person(3, { parent: 1, bornYear: 5 })],
    [4, person(4, { civ: 2 })],
    [5, person(5, { parent: 1, diedYear: 90 })],
  ]);
  const rulers = new Map([[1, 2], [2, 4]]);
  const offers = nextToFollow(dead, persons, (civ) => rulers.get(civ) ?? 0, [event(1, { type: 0, civs: [2, 1] })]);
  expect(offers).toEqual([
    { person: 2, label: "heir to the throne" },
    { person: 3, label: "child" },
    { person: 4, label: "the enemy ruler" },
  ]);
});

test("the previously card sums up what was missed", () => {
  expect(previously([chapter(1)], 1)).toBeNull();
  expect(previously([chapter(1), chapter(2)], 1)).toEqual({ title: "Previously: Title 2", lines: ["one", "two", "three"] });
  const many = previously([chapter(1), chapter(2), chapter(3)], 0)!;
  expect(many.lines).toEqual(["Title 1: Era 1.", "Title 2: Era 2.", "Title 3: Era 3."]);
  expect(coverOf(chapter(4)).kicker).toBe("Chapter 4");
});

test("storms keep the strongest tension per region", () => {
  const list = storms([
    { civ: 1, other: 0, level: 0.65, region: 4, reasons: [] },
    { civ: 2, other: 3, level: 0.8, region: 4, reasons: [] },
    { civ: 5, other: 0, level: 0.5, region: 9, reasons: [] },
    { civ: 6, other: 0, level: 0.9, region: 0, reasons: [] },
  ]);
  expect(list).toEqual([{ region: 4, level: 0.8, pair: true }]);
  expect(tieLine({ person: 2, civ: 1, label: "rival ruler", history: "at war 1 CE" }, (id) => `P${id}`)).toBe("P2, rival ruler (at war 1 CE)");
});

test("graves keep fallen pins with their dates, newest first and each once", () => {
  const grave = (id: number) => ({ kind: "civ" as const, id, name: `R${id}`, from: -1199, to: -339 + id });
  let graves = addGrave([], grave(1));
  graves = addGrave(graves, grave(2));
  graves = addGrave(graves, grave(1));
  expect(graves.map((g) => g.id)).toEqual([1, 2]);
  for (let id = 3; id < 3 + MOST_GRAVES; id++) graves = addGrave(graves, grave(id));
  expect(graves).toHaveLength(MOST_GRAVES);
  expect(graveText(grave(0))).toMatch(/^R0, 1,?200 BCE to 340 BCE$/);
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  saveGraves(7, graves, storage);
  expect(loadGraves(7, storage)).toEqual(graves);
  expect(loadGraves(8, storage)).toEqual([]);
});
