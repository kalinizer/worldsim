import { expect, test } from "vitest";
import { COAST_FOAM, RIVER, TERRAIN, rgb } from "../src/map/palette";
import { paintTerrain } from "../src/map/terrain";

test("each kind of cell gets the right palette color", () => {
  const sea = 0;
  const grass = 2;
  const pixels = paintTerrain({
    width: 4,
    height: 3,
    // prettier-ignore
    biome: Uint8Array.from([
      sea, sea,   sea,   sea,
      sea, grass, grass, grass,
      sea, grass, grass, grass,
    ]),
    // prettier-ignore
    elevation: Uint8Array.from([
      0, 0,   0,   0,
      0, 110, 120, 110,
      0, 110, 115, 100,
    ]),
    flags: Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0]),
  });
  const at = (x: number, y: number) => [...pixels.slice((y * 4 + x) * 4, (y * 4 + x) * 4 + 3)];
  const [low, base, high] = TERRAIN[grass]!;
  expect(at(0, 0)).toEqual([...TERRAIN[sea]![1]]);
  expect(at(1, 0)).toEqual([...rgb(COAST_FOAM)]);
  expect(at(1, 1)).toEqual([...base]);
  expect(at(3, 1)).toEqual([...rgb(RIVER)]);
  expect(at(2, 2)).toEqual([...high]);
  expect(at(3, 2)).toEqual([...low]);
});

test("river flow adds up downstream (0062)", async () => {
  const { riverFlow } = await import("../src/map/terrain");
  // One river running east across a 6x1 strip, downhill all the way.
  const elevation = Uint8Array.from([60, 50, 40, 30, 20, 10]);
  const flags = Uint8Array.from([1, 1, 1, 1, 1, 0]);
  const flow = riverFlow(6, 1, elevation, flags);
  expect([...flow]).toEqual([1, 2, 3, 4, 5, 0]);
});

test("biome edges dither in palette colors (0068)", async () => {
  const { paintTerrain } = await import("../src/map/terrain");
  const { TERRAIN } = await import("../src/map/palette");
  // Two land biomes side by side on a 4x2 map: columns 0-1 biome 2, columns 2-3 biome 4.
  const biome = Uint8Array.from([2, 2, 4, 4, 2, 2, 4, 4]);
  const pixels = paintTerrain({ width: 4, height: 2, biome, elevation: new Uint8Array(8), flags: new Uint8Array(8) });
  const at = (i: number) => [pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]];
  // Cell 5 (x 1, y 1) sits where x+y is even beside biome 4, so it takes biome 4's color; cell 1
  // (x 1, y 0) keeps its own.
  expect(at(1)).toEqual([...TERRAIN[2]![1]]);
  expect(at(5)).toEqual([...TERRAIN[4]![1]]);
});

test("deserts show dune ridges (1009)", async () => {
  const { paintTerrain } = await import("../src/map/terrain");
  const { TERRAIN } = await import("../src/map/palette");
  const biome = new Uint8Array(14 * 2).fill(6);
  const pixels = paintTerrain({ width: 14, height: 2, biome, elevation: new Uint8Array(28), flags: new Uint8Array(28) });
  const at = (i: number) => [pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]];
  expect(at(0)).toEqual([...TERRAIN[6]![2]]);
  expect(at(1)).toEqual([...TERRAIN[6]![1]]);
});
