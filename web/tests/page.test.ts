import { expect, test } from "vitest";
import type { Changes, Civ, HistoryEvent, Settlement } from "../src/contract";
import { fitBoxes, overlap, turnedBox } from "../src/map/labels";
import { MARKERS, SETTLEMENTS, withFlag } from "../src/sprites/grids";
import { emptyStory, Store } from "../src/store";
import { matches, type Filter } from "../src/ui/chronicle-filter";
import { blocsOf, ordinal, subjectsOf, wealthOf } from "../src/ui/facts";
import { AGES, EVENT_TYPES, GOVERNMENTS, SIZES, formatPeople, plural } from "../src/ui/text";
import { centuryOf, formatCentury, formatYear } from "../src/year";

const civ = (id: number, more: Partial<Civ> = {}): Civ => ({
  id, name: `Civ${id}`, stage: 1, age: 0, color: 1, emblem: 0, capital: 0, population: 1, foundedYear: 0, endedYear: null,
  government: 0, flag: 0, ruler: 0, faith: 0, folk: 0, path: 0, overlord: 0, wealth: 1, golden: false, ...more,
});
const town = (id: number, more: Partial<Settlement> = {}): Settlement => ({
  id, name: `Town${id}`, civ: 1, region: 1, x: 0, y: 0, size: 1, population: 1, foundedYear: 0, endedYear: null, formerNames: [], ...more,
});
const event = (id: number, more: Partial<HistoryEvent> = {}): HistoryEvent => ({
  id, year: 0, type: 0, civs: [1], region: 1, major: false, epoch: false, importance: 20, text: "*Civ1* did it.", ...more,
});
const changes = (more: Partial<Changes>): Changes => ({
  year: 0, civs: [], settlements: [], events: [], faiths: [], folks: [], persons: [], routes: [], sites: [], blocs: [], stats: [], battles: [],
  climate: { temperature: 0, era: 0, warming: 0 }, story: emptyStory(), ...more,
});

test("the store keeps the dead but lists only the living", () => {
  const store = new Store();
  store.apply(changes({ civs: [civ(1, { capital: 1, population: 5 }), civ(2, { age: 1, population: 9 }), civ(3, { stage: 0 })], settlements: [town(1), town(2)], events: [event(1)] }));
  expect(store.realms().map((one) => one.id)).toEqual([2, 1]);
  expect(store.isCapital(store.settlements.get(1)!)).toBe(true);
  store.apply(changes({ year: 1, civs: [civ(2, { age: 1, endedYear: 1 })], settlements: [town(2, { endedYear: 1 })], events: [event(2)] }));
  expect(store.realms().map((one) => one.id)).toEqual([1]);
  expect(store.civs.get(2)?.endedYear).toBe(1);
  expect([...store.standing.keys()]).toEqual([1]);
  expect(store.settlements.size).toBe(2);
  expect(store.furthestAge).toBe(1);
  expect(store.event(2)?.id).toBe(2);
});

test("the log can be filtered by type, civ and words", () => {
  const store = new Store();
  store.apply(changes({ civs: [civ(1, { name: "Vaelor" }), civ(2, { name: "Nym" })] }));
  const places = ["", "Ostra Vale"];
  const one = event(1, { civs: [1, 2], text: "*Vaelor* declared war on *Nym*." });
  const passes = (filter: Partial<Filter>) => matches(one, { type: null, civ: null, search: "", ...filter }, store, places);
  expect(passes({})).toBe(true);
  expect([passes({ type: 0 }), passes({ type: 1 })]).toEqual([true, false]);
  expect([passes({ civ: 2 }), passes({ civ: 3 })]).toEqual([true, false]);
  expect([passes({ search: "nym WAR" }), passes({ search: "ostra" }), passes({ search: "nym peace" }), passes({ search: "  " })]).toEqual([true, true, false, true]);
});

test("years group into the right centuries", () => {
  expect([-2999, -1203, -1200, -1199, -99, 0, 1, 100, 101, 1501].map(centuryOf)).toEqual([-30, -13, -13, -12, -1, -1, 1, 1, 2, 16]);
  expect([-13, -2, 1, 3, 11, 12, 21].map(formatCentury)).toEqual([
    "13th century BCE", "2nd century BCE", "1st century CE", "3rd century CE", "11th century CE", "12th century CE", "21st century CE",
  ]);
  expect([formatYear(-1203), formatYear(0), formatYear(1)]).toEqual(["1,204 BCE", "1 BCE", "1 CE"]);
});

test("numbers read well", () => {
  expect([834, 38_412, 1_240_000].map(formatPeople)).toEqual(["834", "38,400", "1.24M"]);
  expect([plural(1, "year"), plural(1_200, "entry", "entries")]).toEqual(["1 year", "1,200 entries"]);
});

test("less important names give way", () => {
  const box = (x: number) => ({ x, y: 0, width: 10, height: 10 });
  expect(fitBoxes([box(0), box(5), box(14)])).toEqual([true, false, true]);
  expect([overlap(box(0), box(5)), overlap(box(0), box(10))]).toEqual([50, 0]);
  expect(turnedBox(0, 0, 10, 4, 90).height).toBeCloseTo(10);
});

test("capitals fly a flag above the roof", () => {
  for (const grid of SETTLEMENTS) {
    const flagged = withFlag(grid);
    expect(flagged.every((row) => row.length === 16)).toBe(true);
    expect(flagged.slice(0, 7).map((row) => row.slice(5, 13))).toEqual(MARKERS.flag.slice(0, 7));
    expect(flagged.at(-1)).toBe(grid.at(-1));
  }
});

test("subjects are the living realms that answer to a civ", () => {
  const store = new Store();
  store.apply(changes({ civs: [civ(1, { population: 9 }), civ(2, { overlord: 1, population: 5 }), civ(3, { overlord: 1, endedYear: 5 }), civ(4, { overlord: 2 })] }));
  expect(subjectsOf(store, store.civs.get(1)!).map((one) => one.id)).toEqual([2]);
  expect(subjectsOf(store, store.civs.get(4)!)).toEqual([]);
});

test("wealth ranks among the living realms and stays silent in the early years", () => {
  const store = new Store();
  store.apply(changes({ civs: [civ(1, { wealth: 40 }), civ(2, { wealth: 90 }), civ(3, { wealth: 12 }), civ(4, { stage: 0, wealth: 500 }), civ(5, { wealth: 1 })] }));
  expect(wealthOf(store, store.civs.get(2)!)).toEqual({ value: 90, rank: 1, of: 4 });
  expect(wealthOf(store, store.civs.get(3)!)?.rank).toBe(3);
  expect(wealthOf(store, store.civs.get(4)!)).toBeNull();
  expect(wealthOf(store, store.civs.get(5)!)).toBeNull();
  expect([1, 2, 3, 4, 11, 12, 22, 101].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "22nd", "101st"]);
});

test("only blocs that still stand are listed", () => {
  const store = new Store();
  const bloc = (id: number, endedYear: number | null, members: number[]) => ({ id, name: `Bloc${id}`, kind: 0, members, foundedYear: 0, endedYear });
  store.apply(changes({ civs: [civ(1)], blocs: [bloc(1, null, [1, 2]), bloc(2, 40, [1]), bloc(3, null, [2])] }));
  expect(blocsOf(store, store.civs.get(1)!).map((one) => one.id)).toEqual([1]);
});

test("turning points keep only epoch events", () => {
  const store = new Store();
  store.apply(changes({ civs: [civ(1)] }));
  const base = { type: null, civ: null, search: "", turning: true };
  expect(matches(event(1, { epoch: true }), base, store, [""])).toBe(true);
  expect(matches(event(2), base, store, [""])).toBe(false);
  expect(matches(event(2), { ...base, turning: false }, store, [""])).toBe(true);
});

test("big events only keeps events that matter (0013)", () => {
  const store = new Store();
  store.apply(changes({ civs: [civ(1)] }));
  const base = { type: null, civ: null, search: "", least: 60 };
  expect(matches(event(1, { importance: 75 }), base, store, [""])).toBe(true);
  expect(matches(event(2, { importance: 30 }), base, store, [""])).toBe(false);
  expect(matches(event(2, { importance: 30 }), { ...base, least: undefined }, store, [""])).toBe(true);
});

test("the story book keeps what the core's story layer said", () => {
  const store = new Store();
  store.apply(changes({ civs: [civ(1)], story: { ...emptyStory(), prologue: "In the beginning.", moments: [3],
    tensions: [{ civ: 1, other: 0, level: 0.8, region: 1, reasons: ["grain is short"] }],
    arcs: [{ id: 1, kind: 0, title: "The War", civs: [1, 2], persons: [], region: 1, startYear: 0, endYear: null, recap: "", events: [] }] } }));
  store.apply(changes({ civs: [civ(1)], story: { ...emptyStory(), arcs: [{ id: 1, kind: 0, title: "The War", civs: [1, 2], persons: [], region: 1, startYear: 0, endYear: 9, recap: "Done.", events: [] }] } }));
  expect(store.story.prologue).toBe("In the beginning.");
  expect(store.story.openArcs()).toEqual([]);
  expect(store.story.arcsOf(2)[0]?.recap).toBe("Done.");
  expect(store.story.tensions).toEqual([]);
  expect(store.story.moments.has(3)).toBe(true);
});

test("every code of version 2 has a name", () => {
  expect(AGES).toHaveLength(8);
  expect(EVENT_TYPES).toHaveLength(11);
  expect(SIZES).toHaveLength(8);
  expect(GOVERNMENTS).toHaveLength(7);
});
