import { CONTRACT_VERSION } from "../src/contract";
import { readFileSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";
import type { Changes, Civ, FromWorker, GodView, PastAct, Report } from "../src/contract";
import { initSync, Sim } from "../src/core-pkg/world_sim_core";
import { ASCEND, beginningCode, blockedBy, changeRows, compareText, fate, fillBelief, godColor, groupsOf, paperOf, reportTitle } from "../src/features/god-logic";
import { makePaint } from "../src/features/map-modes-paint";
import { askToLoad, branchAt, dropSave, fromCode, keepSave, readSaves, takeLoad, toCode, type Save, type Shelf } from "../src/god-saves";
import { CIV_COLORS } from "../src/map/palette";
import { replay, SimHost, stopReason } from "../src/sim-host";

let memory: WebAssembly.Memory;
beforeAll(() => {
  memory = initSync({ module: readFileSync(new URL("../src/core-pkg/world_sim_core_bg.wasm", import.meta.url)) }).memory;
});

type Of<K extends FromWorker["kind"]> = Extract<FromWorker, { kind: K }>;

function play(past?: { year: number; acts: PastAct[] }) {
  const sent: FromWorker[] = [];
  const clock = { now: 0 };
  const host = new SimHost(memory, (message) => sent.push(message), () => clock.now);
  host.handle(past ? { kind: "init", seed: 42, past } : { kind: "init", seed: 42 });
  const last = <K extends FromWorker["kind"]>(kind: K) => sent.findLast((message): message is Of<K> => message.kind === kind);
  /** Draws every picture until the skip is over. */
  const finish = () => {
    for (let i = 0; i < 400 && last("skipped") === undefined; i++) host.handle({ kind: "drawn" });
    return last("skipped")!;
  };
  const tribe = () => last("frame")!.changes.civs[0]!.id;
  return { host, sent, last, finish, tribe };
}

function ascend(game: ReturnType<typeof play>): void {
  game.host.handle({ kind: "act", requestId: 1, act: { kind: ASCEND, target: game.tribe(), choice: 0 } });
}

test("nothing about gods is sent until someone plays one", () => {
  const { sent, last } = play();
  expect(last("frame")).toMatchObject({ god: null, quiet: false });
  const ready = sent[0] as Of<"ready">;
  expect([ready.setup.domains.length, ready.setup.gifts.length, ready.setup.flaws.length]).toEqual([8, 8, 8]);
});

test("an act answers with its outcome and a new picture, and a refused one only with words", () => {
  const game = play();
  ascend(game);
  expect(game.last("acted")).toMatchObject({ requestId: 1, outcome: { done: true } });
  const view = game.last("frame")!.god!.view;
  expect(Math.round(view.favor)).toBe(30);
  expect(view.acts.length).toBeGreaterThan(30);
  expect(view.gods).toHaveLength(6);
  expect(groupsOf(view.acts).flatMap((group) => group.acts)).toHaveLength(view.acts.length);
  const frames = game.sent.filter((message) => message.kind === "frame").length;
  game.host.handle({ kind: "act", requestId: 2, act: { kind: 99, target: 0, choice: 0 } });
  expect(game.last("acted")).toMatchObject({ requestId: 2, outcome: { done: false } });
  expect(game.last("acted")!.acts).toHaveLength(1);
  expect(game.sent.filter((message) => message.kind === "frame")).toHaveLength(frames);
});

test("a skip of 200 years ends on the year with a report, one picture at a time", () => {
  const game = play();
  ascend(game);
  game.host.handle({ kind: "skip", years: 200, goal: "years" });
  // Nothing more comes until the page has drawn the last picture.
  const waiting = game.sent.length;
  game.host.beat();
  expect(game.sent).toHaveLength(waiting);
  const { report, reason } = game.finish();
  expect(reason).toBe("");
  expect([report!.before.year, report!.after.year]).toEqual([-2999, -2799]);
  expect(game.sent.filter((message) => message.kind === "frame").length).toBeLessThan(110);
});

test("a saved game loads to exactly the same world, and the other history differs", () => {
  const game = play();
  ascend(game);
  game.host.handle({ kind: "act", requestId: 2, act: { kind: 12, target: 0, choice: 3 } });
  game.host.handle({ kind: "skip", years: 150, goal: "years" });
  game.finish();
  const acts = game.last("acted")!.acts;
  const again = play({ year: -2849, acts });
  const [one, two] = [game.last("frame")!, again.last("frame")!];
  expect(two.changes.year).toBe(-2849);
  expect(two.quiet).toBe(false);
  expect(two.god).toEqual(one.god);
  expect(two.lands).toEqual(one.lands);
  expect(again.sent.filter((message) => message.kind === "frame" && message.quiet)).toHaveLength(15);

  game.host.handle({ kind: "whatIf", requestId: 9, without: 1 });
  const { here, there } = game.last("whatIf")!;
  expect(here!.laws).toBe(1);
  expect(there!.laws).toBe(0);
  const twice = [1, 2].map(() => {
    const sim = new Sim(42);
    replay(sim, acts, -2849);
    return sim.state_hash();
  });
  expect(twice[0]).toBe(twice[1]);
}, 30_000);

test("touching the speed ends a skip", () => {
  const game = play();
  ascend(game);
  game.host.handle({ kind: "skip", years: 200, goal: "years" });
  game.host.handle({ kind: "drawn" });
  game.host.handle({ kind: "setSpeed", yearsPerSecond: 1 });
  expect(game.last("skipped")!.report!.after.year).toBeLessThan(-2980);
});

test("a skip until news stops for what matters to the own people", () => {
  const view = { civ: 3, year: 100, ending: null, usurper: null, offers: [], omen: null, life: null } as unknown as GodView;
  const skip = { goal: "big" as const, begun: 50, before: { civ: 3, ending: false, usurper: false, offers: 0, omenNear: false } };
  const changes = (civs: number[], major: boolean, epoch = false) => ({ year: 100, events: [{ civs, major, epoch, text: "*A* did it." }] }) as unknown as Changes;
  expect(stopReason(skip, changes([3], true), view)).toBe("A did it.");
  expect(stopReason(skip, changes([4], true), view)).toBeNull();
  expect(stopReason(skip, changes([3], false), view)).toBeNull();
  expect(stopReason(skip, changes([4], false, true), view)).toBe("A did it.");
  expect(stopReason({ ...skip, begun: 98 }, changes([3], true), view)).toBeNull();
  expect(stopReason({ ...skip, goal: "years" }, changes([3], true), view)).toBeNull();
  expect(stopReason({ ...skip, goal: "years" }, changes([], false), { ...view, ending: {} as never })).toContain("end");
  expect(stopReason(skip, changes([], false), { ...view, civ: 8 })).toContain("fell");
});

const game = (more: Partial<Save> = {}): Save => ({
  id: 1, seed: 42, world: "W", god: "G", year: -2500,
  acts: [{ year: -2999, kind: 0, target: 5, choice: 123 }, { year: -2999, kind: 12, target: 0, choice: 3 }, { year: -2799, kind: 5, target: 5, choice: 0 }],
  rounds: [{ year: -2999, acts: 2, name: "A", people: 1 }, { year: -2799, acts: 3, name: "A", people: 2 }], from: 0, ...more,
});

function shelf(): Shelf {
  const items = new Map<string, string>();
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, text) => void items.set(key, text), removeItem: (key) => void items.delete(key) };
}

test("saves keep their place, can be dropped, and survive rubbish in the storage", () => {
  const one = shelf();
  for (let id = 1; id <= 25; id++) keepSave(one, game({ id }));
  expect(readSaves(one).map((save) => save.id)).toEqual(Array.from({ length: 20 }, (_, i) => 25 - i));
  keepSave(one, game({ id: 10, year: 5 }));
  expect(readSaves(one)[0]).toMatchObject({ id: 10, year: 5 });
  expect(readSaves(one)).toHaveLength(20);
  dropSave(one, 10);
  expect(readSaves(one)).toHaveLength(19);
  askToLoad(one, game());
  expect(takeLoad(one)).toEqual(game());
  expect(takeLoad(one)).toBeNull();
  one.setItem("god-saves", '[{"id":1},null,3]');
  expect(readSaves(one)).toEqual([]);
  one.setItem("god-saves", "{");
  expect(readSaves(one)).toEqual([]);
});

test("going back opens the choices of that year again", () => {
  expect(branchAt(game(), 1, 7)).toMatchObject({ id: 7, from: 1, year: -2799, acts: game().acts.slice(0, 2), rounds: [game().rounds[0]] });
  expect(branchAt(game(), 0, 8)).toMatchObject({ year: -2999, acts: game().acts.slice(0, 1), rounds: [] });
});

test("a game fits into a short code and bad codes are refused", () => {
  const code = toCode(game());
  expect(code.length).toBeLessThan(60);
  expect(fromCode(` ${code}\n`)).toEqual({ seed: 42, year: -2500, acts: game().acts });
  for (const bad of ["", "hello", code.slice(0, 12), code.replace(`G${CONTRACT_VERSION}`, `G${CONTRACT_VERSION - 1}`), `${code}-zzzzzz.1.1.1`, `${code}-1.2`, code.replace("-", "_")]) expect(fromCode(bad)).toBeNull();
});

test("the start packs into one number and fate is the same every time", () => {
  expect(beginningCode({ domain: 2, gift: 3, flaw: 4, alone: true, hard: false, trial: true })).toBe(5432);
  const rolls = Array.from({ length: 200 }, (_, turn) => fate(42, -2999, turn, 8));
  expect(rolls).toEqual(Array.from({ length: 200 }, (_, turn) => fate(42, -2999, turn, 8)));
  expect(new Set(rolls).size).toBe(8);
});

test("the report names what changed", () => {
  const flock = { year: 0, civ: 1, name: "Ana", people: 100, land: 2, towns: 1, age: 0, stage: 0, believers: 50, laws: 0, rank: 0, godRank: 1 };
  const report = (after: Partial<typeof flock>) => ({ before: flock, after: { ...flock, ...after } }) as Report;
  expect(changeRows(report({ people: 90, rank: 4, age: 1 })).map((row) => [row.label, row.before, row.after, row.way])).toEqual([
    ["People", "100", "90", -1], ["Age", "Tribal", "Ancient", 1], ["Among realms", "a tribe", "#4", 1],
  ]);
  expect(reportTitle(report({ people: 500 }))).toContain("flourished");
  expect(reportTitle(report({ civ: 2, name: "Bo" }))).toBe("Ana is gone. Bo remembers you");
  expect(reportTitle(report({ civ: 0 }))).toContain("Ana");
  expect([0, 1, 3, 4, 5, 6, 7].map(paperOf)).toEqual(["clay", "scroll", "scroll", "print", "print", "screen", "screen"]);
  expect(compareText({ people: 100, towns: 3, name: "Ana" }, { people: 10, towns: 1, name: "Ana" })).toContain("It helped");
  expect(compareText({ people: 100, towns: 3, name: "Ana" }, { people: 900, towns: 1, name: "Ana" })).toContain("better off");
  expect(compareText({ people: 100, towns: 3, name: "Ana" }, null)).toContain("gone");
});

test("acts say what stands in the way, and beliefs get a color per god", () => {
  const act = { blocked: "", cost: 20 } as never;
  expect(blockedBy(act, { favor: 19.9 } as GodView)).toBe("Needs 20 favor");
  expect(blockedBy(act, { favor: 20 } as GodView)).toBe("");
  const colors = [1, 2, 3, 4, 5, 6, 7].map(godColor);
  expect(new Set(colors).size).toBe(7);
  for (const color of colors.slice(1)) expect(CIV_COLORS.some(([main]) => main === color)).toBe(true);
  const paint = makePaint(2);
  fillBelief(paint, { view: {} as GodView, leading: Uint8Array.of(0, 2, 0), strength: Uint8Array.of(0, 255, 0) }, { owner: Uint16Array.of(0, 9, 0) } as never);
  expect([...paint.alpha]).toEqual([0, 220, 0]);
  expect(paint.owner[1]).toBe(9);
});

test("every act the core lists has a group the page shows", () => {
  const sim = new Sim(7);
  const civ = (JSON.parse(sim.take_changes_json()) as { civs: Civ[] }).civs[0]!;
  sim.act_json(ASCEND, civ.id, 0);
  const view = JSON.parse(sim.god_json()) as GodView;
  expect(groupsOf(view.acts).flatMap((group) => group.acts.map((act) => act.kind)).sort((a, b) => a - b)).toEqual(view.acts.map((act) => act.kind).sort((a, b) => a - b));
});
