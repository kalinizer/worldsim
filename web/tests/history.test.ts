import { readFileSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";
import type { FromWorker } from "../src/contract";
import { initSync } from "../src/core-pkg/world_sim_core";
import { PoliticalLayer } from "../src/map/political";
import { SimHost } from "../src/sim-host";
import { Store } from "../src/store";

let memory: WebAssembly.Memory;
beforeAll(() => {
  const module = readFileSync(new URL("../src/core-pkg/world_sim_core_bg.wasm", import.meta.url));
  ({ memory } = initSync({ module }));
});

test("the page stays in step with a full 5,500-year history", { timeout: 60_000 }, () => {
  const store = new Store();
  let layer!: PoliticalLayer;
  let ready!: Extract<FromWorker, { kind: "ready" }>;
  let owner: Uint16Array = new Uint16Array();
  const host = new SimHost(memory, (message) => {
    if (message.kind === "ready") {
      ready = message;
      layer = new PoliticalLayer(960, message.biome, message.cellRegion, message.world.regionCount);
    } else if (message.kind === "frame") {
      owner = message.lands.owner;
      store.apply(message.changes);
      layer.update(owner, store.civs);
    }
  }, () => 0);
  host.handle({ kind: "init", seed: 42 });

  let [pairs, clashes] = [0, 0];
  for (let year = 1; year <= 5_500; year++) {
    host.handle({ kind: "step" });
    if (year % 100 !== 0) continue;
    // Which realms share a land border, and do any of them look the same?
    const borders = new Set<number>();
    ready.cellRegion.forEach((region, i) => {
      const [a, b] = [owner[region]!, owner[ready.cellRegion[i + 1] ?? 0]!];
      if (a && b && a !== b) borders.add(Math.min(a, b) * 65_536 + Math.max(a, b));
    });
    for (const key of borders) {
      pairs++;
      if (store.civs.get(key >> 16)!.color === store.civs.get(key & 65_535)!.color) clashes++;
    }
  }
  expect(store.year).toBe(2501);
  // A color is picked when a civ is born and kept for life, so borders that move later can clash.
  expect(clashes / pairs).toBeLessThan(0.05);

  // Repainting only what changed must give the same picture as painting everything from scratch.
  const fresh = new PoliticalLayer(960, ready.biome, ready.cellRegion, ready.world.regionCount);
  fresh.update(owner, store.civs);
  expect(Buffer.compare(layer.pixels, fresh.pixels)).toBe(0);

  const realms = store.realms();
  expect(realms.length).toBeGreaterThan(3);
  for (const civ of realms) {
    expect(layer.regionsOf(civ.id).length).toBeGreaterThan(0);
    expect(store.isCapital(store.settlements.get(civ.capital)!)).toBe(true);
  }
  expect(store.events.every((event, index) => event.id === index + 1)).toBe(true);
});
