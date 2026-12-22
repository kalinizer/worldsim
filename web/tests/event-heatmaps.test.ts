import { expect, test } from "vitest";
import type { HistoryEvent, RegionInfo } from "../src/contract";
import {
  DISASTER, eventHeatmaps, HEAT_KINDS, HEAT_STEPS, HEAT_TITLE, heatLevel, isPlagueEvent, isWarEvent, plagueDeaths, plagueHeatmap,
  WAR, warHeatmap,
} from "../src/features/event-heatmaps";

const region = (id: number, name: string, x: number, y: number): RegionInfo => ({ id, name, x, y });
const regions: RegionInfo[] = [
  region(0, "Sea", 0, 0),
  region(1, "Ostra Vale", 10, 20),
  region(2, "Kestrel Coast", 30, 40),
  region(3, "High Marches", 50, 60),
  region(4, "Salt Flats", 70, 80),
];

const event = (id: number, over: Partial<HistoryEvent> = {}): HistoryEvent => ({
  id, year: 100 + id, type: WAR, civs: [1, 2], region: 1, major: true, epoch: false, text: "War broke out.", ...over,
});

// ---- Event classification ----

test("war events are the core's war category and nothing else", () => {
  expect(isWarEvent({ type: WAR })).toBe(true);
  expect(isPlagueEvent({ type: WAR, text: "War broke out." })).toBe(false);
  for (let type = 0; type < 12; type++) {
    if (type === WAR) continue;
    expect(isWarEvent({ type })).toBe(false);
  }
});

test("plague events are disasters that talk about sickness among people", () => {
  const plague = (text: string) => isPlagueEvent({ type: DISASTER, text });
  expect(plague("A plague crossed into *Aster*.")).toBe(true);
  expect(plague("The sickness took hold in *Aster*.")).toBe(true);
  expect(plague("Burial pits filled across *Aster* as the plague peaked.")).toBe(true);
  expect(plague("A strange fever spread through the towns of *Aster*.")).toBe(true);
  expect(plague("*Aster* and *Brine* buried the dead after the outbreak.")).toBe(true);
  expect(plague("An epidemic reached *Aster* from across the sea.")).toBe(true);
  expect(plague("Cholera appeared in the camps of *Aster*.")).toBe(true);
  // Word-boundary cases: "sick" is a word but not inside "sickened" alone; "flu" must stand alone.
  expect(plague("The sick filled the streets of *Aster*.")).toBe(true);
  expect(plague("The cattle sickened near *Aster*.")).toBe(false);
  expect(plague("The influenza spread.")).toBe(false);
});

test("plague wording covers spreading but excludes cattle and other disasters", () => {
  const plague = (text: string) => isPlagueEvent({ type: DISASTER, text });
  expect(plague("The ships caught the fever and brought it home.")).toBe(true);
  expect(plague("A fever crossed into *Brine* with the traders.")).toBe(true);
  // Cattle plagues and sick herds are not human plagues.
  expect(plague("A cattle plague struck the herds of *Aster* near Ostra Vale.")).toBe(false);
  expect(plague("Cattle plague spread through the herds of *Brine*.")).toBe(false);
  expect(plague("The cattle plague reached Ostra Vale, and the herds sickened.")).toBe(false);
  // Other disasters do not mention sickness.
  expect(plague("An earthquake at Ostra Vale killed about 4,000 in *Aster*.")).toBe(false);
  expect(plague("A great wave struck the coast, and about 2,000 drowned.")).toBe(false);
  expect(plague("A wildfire burned the forests of *Aster*.")).toBe(false);
  expect(plague("")).toBe(false);
  // The same words under another event type never count.
  expect(isPlagueEvent({ type: 1, text: "A plague crossed into *Aster*." })).toBe(false);
});

// ---- Death tolls ----

test("death tolls are read from each wording the core uses", () => {
  const toll = (text: string) => plagueDeaths({ type: DISASTER, text });
  // Final reports (disasters.rs tell_end).
  expect(toll("Plague burned out after killing about 40 thousand people, most of them in *Aster*.")).toBe(40_000);
  expect(toll("Plague ended at last. *Aster* had lost about 1.2 million in all.")).toBe(1_200_000);
  expect(toll("After about 4,000 deaths, plague faded, and *Aster* counted its graves.")).toBe(4_000);
  // Plain counts without a scale word.
  expect(toll("The sickness took 4,000 deaths.")).toBe(4_000);
  expect(toll("Killing 2,500 people, the fever broke.")).toBe(2_500);
  expect(toll("The wave drowned 3,000 in the plague year.")).toBe(3_000);
  expect(toll("Aster caught plague and lost 1,500 dead.")).toBe(1_500);
  // The core's short count "about 800" reads without a scale word.
  expect(toll("About 800 died of plague.")).toBe(800);
});

test("a death toll needs plague wording to count, even with the words of a final report", () => {
  // "Aster lost 1,500 dead." reads like a toll but never says plague, sickness or fever.
  expect(plagueDeaths({ type: DISASTER, text: "Aster lost 1,500 dead." })).toBe(0);
});

test("peak reports are skipped because they repeat a growing count", () => {
  const toll = (text: string) => plagueDeaths({ type: DISASTER, text });
  expect(toll("Plague reached its height in *Aster*, with about 40 thousand dead.")).toBe(0);
  expect(toll("The dead of plague numbered about 40 thousand by now, mostly in *Aster*.")).toBe(0);
  expect(toll("Burial pits filled across *Aster* as plague peaked.")).toBe(0);
  expect(toll("Plague reached its height in *Aster*, with about 40 thousand dead, after killing about 12,000.")).toBe(0);
});

test("plague events that report no toll give zero, and so do non-plagues", () => {
  const toll = (text: string, type = DISASTER) => plagueDeaths({ type, text });
  expect(toll("Plague crossed into *Aster*.")).toBe(0);
  expect(toll("*Aster* caught plague, and the dead went into the ground.")).toBe(0);
  expect(toll("A fever crossed into *Brine* with the traders.")).toBe(0);
  expect(toll("Plague burned out after killing about 4 thousand people.", WAR)).toBe(0);
  expect(toll("Cattle plague struck the herds, killing about 4 thousand.")).toBe(0);
  expect(toll("Plague took about 0 people.")).toBe(0);
  expect(toll("Plague took about nobody.")).toBe(0);
});

test("thousands and millions scale, commas are ignored, and fractional counts round", () => {
  const toll = (text: string) => plagueDeaths({ type: DISASTER, text });
  expect(toll("Plague burned out after killing about 900 people.")).toBe(900);
  expect(toll("Plague burned out after killing about 1 thousand people.")).toBe(1_000);
  expect(toll("Plague burned out after killing about 1.5 thousand people.")).toBe(1_500);
  expect(toll("Plague burned out after killing about 2 million people.")).toBe(2_000_000);
  expect(toll("Plague burned out after killing about 0.25 million people.")).toBe(250_000);
  expect(toll("Plague killed 1,234,567 people.")).toBe(1_234_567);
  expect(toll("Plague killed about 40 Thousand people.")).toBe(40_000);
  expect(toll("Plague killed about 3 MILLION people.")).toBe(3_000_000);
  expect(toll("Plague killed 0.5 deaths.")).toBe(1);
  expect(toll("Plague killed about 1,200.6 deaths.")).toBe(1_201);
  // A scale word that is not "thousand" or "million" is not a multiplier.
  expect(toll("About 40 hundred died of plague.")).toBe(40);
});

// ---- Heat levels ----

test("heat levels run from none to the step count, with the maximum at the top", () => {
  expect(heatLevel(0, 100)).toBe(0);
  expect(heatLevel(10, 100)).toBe(1);
  expect(heatLevel(20, 100)).toBe(1);
  expect(heatLevel(21, 100)).toBe(2);
  expect(heatLevel(40, 100)).toBe(2);
  expect(heatLevel(60, 100)).toBe(3);
  expect(heatLevel(80, 100)).toBe(4);
  expect(heatLevel(81, 100)).toBe(5);
  expect(heatLevel(100, 100)).toBe(5);
  expect(heatLevel(1, 100)).toBe(1);
  // Above the stated maximum still caps at the top step.
  expect(heatLevel(500, 100)).toBe(5);
});

test("heat levels handle bad input and custom step counts", () => {
  expect(heatLevel(5, 0)).toBe(0);
  expect(heatLevel(5, -10)).toBe(0);
  expect(heatLevel(0, 0)).toBe(0);
  expect(heatLevel(-5, 100)).toBe(0);
  expect(heatLevel(Number.NaN, 100)).toBe(0);
  expect(heatLevel(50, Number.NaN)).toBe(0);
  expect(heatLevel(50, 100, 3)).toBe(2);
  expect(heatLevel(100, 100, 3)).toBe(3);
  expect(heatLevel(50, 100, 0)).toBe(1);
  expect(heatLevel(100, 100, 0)).toBe(1);
  expect(heatLevel(50, 100, 2.9)).toBe(1);
  expect(heatLevel(100, 100, 2.9)).toBe(2);
  // A missing step count falls back to the default instead of making every level NaN.
  expect(heatLevel(50, 100, Number.NaN)).toBe(3);
  expect(heatLevel(100, 100, Number.NaN)).toBe(HEAT_STEPS);
  expect(heatLevel(50, 100, Number.POSITIVE_INFINITY)).toBe(3);
  expect(heatLevel(100, 100, Number.NEGATIVE_INFINITY)).toBe(HEAT_STEPS);
});

// ---- War heatmap ----

test("an empty list or a world with no regions gives an empty heatmap", () => {
  const empty = warHeatmap([], regions);
  expect(empty.kind).toBe("wars");
  expect(empty.values).toBeInstanceOf(Uint32Array);
  expect([...empty.values]).toEqual([0, 0, 0, 0, 0]);
  expect(empty).toMatchObject({ max: 0, total: 0, matched: 0, counted: 0, firstYear: null, lastYear: null, spots: [] });
  const noRegions = warHeatmap([event(1)], []);
  expect(noRegions.values.length).toBe(1);
  expect(noRegions).toMatchObject({ max: 0, total: 0, matched: 1, counted: 0, firstYear: null, lastYear: null, spots: [] });
  expect(warHeatmap([], []).values.length).toBe(1);
});

test("wars add one per event to their region, and the sea stays cold", () => {
  const events = [
    event(1, { region: 1, year: 10 }),
    event(2, { region: 1, year: 30 }),
    event(3, { region: 2, year: 20 }),
    event(4, { region: 0, year: 15 }),   // sea: matched by kind, but adds no heat
    event(5, { region: 99, year: 16 }),  // not a region of this world
    event(6, { type: 1, region: 2 }),    // not a war
  ];
  const heat = warHeatmap(events, regions);
  expect([...heat.values]).toEqual([0, 2, 1, 0, 0]);
  expect(heat.matched).toBe(5);
  expect(heat.counted).toBe(3);
  expect(heat.total).toBe(3);
  expect(heat.max).toBe(2);
  expect(heat.firstYear).toBe(10);
  expect(heat.lastYear).toBe(30);
  expect(heat.spots).toEqual([
    { region: 1, name: "Ostra Vale", x: 10, y: 20, value: 2, share: 2 / 3, level: 5 },
    { region: 2, name: "Kestrel Coast", x: 30, y: 40, value: 1, share: 1 / 3, level: 3 },
  ]);
});

test("spots are hottest first and ties go to the lower region id", () => {
  const events = [
    event(1, { region: 3 }), event(2, { region: 3 }),
    event(3, { region: 2 }), event(4, { region: 4 }), event(5, { region: 2 }), event(6, { region: 4 }),
    event(7, { region: 1 }),
  ];
  const heat = warHeatmap(events, regions);
  expect(heat.spots.map((spot) => spot.region)).toEqual([2, 3, 4, 1]);
  expect(heat.spots.map((spot) => spot.value)).toEqual([2, 2, 2, 1]);
  expect(heat.total).toBe(7);
  expect(heat.spots.reduce((sum, spot) => sum + spot.share, 0)).toBeCloseTo(1);
});

test("events for a region the world does not know add nothing, even inside the array's range", () => {
  // Region ids 0, 1 and 5 only: region 3 is in range of the array but not a real region.
  const fewRegions = [region(0, "Sea", 0, 0), region(1, "Ostra Vale", 10, 20), region(5, "Nowhere", 1, 1)];
  const heat = warHeatmap([event(1, { region: 3 }), event(2, { region: 5 }), event(3, { region: 3 })], fewRegions);
  expect(heat.values.length).toBe(6);
  expect([...heat.values]).toEqual([0, 0, 0, 0, 0, 1]);
  expect(heat.matched).toBe(3);
  expect(heat.counted).toBe(1);
  expect(heat.total).toBe(1);
  expect(heat.max).toBe(1);
  expect(heat.spots.map((spot) => spot.region)).toEqual([5]);
  expect(heat.spots[0]).toMatchObject({ name: "Nowhere", x: 1, y: 1, value: 1, share: 1, level: 5 });
  expect(heat.firstYear).toBe(102);
  expect(heat.lastYear).toBe(102);
});

test("a war whose region is absent from the region list counts toward matched but adds no heat", () => {
  // Region -4 is negative and region 0 is the sea; neither can carry heat, though both are wars.
  const heat = warHeatmap([event(1, { region: 0 }), event(2, { region: -4 }), event(3, { region: 2 })], regions);
  expect(heat.matched).toBe(3);
  expect(heat.counted).toBe(1);
  expect(heat.total).toBe(1);
  expect(heat.values[0]).toBe(0);
  expect(heat.max).toBe(1);
  expect(heat.spots.map((spot) => spot.region)).toEqual([2]);
});

test("regions may be listed in any order or repeated; ids beyond the list grow the array", () => {
  const shuffled = [region(3, "High Marches", 50, 60), region(1, "Ostra Vale", 10, 20), region(1, "Ostra Vale", 10, 20)];
  const heat = warHeatmap([event(1, { region: 1 }), event(2, { region: 3 })], shuffled);
  expect(heat.values.length).toBe(4);
  expect(heat.spots.map((spot) => [spot.region, spot.value])).toEqual([[1, 1], [3, 1]]);
  expect(heat.spots[1]).toMatchObject({ name: "High Marches", x: 50, y: 60 });
});

// ---- Plague heatmap ----

test("plague heat adds the reported final toll per region and ignores arrivals and peaks", () => {
  const events = [
    event(1, { type: DISASTER, region: 2, year: 10, text: "Plague crossed into *Aster*." }),
    event(2, { type: DISASTER, region: 2, year: 12, text: "Plague reached its height in *Aster*, with about 9 thousand dead." }),
    event(3, { type: DISASTER, region: 2, year: 14, text: "Plague burned out after killing about 4 thousand people, most of them in *Aster*." }),
    event(4, { type: DISASTER, region: 1, year: 20, text: "After about 1.2 million deaths, plague faded, and *Brine* counted its graves." }),
    event(5, { type: DISASTER, region: 4, year: 30, text: "A cattle plague struck the herds of *Aster*." }),
    event(6, { type: WAR, region: 3, year: 40 }),
  ];
  const heat = plagueHeatmap(events, regions);
  expect(heat.kind).toBe("plague");
  expect([...heat.values]).toEqual([0, 1_200_000, 4_000, 0, 0]);
  expect(heat.matched).toBe(4);
  expect(heat.counted).toBe(2);
  expect(heat.total).toBe(1_204_000);
  expect(heat.max).toBe(1_200_000);
  expect(heat.firstYear).toBe(14);
  expect(heat.lastYear).toBe(20);
  expect(heat.spots.map((spot) => spot.region)).toEqual([1, 2]);
  expect(heat.spots[0]).toMatchObject({ name: "Ostra Vale", value: 1_200_000, level: 5 });
  expect(heat.spots[0]!.share).toBeCloseTo(1_200_000 / 1_204_000);
  expect(heat.spots[1]).toMatchObject({ name: "Kestrel Coast", value: 4_000, level: 1 });
  expect(heat.spots[1]!.share).toBeCloseTo(4_000 / 1_204_000);
});

test("tolls in the same region add up, and a peak report does not lower the total", () => {
  const events = [
    event(1, { type: DISASTER, region: 3, text: "Plague burned out after killing about 10 thousand people." }),
    event(2, { type: DISASTER, region: 3, text: "Plague ended at last. *Aster* had lost about 5 thousand in all." }),
    event(3, { type: DISASTER, region: 3, text: "The dead of plague numbered about 30 thousand by now." }),
  ];
  const heat = plagueHeatmap(events, regions);
  expect([...heat.values]).toEqual([0, 0, 0, 15_000, 0]);
  expect(heat.total).toBe(15_000);
  expect(heat.counted).toBe(2);
  expect(heat.matched).toBe(3);
  expect(heat.spots[0]).toMatchObject({ region: 3, value: 15_000, share: 1, level: 5 });
});

test("a plague with no toll or in the sea is matched but adds no heat", () => {
  const events = [
    event(1, { type: DISASTER, region: 1, text: "Plague crossed into *Aster*." }),
    event(2, { type: DISASTER, region: 0, text: "Plague burned out after killing about 4 thousand people." }),
    event(3, { type: DISASTER, region: 99, text: "Plague burned out after killing about 4 thousand people." }),
  ];
  const heat = plagueHeatmap(events, regions);
  expect(heat.matched).toBe(3);
  expect(heat.counted).toBe(0);
  expect(heat.total).toBe(0);
  expect(heat.max).toBe(0);
  expect(heat.firstYear).toBeNull();
  expect(heat.lastYear).toBeNull();
  expect(heat.spots).toEqual([]);
  expect([...heat.values]).toEqual([0, 0, 0, 0, 0]);
});

test("plague first and last years follow counted events only, across BCE and CE", () => {
  const events = [
    event(1, { type: DISASTER, region: 1, year: -500, text: "Plague crossed into *Aster*." }),
    event(2, { type: DISASTER, region: 1, year: -200, text: "Plague burned out after killing about 1 thousand people." }),
    event(3, { type: DISASTER, region: 1, year: 300, text: "Plague ended at last. *Aster* had lost about 2 thousand in all." }),
    event(4, { type: DISASTER, region: 2, year: 900, text: "Plague reached its height in *Brine*, with about 9 thousand dead." }),
  ];
  const heat = plagueHeatmap(events, regions);
  expect(heat.firstYear).toBe(-200);
  expect(heat.lastYear).toBe(300);
});

// ---- Combined and metadata ----

test("eventHeatmaps builds both maps from the same list", () => {
  const events = [
    event(1, { type: WAR, region: 1 }),
    event(2, { type: WAR, region: 1 }),
    event(3, { type: WAR, region: 3 }),
    event(4, { type: DISASTER, region: 3, text: "Plague burned out after killing about 5 thousand people." }),
    event(5, { type: DISASTER, region: 4, text: "Plague ended at last. *Aster* had lost about 5 thousand in all." }),
  ];
  const both = eventHeatmaps(events, regions);
  expect(both.wars).toEqual(warHeatmap(events, regions));
  expect(both.plague).toEqual(plagueHeatmap(events, regions));
  expect(both.wars.spots.map((spot) => spot.region)).toEqual([1, 3]);
  expect(both.plague.spots.map((spot) => spot.region)).toEqual([3, 4]);
  expect(both.plague.spots.map((spot) => spot.value)).toEqual([5_000, 5_000]);
  expect(both.plague.spots.map((spot) => spot.region)).toEqual([3, 4]);
});

test("the heatmap metadata names both kinds", () => {
  expect([...HEAT_KINDS]).toEqual(["wars", "plague"]);
  expect(Object.keys(HEAT_TITLE).sort()).toEqual(["plague", "wars"]);
  expect(HEAT_TITLE.wars).toMatch(/war/i);
  expect(HEAT_TITLE.plague).toMatch(/plague/i);
  expect(HEAT_STEPS).toBe(5);
  expect(WAR).toBe(0);
  expect(DISASTER).toBe(6);
});

test("a war and a plague in the same region land on separate maps", () => {
  const events = [
    event(1, { type: WAR, region: 2 }),
    event(2, { type: DISASTER, region: 2, text: "Plague burned out after killing about 300 people." }),
  ];
  const both = eventHeatmaps(events, regions);
  expect([...both.wars.values]).toEqual([0, 0, 1, 0, 0]);
  expect([...both.plague.values]).toEqual([0, 0, 300, 0, 0]);
  expect(both.wars.matched).toBe(1);
  expect(both.plague.matched).toBe(1);
});
