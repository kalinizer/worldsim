import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { factsUntil, tagOf, type Fact, type Tag } from "../src/features/city-life-facts";
import { buildLife, meetingYear } from "../src/features/city-life-build";
import { jobOf } from "../src/features/city-life-person";
import { jobChanges, jobsOf, lifeAt } from "../src/features/city-life-base";
import { popularNames } from "../src/features/city-life-names";
import type { Livelihood } from "../src/contract";
import type { Item, Life, TownContext } from "../src/features/city-life-types";

const fact = (id: number, tag: Tag, year: number, text: string): Fact => ({ id, tag, year, major: true, text });

const FACTS: Fact[] = [
  fact(1, "founding", -800, "Settlers raised the first huts of Ostrava."),
  fact(2, "plague", -420, "The Grey Cough reached Ostrava, and the dead went into the ground."),
  fact(3, "famine", -300, "The harvest failed in Ostrava, and the people went hungry."),
  fact(4, "sack", -120, "Soldiers of Verran sacked Ostrava."),
  fact(5, "victory", 60, "Ostrava won the battle of the ford."),
  fact(6, "plague", 310, "The Grey Cough burned out after killing 4,000 people."),
  fact(7, "flood", 520, "The river rose over Ostrava and drowned 300."),
  fact(8, "peace", 700, "After 6 years of war, Ostrava and Verran made peace."),
];

const LIFE: Livelihood = {
  lifeExpectancy: 41, lifeHistory: [30, 31, 32, 22, 30, 33, 34, 35, 38, 41], schooling: 0.3, womenRights: 2, bondage: 0, bondageEnded: 700, childWorkBanned: null, workHours: 62, staple: "rice",
};

const base: TownContext = {
  id: 12, name: "Ostrava", civId: 3, civName: "Verlund", civAge: 2, government: 1, culture: 0, biome: 2, river: true, coast: false, goods: ["Grain", "Salt"], size: 3, population: 2000,
  foundedYear: -800, endedYear: null, nowYear: 900, formerNames: ["Ostra"],
  owners: [{ civ: 3, name: "Verlund", from: -800, to: -120, gone: false }, { civ: 5, name: "Kharan", from: -120, to: null, gone: true }],
  facts: FACTS, populationHistory: [100, 300, 900, 2000], life: LIFE, lifeYear: 900, foreignLife: { ...LIFE, womenRights: 4, bondage: 3, bondageEnded: null },
  foreign: { town: "Calona", civName: "Sefar", civId: 9, culture: 1, civAge: 3, government: 2 },
  link: { town: "Calona", civName: "Sefar", culture: 1, kind: 0, openedYear: 100, news: "A great fire burned in Calona." },
};

const make = (over: Partial<TownContext> = {}): TownContext => ({ ...base, ...over });
const texts = (life: Life): string[] => [...life.person.story, ...life.sections.flatMap((section) => section.items.filter((item): item is Exclude<Item, { kind: "label" }> => item.kind !== "label" && item.kind !== "spark").map((item) => item.text))];

describe("reading events", () => {
  it("tags the core's wording", () => {
    const tag = (type: number, text: string) => tagOf({ type, text });
    expect(tag(6, "*The Grey Cough* crossed into *Verlund*.")).toBe("plague");
    expect(tag(6, "The dead of the Grey Cough numbered 400 by now.")).toBe("plague");
    expect(tag(6, "An earthquake shook the coast, and 300 died in *Verlund*.")).toBe("quake");
    expect(tag(6, "A great wave struck the coast at Ostrava.")).toBe("flood");
    expect(tag(0, "*Verlund* sacked *Ostrava*.")).toBe("sack");
    expect(tag(0, "*Verlund* declared war on *Kharan*.")).toBe("war");
    expect(tag(2, "After 5 years of war, *A* and *B* made peace.")).toBe("peace");
    expect(tag(0, "Soldiers of the sick king died in the field.")).toBe("war");
  });
});

describe("a person of a town", () => {
  it("is the same for the same town, pick and year", () => {
    expect(buildLife(make(), { nth: 0, year: 900 })).toEqual(buildLife(make(), { nth: 0, year: 900 }));
  });

  it("differs from person to person and from year to year", () => {
    const a = buildLife(make(), { nth: 0, year: 900 }).person;
    const b = buildLife(make(), { nth: 1, year: 900 }).person;
    const c = buildLife(make(), { nth: 0, year: 520 }).person;
    expect(a.story.join()).not.toBe(b.story.join());
    expect(a.story.join()).not.toBe(c.story.join());
  });

  it("lives through real events only", () => {
    const person = buildLife(make(), { nth: 2, year: 330 }).person;
    for (const f of person.facts) expect(f.year).toBeLessThanOrEqual(330);
    const joined = person.story.join(" ");
    expect(joined).not.toMatch(/\b(700|900) CE/);
    expect(person.facts.length).toBeGreaterThan(0);
  });

  it("tells a quiet life when nothing happened", () => {
    const quiet = buildLife(make({ facts: [] }), { nth: 0, year: 100 });
    expect(quiet.person.facts).toHaveLength(0);
    expect(quiet.person.story.length).toBeGreaterThanOrEqual(3);
  });

  it("notices a change of ruler between birth and now", () => {
    const people = Array.from({ length: 30 }, (_, nth) => buildLife(make(), { nth, year: -100 }).person.story[0]!);
    expect(people.some((line) => line.includes("belonged to Verlund"))).toBe(true);
  });

  it("stays inside the town's years", () => {
    const ended = make({ endedYear: 100, nowYear: 100 });
    expect(buildLife(ended, { nth: 0, year: 900 }).person.year).toBeLessThanOrEqual(100);
    expect(meetingYear(500, 100, -800)).toBeLessThan(100);
    expect(meetingYear(-795, null, -800)).toBe(-799);
  });
});

describe("culture and age", () => {
  it("gives every culture its own customs, names and foods", () => {
    const weddings = new Set<string>();
    const names = new Set<string>();
    const dishes = new Set<string>();
    for (let culture = 0; culture < 18; culture++) {
      const life = buildLife(make({ culture }), { nth: 0, year: 900 });
      weddings.add(JSON.stringify(life.sections.find((s) => s.key === "customs")!.items));
      dishes.add(JSON.stringify(life.sections.find((s) => s.key === "meals")!.items));
      names.add(life.person.name);
    }
    expect(weddings.size).toBe(18);
    expect(dishes.size).toBe(18);
    expect(names.size).toBeGreaterThanOrEqual(15);
  });

  it("changes ordinary life with the age", () => {
    const days = new Set<string>();
    for (let civAge = 0; civAge <= 7; civAge++) days.add(JSON.stringify(buildLife(make({ civAge }), { nth: 0, year: 900 }).sections[0]!.items));
    expect(days.size).toBe(8);
  });

  it("changes the common names from era to era", () => {
    const eras = new Set(Array.from({ length: 6 }, (_, i) => popularNames(2, i * 140).join()));
    expect(eras.size).toBeGreaterThanOrEqual(5);
    expect(popularNames(2, 10)).toEqual(popularNames(2, 10));
  });

  it("lets jobs appear and vanish", () => {
    const early = { civAge: 1, river: true, coast: true, goods: [] as string[] };
    const late = { ...early, civAge: 6 };
    expect(jobsOf(early)).toContain("flint knapper");
    expect(jobsOf(late)).not.toContain("flint knapper");
    expect(jobChanges(late).gone).toContain("lamplighter");
    expect(jobChanges(late).fresh).toContain("drone pilot");
    expect(jobsOf({ ...early, goods: ["Fish"] })).toContain("fisher");
  });

  it("shows rights, bondage, schools and hours exactly as the core reports them", () => {
    const dump = (life: Partial<Livelihood>) => JSON.stringify(buildLife(make({ civAge: 4, life: { ...LIFE, ...life } }), { nth: 0, year: 900 }).sections);
    expect(dump({ womenRights: 0 })).not.toBe(dump({ womenRights: 5 }));
    expect(dump({ bondage: 3, bondageEnded: null })).toContain("bought and sold");
    expect(dump({ bondage: 0, bondageEnded: 700 })).toContain("ended here in 700 CE");
    expect(dump({ bondage: 0, bondageEnded: null })).toContain("No one is held in bondage");
    expect(dump({ schooling: 0.97 })).toContain("Nearly every child");
    expect(dump({ workHours: 40 })).toContain("40 hours");
    expect(dump({ childWorkBanned: 850 })).toContain("barred from factory work since 850 CE");
    expect(dump({ childWorkBanned: null })).toContain("No law yet bars children");
    expect(dump({})).toContain("more say");
  });

  it("says nothing about rights or life until the core has answered", () => {
    const keys = buildLife(make({ life: null, foreignLife: null }), { nth: 0, year: 900 }).sections.map((section) => section.key);
    expect(keys).not.toContain("rights");
    expect(keys).not.toContain("years");
  });
});

describe("never guesses what the core has not said", () => {
  it("leaves out schooling, hours, child work, rights and years without life", () => {
    const life = buildLife(make({ life: null, foreignLife: null }), { nth: 0, year: 900 });
    const items = life.sections.flatMap((section) => section.items);
    const labels = items.filter((item) => item.kind === "label").map((item) => item.text);
    expect(labels).not.toContain("School");
    expect(labels).not.toContain("Hours of work");
    expect(labels).not.toContain("Children and work");
    expect(labels.some((label) => label.startsWith("Women, in"))).toBe(false);
    expect(labels.some((label) => label.startsWith("Bondage, in"))).toBe(false);
    expect(items.some((item) => item.kind !== "label" && item.text.includes("years of life"))).toBe(false);
  });

  it("dates rights by the year the core's record is for, not by the page's clock", () => {
    const life = buildLife(make({ nowYear: 900, lifeYear: 870 }), { nth: 0, year: 900 });
    const rights = JSON.stringify(life.sections.find((section) => section.key === "rights")!.items);
    expect(rights).toContain("870 CE");
    expect(rights).not.toContain("900 CE");
  });

  it("calls a child a schoolchild only when the core says most go to school", () => {
    expect(jobOf(make({ life: { ...LIFE, schooling: 0.2 } }), 8, 3)).toBe("a child");
    expect(jobOf(make({ life: { ...LIFE, schooling: 0.9 } }), 8, 3)).toBe("a schoolchild");
  });
});

describe("life expectancy", () => {
  it("is read from the core's record, with the dips in it", () => {
    const ctx = make();
    expect(lifeAt(ctx, 900)).toBe(41);
    expect(lifeAt(ctx, 870)).toBe(34);
    expect(lifeAt(ctx, 900 - 60)).toBe(22);
    expect(lifeAt(ctx, 0)).toBeNull();
    expect(lifeAt(make({ life: null }), 900)).toBeNull();
    const years = buildLife(ctx, { nth: 0, year: 900 }).sections.find((section) => section.key === "years")!;
    expect(years.items.some((item) => item.kind === "spark")).toBe(true);
    expect(JSON.stringify(years.items)).toContain("41 years");
    expect(JSON.stringify(years.items)).toContain("lowest, at about 22");
  });
});

describe("the panel", () => {
  it("never repeats a line in one panel and never uses a dash for a pause", () => {
    for (let culture = 0; culture < 18; culture++) {
      for (const civAge of [0, 2, 4, 6]) {
        const life = buildLife(make({ culture, civAge, id: culture * 3 + civAge }), { nth: culture, year: 900 });
        const lines = texts(life);
        const dup = lines.filter((line, i) => lines.indexOf(line) !== i);
        expect(dup, `repeat in culture ${culture} age ${civAge}`).toEqual([]);
        for (const line of lines) expect(line, line).not.toMatch(/[—–]|\{|\}|undefined|NaN/);
        expect(life.person.name).toMatch(/^[A-Z]/);
      }
    }
  });

  it("leaves out what the town has not got", () => {
    const keys = (ctx: TownContext, year = 900) => buildLife(ctx, { nth: 0, year }).sections.map((s) => s.key);
    expect(keys(make({ link: null }))).not.toContain("letters");
    expect(keys(make({ foreign: null }))).not.toContain("traveler");
    expect(keys(make({ nowYear: -780, foundedYear: -800, facts: [] }), -780)).not.toContain("shop");
    expect(keys(make({ owners: [{ civ: 3, name: "Verlund", from: -800, to: null, gone: false }], formerNames: [] }))).not.toContain("old");
    expect(keys(make())).toContain("shop");
  });

  it("finds witnesses, holidays and kindnesses from the town's own events", () => {
    const life = buildLife(make(), { nth: 0, year: 900 });
    const dump = JSON.stringify(life.sections);
    expect(dump).toContain("Grey Cough");
    expect(life.sections.find((s) => s.key === "holidays")!.items.length).toBeGreaterThan(2);
    expect(life.sections.find((s) => s.key === "kind")!.items.length).toBeGreaterThan(1);
    expect(life.sections.find((s) => s.key === "shop")!.items[0]).toMatchObject({ kind: "p" });
  });

  it("does not use chance or the clock", () => {
    for (const file of ["base", "build", "person", "world", "names", "hash", "facts"]) {
      const source = readFileSync(`src/features/city-life-${file}.ts`, "utf8");
      expect(source).not.toMatch(/Math\.random|Date\.now|new Date|performance\.now/);
    }
  });

  it("filters facts by year", () => {
    expect(factsUntil(FACTS, 0).every((f) => f.year <= 0)).toBe(true);
  });
});
