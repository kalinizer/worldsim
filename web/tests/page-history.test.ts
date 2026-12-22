import { describe, expect, it } from "vitest";
import { MOST_PAGES, PageHistory } from "../src/ui/page-history";

describe("back, forward and the trail of pages (0949, 0950)", () => {
  it("walks back and forward like a browser", () => {
    const h = new PageHistory();
    h.visit({ kind: "civ", id: 1 });
    h.visit({ kind: "city", id: 5 });
    h.visit({ kind: "city", id: 5 });
    h.visit({ kind: "person", id: 9 });
    expect(h.canForward).toBe(false);
    expect(h.back()).toEqual({ kind: "city", id: 5 });
    expect(h.back()).toEqual({ kind: "civ", id: 1 });
    expect(h.back()).toBeNull();
    expect(h.forward()).toEqual({ kind: "city", id: 5 });
    h.visit({ kind: "region", id: 3 });
    expect(h.canForward).toBe(false);
    expect(h.trail(4).map((p) => p.id)).toEqual([1, 5, 3]);
  });
  it("jumps along the trail and forgets the oldest pages", () => {
    const h = new PageHistory();
    for (let i = 1; i <= MOST_PAGES + 10; i++) h.visit({ kind: "civ", id: i });
    expect(h.trail(3).map((p) => p.id)).toEqual([MOST_PAGES + 8, MOST_PAGES + 9, MOST_PAGES + 10]);
    const start = h.trailStart(3);
    expect(h.jump(start)).toEqual({ kind: "civ", id: MOST_PAGES + 8 });
    expect(h.canForward).toBe(true);
    expect(h.jump(-1)).toBeNull();
  });
});
