import { describe, expect, it } from "vitest";
import { grainWord } from "../src/ui/civ-panel";

describe("price of grain in a word (0364)", () => {
  it("reads 100 as fair and climbs to hunger prices", () => {
    expect(grainWord(70)).toBe("Cheap");
    expect(grainWord(100)).toBe("Fair");
    expect(grainWord(130)).toBe("Rising");
    expect(grainWord(160)).toBe("Dear");
    expect(grainWord(240)).toBe("Hunger prices");
  });
});
