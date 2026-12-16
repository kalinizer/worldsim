import { expect, test } from "vitest";
import { Camera } from "../src/map/camera";
import { Heights, TOP } from "../src/map/deep/heights";
import { carve } from "../src/map/deep/mesh";
import { MODELS } from "../src/map/deep/models";
import { PAIRS, SHADE } from "../src/map/deep/palette-pairs";
import { plantSquare } from "../src/map/deep/plants";
import { SMOKE, THING, planTown } from "../src/map/deep/towns";
import { LOOKS } from "../src/features/sites-art";
import { EVENT_COLORS } from "../src/map/palette";

/** An island with a mountain in the middle and a river going south. */
function island(width = 120, height = 80) {
  const biome = new Uint8Array(width * height);
  const elevation = new Uint8Array(width * height);
  const flags = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const away = Math.hypot(x - width / 2, y - height / 2) / 34;
      elevation[i] = away > 1 ? 60 : 100 + 155 * (1 - away);
      biome[i] = away > 1 ? 0 : away < 0.3 ? 9 : 4;
      if (x === width / 2 && y > 55 && away <= 1) flags[i] = 1;
    }
  }
  return { width, height, biome, elevation, flags };
}

function deepCamera() {
  const land = island(960, 540);
  const heights = new Heights({ ...land });
  const camera = new Camera(960, 540);
  camera.ground = heights;
  camera.resize(1920, 1080);
  return camera;
}

const settle = (camera: Camera) => {
  let rounds = 0;
  while (camera.glide(16)) if (++rounds > 500) throw new Error("never arrives");
};

test("the sea lies at 0 and land rises from the beach", () => {
  const cells = island();
  const heights = new Heights(cells);
  expect(heights.at(3, 3)).toBe(0);
  expect(heights.at(60, 40)).toBeGreaterThan(TOP * 0.4);
  expect(heights.at(60 - 32, 40)).toBeLessThan(1);
  expect(Math.max(...heights.corners)).toBeLessThan(24);
  expect(Math.min(...heights.corners)).toBe(0);
});

test("3D starts above 2x, goes to 64x, and ends flat again", () => {
  const camera = deepCamera();
  expect(camera.deep).toBe(false);
  for (let i = 0; i < 5; i++) expect(camera.step(1)).toBe(true);
  expect(camera.zoom).toBe(64);
  expect(camera.step(1)).toBe(false);
  expect(camera.deep).toBe(true);
  settle(camera);
  expect(camera.scale).toBe(64);
  for (let i = 0; i < 6; i++) camera.step(-1);
  expect(camera.zoom).toBe(1);
  expect(camera.deep).toBe(true);
  settle(camera);
  expect(camera.deep).toBe(false);
  expect(camera.scale).toBe(1);
});

test("a spot on the land and its place on screen agree in 3D", () => {
  const camera = deepCamera();
  for (let i = 0; i < 3; i++) camera.step(1);
  camera.lookAt({ x: 480, y: 270 });
  settle(camera);
  camera.lookAt({ x: 480, y: 270 });
  for (const at of [{ x: 480, y: 270 }, { x: 455, y: 282 }, { x: 510, y: 260 }]) {
    const back = camera.toMap(camera.toScreen(at));
    expect(Math.hypot(back.x - at.x, back.y - at.y)).toBeLessThan(0.6);
  }
});

test("the land under the pointer stays there while the view glides in", () => {
  const camera = deepCamera();
  camera.step(1);
  settle(camera);
  camera.lookAt({ x: 480, y: 270 });
  const anchor = { x: 1200, y: 700 };
  const before = camera.toMap(anchor);
  camera.step(1, anchor);
  settle(camera);
  const after = camera.toMap(anchor);
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(1);
});

test("at 2x the 3D view lines up with the flat map", () => {
  const camera = deepCamera();
  const flat = camera.toScreen({ x: 300, y: 200 });
  camera.step(1);
  // The glide has not moved yet, so the view is 3D but still looks straight down.
  expect(camera.deep).toBe(true);
  const deep = camera.toScreen({ x: 300, y: 200 });
  expect(Math.hypot(flat.x - deep.x, flat.y - deep.y)).toBeLessThan(1.5);
});

test("towns use known models and colors, stay on dry land and never change", () => {
  for (let size = 0; size <= 7; size++) {
    for (let group = 0; group <= 4; group++) {
      const look = { id: size * 10 + group, x: 50, y: 50, size, group, color: 3, capital: true };
      const dry = (x: number) => x < 53;
      for (const far of [false, true]) {
        const plan = planTown(look, dry, far);
        expect([...planTown(look, dry, far).things]).toEqual([...plan.things]);
        for (const [model, list] of plan.things) {
          expect(MODELS[model], model).toBeDefined();
          expect(list.length % THING).toBe(0);
          for (let i = 0; i < list.length; i += THING) {
            expect(list[i + 6]).toBeLessThan(PAIRS.length);
            if (!["dirt", "road", "pier", "boat", "steamship", "banner", "turbine"].includes(model)) expect(list[i]).toBeLessThan(53);
          }
        }
      }
    }
  }
});

test("every model and every site sprite makes a solid with whole faces", () => {
  for (const [name, build] of Object.entries(MODELS)) {
    const mesh = build();
    expect(mesh.corners, name).toBeGreaterThan(0);
    expect(mesh.corners % 3, name).toBe(0);
    expect(mesh.spots.every(Number.isFinite), name).toBe(true);
  }
  for (const [name, grid] of Object.entries(LOOKS)) {
    expect(carve(grid, 0.4).corners, name).toBeGreaterThan(0);
    expect(carve(grid, 0.4, 3).corners, name).toBeGreaterThan(0);
  }
});

test("woods grow on land only and not in rivers", () => {
  const cells = island();
  for (const list of plantSquare(cells, 48, 48, 48).values()) {
    for (let i = 0; i < list.length; i += THING) {
      const at = Math.floor(list[i + 1]!) * cells.width + Math.floor(list[i]!);
      expect(cells.biome[at]).toBeGreaterThanOrEqual(2);
      expect(cells.flags[at]! & 1).toBe(0);
    }
  }
});

test("event colors sit where the markers look for them", () => {
  expect(PAIRS.length).toBe(SHADE.event + EVENT_COLORS.length);
  expect(SMOKE).toBeGreaterThan(PAIRS.length);
});
