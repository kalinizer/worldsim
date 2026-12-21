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
