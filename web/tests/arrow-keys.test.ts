import { describe, expect, it } from "vitest";
import { ARROW_STEP, arrowPan, keyZoom } from "../src/ui/arrow-keys";

describe("keyboard camera (1267)", () => {
  it("pans like a drag in the arrow's direction, faster with shift", () => {
    expect(arrowPan("ArrowRight")).toEqual([-ARROW_STEP, 0]);
    expect(arrowPan("ArrowUp", 10)).toEqual([0, 10]);
    expect(arrowPan("ArrowDown", 10, true)).toEqual([0, -30]);
    expect(arrowPan("a")).toBeNull();
  });
  it("zooms with plus and minus", () => {
    expect(keyZoom("+")).toBe(1);
    expect(keyZoom("=")).toBe(1);
    expect(keyZoom("-")).toBe(-1);
    expect(keyZoom("x")).toBeNull();
  });
});
