import { readFileSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";
import type { FromWorker } from "../src/contract";
import { initSync, Sim } from "../src/core-pkg/world_sim_core";
import { SimHost } from "../src/sim-host";

const read = (path: string) => readFileSync(new URL(path, import.meta.url));
let memory: WebAssembly.Memory;

beforeAll(() => {
  memory = initSync({ module: read("../src/core-pkg/world_sim_core_bg.wasm") }).memory;
});

function startHost(seed: number) {
  const sent: FromWorker[] = [];
  const clock = { now: 0 };
  const host = new SimHost(memory, (message) => sent.push(message), () => clock.now);
  host.handle({ kind: "init", seed });
  return { host, sent, clock };
}

test("WebAssembly gives the same golden run as native Rust", () => {
  const lines = read("../../core/tests/golden/seed42-500y.jsonl").toString().trimEnd().split("\n");
  const sim = new Sim(42);
  const actual: string[] = [];
  for (let i = 0; i < 500; i++) {
    sim.tick();
    const { events } = JSON.parse(sim.take_changes_json()) as { events: unknown[] };
    actual.push(...events.map((event) => JSON.stringify(event)));
  }
  actual.push(JSON.stringify({ year: sim.year(), stateHash: sim.state_hash() }));
  expect(actual).toEqual(lines);
});

test("starting sends the world, then one frame, and stays paused", () => {
  const { host, sent, clock } = startHost(42);
  clock.now = 10_000;
  host.beat();
  expect(sent.map((message) => message.kind)).toEqual(["ready", "frame"]);
  const [ready, frame] = sent;
  if (ready?.kind !== "ready" || frame?.kind !== "frame") throw new Error("wrong messages");
  expect(ready.world).toMatchObject({ seed: 42, width: 960, height: 540, startYear: -2999 });
  expect(ready.world.name).not.toBe("");
  for (const layer of [ready.biome, ready.elevation, ready.flags, ready.cellRegion]) {
    expect(layer.length).toBe(960 * 540);
  }
  expect(frame.changes.year).toBe(-2999);
  expect(frame.lands.owner.length).toBe(ready.world.regionCount + 1);
  expect(frame.lands.population.length).toBe(ready.world.regionCount + 1);
});

test("step moves one year, and speed moves the clock", () => {
  const { host, sent, clock } = startHost(42);
  host.handle({ kind: "step" });
  expect(sent.at(-1)).toMatchObject({ kind: "frame", changes: { year: -2998 } });
  host.handle({ kind: "setSpeed", yearsPerSecond: 25 });
  host.handle({ kind: "drawn" });
  for (let beat = 0; beat < 30; beat++) {
    clock.now += 1_000 / 30;
    host.beat();
    host.handle({ kind: "drawn" });
  }
  const { changes } = sent.at(-1) as Extract<FromWorker, { kind: "frame" }>;
  expect(changes.year).toBeGreaterThanOrEqual(-2974);
  expect(changes.year).toBeLessThanOrEqual(-2973);
});

test("years wait for the map, one at a time", () => {
  const { host, sent, clock } = startHost(42);
  host.handle({ kind: "setSpeed", yearsPerSecond: 25 });
  const years = () => sent.flatMap((message) => (message.kind === "frame" ? [message.changes.year] : []));
  clock.now = 1_000;
  host.beat();
  host.beat();
  expect(years()).toEqual([-2999]);
  host.handle({ kind: "drawn" });
  expect(years()).toEqual([-2999, -2998]);
  host.beat();
  expect(years()).toEqual([-2999, -2998]);
  // A page that fell asleep does not stop history.
  clock.now += 2_000;
  host.beat();
  expect(years()).toEqual([-2999, -2998, -2997]);
});

test("asking for an unknown civ answers null", () => {
  const { host, sent } = startHost(42);
  host.handle({ kind: "getCiv", requestId: 7, id: 60_000 });
  expect(sent.at(-1)).toEqual({ kind: "civ", requestId: 7, detail: null });
});

test("messages before init are an error", () => {
  const host = new SimHost(memory, () => {}, () => 0);
  expect(() => host.handle({ kind: "step" })).toThrow(/before "init"/);
});
