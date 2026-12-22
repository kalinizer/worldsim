import { describe, expect, it } from "vitest";
import { ERA_NAMES, calendarText, realmYear } from "../src/ui/calendar";
import { TRADITIONS } from "../src/map/deep/traditions";

describe("each people's own calendar (0011)", () => {
  it("has an era name for every culture", () => {
    expect(ERA_NAMES.length).toBe(TRADITIONS.length);
    expect(new Set(ERA_NAMES).size).toBe(ERA_NAMES.length);
  });
  it("counts from the founding, year 1 being the founding year", () => {
    expect(realmYear(-300, -300)).toBe(1);
    expect(realmYear(-300, 111)).toBe(412);
    expect(calendarText(6, -300, 111)).toBe("Year 412 of the Mandate");
    expect(calendarText(undefined, 0, 10)).toBeNull();
    expect(calendarText(99, 0, 10)).toBeNull();
  });
});
