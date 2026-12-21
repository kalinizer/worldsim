import { describe, expect, it } from "vitest";
import { currentTies, ringPlaces } from "../src/features/ties-graph-logic";

const e = (year: number, type: number, civs: number[], text: string, why?: string) => ({ year, type, civs, text, why });

describe("ties graph (0695)", () => {
  it("reads current ties between the shown realms only", () => {
    const events = [
      e(10, 2, [1, 2], "*A* and *B* swore an alliance."),
      e(20, 0, [1, 3], "*A* attacked *C*.", "a border quarrel"),
      e(30, 0, [2, 3], "*B* attacked *C*.", "a border quarrel"),
      e(40, 0, [2, 3], "Peace.", "neither side could win"),
      e(50, 2, [1, 4], "*A* and *D* signed a trade pact."),
    ];
    expect(currentTies(events, [1, 2, 3], 60)).toEqual([
      { a: 1, b: 2, status: 2 },
      { a: 1, b: 3, status: 4 },
    ]);
  });
  it("puts realms on a ring, the first at the top", () => {
    const [top, right] = ringPlaces(4, 100, 100, 50);
    expect(top!.x).toBeCloseTo(100);
    expect(top!.y).toBeCloseTo(50);
    expect(right!.x).toBeCloseTo(150);
  });
});
