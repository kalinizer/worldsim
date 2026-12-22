import { expect, test } from "vitest";
import type { Bloc, Changes, Civ, CivDetail, Faith, Folk, HistoryEvent, Livelihood, Person, Settlement } from "../src/contract";
import {
  alignPopulation, alignSeries, comparableCivs, compareByIds, compareCivs, headToHead, populationRank, populationValues,
  rowOf, SECTION_ORDER, SECTION_TITLES, suggestOpponent, suggestPair, summarize, UNKNOWN,
} from "../src/features/compare-civs";
import { TRADITIONS } from "../src/map/deep/traditions";
import { Store } from "../src/store";
import { AGES, GOVERNMENTS, PATHS, RELATIONS, STAGES, formatPeople, plural } from "../src/ui/text";
import { formatYear } from "../src/year";

const civ = (id: number, over: Partial<Civ> = {}): Civ => ({
  id, name: `Civ${id}`, stage: 2, age: 2, color: 1, emblem: 0, capital: 0, population: 1_000, foundedYear: 0, endedYear: null,
  government: 1, flag: 0, ruler: 0, faith: 0, folk: 0, path: 0, overlord: 0, wealth: 1, golden: false, ...over,
});
const town = (id: number, over: Partial<Settlement> = {}): Settlement => ({
  id, name: `Town${id}`, civ: 1, region: 1, x: 0, y: 0, size: 1, population: 100, foundedYear: 0, endedYear: null, formerNames: [], ...over,
});
const person = (id: number, over: Partial<Person> = {}): Person => ({
  id, name: `Person${id}`, house: "", kind: 0, civ: 1, region: 1, parent: 0, spouse: 0, note: "", bornYear: 0, diedYear: null, ...over,
});
const faith = (id: number, over: Partial<Faith> = {}): Faith => ({
  id, name: `Faith${id}`, kind: 0, parent: 0, culture: 0, color: 1, founder: 0, holyRegion: 0, creed: "", foundedYear: 0, endedYear: null, ...over,
});
const folk = (id: number, over: Partial<Folk> = {}): Folk => ({
  id, name: `Folk${id}`, language: "Tongue", culture: 0, parent: 0, color: 1, foundedYear: 0, endedYear: null, ...over,
});
const bloc = (id: number, over: Partial<Bloc> = {}): Bloc => ({ id, name: `Bloc${id}`, kind: 0, members: [], foundedYear: 0, endedYear: null, ...over });
const event = (id: number, over: Partial<HistoryEvent> = {}): HistoryEvent => ({
  id, year: 100 + id, type: 1, civs: [1], region: 1, major: false, epoch: false, text: "Something happened.", ...over,
});
const changes = (over: Partial<Changes> = {}): Changes => ({
  year: 0, civs: [], settlements: [], events: [], faiths: [], folks: [], persons: [], routes: [], sites: [], blocs: [], stats: [], battles: [],
  climate: { temperature: 0, era: 0, warming: 0 }, ...over,
});

const life = (over: Partial<Livelihood> = {}): Livelihood => ({
  lifeExpectancy: 40, lifeHistory: [39, 40], schooling: 0.25, womenRights: 2, bondage: 0, bondageEnded: null,
  childWorkBanned: null, workHours: 60, staple: "rice", ...over,
});
const detail = (id: number, over: Partial<CivDetail> = {}): CivDetail => ({
  id, trend: "steady", growthPerDecade: 0.05, populationHistory: [800, 900], settlementCount: 4, walledCount: 1, keyEvents: [],
  relations: [], tellings: [], troubles: [], goods: [], plan: "", life: life(), ...over,
});

/** A small world: the sea (id 0), two living realms (2 is the largest), a colony, a tribe, a dead realm and a nameless civ. */
function world(): Store {
  const store = new Store();
  store.apply(changes({
    year: 300,
    civs: [
      civ(0, { name: "Sea", stage: 0 }),
      civ(1, { name: "Aster", population: 5_000, foundedYear: 0, age: 3, stage: 2, capital: 10, ruler: 20, faith: 30, folk: 40, path: 2, wealth: 40, golden: true }),
      civ(2, { name: "Brine", population: 9_000, foundedYear: 50, age: 4, stage: 3, capital: 11, ruler: 21, faith: 31, folk: 41, path: 0, wealth: 12 }),
      civ(3, { name: "Cove", population: 2_000, foundedYear: 100, age: 1, stage: 1, government: 0, capital: 12, overlord: 1, wealth: 3 }),
      civ(4, { name: "Tribe", population: 700, foundedYear: 120, stage: 0, government: 0, capital: 13, wealth: 50 }),
      civ(5, { name: "Old", population: 3_000, foundedYear: -100, age: 0, stage: 0, endedYear: 200, capital: 14 }),
      civ(6, { name: "  ", population: 99, stage: 1 }),
    ],
    settlements: [town(10, { name: "Asterhold" }), town(11, { name: "Brineport" })],
    persons: [person(20, { name: "Mira", house: "Vale" }), person(21, { name: "Tao" })],
    faiths: [faith(30, { name: "Sun Faith" }), faith(31, { name: "Tide Faith" })],
    folks: [folk(40, { name: "Asteri", culture: 0 }), folk(41, { name: "Brini", culture: 1 })],
    blocs: [bloc(50, { name: "Northern League", members: [1, 2] }), bloc(51, { name: "Old Pact", members: [1], endedYear: 250 }), bloc(52, { name: "Salt Union", members: [2] })],
  }));
  return store;
}

const byId = (store: Store, id: number): Civ => store.civs.get(id)!;

// ---- Choosing realms ----

test("comparable realms skip the sea and blank names, living biggest first, then the dead", () => {
  const store = world();
  expect(comparableCivs(store).map((one) => one.id)).toEqual([2, 1, 3, 4, 5]);
  expect(suggestPair(store)).toEqual([2, 1]);
  expect(suggestOpponent(store, 2)).toBe(1);
  expect(suggestOpponent(store, 1)).toBe(2);
  expect(suggestOpponent(store, 3)).toBe(2);
});

test("the dead are listed after the living, most recently ended first, with tribes included", () => {
  const store = new Store();
  store.apply(changes({
    civs: [
      civ(1, { endedYear: 100, population: 10 }),
      civ(2, { endedYear: 300, population: 10 }),
      civ(3, { endedYear: 100, population: 999 }),
      civ(4, { endedYear: 50, population: 1 }),
      civ(5, { stage: 0, endedYear: 200 }),
    ],
  }));
  expect(comparableCivs(store).map((one) => one.id)).toEqual([2, 5, 1, 3, 4]);
});

test("dead realms with the same end year fall back to the lower id, and equal living populations too", () => {
  const store = new Store();
  store.apply(changes({
    civs: [civ(9, { population: 500 }), civ(3, { population: 500 }), civ(7, { endedYear: 100 }), civ(4, { endedYear: 100 }), civ(6, { endedYear: 300 })],
  }));
  expect(comparableCivs(store).map((one) => one.id)).toEqual([3, 9, 6, 4, 7]);
});

test("one realm or none has no suggested pair and nobody to stand beside it", () => {
  const store = new Store();
  expect(suggestPair(store)).toBeNull();
  expect(suggestOpponent(store, 1)).toBeNull();
  store.apply(changes({ civs: [civ(1)] }));
  expect(suggestPair(store)).toBeNull();
  expect(suggestOpponent(store, 1)).toBeNull();
  const loneTribe = new Store();
  loneTribe.apply(changes({ civs: [civ(1, { stage: 0 })] }));
  expect(suggestPair(loneTribe)).toBeNull();
});

// ---- Rank and population history ----

test("population rank counts living realms only, ties going to the lower id", () => {
  const store = new Store();
  store.apply(changes({
    civs: [
      civ(1, { population: 5_000 }),
      civ(2, { population: 9_000 }),
      civ(3, { population: 5_000 }),
      civ(4, { population: 5_000, stage: 0 }),
      civ(5, { population: 50_000, endedYear: 200 }),
      civ(6, { population: 5_000, stage: 1 }),
    ],
  }));
  expect(populationRank(store, byId(store, 2))).toEqual({ rank: 1, of: 4 });
  expect(populationRank(store, byId(store, 1))).toEqual({ rank: 2, of: 4 });
  expect(populationRank(store, byId(store, 3))).toEqual({ rank: 3, of: 4 });
  expect(populationRank(store, byId(store, 6))).toEqual({ rank: 4, of: 4 });
  expect(populationRank(store, byId(store, 4))).toBeNull();
  expect(populationRank(store, byId(store, 5))).toBeNull();
});

test("population values append this year's count for a living realm, never for a dead one", () => {
  const store = world();
  const ast = byId(store, 1);
  expect(populationValues(ast, null)).toBeNull();
  expect(populationValues(ast, detail(1, { populationHistory: [100, 200] }))).toEqual([100, 200, 5_000]);
  expect(populationValues(byId(store, 5), detail(5, { populationHistory: [100, 200] }))).toEqual([100, 200]);
  expect(populationValues(byId(store, 1), detail(1, { populationHistory: [] }))).toEqual([5_000]);
  // The stored history is left alone.
  const before = [100, 200];
  populationValues(ast, detail(1, { populationHistory: before }));
  expect(before).toEqual([100, 200]);
});

test("two histories line up by decades before their latest reading, oldest first", () => {
  expect(alignSeries(null, null)).toEqual([]);
  expect(alignSeries([], [])).toEqual([]);
  expect(alignSeries([10, 20, 30], [1, 2])).toEqual([
    { ago: 2, a: 10, b: null },
    { ago: 1, a: 20, b: 1 },
    { ago: 0, a: 30, b: 2 },
  ]);
  expect(alignSeries([5], [1, 2, 3, 4])).toEqual([
    { ago: 3, a: null, b: 1 },
    { ago: 2, a: null, b: 2 },
    { ago: 1, a: null, b: 3 },
    { ago: 0, a: 5, b: 4 },
  ]);
  expect(alignSeries(null, [7, 8])).toEqual([
    { ago: 1, a: null, b: 7 },
    { ago: 0, a: null, b: 8 },
  ]);
  expect(alignSeries([7, 8], null)).toEqual([
    { ago: 1, a: 7, b: null },
    { ago: 0, a: 8, b: null },
  ]);
});

test("alignPopulation uses the appended year and the span is ten years per step", () => {
  const store = world();
  const a = byId(store, 1);
  const b = byId(store, 5);
  const aDetail = detail(1, { populationHistory: [400, 500] });
  const bDetail = detail(5, { populationHistory: [900] });
  // The dead realm has no current-year value, so its latest history reading is its "ago 0".
  expect(alignPopulation(a, aDetail, b, bDetail)).toEqual([
    { ago: 2, a: 400, b: null },
    { ago: 1, a: 500, b: null },
    { ago: 0, a: 5_000, b: 900 },
  ]);
  const c = compareCivs(store, a, b, aDetail, bDetail);
  expect(c.population).toHaveLength(3);
  expect(c.populationYears).toBe(20);

  const single = compareCivs(store, a, b, detail(1, { populationHistory: [] }), detail(5, { populationHistory: [] }));
  expect(single.population).toEqual([{ ago: 0, a: 5_000, b: null }]);
  expect(single.populationYears).toBe(0);

  const none = compareCivs(store, a, b);
  expect(none.population).toEqual([]);
  expect(none.populationYears).toBe(0);
});

// ---- Head to head ----

test("head to head reads the relation from either side", () => {
  const store = world();
  const a = byId(store, 1);
  const b = byId(store, 2);
  // Only Brine's detail knows of Aster.
  const oneSided = headToHead(store, a, b, detail(1), detail(2, { relations: [{ civ: 1, status: 2, sinceYear: 10, note: "Sworn friends." }] }));
  expect(oneSided).toMatchObject({ same: false, status: 2, label: "Allied", note: "Sworn friends.", sinceYear: 10, wars: 0, lastWar: null });
  // Aster's own record wins when both know.
  const both = headToHead(store, a, b, detail(1, { relations: [{ civ: 2, status: 4, sinceYear: 20, note: "At war." }] }), detail(2, { relations: [{ civ: 1, status: 2, sinceYear: 10, note: "Sworn friends." }] }));
  expect(both).toMatchObject({ status: 4, label: "At war", note: "At war.", sinceYear: 20 });
});

test("head to head without a relation says neutral only once a side has loaded", () => {
  const store = world();
  const a = byId(store, 1);
  const b = byId(store, 2);
  expect(headToHead(store, a, b, detail(1), detail(2))).toMatchObject({ status: 0, label: "Neutral", note: "No contact recorded.", sinceYear: null });
  expect(headToHead(store, a, b, detail(1), null)).toMatchObject({ status: 0, label: "Neutral", note: "No contact recorded." });
  expect(headToHead(store, a, b, null, detail(2))).toMatchObject({ status: 0 });
  expect(headToHead(store, a, b, null, null)).toMatchObject({ status: null, label: UNKNOWN, note: "", sinceYear: null });
});

test("every contract relation code has a name", () => {
  const store = world();
  const a = byId(store, 1);
  const b = byId(store, 2);
  for (let status = 0; status < RELATIONS.length; status++) {
    const h = headToHead(store, a, b, detail(1, { relations: [{ civ: 2, status, sinceYear: 5, note: "" }] }), null);
    expect(h.status).toBe(status);
    expect(h.label).toBe(RELATIONS[status]);
  }
});

test("comparing a realm with itself says so and counts no wars", () => {
  const store = world();
  const a = byId(store, 1);
  store.apply(changes({
    year: 301,
    events: [
      event(1, { year: 90, type: 0, civs: [1], major: true }),
      event(2, { year: 200, type: 0, civs: [1, 2] }),
    ],
  }));
  const same = headToHead(store, a, a, detail(1), detail(1));
  expect(same).toEqual({ same: true, status: null, label: "Same realm", note: "", sinceYear: null, wars: 0, lastWar: null });
  const full = compareCivs(store, a, a, detail(1), detail(1));
  expect(full.headToHead.same).toBe(true);
  expect(full.summary).toBe("Aster is compared with itself; every measure matches.");
  // Shared wars are not counted against itself, but its own major events count on both sides.
  expect(rowOf(full, "major-events")).toMatchObject({ a: "1", b: "1", winner: null });
});

test("wars are events of type 0 in which both realms took part", () => {
  const store = world();
  const a = byId(store, 1);
  const b = byId(store, 2);
  store.apply(changes({
    year: 301,
    events: [
      event(1, { year: 100, type: 0, civs: [1, 2] }),        // shared war
      event(2, { year: 150, type: 0, civs: [1, 3] }),        // not Brine's
      event(3, { year: 200, type: 0, civs: [2, 1, 3] }),     // shared war with a third
      event(4, { year: 200, type: 1, civs: [1, 2] }),        // not a war
      event(5, { year: 120, type: 0, civs: [1] }),           // a one-sided war
    ],
  }));
  const h = headToHead(store, a, b, null, null);
  expect(h.wars).toBe(2);
  expect(h.lastWar?.id).toBe(3);
  // A higher id wins the tie on the same year.
  store.apply(changes({ year: 302, events: [event(6, { year: 200, type: 0, civs: [1, 2] })] }));
  expect(headToHead(store, a, b, null, null).lastWar?.id).toBe(6);
});

test("major events count on both sides, and minor ones neither", () => {
  const store = world();
  const a = byId(store, 1);
  const b = byId(store, 2);
  store.apply(changes({
    year: 301,
    events: [
      event(1, { type: 1, civs: [1], major: true }),
      event(2, { type: 1, civs: [1], major: false }),
      event(3, { type: 1, civs: [1, 2], major: true }),
      event(4, { type: 1, civs: [2], major: true }),
      event(5, { type: 1, civs: [2], major: true }),
    ],
  }));
  const c = compareCivs(store, a, b);
  // More major events is not scored as better: the row is descriptive and has no winner.
  expect(rowOf(c, "major-events")).toMatchObject({ a: "2", b: "3", aValue: 2, bValue: 3, winner: null, numeric: true, section: "history" });
});

// ---- The comparison table ----

test("the table has every section in order, with the right titles", () => {
  const store = world();
  const c = compareCivs(store, byId(store, 1), byId(store, 2), detail(1), detail(2));
  expect(c.sections.map((s) => s.key)).toEqual([...SECTION_ORDER]);
  for (const section of c.sections) {
    expect(section.title).toBe(SECTION_TITLES[section.key]);
    expect(section.rows.length).toBeGreaterThan(0);
    expect(section.rows.every((row) => row.section === section.key)).toBe(true);
  }
  // Every row appears in exactly one section, in the same order as the flat list.
  expect(c.sections.flatMap((s) => s.rows)).toEqual(c.rows);
  const keys = c.rows.map((row) => row.key);
  expect(new Set(keys).size).toBe(keys.length);
  expect(rowOf(c, "population")?.label).toBe("Population");
  expect(rowOf(c, "no-such-row")).toBeUndefined();
});

test("realm rows describe the living realm from the store", () => {
  const store = world();
  const c = compareCivs(store, byId(store, 1), byId(store, 2), detail(1), detail(2));
  expect(rowOf(c, "status")).toMatchObject({ a: "Living", b: "Living", numeric: false, winner: null });
  expect(rowOf(c, "age")).toMatchObject({ a: AGES[3], b: AGES[4], aValue: 3, bValue: 4, winner: "b", numeric: true });
  expect(rowOf(c, "stage")).toMatchObject({ a: STAGES[2], b: STAGES[3], aValue: 2, bValue: 3, winner: "b" });
  expect(rowOf(c, "government")).toMatchObject({ a: GOVERNMENTS[1], b: GOVERNMENTS[1], winner: null });
  expect(rowOf(c, "founded")).toMatchObject({ a: formatYear(0), b: formatYear(50), winner: null, numeric: true });
  expect(rowOf(c, "years")).toMatchObject({ a: plural(300, "year"), b: plural(250, "year"), aValue: 300, bValue: 250, winner: null });
  expect(rowOf(c, "capital")).toMatchObject({ a: "Asterhold", b: "Brineport" });
  expect(rowOf(c, "ruler")).toMatchObject({ a: "Mira of Vale", b: "Tao" });
  expect(rowOf(c, "faith")).toMatchObject({ a: "Sun Faith", b: "Tide Faith" });
  expect(rowOf(c, "folk")).toMatchObject({ a: "Asteri", b: "Brini" });
  expect(rowOf(c, "tradition")).toMatchObject({ a: TRADITIONS[0]!.name, b: TRADITIONS[1]!.name });
  expect(rowOf(c, "path")).toMatchObject({ a: PATHS[2], b: "None" });
  expect(rowOf(c, "wealth")).toMatchObject({ a: "40", b: "12", aValue: 40, bValue: 12, winner: "a" });
  expect(rowOf(c, "golden")).toMatchObject({ a: "Yes", b: "No", aValue: 1, bValue: 0, winner: "a" });
  expect(rowOf(c, "sovereignty")).toMatchObject({ a: "Independent", b: "Independent" });
  expect(rowOf(c, "blocs")).toMatchObject({ a: "Northern League", b: "Northern League, Salt Union" });
  expect(rowOf(c, "subjects")).toMatchObject({ a: "Cove", b: "None", aValue: 1, bValue: 0 });
});

test("a dead realm shows its end date, no ruler, and no living people", () => {
  const store = world();
  const old = byId(store, 5);
  const c = compareCivs(store, old, byId(store, 4), null, null);
  expect(rowOf(c, "status")).toMatchObject({ a: `Ended ${formatYear(200)}`, b: "Living" });
  expect(rowOf(c, "status")?.a).toBe("Ended 200 CE");
  expect(rowOf(c, "ruler")).toMatchObject({ a: "None" });
  expect(rowOf(c, "capital")).toMatchObject({ a: "None" });
  // A dead realm with stage 0 but a government code above 0 still names its old government.
  expect(rowOf(c, "government")).toMatchObject({ a: GOVERNMENTS[1], b: "None" });
  expect(rowOf(c, "faith")).toMatchObject({ a: "None", b: "None" });
  expect(rowOf(c, "tradition")).toMatchObject({ a: "None", b: "None" });
  expect(rowOf(c, "wealth")).toMatchObject({ a: "None", b: "None", aValue: null, bValue: null });
  expect(rowOf(c, "population")).toMatchObject({ a: "None", b: formatPeople(700), aValue: 0, bValue: 700, winner: "b" });
  expect(rowOf(c, "years")).toMatchObject({ a: plural(300, "year"), aValue: 300 });
  expect(rowOf(c, "rank")).toMatchObject({ a: UNKNOWN, b: UNKNOWN, winner: null });
  expect(rowOf(c, "age")).toMatchObject({ a: AGES[0], aValue: 0, winner: "b" });
});

test("bare realms fall back plainly where the store has nothing to name", () => {
  const store = new Store();
  store.apply(changes({
    year: 10,
    civs: [
      civ(1, { stage: 0, age: 0, government: 0, capital: 0, ruler: 0, faith: 0, folk: 0, path: 0, wealth: 0 }),
      civ(2, { stage: 0, age: 0, government: 0, capital: 0, ruler: 0, faith: 0, folk: 0, path: 0, wealth: 1, endedYear: 5, foundedYear: 0 }),
    ],
  }));
  const c = compareCivs(store, byId(store, 1), byId(store, 2));
  expect(rowOf(c, "age")).toMatchObject({ a: AGES[0], aValue: 0, bValue: 0, winner: "tie" });
  expect(rowOf(c, "stage")).toMatchObject({ a: STAGES[0], b: STAGES[0], winner: "tie" });
  expect(rowOf(c, "government")).toMatchObject({ a: "None", b: "None" });
  expect(rowOf(c, "capital")).toMatchObject({ a: "None", b: "None" });
  expect(rowOf(c, "ruler")).toMatchObject({ a: "None", b: "None" });
  expect(rowOf(c, "faith")).toMatchObject({ a: "None", b: "None" });
  expect(rowOf(c, "folk")).toMatchObject({ a: "None", b: "None" });
  expect(rowOf(c, "tradition")).toMatchObject({ a: "None", b: "None" });
  expect(rowOf(c, "path")).toMatchObject({ a: "None", b: "None" });
  expect(rowOf(c, "wealth")).toMatchObject({ a: "None", b: "None", winner: null });
  expect(rowOf(c, "sovereignty")).toMatchObject({ a: "Independent", b: "Independent" });
  expect(rowOf(c, "blocs")).toMatchObject({ a: "None", b: "None" });
  expect(rowOf(c, "subjects")).toMatchObject({ a: "None", b: "None", winner: null });
  expect(rowOf(c, "golden")).toMatchObject({ a: "No", b: "No", winner: "tie" });
  expect(rowOf(c, "status")?.b).toBe("Ended 5 CE");
});

test("a colony names its overlord, and an unknown name is a dash", () => {
  const store = world();
  const cove = byId(store, 3);
  const ast = byId(store, 1);
  expect(rowOf(compareCivs(store, cove, ast), "sovereignty")).toMatchObject({ a: "Colony of Aster", b: "Independent" });
  store.apply(changes({ year: 301, civs: [civ(7, { name: "Stray", faith: 99, folk: 98, capital: 97, ruler: 96, overlord: 95 })] }));
  const stray = compareCivs(store, byId(store, 7), byId(store, 1));
  expect(rowOf(stray, "faith")).toMatchObject({ a: UNKNOWN });
  expect(rowOf(stray, "folk")).toMatchObject({ a: UNKNOWN });
  expect(rowOf(stray, "tradition")).toMatchObject({ a: "None" });
  expect(rowOf(stray, "capital")).toMatchObject({ a: "None" });
  expect(rowOf(stray, "ruler")).toMatchObject({ a: "None" });
  expect(rowOf(stray, "sovereignty")).toMatchObject({ a: "Independent" });
});

test("a folk of an unknown culture says so rather than guessing a tradition", () => {
  const store = new Store();
  store.apply(changes({ civs: [civ(1, { folk: 40 })], folks: [folk(40, { culture: 99 })] }));
  expect(rowOf(compareCivs(store, byId(store, 1), byId(store, 1)), "tradition")?.a).toBe(UNKNOWN);
});

test("a tribe with no government past stage zero still says None", () => {
  const store = new Store();
  store.apply(changes({ civs: [civ(1, { stage: 0, government: 0 }), civ(2, { stage: 0, government: 3 })] }));
  const c = compareCivs(store, byId(store, 1), byId(store, 2));
  expect(rowOf(c, "government")).toMatchObject({ a: "None", b: GOVERNMENTS[3] });
});

test("people rows carry growth, trend, settlements, walls, peak and rank", () => {
  const store = world();
  const a = byId(store, 1);
  const b = byId(store, 2);
  const aDetail = detail(1, { growthPerDecade: 0.1234, trend: "rising", settlementCount: 4, walledCount: 1, populationHistory: [4_000, 4_500] });
  const bDetail = detail(2, { growthPerDecade: -0.02, trend: "falling", settlementCount: 6, walledCount: 2, populationHistory: [10_000, 9_000] });
  const c = compareCivs(store, a, b, aDetail, bDetail);
  expect(rowOf(c, "population")).toMatchObject({ a: formatPeople(5_000), b: formatPeople(9_000), aValue: 5_000, bValue: 9_000, winner: "b" });
  expect(rowOf(c, "growth")).toMatchObject({ a: "+12.3%", b: "−2.0%", aValue: 12.3, bValue: -2, winner: "a", numeric: true });
  expect(rowOf(c, "trend")).toMatchObject({ a: "Rising", b: "Falling", aValue: 2, bValue: 0, winner: "a" });
  expect(rowOf(c, "settlements")).toMatchObject({ a: "4", b: "6", aValue: 4, bValue: 6, winner: "b" });
  expect(rowOf(c, "walled")).toMatchObject({ a: "1", b: "2", aValue: 1, bValue: 2, winner: "b" });
  // Peak adds the living population when it is the highest reading.
  expect(rowOf(c, "peak")).toMatchObject({ a: formatPeople(5_000), b: formatPeople(10_000), aValue: 5_000, bValue: 10_000, winner: "b" });
  // Living realms past the tribe stage are 2, 1, 3 and the unnamed-by-stage civ 6; the sea (id 0),
  // the tribe (stage 0, id 4) and the dead (id 5) are not ranked.
  expect(store.realms().map((one) => one.id)).toEqual([2, 1, 3, 6]);
  expect(populationRank(store, a)).toEqual({ rank: 2, of: 4 });
  expect(populationRank(store, byId(store, 3))).toEqual({ rank: 3, of: 4 });
  expect(populationRank(store, byId(store, 4))).toBeNull();
  expect(populationRank(store, byId(store, 5))).toBeNull();
  expect(populationRank(store, byId(store, 0))).toBeNull();
  expect(rowOf(c, "rank")).toMatchObject({ a: "#2 of 4", b: "#1 of 4", aValue: 2, bValue: 1, winner: "b" });
});

test("growth reads zero, positive and negative with the right sign, and missing detail is a dash", () => {
  const store = world();
  const a = byId(store, 1);
  const b = byId(store, 2);
  const growth = (x: number | null, y: number | null) => rowOf(compareCivs(store, a, b, x === null ? null : detail(1, { growthPerDecade: x }), y === null ? null : detail(2, { growthPerDecade: y })), "growth")!;
  expect(growth(0, 0)).toMatchObject({ a: "0.0%", b: "0.0%", aValue: 0, bValue: 0, winner: "tie" });
  expect(growth(0.0004, -0.0004)).toMatchObject({ a: "0.0%", b: "0.0%", winner: "tie" });
  expect(growth(0.05, null)).toMatchObject({ a: "+5.0%", b: UNKNOWN, aValue: 5, bValue: null, winner: null, numeric: true });
  expect(growth(null, -0.1)).toMatchObject({ a: UNKNOWN, b: "−10.0%", winner: null });
  expect(growth(1, 1)).toMatchObject({ a: "+100.0%", b: "+100.0%", winner: "tie" });
});

test("trend and setup rows are unknown without a detail, and a steady trend is the middle value", () => {
  const store = world();
  const a = byId(store, 1);
  const b = byId(store, 2);
  const empty = compareCivs(store, a, b);
  for (const key of ["growth", "trend", "settlements", "walled", "peak", "expectancy", "schooling", "women", "bondage", "hours", "child-work", "staple", "troubles", "plan", "goods"]) {
    expect(rowOf(empty, key)).toMatchObject({ a: UNKNOWN, b: UNKNOWN, winner: null });
  }
  expect(rowOf(empty, "growth")).toMatchObject({ aValue: null, bValue: null, numeric: false });
  expect(rowOf(empty, "settlements")).toMatchObject({ aValue: null, bValue: null, numeric: false });
  expect(rowOf(empty, "trend")).toMatchObject({ aValue: null, bValue: null, numeric: false });
  const steady = compareCivs(store, a, b, detail(1, { trend: "steady" }), detail(2, { trend: "rising" }));
  expect(rowOf(steady, "trend")).toMatchObject({ a: "Steady", b: "Rising", aValue: 1, bValue: 2, winner: "b" });
});

test("peak population for the dead never borrows the living count", () => {
  const store = world();
  const dead = byId(store, 5);
  dead.population = 99_999;
  const c = compareCivs(store, dead, byId(store, 4), detail(5, { populationHistory: [1_000, 2_500, 100] }), detail(4, { populationHistory: [500] }));
  expect(rowOf(c, "peak")).toMatchObject({ a: formatPeople(2_500), b: formatPeople(700), aValue: 2_500, bValue: 700, winner: "a" });
  // A living realm with an empty history still has its present count as a peak.
  const living = compareCivs(store, byId(store, 4), dead, detail(4, { populationHistory: [] }), detail(5, { populationHistory: [] }));
  expect(rowOf(living, "peak")).toMatchObject({ a: formatPeople(700), aValue: 700, b: "0", bValue: 0 });
});

test("everyday-life rows read the livelihood and compare in the right direction", () => {
  const store = world();
  const a = byId(store, 1);
  const b = byId(store, 2);
  const aLife = life({ lifeExpectancy: 42, schooling: 0.845, womenRights: 2, bondage: 2, workHours: 55, childWorkBanned: 1900, staple: " rice " });
  const bLife = life({ lifeExpectancy: 35, schooling: 0.2, womenRights: 4, bondage: 0, workHours: 70, childWorkBanned: null, staple: "" });
  const c = compareCivs(store, a, b, detail(1, { life: aLife }), detail(2, { life: bLife }));
  expect(rowOf(c, "expectancy")).toMatchObject({ a: "42 years", b: "35 years", aValue: 42, bValue: 35, winner: "a" });
  expect(rowOf(c, "schooling")).toMatchObject({ a: "85%", b: "20%", aValue: 0.845, bValue: 0.2, winner: "a" });
  expect(rowOf(c, "women")).toMatchObject({ a: "2 of 5", b: "4 of 5", aValue: 2, bValue: 4, winner: "b" });
  // More bondage is worse, so the lower value wins.
  expect(rowOf(c, "bondage")).toMatchObject({ a: "Serfdom", b: "None", aValue: 2, bValue: 0, winner: "b" });
  // A shorter week is better.
  expect(rowOf(c, "hours")).toMatchObject({ a: "55 h", b: "70 h", aValue: 55, bValue: 70, winner: "a" });
  expect(rowOf(c, "child-work")).toMatchObject({ a: "Banned 1,900 CE", b: "Not banned", aValue: 1, bValue: 0, winner: "a" });
  expect(rowOf(c, "staple")).toMatchObject({ a: "rice", b: "None", numeric: false, winner: null });
});

test("life values are clamped to their scales and an empty staple or zero schooling reads plainly", () => {
  const store = world();
  const a = byId(store, 1);
  const b = byId(store, 2);
  const c = compareCivs(store, a, b,
    detail(1, { life: life({ womenRights: 9, bondage: 7, schooling: 0, workHours: 0, staple: "   ", childWorkBanned: 0 }) }),
    detail(2, { life: life({ womenRights: -1, bondage: -3, schooling: 1, workHours: 40, childWorkBanned: null, lifeExpectancy: 1 }) }));
  expect(rowOf(c, "women")).toMatchObject({ a: "5 of 5", b: "0 of 5", aValue: 5, bValue: 0, winner: "a" });
  expect(rowOf(c, "bondage")).toMatchObject({ a: "Slavery legal", b: "None", aValue: 3, bValue: 0, winner: "b" });
  expect(rowOf(c, "schooling")).toMatchObject({ a: "0%", b: "100%", aValue: 0, bValue: 1, winner: "b" });
  expect(rowOf(c, "hours")).toMatchObject({ a: "0 h", b: "40 h", winner: "a" });
  expect(rowOf(c, "staple")).toMatchObject({ a: "None", b: "rice" });
  expect(rowOf(c, "child-work")).toMatchObject({ a: "Banned 1 BCE" });
  // One year is singular.
  expect(rowOf(c, "expectancy")).toMatchObject({ b: "1 year" });
});

test("history rows read the detail's troubles, plan and goods", () => {
  const store = world();
  const c = compareCivs(store, byId(store, 1), byId(store, 2),
    detail(1, { troubles: ["Famine", "Plague"], plan: "Grow *trade* with the *north*.", goods: ["Wheat", "Salt"] }),
    detail(2, { troubles: [], plan: "   ", goods: [] }));
  expect(rowOf(c, "troubles")).toMatchObject({ a: "Famine; Plague", b: "None", numeric: false, winner: null });
  expect(rowOf(c, "plan")).toMatchObject({ a: "Grow trade with the north.", b: "None" });
  expect(rowOf(c, "goods")).toMatchObject({ a: "Wheat, Salt", b: "None" });
});

test("row winners match the value comparison and the score totals them", () => {
  const store = world();
  const c = compareCivs(store, byId(store, 1), byId(store, 2),
    detail(1, { growthPerDecade: 0.1, trend: "rising", settlementCount: 1, walledCount: 1, populationHistory: [1_000] }),
    detail(2, { growthPerDecade: 0.05, trend: "steady", settlementCount: 2, walledCount: 2, populationHistory: [1_000] }));
  const counts = { a: 0, b: 0, tie: 0 };
  for (const row of c.rows) {
    if (row.winner === null) continue;
    counts[row.winner]++;
    expect(row.aValue).not.toBeNull();
    expect(row.bValue).not.toBeNull();
    expect(row.numeric).toBe(true);
    if (row.winner === "tie") expect(row.aValue).toBe(row.bValue);
    else if (row.winner === "a") expect(row.aValue).not.toBe(row.bValue);
    else expect(row.aValue).not.toBe(row.bValue);
  }
  expect(c.score).toEqual(counts);
  expect(c.score.a + c.score.b + c.score.tie).toBe(c.rows.filter((row) => row.winner !== null).length);
  expect(c.score.a).toBeGreaterThan(0);
  expect(c.score.b).toBeGreaterThan(0);
  expect(c.score.tie).toBeGreaterThan(0);
});

test("a row with one missing numeric value has no winner, though it still carries its number", () => {
  const store = world();
  const c = compareCivs(store, byId(store, 1), byId(store, 2), detail(1, { settlementCount: 3 }), null);
  expect(rowOf(c, "settlements")).toMatchObject({ a: "3", b: UNKNOWN, aValue: 3, bValue: null, numeric: true, winner: null });
});

test("equal living realms split only on the rank tie-break", () => {
  const store = new Store();
  store.apply(changes({
    year: 50,
    civs: [
      // No capitals, rulers, faiths, folks or paths, and wealth 1 is below `wealthOf`'s cutoff.
      civ(1, { name: "Left", population: 1_000, foundedYear: 0, age: 1, stage: 1, government: 0, wealth: 1, capital: 0 }),
      civ(2, { name: "Right", population: 1_000, foundedYear: 0, age: 1, stage: 1, government: 0, wealth: 1, capital: 0 }),
    ],
  }));
  const c = compareCivs(store, byId(store, 1), byId(store, 2));
  // Same population, but id 1 ranks first by the lower-id tie-break, so the score is split.
  expect(c.rows.filter((row) => row.winner === "a").map((row) => row.key)).toEqual(["rank"]);
  expect(c.rows.filter((row) => row.winner === "b")).toEqual([]);
  expect(c.score.a).toBe(1);
  expect(c.score.b).toBe(0);
  expect(c.score.tie).toBeGreaterThan(0);
  const descriptive = c.rows.filter((row) => row.winner === null).map((row) => row.key);
  expect(descriptive).toContain("status");
  expect(descriptive).toContain("government");
  expect(c.summary).toBe(`Left is ahead on 1 of ${1 + c.score.tie} measures; Right is ahead on 0, and they are level on ${c.score.tie}.`);
});

test("two identical dead realms are level on every measure", () => {
  // Dead realms get no rank row, so nothing splits an otherwise identical pair.
  const store = new Store();
  store.apply(changes({
    year: 50,
    civs: [
      civ(1, { name: "Left", population: 1_000, foundedYear: 0, endedYear: 20, age: 1, stage: 1, government: 0, wealth: 1, capital: 0 }),
      civ(2, { name: "Right", population: 1_000, foundedYear: 0, endedYear: 20, age: 1, stage: 1, government: 0, wealth: 1, capital: 0 }),
    ],
  }));
  const c = compareCivs(store, byId(store, 1), byId(store, 2));
  expect(c.rows.filter((row) => row.winner === "a" || row.winner === "b")).toEqual([]);
  expect(c.score.a).toBe(0);
  expect(c.score.b).toBe(0);
  expect(c.score.tie).toBeGreaterThan(0);
  expect(c.summary).toBe("Left and Right are level on every measure.");
});

// ---- Summary and lookup ----

test("the summary names the leader, the trailer and the tied measures", () => {
  const a = civ(1, { name: "Aster" });
  const b = civ(2, { name: "Brine" });
  expect(summarize(a, b, { a: 3, b: 1, tie: 2 })).toBe("Aster is ahead on 3 of 6 measures; Brine is ahead on 1, and they are level on 2.");
  expect(summarize(a, b, { a: 1, b: 3, tie: 0 })).toBe("Brine is ahead on 3 of 4 measures; Aster is ahead on 1, and they are level on 0.");
  expect(summarize(a, b, { a: 2, b: 2, tie: 1 })).toBe("Aster and Brine are level, each ahead on 2 of 5 measures.");
  expect(summarize(a, b, { a: 0, b: 0, tie: 0 })).toBe("Nothing yet sets Aster against Brine.");
  expect(summarize(a, a, { a: 0, b: 0, tie: 9 })).toBe("Aster is compared with itself; every measure matches.");
  expect(summarize(a, b, { a: 0, b: 0, tie: 5 })).toBe("Aster and Brine are level on every measure.");
});

test("the comparison's summary and score line up with the rows", () => {
  const store = world();
  const c = compareCivs(store, byId(store, 1), byId(store, 2), detail(1, { growthPerDecade: 0.1 }), detail(2, { growthPerDecade: 0.05 }));
  expect(c.summary).toBe(summarize(c.a, c.b, c.score));
  expect(c.summary).toContain("measures");
});

test("compareByIds looks up both realms and passes whatever details have arrived", () => {
  const store = world();
  const details = new Map<number, CivDetail | null>([[1, detail(1, { settlementCount: 7 })], [2, null]]);
  const c = compareByIds(store, 1, 2, details)!;
  expect(c.a.name).toBe("Aster");
  expect(c.b.name).toBe("Brine");
  expect(rowOf(c, "settlements")).toMatchObject({ a: "7", b: UNKNOWN });
  const absent = compareByIds(store, 1, 2)!;
  expect(rowOf(absent, "settlements")).toMatchObject({ a: UNKNOWN, b: UNKNOWN });
  expect(compareByIds(store, 1, 999)).toBeNull();
  expect(compareByIds(store, 0, 1)).not.toBeNull();
  // A missing map entry is a missing detail rather than an error.
  expect(rowOf(compareByIds(store, 1, 2, new Map([[1, detail(1)]]))!, "plan")).toMatchObject({ a: "None", b: UNKNOWN });
});

test("the same store and details give the very same comparison twice", () => {
  const store = world();
  const a = byId(store, 1);
  const b = byId(store, 2);
  const first = compareCivs(store, a, b, detail(1), detail(2));
  const second = compareCivs(store, a, b, detail(1), detail(2));
  expect(second).toEqual(first);
});
