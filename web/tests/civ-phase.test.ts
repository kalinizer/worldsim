import { describe, expect, it } from "vitest";
import { phaseOf } from "../src/ui/civ-phase";

describe("phase of the long cycle (1272)", () => {
  it("names growth, strain, crisis and recovery", () => {
    expect(phaseOf({ populationHistory: [100, 110, 120, 130], stability: 0.8, treasuryHistory: [1] })).toBe("growth");
    expect(phaseOf({ populationHistory: [100, 110, 120, 130], stability: 0.8, treasuryHistory: [-0.5] })).toBe("strain");
    expect(phaseOf({ populationHistory: [130, 120, 110, 100], stability: 0.8, treasuryHistory: [1] })).toBe("crisis");
    expect(phaseOf({ populationHistory: [100, 100, 100, 100], stability: 0.2, treasuryHistory: [1] })).toBe("crisis");
    expect(phaseOf({ populationHistory: [300, 100, 80, 110], stability: 0.7, treasuryHistory: [1] })).toBe("recovery");
    expect(phaseOf({ populationHistory: [], stability: 0.8, treasuryHistory: [] })).toBe("strain");
  });
});
