import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import type { FromWorker } from "../src/contract";
import { initSync } from "../src/core-pkg/world_sim_core";
import { decodeSeedShare, encodeSeedShare, seedShareLink, type SharedWorld } from "../src/features/seed-share";
import { readSeed } from "../src/seed";
import { readSettings } from "../src/settings";
import { SimHost } from "../src/sim-host";
import { planVisit, shareCode, sharedVisit, visitAddress, visitFor } from "../src/ui/world-badge";

const read = (path: string) => readFileSync(new URL(path, import.meta.url));
let memory: WebAssembly.Memory;

beforeAll(() => {
  memory = initSync({ module: read("../src/core-pkg/world_sim_core_bg.wasm") }).memory;
});

/** The world main.ts starts from a `?seed=…` address part. */
function loadedWorld(search: string): SharedWorld {
  return { seed: readSeed(search), settings: readSettings(search) };
}

/** The name the core gives the world it builds for a `?seed=…` address part, read the way main.ts reads it. */
function worldNameFor(search: string): string {
  const sent: FromWorker[] = [];
  const host = new SimHost(memory, (message) => sent.push(message), () => 0);
  host.handle({ kind: "init", seed: readSeed(search), settings: readSettings(search) });
  const ready = sent[0];
  if (ready?.kind !== "ready") throw new Error("no ready message");
  return ready.world.name;
}

describe("the world badge shares worlds", () => {
  it("shows the share code for the seed and settings the page loaded with", () => {
    const world: SharedWorld = { seed: 42, settings: { land: 0.4, continents: 2, rain: -0.5 } };
    const code = shareCode(world);
    expect(code).toBe(encodeSeedShare(42, world.settings));
    expect(code).toMatch(/^W16-w\./);
    expect(code).not.toBe("");
    expect(shareCode({ seed: 42, settings: {} })).toBe("W16");
    expect(shareCode({ seed: -1, settings: {} })).toBe("");
  });

  it("round-trips a share code through the address the page already reads at startup", () => {
    const world: SharedWorld = { seed: 77, settings: { land: 0.25, continents: 5, temperature: 0.35, rain: -1, age: 0.9 } };
    const code = shareCode(world);
    const visit = sharedVisit(code);
    expect(visit?.world).toEqual(decodeSeedShare(code));
    expect(visit?.world).toEqual(world);
    // The address part is plain `?seed=…&land=…`, the same form the seed form has always written.
    expect(visit?.search).toBe(seedShareLink(77, world.settings));
    expect(loadedWorld(visit!.search!)).toEqual(world);
  });

  it("loads the same seed and settings in the core from a shared link", () => {
    const world: SharedWorld = { seed: 77, settings: { land: 0.25, continents: 5, temperature: 0.35, rain: -1, age: 0.9 } };
    const search = sharedVisit(shareCode(world))!.search!;
    // Read back the way main.ts reads the address at startup, it is the world that was shared...
    expect(loadedWorld(search)).toEqual(world);
    // ...and the core builds that world from it, not the plain seed's world.
    const shared = worldNameFor(search);
    expect(shared).not.toBe(worldNameFor("?seed=77"));
    expect(shared).toBe(worldNameFor("?seed=77&land=0.25&continents=5&temperature=0.35&rain=-1&age=0.9"));
  }, 30_000);

  it("a share code typed in the seed field opens its own settings, ignoring the sliders", () => {
    const shared: SharedWorld = { seed: 77, settings: { land: 0.25, continents: 5 } };
    const code = shareCode(shared);
    const plan = visitFor(code, { land: 0.6, rain: 1 });
    expect(plan?.world).toEqual(shared);
    expect(plan?.code).toBe(true);
    expect(plan?.search).toBe("?seed=77&land=0.25&continents=5");
    expect(loadedWorld(plan!.search!)).toEqual(shared);
    expect(visitFor(` ${code} `, { land: 0.6 })?.world).toEqual(shared);
  });

  it("a plain seed still uses the sliders, as before", () => {
    const plan = visitFor(" 9127 ", { land: 0.5, temperature: -0.5 });
    expect(plan).toEqual({ world: { seed: 9127, settings: { land: 0.5, temperature: -0.5 } }, search: "?seed=9127&land=0.5&temperature=-0.5", code: false });
    expect(planVisit("x", {})).toBeNull();
    expect(visitFor("W16-", {})).toBeNull();
    expect(visitFor("", {})).toBeNull();
    expect(visitFor("-3", {})).toBeNull();
  });

  it("keeps unrelated parts of the address when a share code is opened, and replaces the search for a plain seed", () => {
    const base = "https://example.test/play/?foo=1&seed=9#top";
    const code = visitFor(shareCode({ seed: 42, settings: { land: 0.4 } }), {})!;
    expect(visitAddress(code, base)).toBe("https://example.test/play/?foo=1&seed=42&land=0.4#top");
    const plain = visitFor("42", { rain: -0.5 })!;
    // A plain seed is the same `?seed=…` part the form has always set as the address's search.
    expect(visitAddress(plain, base)).toBe("?seed=42&rain=-0.5");
  });

  it("the seed field and the badge call the seed-share module, not their own codec", () => {
    const source = read("../src/ui/world-badge.ts").toString();
    for (const name of ["decodeSeedShare", "encodeSeedShare", "seedShareLink", "seedShareSearch"]) expect(source).toContain(name);
    // The code is shown with a copy button, next to the seed field that opens it.
    for (const text of ["share-code", "Share this world", "Copy code"]) expect(source).toContain(text);
    const main = read("../src/main.ts").toString();
    expect(main).toContain("setUpWorldBadge({ seed, settings })");
  });
});
