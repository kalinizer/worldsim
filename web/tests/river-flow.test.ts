import { describe, expect, it } from "vitest";
import { riverFlow } from "../src/map/terrain";
import { GLINT_GAP, glintAt, riverDown, stepsToMouth } from "../src/features/river-flow-logic";

describe("river flow glints (0977)", () => {
  // One river running east down a slope on a 6 x 1 map, then a dry cell.
  const width = 6;
  const height = 1;
  const elevation = Uint8Array.from([200, 180, 160, 140, 120, 250]);
  const flags = Uint8Array.from([1, 1, 1, 1, 1, 0]);

  it("follows the same downhill rule as the river widths", () => {
    const down = riverDown(width, height, elevation, flags);
    expect([...down]).toEqual([1, 2, 3, 4, -1, -1]);
    // The cell that gathers the most water is the mouth here too.
    const flow = riverFlow(width, height, elevation, flags);
    expect(flow[4]).toBe(5);
  });

  it("counts steps to the mouth and moves glints toward it", () => {
    const steps = stepsToMouth(riverDown(width, height, elevation, flags), flags);
    expect([...steps]).toEqual([4, 3, 2, 1, 0, -1]);
    // A glint on step s at time t is on step s - 1 a moment later.
    const lit = (t: number) => [...steps].filter((s) => glintAt(s, t));
    expect(lit(0)).toEqual([0]);
    expect(glintAt(-1, 0)).toBe(false);
    expect(glintAt(GLINT_GAP, 0)).toBe(true);
    expect(glintAt(4, 1)).toBe(true); // 4 + 3 = 7
  });

  it("survives a loop of flat cells", () => {
    const flat = new Uint8Array(4).fill(100);
    const steps = stepsToMouth(Int32Array.from([1, 2, 3, 0]), Uint8Array.from([1, 1, 1, 1]));
    expect([...steps].every((s) => s >= 0)).toBe(true);
    expect(flat.length).toBe(4);
  });
});
