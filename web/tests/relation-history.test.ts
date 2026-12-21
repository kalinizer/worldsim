import { describe, expect, it } from "vitest";
import { relationHistory, spanShares } from "../src/ui/relation-history";

const e = (year: number, type: number, text: string, why?: string, civs = [1, 2]) => ({ year, type, civs, text, why });

describe("relations history between two realms (0719)", () => {
  it("lays out wars, peace and alliances in order", () => {
    const events = [
      e(100, 2, "*A* and *B* signed a trade pact."),
      e(150, 0, "*A* declared war on *B*.", "a border quarrel"),
      e(152, 0, "Battle of Ash.", "the war went on"),
      e(160, 0, "After 10 years of war, *A* and *B* made peace.", "neither side could win"),
      e(200, 2, "*A* and *B* swore an alliance."),
      e(250, 2, "The alliance of *A* and *B* came undone."),
      e(260, 0, "*C* attacked.", "x", [1, 3]),
    ];
    expect(relationHistory(events, 1, 2, 300)).toEqual([
      { from: 100, to: 150, status: 1 },
      { from: 150, to: 160, status: 4 },
      { from: 160, to: 200, status: 0 },
      { from: 200, to: 250, status: 2 },
      { from: 250, to: 300, status: 0 },
    ]);
    expect(relationHistory(events, 1, 2, 155).at(-1)).toEqual({ from: 150, to: 155, status: 4 });
  });

  it("has nothing for realms that never met, and shares add to a whole", () => {
    expect(relationHistory([], 1, 2, 100)).toEqual([]);
    const shares = spanShares([{ from: 0, to: 25, status: 0 }, { from: 25, to: 100, status: 4 }]);
    expect(shares).toEqual([25, 75]);
  });
});
