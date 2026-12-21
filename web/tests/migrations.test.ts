import { describe, expect, it } from "vitest";
import { STREAM_YEARS, dotAt, migrationOf, recentStreams, regionIndex, streamAlpha } from "../src/features/migrations-logic";

const index = regionIndex([
  { id: 1, name: "Ash" },
  { id: 2, name: "New Ash" },
  { id: 3, name: "Varrow" },
]);
const event = (id: number, year: number, region: number, text: string, type = 7) => ({ id, year, type, region, text });

describe("migration streams (0729)", () => {
  it("reads where a people went from the event text", () => {
    expect(migrationOf(event(1, 10, 3, "Plague drove the *Oru* from Varrow to New Ash."), index)).toMatchObject({ from: 3, to: 2, folk: "Oru" });
    expect(migrationOf(event(2, 10, 2, "Refugees of the *Oru* fled New Ash for Ash."), index)).toMatchObject({ from: 2, to: 1 });
    // Another kind of event, or one naming no second place, is no migration.
    expect(migrationOf(event(3, 10, 3, "Plague drove the *Oru* from Varrow to New Ash.", 4), index)).toBeNull();
    expect(migrationOf(event(4, 10, 3, "The *Oru* of Varrow took up a new dish."), index)).toBeNull();
  });

  it("keeps streams for a while, newest first, and fades them", () => {
    const events = [event(1, 100, 3, "Young *Oru* families set out from Varrow to find Ash."), event(2, 108, 1, "Burned out of Ash, the *Oru* resettled in Varrow.")];
    expect(recentStreams(events, 110, index).map((s) => s.id)).toEqual([2, 1]);
    expect(recentStreams(events, 100 + STREAM_YEARS, index).map((s) => s.id)).toEqual([2]);
    expect(streamAlpha(0)).toBeGreaterThan(streamAlpha(6));
    expect(streamAlpha(STREAM_YEARS)).toBe(0);
  });

  it("walks dots between the places, the short way round the map", () => {
    const from = { x: 95, y: 10 };
    const to = { x: 5, y: 10 };
    for (let s = 0; s < 6; s += 0.5) {
      const { x } = dotAt(from, to, 0, s, 100);
      expect(x >= 90 || x <= 10).toBe(true);
    }
  });
});

describe("migration map mode (0739)", () => {
  it("marks the lands people left and the lands they reached, newest first", async () => {
    const { flowSteps, legendFor } = await import("../src/features/map-modes-data");
    const flows = flowSteps([{ from: 3, to: 1 }, { from: 1, to: 2 }]);
    expect([...flows.entries()].sort()).toEqual([[1, 2], [2, 2], [3, 1]]);
    const base = { lands: { state: new Uint8Array(4) }, civs: new Map(), faiths: new Map(), folks: new Map(), year: 100 } as never;
    expect(legendFor("migration", { ...(base as object), flows } as never).rows.map((r) => r.detail)).toEqual(["1 region", "2 regions"]);
    expect(legendFor("migration", { ...(base as object), flows: new Map() } as never).note).toMatch(/No great migrations/);
  });
});
