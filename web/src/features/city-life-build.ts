import type { CityDetail, Settlement } from "../contract";
import type { Store } from "../store";
import { factOf } from "./city-life-facts";
import { hash } from "./city-life-hash";
import { aDay, commonNames, customs, diary, dressAndPets, letters, lifeExpectancy, meals, rights, traveler, workAndSchool } from "./city-life-world";
import { buildPerson, familyShop, holidays, kindnesses, oneStreet, remembered, witnesses } from "./city-life-person";
import type { Foreign, Item, Life, Link, Pick, Section, TownContext } from "./city-life-types";

/** All the text of a town's ordinary life for one meeting. Same context and pick, same text. */
export function buildLife(ctx: TownContext, pickOf: Pick): Life {
  const person = buildPerson(ctx, pickOf);
  const at = person.year;
  const all: [string, string, Item[]][] = [
    ["day", "A day in the life", aDay(ctx)],
    ["meals", "Meals", meals(ctx)],
    ["dress", "Dress and pets", dressAndPets(ctx)],
    ["customs", "Weddings, funerals, coming of age", customs(ctx)],
    ["holidays", "Holidays from real events", holidays(ctx, at)],
    ["work", "School and work", workAndSchool(ctx)],
    ["rights", "Women and bondage", rights(ctx)],
    ["years", "How long people live", lifeExpectancy(ctx)],
    ["names", "Common names", commonNames(ctx)],
    ["street", "One street", oneStreet(ctx, at)],
    ["witness", "Heard at the time", witnesses(ctx, at)],
    ["old", "Old memories", remembered(ctx, at)],
    ["shop", "A family shop", familyShop(ctx, at)],
    ["diary", "A farmer's year", diary(ctx, at)],
    ["letters", "Letters", letters(ctx, at)],
    ["traveler", "A traveler's account", traveler(ctx, at)],
    ["kind", "Small kindnesses", kindnesses(ctx, at)],
  ];
  const sections: Section[] = all.filter(([, , items]) => items.length > 0).map(([key, title, items]) => ({ key, title, items }));
  return { person, sections };
}

/** The year a meeting happens in unless the visitor chooses one: now, in steps of ten years so the text stays put. */
export function meetingYear(nowYear: number, endedYear: number | null, foundedYear: number): number {
  if (endedYear !== null) return Math.min(endedYear, Math.max(foundedYear + 1, endedYear - 1));
  return Math.min(nowYear, Math.max(foundedYear + 1, Math.min(nowYear, Math.floor(nowYear / 10) * 10)));
}

/** Everything a town knows, taken from what the page already holds. */
export function townContext(store: Store, s: Settlement, detail: CityDetail, width: number, at: number): TownContext {
  const civ = store.civs.get(s.civ);
  const culture = (store.folks.get(detail.folk)?.culture ?? store.folks.get(civ?.folk ?? 0)?.culture ?? hash(s.civ, 1) % 18);
  const facts = detail.events.map((id) => store.event(id)).filter((event) => event !== undefined).map(factOf).sort((a, b) => a.year - b.year || a.id - b.id);
  const owners = detail.owners.map((owner, index) => {
    const holder = store.civs.get(owner.civ);
    return {
      civ: owner.civ,
      name: holder?.name ?? "an older realm",
      from: index === 0 ? Math.min(owner.sinceYear, s.foundedYear) : owner.sinceYear,
      to: detail.owners[index + 1]?.sinceYear ?? s.endedYear,
      gone: holder?.endedYear != null,
    };
  });
  return {
    id: s.id, name: s.name, civId: s.civ, civName: civ?.name ?? "no one", civAge: Math.max(0, Math.min(7, civ?.age ?? 0)), government: civ?.government ?? 0, culture,
    biome: detail.biome, river: detail.river, coast: detail.coast, goods: detail.goods, size: s.size, population: s.population,
    foundedYear: s.foundedYear, endedYear: s.endedYear, nowYear: s.endedYear ?? at, formerNames: s.formerNames, owners, facts,
    populationHistory: detail.populationHistory, life: null, lifeYear: at, foreignLife: null, foreign: nearestForeign(store, s, width), link: routeLink(store, s, at),
  };
}

/** The nearest living town of another realm, going round the world's edge. */
function nearestForeign(store: Store, s: Settlement, width: number): Foreign | null {
  let best: { settlement: Settlement; distance: number } | null = null;
  for (const other of store.settlements.values()) {
    if (other.civ === s.civ || other.endedYear !== null || other.id === s.id) continue;
    const civ = store.civs.get(other.civ);
    if (!civ || civ.endedYear !== null) continue;
    const dx = Math.abs(other.x - s.x);
    const distance = Math.hypot(Math.min(dx, width - dx), other.y - s.y);
    if (!best || distance < best.distance || (distance === best.distance && other.id < best.settlement.id)) best = { settlement: other, distance };
  }
  if (!best) return null;
  const civ = store.civs.get(best.settlement.civ)!;
  const culture = store.folks.get(civ.folk)?.culture ?? hash(civ.id, 1) % 18;
  return { town: best.settlement.name, civName: civ.name, civId: civ.id, culture, civAge: civ.age, government: civ.government };
}

/** A route that joins this town to another, open in the given year. */
function routeLink(store: Store, s: Settlement, at: number): Link | null {
  let found: { id: number; kind: number; opened: number; other: Settlement } | null = null;
  for (const route of store.routes.values()) {
    if (route.from !== s.id && route.to !== s.id) continue;
    if (route.openedYear > at || (route.closedYear !== null && route.closedYear <= at)) continue;
    const other = store.settlements.get(route.from === s.id ? route.to : route.from);
    if (!other || other.id === s.id || (found && found.id < route.id)) continue;
    found = { id: route.id, kind: route.kind, opened: route.openedYear, other };
  }
  if (!found) return null;
  const civ = store.civs.get(found.other.civ);
  const culture = store.folks.get(civ?.folk ?? 0)?.culture ?? hash(found.other.civ, 1) % 18;
  let news: string | null = null;
  for (let i = store.events.length - 1; i >= 0 && news === null; i--) {
    const event = store.events[i]!;
    if (event.year <= at && event.region === found.other.region && event.year > at - 60) news = event.text.replaceAll("*", "");
  }
  return { town: found.other.name, civName: civ?.name ?? "another realm", culture, kind: found.kind, openedYear: found.opened, news };
}
