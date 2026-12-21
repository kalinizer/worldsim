import { describe, expect, it } from "vitest";
import { warPages, warVerdict } from "../src/features/wars-logic";

const b = (id: number, year: number, winner: number, loser: number, fallen: number, name = "") => ({ id, year, region: 1, winner, loser, name, fallen, event: 0 });

describe("war pages (0848)", () => {
  const battles = [
    b(1, 100, 1, 2, 500, "Battle of Ash"),
    b(2, 104, 2, 1, 2_000, "Battle of Varrow"),
    b(3, 106, 1, 2, 300),
    b(4, 140, 2, 1, 900),
    b(5, 105, 3, 1, 50),
  ];

  it("groups fights into wars by pair and pause, newest first", () => {
    const wars = warPages(battles);
    expect(wars.map((w) => [w.a, w.b, w.from, w.to, w.battles.length])).toEqual([
      [1, 2, 140, 140, 1],
      [1, 2, 100, 106, 3],
      [1, 3, 105, 105, 1],
    ]);
    const first = wars[1]!;
    expect(first.fallen).toBe(2_800);
    expect([first.winsA, first.winsB]).toEqual([2, 1]);
    expect(first.decisive?.name).toBe("Battle of Varrow");
  });

  it("says who won more fights", () => {
    const [late, first] = warPages(battles);
    const name = (id: number) => ["", "Ash", "Varrow", "Oru"][id]!;
    expect(warVerdict(first!, name)).toBe("Ash won 2 of 3 fights");
    expect(warVerdict(late!, name)).toBe("Varrow won the only fight");
    expect(warVerdict({ ...first!, winsA: 1, winsB: 1 }, name)).toMatch(/Neither/);
  });
});
