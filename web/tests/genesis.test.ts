import { describe, expect, it } from "vitest";
import { GENESIS, GENESIS_MS, genesisStep, paintGenesis } from "../src/features/genesis-logic";

describe("world making shown in steps (0083, 0930, 0055)", () => {
  it("runs each step in turn and then ends", () => {
    expect(genesisStep(0)).toEqual({ step: 0, t: 0 });
    expect(genesisStep(GENESIS[0].ms + 1)?.step).toBe(1);
    expect(genesisStep(GENESIS_MS - 1)?.step).toBe(GENESIS.length - 1);
    expect(genesisStep(GENESIS_MS)).toBeNull();
  });

  it("raises high land first, floods the sea, then fades away", () => {
    const elevation = Uint8Array.from([40, 230]);
    const biome = Uint8Array.from([0, 3]);
    const px = new Uint8Array(8);
    paintGenesis(px, elevation, biome, 0, 0.4);
    // The peak is brighter than the sea floor while the land rises.
    expect(px[4]!).toBeGreaterThan(px[0]!);
    paintGenesis(px, elevation, biome, 1, 1);
    const sea = [px[0], px[1], px[2]];
    // Sea cells turn blue: more blue than red.
    expect(sea[2]!).toBeGreaterThan(sea[0]!);
    paintGenesis(px, elevation, biome, 2, 1);
    expect(px[3]).toBe(0);
    expect(px[7]).toBe(0);
  });
});
