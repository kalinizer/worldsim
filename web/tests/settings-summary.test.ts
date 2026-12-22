import { describe, expect, it } from "vitest";
import { settingsSummary } from "../src/ui/world-settings";

describe("settings summary (1105)", () => {
  it("names each chosen setting in a line", () => {
    expect(settingsSummary({})).toBe("The seed's own world, every setting as it comes");
    expect(settingsSummary({ land: 0.4, continents: 3, disasters: 2, history: 9 })).toBe("Land 40%, Continents 3, Disasters 2x as often, History seed 9");
    expect(settingsSummary({ temperature: -0.2 })).toBe("Temperature Colder 20");
  });
});
