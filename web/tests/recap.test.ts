import { expect, test } from "vitest";
import { emptyStory } from "../src/store";
import type { Changes, Civ, Faith, Folk, HistoryEvent, Lands, Person, Settlement, Site, Stat } from "../src/contract";
import { compare, END_YEAR, FIRSTS, hallOfFirsts, hallOfShame, loadWorlds, mentions, peaceRating, recap, reignLoss, saveWorld, Tracker, tongues, type Records, type Snapshot } from "../src/features/recap-logic";

const civ = (id: number, over: Partial<Civ> = {}): Civ => ({
  id, name: `Civ${id}`, stage: 2, age: 1, color: 1, emblem: 0, capital: id * 10, population: 1000, foundedYear: 0, endedYear: null,
  government: 0, flag: 0, ruler: 0, faith: 0, folk: 0, path: 0, overlord: 0, wealth: 1, golden: false, ...over,
});
const town = (id: number, over: Partial<Settlement> = {}): Settlement => ({
  id, name: `Town${id}`, civ: 1, region: id, x: 0, y: 0, size: 2, population: 100, foundedYear: 0, endedYear: null, formerNames: [], ...over,
});
const person = (id: number, over: Partial<Person> = {}): Person => ({
  id, name: `P${id}`, house: "", kind: 0, civ: 1, region: 1, parent: 0, spouse: 0, note: "", bornYear: 0, diedYear: null, ...over,
});
const event = (id: number, over: Partial<HistoryEvent> = {}): HistoryEvent => ({
  id, year: 100 + id, type: 1, civs: [1], region: 1, major: false, epoch: false, importance: 20, text: `*Civ1* did thing ${id}.`, ...over,
});
const stat = (year: number, wars: number, civs = 10): Stat => ({ year, population: 1, civs, settlements: 1, wars, richest: 0, poorest: 0, temperature: 0, furthestAge: 1, laggingAge: 1, plagueDead: 0 });
const lands = (owner: number[], faith: number[] = [], population: number[] = []): Lands => ({
  owner: Uint16Array.from(owner),
  population: Uint32Array.from(population.length ? population : owner.map(() => 100)),
  faith: Uint16Array.from(faith.length ? faith : owner.map(() => 0)),
  folk: new Uint16Array(owner.length),
  state: new Uint8Array(owner.length),
  development: new Uint8Array(owner.length),
});
const changes = (year: number, civs: Civ[] = [], settlements: Settlement[] = []): Changes => ({
  year, civs, settlements, events: [], faiths: [], folks: [], persons: [], routes: [], sites: [], blocs: [], stats: [], battles: [],
  climate: { temperature: 0, era: 0, warming: 0 }, story: emptyStory(),
});

const records = (over: Partial<Records> = {}): Records => ({
  year: 400, worldName: "Test World", seed: 7,
  civs: new Map(), settlements: new Map(), persons: new Map(), faiths: new Map(), folks: new Map(), sites: new Map(),
  events: [], stats: [], tracker: new Tracker(), ...over,
});
const byId = <T extends { id: number }>(list: T[]): Map<number, T> => new Map(list.map((one) => [one.id, one]));

// ---- The tracker ----

test("the tracker keeps the peak people and land of each realm", () => {
  const tracker = new Tracker(1);
  const a = civ(1);
  tracker.feed(changes(100, [{ ...a, population: 500 }]), lands([0, 1, 1, 2]), () => 1);
  tracker.feed(changes(110, [{ ...a, population: 900 }]), lands([0, 1, 1, 1]), () => 1);
  tracker.feed(changes(120, [{ ...a, population: 700 }]), lands([0, 1, 0, 0]), () => 1);
  expect(tracker.peopleAt.get(1)).toEqual({ value: 900, year: 110 });
  expect(tracker.landAt.get(1)).toEqual({ value: 3, year: 110 });
  expect(tracker.shareAt.get(1)!.value).toBe(1);
  expect(tracker.stageAt.get(1)).toBe(2);
});

test("a share of the land means nothing while only a few regions are settled", () => {
  const tracker = new Tracker();
  tracker.feed(changes(100, [civ(1)]), lands([0, 1, 1]), () => 1);
  expect(tracker.landAt.get(1)!.value).toBe(2);
  expect(tracker.shareAt.has(1)).toBe(false);
});

test("it samples once a decade and joins stretches of the same leader", () => {
  const tracker = new Tracker();
  for (let year = 100; year < 140; year++) tracker.feed(changes(year), lands([0, 1]), () => (year < 120 ? 1 : 2));
  expect(tracker.strip.map((s) => s.year)).toEqual([100, 110, 120, 130]);
  expect(tracker.leads()).toEqual([{ civ: 1, from: 100, to: 110 }, { civ: 2, from: 120, to: 130 }]);
});

test("followers of a faith are counted by the people of its regions", () => {
  const tracker = new Tracker();
  tracker.feed(changes(100), lands([0, 1, 1, 1], [0, 5, 5, 6], [0, 100, 200, 50]), () => 0);
  expect(tracker.followersAt.get(5)!.value).toBe(300);
  expect(tracker.followersAt.get(6)!.value).toBe(50);
});

test("a new ruler closes the old reign, and the first reign seen late is a guess", () => {
  const tracker = new Tracker();
  tracker.feed(changes(300, [civ(1, { ruler: 4, foundedYear: 0, population: 2000 })]), lands([0, 1]), () => 1);
  tracker.feed(changes(310, [civ(1, { ruler: 4, population: 1500 })]), lands([0, 1]), () => 1);
  tracker.feed(changes(311, [civ(1, { ruler: 5, population: 1500 })]), lands([0, 1]), () => 1);
  tracker.feed(changes(320, [civ(1, { ruler: 5, population: 1600, endedYear: 320 })]), lands([0, 1]), () => 1);
  expect(tracker.reigns).toHaveLength(2);
  expect(tracker.reigns[0]).toMatchObject({ ruler: 4, from: 300, to: 311, approx: true, startPeople: 2000, endPeople: 1500 });
  expect(tracker.reigns[1]).toMatchObject({ ruler: 5, from: 311, to: 320, approx: false });
});

test("losing a realm counts as losing every one of its people", () => {
  const reign = { civ: 1, ruler: 1, from: 0, to: 9, approx: false, startPeople: 1000, endPeople: 900 };
  expect(reignLoss(reign, true)).toBe(1);
  expect(reignLoss(reign, false)).toBeCloseTo(0.1);
  expect(reignLoss({ ...reign, startPeople: 100 }, true)).toBe(0);
});

// ---- Awards ----

function world(): Records {
  const tracker = new Tracker(1);
  const civs = [civ(1, { name: "Aster", endedYear: 300 }), civ(2, { name: "Brine", foundedYear: 50 }), civ(3, { name: "Tribe", stage: 0 })];
  // Aster holds 4 of 5 owned regions at its height.
  tracker.feed(changes(200, [civs[0]!, civs[1]!, { ...civs[2]!, stage: 0 }]), lands([0, 1, 1, 1, 1, 2]), () => 1);
  tracker.feed(changes(300, [civs[0]!]), lands([0, 2, 2, 2, 0, 0]), () => 2);
  const people = [
    person(1, { name: "Oren", house: "Vael", civ: 1, bornYear: 100, diedYear: 150, note: "Built the wall." }),
    person(2, { name: "Mara", house: "Vael", civ: 1, bornYear: 140, diedYear: 210 }),
    person(3, { name: "Teo", house: "Kest", civ: 2, bornYear: 300 }),
    person(4, { name: "Ibb", house: "Kest", civ: 2, bornYear: 310 }),
  ];
  const towns = [town(10, { name: "Asterhold", civ: 1, foundedYear: 120, endedYear: 300 }), town(20, { name: "Brinegate", civ: 2, foundedYear: 60 }), town(21, { name: "Saltmere", civ: 2, foundedYear: 40, formerNames: ["Old Salt", "Saltwick"] })];
  const events = [
    event(1, { year: 80, type: 3, epoch: true, civs: [2], text: "*Brine* found fire." }),
    event(2, { year: 130, type: 0, civs: [1, 2], text: "*Aster* raided *Brinegate* under *Oren*." }),
    event(3, { year: 210, type: 0, civs: [1, 2], text: "*Aster* besieged *Brinegate* and *Oren*." }),
    event(4, { year: 260, type: 0, civs: [2, 1], text: "*Brine* took *Brinegate* back." }),
    event(5, { year: 240, type: 6, civs: [2], text: "A flood struck *Brine*." }),
    event(6, { year: 250, type: 6, civs: [2], text: "Drought struck *Brine*." }),
  ];
  return records({
    year: 400, civs: byId(civs), persons: byId(people), settlements: byId(towns), events, tracker,
    stats: [stat(200, 1), stat(210, 0), stat(220, 0), stat(230, 3)],
  });
}

test("the awards pick the right winners from made-up records", () => {
  const out = recap(world());
  const get = (id: string) => out.awards.find((award) => award.id === id);
  expect(get("empire")).toMatchObject({ headline: "Aster", target: { kind: "civ", id: 1 } });
  expect(get("empire")!.detail).toContain("4 regions");
  expect(get("almost")).toMatchObject({ headline: "Asterhold", target: { kind: "city", id: 10 } });
  expect(get("dynasty")!.headline).toBe("House Vael");
  expect(get("oldest")).toMatchObject({ headline: "Saltmere", target: { kind: "city", id: 21 } });
  expect(get("contested")).toMatchObject({ headline: "Brinegate" });
  expect(get("famous")).toMatchObject({ headline: "Oren Vael", target: { kind: "person", id: 1 } });
  expect(get("lucky")).toMatchObject({ headline: "Brine" });
  expect(get("grudge")!.headline).toBe("Aster and Brine");
  expect(get("grudge")!.detail).toContain("3 war reports");
  expect(get("invention")).toMatchObject({ headline: "Brine", target: { kind: "event", id: 1 } });
});

test("nothing is invented when the records are empty", () => {
  const out = recap(records({ year: 5 }));
  expect(out.awards).toEqual([]);
  expect(out.leads).toEqual([]);
  expect(out.turning).toBeNull();
  expect(out.peace).toBeNull();
  expect(out.facts).toEqual([]);
  expect(out.tongues).toBe("");
  expect(out.ended).toBe(false);
});

test("a tribe never wins the biggest empire", () => {
  const tracker = new Tracker();
  tracker.feed(changes(10, [civ(1, { stage: 0 })]), lands([0, 1, 1, 1]), () => 0);
  expect(recap(records({ civs: byId([civ(1, { stage: 0 })]), tracker })).awards.find((a) => a.id === "empire")).toBeUndefined();
});

test("a war with a friend that joined in does not make a grudge", () => {
  const events = [event(1, { year: 10, type: 0, civs: [1, 2, 3] }), event(2, { year: 400, type: 0, civs: [1, 2, 3] })];
  expect(recap(records({ events, civs: byId([civ(1), civ(2), civ(3)]) })).awards.find((a) => a.id === "grudge")).toBeUndefined();
});

test("two towns with one name are not counted as one fought-over city", () => {
  const towns = byId([town(1, { name: "Twin" }), town(2, { name: "Twin" })]);
  const events = [event(1, { type: 0, text: "*A* took *Twin*." }), event(2, { type: 0, text: "*B* took *Twin*." })];
  expect(recap(records({ settlements: towns, events })).awards.find((a) => a.id === "contested")).toBeUndefined();
});

test("worst ruler and shortest reign come from the reigns", () => {
  const tracker = new Tracker();
  const feed = (year: number, ruler: number, population: number, endedYear: number | null = null) =>
    tracker.feed(changes(year, [civ(1, { ruler, population, foundedYear: 0, endedYear })]), lands([0, 1]), () => 1);
  feed(1, 1, 3000);
  feed(40, 1, 3000);
  feed(41, 2, 3000);
  feed(43, 3, 2900);
  feed(60, 3, 800);
  feed(80, 3, 800, 80);
  const people = byId([person(1, { name: "Alder" }), person(2, { name: "Bram" }), person(3, { name: "Cael" }), person(4, { name: "Dunn" })]);
  const out = recap(records({ civs: byId([civ(1, { endedYear: 80 })]), persons: people, tracker }));
  expect(out.awards.find((a) => a.id === "shortest")).toMatchObject({ headline: "Bram" });
  // Cael was on the throne when the realm ended, which counts as losing everyone.
  const worst = out.awards.find((a) => a.id === "worst")!;
  expect(worst.headline).toBe("Cael");
  expect(worst.detail).toContain("and Civ1 ended");
});

test("the biggest religion is the one with the most followers at its height", () => {
  const tracker = new Tracker();
  tracker.feed(changes(100), lands([0, 1, 1, 2], [0, 7, 7, 8], [0, 100, 100, 150]), () => 0);
  const faiths: Faith[] = [7, 8].map((id) => ({ id, name: `Faith${id}`, kind: 1, parent: 0, culture: 0, color: 1, founder: 1, holyRegion: 1, creed: "", foundedYear: 50, endedYear: id === 8 ? 90 : null }));
  const out = recap(records({ faiths: byId(faiths), persons: byId([person(1, { name: "Sage" })]), tracker }));
  const award = out.awards.find((a) => a.id === "faith")!;
  expect(award.headline).toBe("Faith7");
  expect(award.detail).toContain("200 followers");
  expect(award.detail).toContain("by Sage");
});

// ---- The rest of the recap ----

test("the turning point is the last time the lead changed hands", () => {
  const tracker = new Tracker();
  for (let year = 100; year < 160; year += 10) tracker.feed(changes(year), lands([0, 1]), () => (year < 130 ? 1 : 2));
  const events = [event(1, { year: 128, major: true, civs: [2], text: "*Civ2* crowned an emperor." })];
  const out = recap(records({ civs: byId([civ(1), civ(2)]), tracker, events, year: 160 }));
  expect(out.turning!.text).toContain("Civ2 took the lead from Civ1");
  expect(out.turning!.text).toContain("crowned an emperor");
  expect(out.turning!.target).toEqual({ kind: "event", id: 1 });
});

test("a world with one leader has no turning point", () => {
  const tracker = new Tracker();
  for (let year = 100; year < 140; year += 10) tracker.feed(changes(year), lands([0, 1]), () => 1);
  expect(recap(records({ tracker, civs: byId([civ(1)]) })).turning).toBeNull();
});

test("the peace rating falls as more wars run, and names the calmest and the bloodiest century", () => {
  const calm = Array.from({ length: 10 }, (_, i) => stat(100 + i * 10, 0));
  const bloody = Array.from({ length: 10 }, (_, i) => stat(200 + i * 10, 10));
  const peace = peaceRating([...calm, ...bloody])!;
  expect(peace.rating).toBe(50);
  expect(peace.word).toBe("A restless world");
  expect(peace.lines[0]).toBe("10 of 20 decades passed with no war.");
  expect(peace.lines[1]).toContain("Calmest century: 100 CE");
  expect(peace.lines[1]).toContain("Most warlike: 200 CE");
  expect(peaceRating(calm)!.rating).toBe(100);
  expect(peaceRating([stat(1, 0)])).toBeNull();
});

test("tongues counts the lost ones and names the last", () => {
  const folk = (id: number, endedYear: number | null): Folk => ({ id, name: `Folk${id}`, language: `Lang${id}`, culture: 0, parent: 0, color: 1, foundedYear: 0, endedYear });
  expect(tongues([])).toBe("");
  const text = tongues([folk(1, null), folk(2, 300), folk(3, 200)]);
  expect(text).toContain("3 peoples spoke 3 tongues. 2 were lost.");
  expect(text).toContain("Lang2, in 300 CE");
});

test("five strange facts come only from what the records support", () => {
  const out = recap(world());
  expect(out.facts.length).toBeGreaterThan(0);
  expect(out.facts.length).toBeLessThanOrEqual(5);
  expect(out.facts.join(" ")).toContain("Saltmere has had 3 names");
  const sites: Site[] = [0, 1].map((id) => ({ id, kind: 0, name: "Ruin", civ: 1, region: 1, x: 0, y: 0, points: [], builtYear: 0, endedYear: null }));
  expect(strange(records({ sites: byId(sites) }))).toEqual(["2 ruins now lie where realms once stood."]);
});

function strange(r: Records): string[] {
  return recap(r).facts;
}

test("the ending shows from 2,500 CE", () => {
  expect(recap(records({ year: END_YEAR })).ended).toBe(true);
  expect(recap(records({ year: END_YEAR - 1 })).ended).toBe(false);
});

test("the summary is a few plain lines", () => {
  const lines = recap(world()).summary;
  expect(lines[0]).toContain("Test World");
  expect(lines[0]).toContain("2 realms rose, 1 fell and 1 stand");
  expect(lines.every((line) => !line.includes("*") && !line.includes("—"))).toBe(true);
});

test("mentions counts each name once per event", () => {
  const counts = mentions([event(1, { text: "*A* and *B* and *A* again." }), event(2, { text: "*A* alone." })]);
  expect(counts.get("A")).toBe(2);
  expect(counts.get("B")).toBe(1);
});

// ---- The last world ----

const memory = (): { getItem(k: string): string | null; setItem(k: string, v: string): void } => {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};
const snap = (seed: number, over: Partial<Snapshot> = {}): Snapshot => ({ seed, name: `W${seed}`, year: 2500, realms: 20, rating: 60, peakRegions: 30, topName: "X", ...over });

test("the last two worlds are kept, newest first, one per seed", () => {
  const store = memory();
  saveWorld(snap(1), store);
  saveWorld(snap(2), store);
  saveWorld(snap(1, { rating: 70 }), store);
  saveWorld(snap(3), store);
  expect(loadWorlds(store).map((one) => one.seed)).toEqual([3, 1]);
  expect(loadWorlds(store)[1]!.rating).toBe(70);
});

test("broken storage gives no worlds", () => {
  expect(loadWorlds({ getItem: () => "{not json" })).toEqual([]);
  expect(loadWorlds({ getItem: () => '[{"seed":"x"}]' })).toEqual([]);
  expect(loadWorlds(null)).toEqual([]);
});

test("the comparison says how the worlds differ and says nothing about itself", () => {
  const lines = compare(snap(2, { rating: 80, realms: 15, peakRegions: 40 }), snap(1));
  expect(lines[0]).toContain("W1");
  expect(lines.join(" ")).toContain("20 points more peaceful (80 against 60)");
  expect(lines.join(" ")).toContain("15 realms rose, against 20");
  expect(lines.join(" ")).toContain("held 40 regions, against 30");
  expect(compare(snap(1), snap(1))).toEqual([]);
  expect(compare(snap(1), undefined)).toEqual([]);
});

test("the hall of firsts lists the world's first discoveries, oldest first, without markup", () => {
  const events = [
    event(1, { type: 3, epoch: true, year: 10, civs: [1], text: "*Ur* was the first to smelt copper." }),
    event(2, { type: 3, epoch: false, year: 20, civs: [1], text: "Ur learned writing." }),
    event(3, { type: 0, epoch: true, year: 30, civs: [1], text: "A war." }),
    event(4, { type: 3, epoch: true, year: 40, civs: [9], text: "*Gone* was the first to sail." }),
  ];
  const firsts = hallOfFirsts({ events, civs: byId([civ(1, { name: "Ur" })]) });
  expect(firsts).toEqual([
    { year: 10, realm: "Ur", text: "Ur was the first to smelt copper.", event: 1 },
    { year: 40, realm: "an unknown realm", text: "Gone was the first to sail.", event: 4 },
  ]);
  const many = Array.from({ length: FIRSTS + 3 }, (_, i) => event(i + 1, { type: 3, epoch: true, year: i }));
  expect(hallOfFirsts({ events: many, civs: new Map() })).toHaveLength(FIRSTS);
});

test("the hall of shame names cruel rulers and the longest droughts", () => {
  const persons = byId([
    person(1, { name: "Ka", house: "Ur", note: "called the Cruel", civ: 1, bornYear: 10 }),
    person(2, { name: "Mo", house: "", note: "called the Wise", civ: 1 }),
    person(3, { name: "Ze", house: "", note: "called the Cruel", civ: 9, bornYear: 50 }),
  ]);
  const events = [
    event(1, { year: 100, text: "Wells ran dry in *Ur*.", why: "rain failed for 7 years", importance: 30 }),
    event(2, { year: 200, text: "The rains failed.", why: "rain failed for 9 years", importance: 30 }),
    event(3, { year: 300, text: "A war.", why: "a lost war" }),
  ];
  const rows = hallOfShame({ events, persons, civs: byId([civ(1, { name: "Ur" })]) });
  expect(rows.map((r) => r.label)).toEqual(["Cruel ruler", "Cruel ruler", "Drought of 9 years", "Drought of 7 years"]);
  expect(rows[0]!.text).toBe("Ze of an unknown realm");
  expect(rows[1]!.text).toBe("Ka Ur of Ur");
  expect(rows[3]!.target).toEqual({ kind: "event", id: 1 });
});
