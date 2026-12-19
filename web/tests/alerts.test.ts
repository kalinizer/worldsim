import { expect, test } from "vitest";
import type { Civ, HistoryEvent, Person, Settlement } from "../src/contract";
import {
  endedIn, endText, glideAt, involves, placeOf, remember, successorOf, type Follow, type Ground,
} from "../src/features/alerts-follow";
import {
  counts, DEFAULT_SETTINGS, greatPowers, loadSettings, MIN_PAUSE_GAP_MS, Moments, saveSettings, SHOW_MS, type AlertSettings,
} from "../src/features/alerts-logic";

const event = (id: number, over: Partial<HistoryEvent> = {}): HistoryEvent => ({
  id, year: 100 + id, type: 1, civs: [1], region: 1, major: false, epoch: false, importance: 20, text: `Thing ${id}.`, ...over,
});
const civ = (id: number, over: Partial<Civ> = {}): Civ => ({
  id, name: `Civ${id}`, stage: 2, age: 1, color: 1, emblem: 0, capital: id * 10, population: 1000 * id, foundedYear: 0, endedYear: null,
  government: 0, flag: 0, ruler: 0, faith: 0, folk: 0, path: 0, overlord: 0, wealth: 1, golden: false, ...over,
});
const town = (id: number, over: Partial<Settlement> = {}): Settlement => ({
  id, name: `Town${id}`, civ: 1, region: id, x: id * 5, y: id * 3, size: 2, population: 100, foundedYear: 0, endedYear: null, formerNames: [], ...over,
});
const person = (id: number, over: Partial<Person> = {}): Person => ({
  id, name: `P${id}`, house: "Vael", kind: 0, civ: 1, region: 1, parent: 0, spouse: 0, note: "", bornYear: 0, diedYear: null, ...over,
});
const ground = (civs: Civ[], towns: Settlement[], people: Person[], owner: Record<number, number> = {}): Ground => ({
  civs: new Map(civs.map((one) => [one.id, one])),
  settlements: new Map(towns.map((one) => [one.id, one])),
  persons: new Map(people.map((one) => [one.id, one])),
  holder: (region) => owner[region] ?? 0,
});

// ---- Big moments ----

test("a moment pauses once, and the next one inside 15 seconds shows without pausing", () => {
  const moments = new Moments();
  moments.push(event(1, { epoch: true }));
  moments.push(event(2, { epoch: true }));
  const first = moments.next(1000, true, true);
  expect(first?.pause).toBe(true);
  expect(moments.next(2000, true, true)).toBeNull(); // still shown
  moments.dismiss();
  const second = moments.next(3000, true, true);
  expect(second?.event.id).toBe(2);
  expect(second?.pause).toBe(false);
  expect(second?.until).toBe(3000 + SHOW_MS);
});

test("a banner that does not pause goes away after seven seconds, then the next appears", () => {
  const moments = new Moments();
  moments.push(event(1));
  moments.push(event(2));
  moments.next(0, true, false);
  expect(moments.next(SHOW_MS - 1, true, false)).toBeNull();
  expect(moments.next(SHOW_MS, true, false)?.event.id).toBe(2);
});

test("after 15 seconds a moment pauses again", () => {
  const moments = new Moments();
  moments.push(event(1));
  moments.next(0, true, true);
  moments.dismiss();
  moments.push(event(2));
  expect(moments.next(MIN_PAUSE_GAP_MS - 1, true, true)?.pause).toBe(false);
  moments.dismiss();
  moments.push(event(3));
  expect(moments.next(MIN_PAUSE_GAP_MS, true, true)?.pause).toBe(true);
});

test("nothing is shown while the past is on the map, and the queue waits", () => {
  const moments = new Moments();
  moments.push(event(1));
  expect(moments.next(0, false, true)).toBeNull();
  expect(moments.waiting).toBe(1);
  expect(moments.next(10, true, true)?.event.id).toBe(1);
});

test("an event is queued once, and a flood keeps the newest", () => {
  const moments = new Moments();
  moments.push(event(1));
  moments.push(event(1));
  expect(moments.waiting).toBe(1);
  for (let i = 2; i < 40; i++) moments.push(event(i));
  expect(moments.waiting).toBe(3);
  expect(moments.next(0, true, false)?.event.id).toBe(37);
});

test("old news is dropped", () => {
  const moments = new Moments();
  moments.push({ ...event(1), year: 100 });
  moments.push({ ...event(2), year: 300 });
  expect(moments.next(0, true, false, 310)?.event.id).toBe(2);
  expect(moments.waiting).toBe(0);
});

// ---- Which events count ----

const none = { greatPowers: new Set<number>(), aboutFollowed: false };

test("only turning points count with the default settings", () => {
  expect(counts(event(1, { epoch: true }), DEFAULT_SETTINGS, none)).toBe(true);
  expect(counts(event(2, { major: true, type: 4 }), DEFAULT_SETTINGS, none)).toBe(false);
});

test("wars count only between two great powers", () => {
  const settings: AlertSettings = { ...DEFAULT_SETTINGS, wars: true };
  const powers = new Set([1, 2]);
  expect(counts(event(1, { type: 0, civs: [1, 2] }), settings, { ...none, greatPowers: powers })).toBe(true);
  expect(counts(event(2, { type: 0, civs: [1, 9] }), settings, { ...none, greatPowers: powers })).toBe(false);
  expect(counts(event(3, { type: 0, civs: [1, 2] }), DEFAULT_SETTINGS, { ...none, greatPowers: powers })).toBe(false);
});

test("collapses, disasters and the followed one each have their own switch", () => {
  const collapse = event(1, { type: 4 });
  const disaster = event(2, { type: 6, major: true });
  const minor = event(3, { type: 6 });
  const mine = event(4, { major: true });
  expect(counts(collapse, { ...DEFAULT_SETTINGS, collapses: true }, none)).toBe(true);
  expect(counts(disaster, { ...DEFAULT_SETTINGS, disasters: true }, none)).toBe(true);
  expect(counts(minor, { ...DEFAULT_SETTINGS, disasters: true }, none)).toBe(false);
  expect(counts(mine, { ...DEFAULT_SETTINGS, followed: true }, { ...none, aboutFollowed: true })).toBe(true);
  expect(counts(mine, { ...DEFAULT_SETTINGS, followed: true }, none)).toBe(false);
});

test("great powers are the five largest realms and every empire", () => {
  const realms = [1, 2, 3, 4, 5, 6, 7].map((id) => civ(id));
  realms.push(civ(8, { population: 1, stage: 3 }), civ(9, { population: 99999, endedYear: 5 }));
  expect([...greatPowers(realms)].sort()).toEqual([3, 4, 5, 6, 7, 8]);
});

// ---- Settings ----

function memory(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return { data, getItem: (key: string) => data[key] ?? null, setItem: (key: string, value: string) => void (data[key] = value) };
}

test("settings survive a reload", () => {
  const storage = memory();
  saveSettings({ ...DEFAULT_SETTINGS, pause: false, wars: true }, storage);
  expect(loadSettings(storage)).toEqual({ ...DEFAULT_SETTINGS, pause: false, wars: true });
});

test("broken storage gives the defaults and never throws", () => {
  expect(loadSettings(memory({ "alerts-settings": "{not json" }))).toEqual(DEFAULT_SETTINGS);
  expect(loadSettings(memory({ "alerts-settings": "[1]" }))).toEqual(DEFAULT_SETTINGS);
  expect(loadSettings(memory({ "alerts-settings": '{"pause":"no","wars":true}' }))).toEqual({ ...DEFAULT_SETTINGS, wars: true });
  expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
  const angry = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("full"); } };
  expect(loadSettings(angry)).toEqual(DEFAULT_SETTINGS);
  expect(() => saveSettings(DEFAULT_SETTINGS, angry)).not.toThrow();
  expect(() => saveSettings(DEFAULT_SETTINGS, null)).not.toThrow();
});

// ---- Following ----

test("a civ is followed to its capital, which moves when the capital falls", () => {
  const follow: Follow = { kind: "civ", id: 1, name: "Civ1" };
  const realm = civ(1, { capital: 10 });
  const g = ground([realm], [town(10), town(11)], []);
  expect(placeOf(follow, g)).toEqual({ x: 50, y: 30 });
  realm.capital = 11;
  expect(placeOf(follow, g)).toEqual({ x: 55, y: 33 });
});

test("a city is followed to its place, and not once it is gone", () => {
  const follow: Follow = { kind: "city", id: 4, name: "Town4" };
  const g = ground([civ(1)], [town(4)], []);
  expect(placeOf(follow, g)).toEqual({ x: 20, y: 12 });
  expect(endedIn(follow, g)).toBeNull();
  g.settlements.get(4)!.endedYear = 300;
  expect(placeOf(follow, g)).toBeNull();
  expect(endedIn(follow, g)).toBe(300);
});

test("a family is followed to the capital of the realm where a living member rules", () => {
  const follow: Follow = { kind: "house", name: "Vael", civ: 1 };
  const g = ground(
    [civ(1, { capital: 10, ruler: 9 }), civ(2, { capital: 20, ruler: 2 })],
    [town(10), town(20)],
    [person(1, { civ: 1 }), person(2, { civ: 2 }), person(3, { house: "Other", civ: 1 })],
  );
  expect(placeOf(follow, g)).toEqual({ x: 100, y: 60 });
  g.civs.get(2)!.ruler = 7; // the throne passes to someone else
  expect(placeOf(follow, g)).toEqual({ x: 50, y: 30 }); // no one rules: the lowest id's realm
});

test("a family dies out with its last member, and the realm is offered", () => {
  const follow: Follow = { kind: "house", name: "Vael", civ: 1 };
  const g = ground([civ(1)], [town(10)], [person(1, { diedYear: 1100 }), person(2)]);
  expect(endedIn(follow, g)).toBeNull();
  g.persons.get(2)!.diedYear = 1204;
  expect(endedIn(follow, g)).toBe(1204);
  expect(endText(follow, 1204)).toBe("The House of Vael died out in 1,204 CE.");
  expect(successorOf(follow, g)).toEqual({ kind: "civ", id: 1, name: "Civ1" });
  expect(endedIn(follow, ground([], [], []))).toBeNull();
});

test("a fallen realm is succeeded by whoever holds its old capital, or its land", () => {
  const follow: Follow = { kind: "civ", id: 1, name: "Civ1" };
  const g = ground([civ(1, { endedYear: 500, capital: 10 }), civ(2), civ(3)], [town(10, { civ: 2 })], []);
  expect(endedIn(follow, g)).toBe(500);
  expect(endText(follow, 500)).toBe("Civ1 fell in 500 CE.");
  expect(successorOf(follow, g)).toEqual({ kind: "civ", id: 2, name: "Civ2" });
  const landlocked = ground([civ(1, { endedYear: 500, capital: 10 }), civ(3)], [town(10, { civ: 1, region: 7 })], [], { 7: 3 });
  expect(successorOf(follow, landlocked)).toEqual({ kind: "civ", id: 3, name: "Civ3" });
  expect(successorOf(follow, ground([civ(1, { endedYear: 5 })], [], []))).toBeNull();
});

test("a lost city is succeeded by the realm that holds its land", () => {
  const follow: Follow = { kind: "city", id: 4, name: "Town4" };
  const g = ground([civ(1, { endedYear: 9 }), civ(2)], [town(4, { civ: 1, region: 4, endedYear: 300 })], [], { 4: 2 });
  expect(successorOf(follow, g)).toEqual({ kind: "civ", id: 2, name: "Civ2" });
});

test("events about the followed one are kept, last four, no repeats", () => {
  const realm: Follow = { kind: "civ", id: 1, name: "Civ1" };
  const city: Follow = { kind: "city", id: 4, name: "Town4" };
  expect(involves(realm, event(1, { civs: [1, 2] }))).toBe(true);
  expect(involves(realm, event(2, { civs: [2] }))).toBe(false);
  expect(involves(city, event(3, { civs: [2], text: "*Civ2* burned *Town4*." }))).toBe(true);
  expect(involves({ kind: "house", name: "Vael", civ: 1 }, event(4, { civs: [2], text: "The *House of Vael* rose." }))).toBe(true);
  let list: HistoryEvent[] = [];
  for (let i = 1; i <= 6; i++) list = remember(list, [event(i), event(99, { civs: [2] })], realm);
  list = remember(list, [event(6)], realm);
  expect(list.map((one) => one.id)).toEqual([3, 4, 5, 6]);
});

test("the glide moves in whole cells and ends exactly on the target", () => {
  const from = { x: 0, y: 0 };
  const to = { x: 100.4, y: 50 };
  for (const t of [0, 0.2, 0.5, 0.9]) {
    const at = glideAt(from, to, t);
    expect(Number.isInteger(at.x) && Number.isInteger(at.y)).toBe(true);
  }
  expect(glideAt(from, to, 1)).toEqual({ x: 100, y: 50 });
  expect(glideAt(from, to, 0.5).x).toBeGreaterThan(50);
});

test("watchers can pause on new faiths, watch moments and very big events (0003)", () => {
  const none = { greatPowers: new Set<number>(), aboutFollowed: false };
  const all = { ...DEFAULT_SETTINGS, faiths: true, moments: true, big: true };
  expect(counts(event(1, { type: 5, major: true }), all, none)).toBe(true);
  expect(counts(event(2, { type: 5, major: false }), all, none)).toBe(false);
  expect(counts(event(3, { importance: 90 }), all, none)).toBe(true);
  expect(counts(event(4, { importance: 50 }), all, { ...none, moment: true })).toBe(true);
  expect(counts(event(5, { importance: 90 }), DEFAULT_SETTINGS, none)).toBe(false);
});
