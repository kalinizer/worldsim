import { describe, expect, it } from "vitest";
import { firstMet, knownTo } from "../src/ui/chronicle-filter";

describe("the chronicle as a realm knew it (0919)", () => {
  const events = [
    { civs: [1], year: -500 },
    { civs: [2, 3], year: -450 },
    { civs: [1, 2], year: -400 },
    { civs: [2], year: -420 },
    { civs: [2], year: -300 },
    { civs: [3], year: -200 },
  ];
  it("remembers when each realm was first met", () => {
    expect([...firstMet(events, 1)]).toEqual([[2, -400]]);
  });
  it("shows a realm's own events and news of realms met before it happened", () => {
    const met = firstMet(events, 1);
    expect(events.map((e) => knownTo(e, 1, met))).toEqual([true, false, true, false, true, false]);
  });
});
