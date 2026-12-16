import { expect, test } from "vitest";
import type { Civ, Lands, Settlement } from "../src/contract";
import { viewOf } from "../src/features/timeline";
import { decadeOf, packPopulation, Recorder, unpackPopulation } from "../src/features/timeline-record";

const N = 1500;
const START = -2990;

function rand(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

const civ = (id: number, d: number, over: Partial<Civ> = {}): Civ => ({
  id, name: `Civ ${id}`, stage: 1, age: 1, color: id % 12, emblem: 2, capital: id * 10, population: 1000 + d, foundedYear: START,
  endedYear: null, government: 1, flag: 3, ruler: 0, faith: 1, folk: 1, path: 0, overlord: 0, wealth: 5 + d / 7, golden: d % 5 === 0, ...over,
});
const town = (id: number, d: number, over: Partial<Settlement> = {}): Settlement => ({
  id, name: `Town ${id}`, civ: 1, region: id, x: id, y: id + 1, size: 1, population: 100 + d, foundedYear: START, endedYear: null,
  formerNames: [], ...over,
});

interface Truth { year: number; lands: Lands; civs: Map<number, Civ>; towns: Map<number, Settlement> }

/** 300 decades of invented history: civs are born and die, towns are renamed and end. */
function fake(): { recorder: Recorder; truth: Truth[] } {
  const recorder = new Recorder();
  const truth: Truth[] = [];
  const next = rand(7);
  const lands: Lands = {
    owner: new Uint16Array(N), population: new Uint32Array(N), faith: new Uint16Array(N), folk: new Uint16Array(N),
    state: new Uint8Array(N), development: new Uint8Array(N),
  };
  const civs = new Map<number, Civ>();
  const towns = new Map<number, Settlement>();
  for (let d = 0; d < 300; d++) {
    const year = START + d * 10;
    const changedCivs: Civ[] = [];
    const changedTowns: Settlement[] = [];
    for (let k = 0; k < 40; k++) {
      const r = Math.floor(next() * N);
      lands.owner[r] = Math.floor(next() * 30);
      lands.state[r] = Math.floor(next() * 256);
      lands.development[r] = Math.floor(next() * 100);
      lands.faith[r] = Math.floor(next() * 5);
      lands.folk[r] = Math.floor(next() * 5);
    }
    for (let r = 0; r < N; r++) lands.population[r] = r % 3 ? Math.floor(next() * 2000) : 0;
    if (d % 7 === 0) {
      const id = 1 + d / 7;
      civs.set(id, civ(id, d, { foundedYear: year }));
      changedCivs.push(civs.get(id)!);
    }
    for (const c of civs.values()) {
      if (c.endedYear !== null) continue;
      const update = civ(c.id, d, { name: c.name, foundedYear: c.foundedYear, endedYear: d % 11 === 0 && c.id % 3 === 0 ? year : null });
      civs.set(c.id, update);
      changedCivs.push(update);
    }
    if (d % 3 === 0) {
      const id = 1 + d / 3;
      towns.set(id, town(id, d, { foundedYear: year }));
      changedTowns.push(towns.get(id)!);
    }
    for (const t of towns.values()) {
      if (t.endedYear !== null || d % 4 !== 1) continue;
      const update = { ...t, population: t.population + 1, name: d % 40 === 1 ? `${t.name}b` : t.name, formerNames: d % 40 === 1 ? [...t.formerNames, t.name] : t.formerNames, endedYear: d % 50 === 1 && t.id % 2 ? year : null };
      towns.set(t.id, update);
      changedTowns.push(update);
    }
    const copy: Lands = {
      owner: lands.owner.slice(), population: lands.population.slice(), faith: lands.faith.slice(), folk: lands.folk.slice(),
      state: lands.state.slice(), development: lands.development.slice(),
    };
    expect(recorder.record(year, lands, changedCivs, changedTowns)).toBe(true);
    truth.push({ year, lands: copy, civs: new Map(civs), towns: new Map(towns) });
  }
  return { recorder, truth };
}

test("every decade gives back what was put in", () => {
  const { recorder, truth } = fake();
  expect(recorder.count).toBe(300);
  // Backwards, forwards and at random, so cached steps and full restarts both run.
  const order = [...truth.keys()].reverse().concat([...truth.keys()], [5, 299, 0, 150, 151, 12, 11, 250]);
  for (const d of order) {
    const t = truth[d]!;
    const got = recorder.at(t.year)!;
    expect(got.year).toBe(t.year);
    expect(got.lands.owner).toEqual(t.lands.owner);
    expect(got.lands.faith).toEqual(t.lands.faith);
    expect(got.lands.folk).toEqual(t.lands.folk);
    expect(got.lands.state).toEqual(t.lands.state);
    expect(got.lands.development).toEqual(t.lands.development);
    expect(got.lands.population).toEqual(t.lands.population);
    expect([...got.civs.values()].sort((a, b) => a.id - b.id)).toEqual([...t.civs.values()].sort((a, b) => a.id - b.id));
    const living = [...t.towns.values()].filter((s) => s.endedYear === null).sort((a, b) => a.id - b.id);
    expect([...got.standing.values()].sort((a, b) => a.id - b.id)).toEqual(living);
  }
});

test("dead civs stay for their colors, ended towns drop out, renamed towns show the old name before", () => {
  const { recorder, truth } = fake();
  const last = recorder.at(truth[299]!.year)!;
  expect([...last.civs.values()].some((c) => c.endedYear !== null)).toBe(true);
  const ended = [...truth[299]!.towns.values()].find((t) => t.endedYear !== null)!;
  expect(last.standing.has(ended.id)).toBe(false);
  expect(recorder.at(truth[0]!.year)!.civs.size).toBe(1);
  const renamed = [...truth[299]!.towns.values()].find((t) => t.formerNames.length > 0 && t.endedYear === null)!;
  expect(last.standing.get(renamed.id)!.name).toBe(renamed.name);
  expect(last.standing.get(renamed.id)!.formerNames).toEqual(renamed.formerNames);
});

test("years between decades show the decade before; years never recorded give null", () => {
  const { recorder, truth } = fake();
  const t = truth[100]!;
  expect(recorder.at(t.year + 9)!.year).toBe(t.year);
  expect(recorder.at(t.year + 10)!.year).toBe(truth[101]!.year);
  expect(recorder.yearFor(t.year + 5)).toBe(t.year);
  expect(recorder.at(truth[0]!.year - 10)).toBeNull();
  expect(recorder.at(truth[299]!.year + 5000)!.year).toBe(truth[299]!.year);
  expect(new Recorder().at(0)).toBeNull();
  expect(recorder.record(t.year, t.lands, [], [])).toBe(false);
  // A decade that was skipped shows the one before it.
  const gap = new Recorder();
  gap.record(0, t.lands, [], []);
  gap.record(100, t.lands, [], []);
  expect(gap.at(60)!.year).toBe(0);
  expect(gap.at(100)!.year).toBe(100);
  expect(decadeOf(-1)).toBe(-1);
});

test("population keeps 11 significant bits", () => {
  for (const p of [0, 1, 2047, 2048, 4095, 100_000, 7_000_000, 4_000_000_000]) {
    const back = unpackPopulation(packPopulation(p));
    expect(back).toBeLessThanOrEqual(p);
    expect(p - back).toBeLessThanOrEqual(p / 1024);
    expect(packPopulation(p)).toBeLessThan(65536);
  }
});

test("the caller's arrays are copied, not kept or changed", () => {
  const lands: Lands = { owner: new Uint16Array(N).fill(3), population: new Uint32Array(N).fill(50), faith: new Uint16Array(N), folk: new Uint16Array(N), state: new Uint8Array(N), development: new Uint8Array(N) };
  const recorder = new Recorder();
  recorder.record(0, lands, [civ(1, 0)], []);
  lands.owner.fill(9);
  expect(recorder.at(0)!.lands.owner[0]).toBe(3);
  expect(lands.population[0]).toBe(50);
});

test("memory for 550 decades of 1,500 regions stays well under 25 MB", () => {
  const recorder = new Recorder();
  const next = rand(3);
  const lands: Lands = { owner: new Uint16Array(N), population: new Uint32Array(N), faith: new Uint16Array(N), folk: new Uint16Array(N), state: new Uint8Array(N), development: new Uint8Array(N) };
  const civs: Civ[] = [];
  const towns: Settlement[] = [];
  for (let d = 0; d < 550; d++) {
    for (let k = 0; k < 60; k++) {
      const r = Math.floor(next() * N);
      lands.owner[r] = Math.floor(next() * 100);
      lands.state[r] = Math.floor(next() * 256);
    }
    // Population of every living region moves each decade; this is the worst case.
    for (let r = 0; r < N; r++) lands.population[r] = r < 1000 ? 5000 + Math.floor(next() * 4_000_000) : 0;
    if (d % 4 === 0) civs.push(civ(civs.length + 1, d));
    if (d % 1 === 0 && towns.length < 1500) towns.push(town(towns.length + 1, d), town(towns.length + 2, d));
    // Every living civ (up to 120) and every living town (up to 600) changes every decade.
    const liveCivs = civs.slice(-120).map((c) => civ(c.id, d, { name: c.name }));
    const liveTowns = towns.slice(-600).map((t) => town(t.id, d + Math.floor(next() * 1000)));
    recorder.record(START + d * 10, lands, liveCivs, liveTowns);
  }
  const megabytes = recorder.bytes / 1e6;
  console.log(`worst case memory estimate: ${megabytes.toFixed(1)} MB`);
  expect(megabytes).toBeLessThan(25);
  const t0 = performance.now();
  for (let d = 549; d >= 0; d -= 1) recorder.at(START + d * 10);
  expect((performance.now() - t0) / 550).toBeLessThan(6);
});

test("a view is a Moment with capitals and dead civs", () => {
  const { recorder, truth } = fake();
  const view = viewOf(recorder.at(truth[200]!.year)!, truth[200]!.year);
  expect(view.live).toBe(false);
  expect(view.year).toBe(truth[200]!.year);
  const c = [...view.moment.civs.values()][0]!;
  const capital = { ...town(c.capital, 0), civ: c.id };
  expect(view.moment.isCapital(capital)).toBe(true);
  expect(view.moment.isCapital({ ...capital, id: 99_999 })).toBe(false);
});
