import type { Civ, CivDetail, HistoryEvent, Relation } from "../contract";
import { TRADITIONS } from "../map/deep/traditions";
import type { Store } from "../store";
import { blocsOf, formatWealth, lifespan, subjectsOf, wealthOf } from "../ui/facts";
import { AGES, GOVERNMENTS, PATHS, RELATIONS, STAGES, formatPeople, plural } from "../ui/text";
import { formatYear } from "../year";

/** Pure helpers for putting two civilizations side by side. No DOM and no clock: the same store gives the same table. */

export const UNKNOWN = "—";

export type CompareSection = "realm" | "people" | "life" | "history";
export type CompareWinner = "a" | "b" | "tie" | null;

export const SECTION_ORDER: readonly CompareSection[] = ["realm", "people", "life", "history"];

export const SECTION_TITLES: Readonly<Record<CompareSection, string>> = {
  realm: "Realm",
  people: "People",
  life: "Everyday life",
  history: "History",
};

export interface CompareRow {
  key: string;
  section: CompareSection;
  label: string;
  /** The value shown under the first and second realm. */
  a: string;
  b: string;
  /** Numbers behind the text where the row has a comparable quantity, otherwise null. */
  aValue: number | null;
  bValue: number | null;
  /** Which side is ahead where one direction is plainly better. Null when the row is descriptive or incomplete. */
  winner: CompareWinner;
  /** True when both rows carry numeric values, for right-aligned table cells. */
  numeric: boolean;
}

export interface CompareSectionView {
  key: CompareSection;
  title: string;
  rows: CompareRow[];
}

/** How the two realms stand with each other. */
export interface HeadToHead {
  /** True when both columns are the same civilization. */
  same: boolean;
  /** A status code from the contract, or null when neither detail has loaded. */
  status: number | null;
  label: string;
  note: string;
  sinceYear: number | null;
  /** Wars in the chronicle in which both realms took part. */
  wars: number;
  lastWar: HistoryEvent | null;
}

/** One decade of two population records, oldest first. Missing decades are null. */
export interface PopulationPoint {
  /** Decades before each realm's latest reading: 0 is its latest year. */
  ago: number;
  a: number | null;
  b: number | null;
}

export interface CompareScore {
  a: number;
  b: number;
  tie: number;
}

export interface CivComparison {
  a: Civ;
  b: Civ;
  aDetail: CivDetail | null;
  bDetail: CivDetail | null;
  rows: CompareRow[];
  sections: CompareSectionView[];
  headToHead: HeadToHead;
  population: PopulationPoint[];
  /** Length of the aligned population table in years. */
  populationYears: number;
  score: CompareScore;
  /** One plain sentence about who is ahead, for the top of the panel. */
  summary: string;
}

const BONDAGE_LABELS = ["None", "Debt bondage", "Serfdom", "Slavery legal"] as const;

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
const stripMarks = (text: string): string => text.replaceAll("*", "");

function signedPercent(rate: number): string {
  const rounded = Math.round(rate * 1000) / 10;
  const sign = rounded > 0 ? "+" : rounded < 0 ? "−" : "";
  return `${sign}${Math.abs(rounded).toFixed(1)}%`;
}

function makeRow(
  section: CompareSection,
  key: string,
  label: string,
  a: string,
  b: string,
  aValue: number | null = null,
  bValue: number | null = null,
  direction: -1 | 0 | 1 = 0,
): CompareRow {
  let winner: CompareWinner = null;
  if (direction !== 0 && aValue !== null && bValue !== null) {
    winner = aValue === bValue ? "tie" : (aValue > bValue) === (direction > 0) ? "a" : "b";
  }
  return { key, section, label, a, b, aValue, bValue, winner, numeric: aValue !== null || bValue !== null };
}

/** Living realms past the tribe stage, most people first, then dead ones, most recently ended first. */
export function comparableCivs(store: Store): Civ[] {
  const all = [...store.civs.values()].filter((civ) => civ.id !== 0 && civ.name.trim() !== "");
  all.sort((x, y) => {
    const xDead = x.endedYear === null ? 0 : 1;
    const yDead = y.endedYear === null ? 0 : 1;
    if (xDead !== yDead) return xDead - yDead;
    if (xDead === 0) return y.population - x.population || x.id - y.id;
    return (y.endedYear ?? 0) - (x.endedYear ?? 0) || x.id - y.id;
  });
  return all;
}

/** The two realms to open a fresh comparison with, or null when the world has fewer than two. */
export function suggestPair(store: Store): [number, number] | null {
  const choices = comparableCivs(store);
  if (choices.length < 2) return null;
  return [choices[0]!.id, choices[1]!.id];
}

/** The best other realm to put beside this one: the largest still standing, else the latest to fall. */
export function suggestOpponent(store: Store, civId: number): number | null {
  const other = comparableCivs(store).find((civ) => civ.id !== civId);
  return other?.id ?? null;
}

/** A living realm's place by population among the living realms, or null for tribes and the dead. */
export function populationRank(store: Store, civ: Civ): { rank: number; of: number } | null {
  if (civ.endedYear !== null) return null;
  const realms = store.realms();
  if (!realms.some((one) => one.id === civ.id)) return null;
  const rank = 1 + realms.filter((one) => one.population > civ.population || (one.population === civ.population && one.id < civ.id)).length;
  return { rank, of: realms.length };
}

/** The population values shown for a realm, oldest first. Living realms get this year's count at the end. */
export function populationValues(civ: Civ, detail: CivDetail | null): number[] | null {
  if (!detail) return null;
  const values = [...detail.populationHistory];
  if (civ.endedYear === null) values.push(civ.population);
  return values;
}

/** Aligns two histories by decades before each latest reading, oldest first. */
export function alignSeries(a: readonly number[] | null, b: readonly number[] | null): PopulationPoint[] {
  if (!a && !b) return [];
  const aValues = a ?? [];
  const bValues = b ?? [];
  const length = Math.max(aValues.length, bValues.length);
  const points: PopulationPoint[] = [];
  for (let ago = length - 1; ago >= 0; ago--) {
    const aValue = aValues[aValues.length - 1 - ago] ?? null;
    const bValue = bValues[bValues.length - 1 - ago] ?? null;
    if (aValue === null && bValue === null) continue;
    points.push({ ago, a: aValue, b: bValue });
  }
  return points;
}

export function alignPopulation(a: Civ, aDetail: CivDetail | null, b: Civ, bDetail: CivDetail | null): PopulationPoint[] {
  return alignSeries(populationValues(a, aDetail), populationValues(b, bDetail));
}

function findRelation(otherId: number, detail: CivDetail | null): Relation | null {
  if (!detail) return null;
  for (const relation of detail.relations) if (relation.civ === otherId) return relation;
  return null;
}

interface HistoryStats {
  a: number;
  b: number;
  wars: number;
  lastWar: HistoryEvent | null;
}

/** Counts major events for both sides and wars shared by both, in one pass over the chronicle. */
function historyStats(events: readonly HistoryEvent[], aId: number, bId: number): HistoryStats {
  const same = aId === bId;
  let a = 0;
  let b = 0;
  let wars = 0;
  let lastWar: HistoryEvent | null = null;
  for (const event of events) {
    const hasA = event.civs.includes(aId);
    const hasB = same ? hasA : event.civs.includes(bId);
    if (event.major) {
      if (hasA) a++;
      if (hasB) b++;
    }
    if (!same && event.type === 0 && hasA && hasB) {
      wars++;
      if (!lastWar || event.year > lastWar.year || (event.year === lastWar.year && event.id > lastWar.id)) lastWar = event;
    }
  }
  return { a, b, wars, lastWar };
}

export function headToHead(
  store: Store,
  a: Civ,
  b: Civ,
  aDetail: CivDetail | null,
  bDetail: CivDetail | null,
): HeadToHead {
  const stats = historyStats(store.events, a.id, b.id);
  const same = a.id === b.id;
  if (same) {
    return { same, status: null, label: "Same realm", note: "", sinceYear: null, wars: 0, lastWar: null };
  }
  const relation = findRelation(b.id, aDetail) ?? findRelation(a.id, bDetail);
  let status: number | null;
  let label: string;
  let note: string;
  let sinceYear: number | null;
  if (relation) {
    status = relation.status;
    label = RELATIONS[relation.status] ?? "Neutral";
    note = relation.note;
    sinceYear = relation.sinceYear;
  } else if (aDetail || bDetail) {
    status = 0;
    label = RELATIONS[0] ?? "Neutral";
    note = "No contact recorded.";
    sinceYear = null;
  } else {
    status = null;
    label = UNKNOWN;
    note = "";
    sinceYear = null;
  }
  return { same, status, label, note, sinceYear, wars: stats.wars, lastWar: stats.lastWar };
}

function peakPeople(civ: Civ, detail: CivDetail | null): number | null {
  if (!detail) return null;
  let peak = 0;
  for (const value of detail.populationHistory) if (value > peak) peak = value;
  if (civ.endedYear === null && civ.population > peak) peak = civ.population;
  return peak;
}

/** Builds the whole side-by-side table from what the store holds and the two optional details. */
export function compareCivs(
  store: Store,
  a: Civ,
  b: Civ,
  aDetail: CivDetail | null = null,
  bDetail: CivDetail | null = null,
): CivComparison {
  const rows: CompareRow[] = [];
  const add = (...args: Parameters<typeof makeRow>): void => {
    rows.push(makeRow(...args));
  };

  // ---- Realm ----
  const statusText = (civ: Civ): string => (civ.endedYear === null ? "Living" : `Ended ${formatYear(civ.endedYear)}`);
  add("realm", "status", "Status", statusText(a), statusText(b));

  add(
    "realm", "age", "Age",
    AGES[a.age] ?? "Unknown", AGES[b.age] ?? "Unknown",
    a.age, b.age, 1,
  );
  add(
    "realm", "stage", "Stage",
    STAGES[a.stage] ?? "Tribe", STAGES[b.stage] ?? "Tribe",
    a.stage, b.stage, 1,
  );
  const governmentText = (civ: Civ): string =>
    civ.stage > 0 || civ.government > 0 ? (GOVERNMENTS[civ.government] ?? UNKNOWN) : "None";
  add("realm", "government", "Government", governmentText(a), governmentText(b));

  add(
    "realm", "founded", "Founded",
    formatYear(a.foundedYear), formatYear(b.foundedYear),
    a.foundedYear, b.foundedYear, 0,
  );
  const aLife = lifespan(a, store.year);
  const bLife = lifespan(b, store.year);
  add(
    "realm", "years", "Years",
    plural(aLife.years, "year"), plural(bLife.years, "year"),
    aLife.years, bLife.years, 0,
  );
  const capitalName = (civ: Civ): string => store.settlements.get(civ.capital)?.name ?? "None";
  add("realm", "capital", "Capital", capitalName(a), capitalName(b));

  const rulerName = (civ: Civ): string => {
    if (civ.endedYear !== null) return "None";
    const ruler = civ.ruler ? store.persons.get(civ.ruler) : undefined;
    if (!ruler) return "None";
    return ruler.house ? `${ruler.name} of ${ruler.house}` : ruler.name;
  };
  add("realm", "ruler", "Ruler", rulerName(a), rulerName(b));

  const faithName = (civ: Civ): string => (civ.faith ? (store.faiths.get(civ.faith)?.name ?? UNKNOWN) : "None");
  add("realm", "faith", "State faith", faithName(a), faithName(b));

  const folkName = (civ: Civ): string => (civ.folk ? (store.folks.get(civ.folk)?.name ?? UNKNOWN) : "None");
  add("realm", "folk", "People", folkName(a), folkName(b));

  const traditionName = (civ: Civ): string => {
    const folk = store.folks.get(civ.folk);
    if (!folk) return "None";
    return TRADITIONS[folk.culture]?.name ?? UNKNOWN;
  };
  add("realm", "tradition", "Builds with", traditionName(a), traditionName(b));

  const pathName = (civ: Civ): string => PATHS[civ.path] || "None";
  add("realm", "path", "Tech path", pathName(a), pathName(b));

  const aWealth = wealthOf(store, a);
  const bWealth = wealthOf(store, b);
  add(
    "realm", "wealth", "Wealth per head",
    aWealth ? formatWealth(aWealth.value) : "None", bWealth ? formatWealth(bWealth.value) : "None",
    aWealth?.value ?? null, bWealth?.value ?? null, 1,
  );
  add(
    "realm", "golden", "Golden age",
    a.golden ? "Yes" : "No", b.golden ? "Yes" : "No",
    a.golden ? 1 : 0, b.golden ? 1 : 0, 1,
  );

  const sovereignty = (civ: Civ): string => {
    const lord = civ.overlord ? store.civs.get(civ.overlord) : undefined;
    return lord ? `Colony of ${lord.name}` : "Independent";
  };
  add("realm", "sovereignty", "Sovereignty", sovereignty(a), sovereignty(b));

  const blocs = (civ: Civ): string => {
    const names = blocsOf(store, civ).map((bloc) => bloc.name);
    return names.length > 0 ? names.join(", ") : "None";
  };
  add("realm", "blocs", "Blocs", blocs(a), blocs(b));

  const aSubjects = subjectsOf(store, a);
  const bSubjects = subjectsOf(store, b);
  const subjectNames = (list: readonly Civ[]): string => (list.length > 0 ? list.map((one) => one.name).join(", ") : "None");
  add(
    "realm", "subjects", "Subjects",
    subjectNames(aSubjects), subjectNames(bSubjects),
    aSubjects.length, bSubjects.length, 0,
  );

  // ---- People ----
  const livingText = (civ: Civ): string => (civ.endedYear === null ? formatPeople(civ.population) : "None");
  const livingValue = (civ: Civ): number => (civ.endedYear === null ? civ.population : 0);
  add(
    "people", "population", "Population",
    livingText(a), livingText(b),
    livingValue(a), livingValue(b), 1,
  );

  const aGrowth = aDetail ? Math.round(aDetail.growthPerDecade * 1000) / 10 : null;
  const bGrowth = bDetail ? Math.round(bDetail.growthPerDecade * 1000) / 10 : null;
  add(
    "people", "growth", "Growth per decade",
    aDetail ? signedPercent(aDetail.growthPerDecade) : UNKNOWN,
    bDetail ? signedPercent(bDetail.growthPerDecade) : UNKNOWN,
    aGrowth, bGrowth, 1,
  );

  const trendText = (detail: CivDetail | null): string => {
    if (!detail) return UNKNOWN;
    return detail.trend ? `${detail.trend[0]!.toUpperCase()}${detail.trend.slice(1)}` : UNKNOWN;
  };
  const trendValue = (detail: CivDetail | null): number | null =>
    !detail ? null : detail.trend === "rising" ? 2 : detail.trend === "steady" ? 1 : detail.trend === "falling" ? 0 : null;
  add(
    "people", "trend", "Trend",
    trendText(aDetail), trendText(bDetail),
    trendValue(aDetail), trendValue(bDetail), 1,
  );

  const settlementCount = (detail: CivDetail | null): number | null => (detail ? detail.settlementCount : null);
  const aSettlements = settlementCount(aDetail);
  const bSettlements = settlementCount(bDetail);
  add(
    "people", "settlements", "Settlements",
    aSettlements === null ? UNKNOWN : String(aSettlements),
    bSettlements === null ? UNKNOWN : String(bSettlements),
    aSettlements, bSettlements, 1,
  );

  const walledCount = (detail: CivDetail | null): number | null => (detail ? detail.walledCount : null);
  const aWalled = walledCount(aDetail);
  const bWalled = walledCount(bDetail);
  add(
    "people", "walled", "Walled towns",
    aWalled === null ? UNKNOWN : String(aWalled),
    bWalled === null ? UNKNOWN : String(bWalled),
    aWalled, bWalled, 1,
  );

  const aPeak = peakPeople(a, aDetail);
  const bPeak = peakPeople(b, bDetail);
  add(
    "people", "peak", "Peak population",
    aPeak === null ? UNKNOWN : formatPeople(aPeak),
    bPeak === null ? UNKNOWN : formatPeople(bPeak),
    aPeak, bPeak, 1,
  );

  const aRank = populationRank(store, a);
  const bRank = populationRank(store, b);
  add(
    "people", "rank", "Size among realms",
    aRank ? `#${aRank.rank} of ${aRank.of}` : UNKNOWN,
    bRank ? `#${bRank.rank} of ${bRank.of}` : UNKNOWN,
    aRank?.rank ?? null, bRank?.rank ?? null, -1,
  );

  // ---- Everyday life ----
  const aLifeDetail = aDetail?.life ?? null;
  const bLifeDetail = bDetail?.life ?? null;

  add(
    "life", "expectancy", "Life expectancy",
    aLifeDetail ? plural(aLifeDetail.lifeExpectancy, "year") : UNKNOWN,
    bLifeDetail ? plural(bLifeDetail.lifeExpectancy, "year") : UNKNOWN,
    aLifeDetail?.lifeExpectancy ?? null, bLifeDetail?.lifeExpectancy ?? null, 1,
  );

  const schoolText = (life: CivDetail["life"] | null): string =>
    life ? `${Math.round(life.schooling * 100)}%` : UNKNOWN;
  add(
    "life", "schooling", "In school",
    schoolText(aLifeDetail), schoolText(bLifeDetail),
    aLifeDetail?.schooling ?? null, bLifeDetail?.schooling ?? null, 1,
  );

  const rightsText = (life: CivDetail["life"] | null): string =>
    life ? `${clamp(life.womenRights, 0, 5)} of 5` : UNKNOWN;
  add(
    "life", "women", "Women's rights",
    rightsText(aLifeDetail), rightsText(bLifeDetail),
    aLifeDetail ? clamp(aLifeDetail.womenRights, 0, 5) : null,
    bLifeDetail ? clamp(bLifeDetail.womenRights, 0, 5) : null,
    1,
  );

  const bondageLevel = (life: CivDetail["life"] | null): number | null =>
    life ? clamp(life.bondage, 0, BONDAGE_LABELS.length - 1) : null;
  const aBondage = bondageLevel(aLifeDetail);
  const bBondage = bondageLevel(bLifeDetail);
  add(
    "life", "bondage", "Bondage",
    aBondage === null ? UNKNOWN : BONDAGE_LABELS[aBondage]!,
    bBondage === null ? UNKNOWN : BONDAGE_LABELS[bBondage]!,
    aBondage, bBondage, -1,
  );

  add(
    "life", "hours", "Work week",
    aLifeDetail ? `${aLifeDetail.workHours} h` : UNKNOWN,
    bLifeDetail ? `${bLifeDetail.workHours} h` : UNKNOWN,
    aLifeDetail?.workHours ?? null, bLifeDetail?.workHours ?? null, -1,
  );

  const bannedText = (life: CivDetail["life"] | null): string => {
    if (!life) return UNKNOWN;
    return life.childWorkBanned === null ? "Not banned" : `Banned ${formatYear(life.childWorkBanned)}`;
  };
  add(
    "life", "child-work", "Child factory work",
    bannedText(aLifeDetail), bannedText(bLifeDetail),
    aLifeDetail ? (aLifeDetail.childWorkBanned === null ? 0 : 1) : null,
    bLifeDetail ? (bLifeDetail.childWorkBanned === null ? 0 : 1) : null,
    1,
  );

  const stapleText = (life: CivDetail["life"] | null): string => {
    if (!life) return UNKNOWN;
    const staple = life.staple.trim();
    return staple ? staple : "None";
  };
  add("life", "staple", "Staple food", stapleText(aLifeDetail), stapleText(bLifeDetail));

  // ---- History ----
  const stats = historyStats(store.events, a.id, b.id);
  add(
    "history", "major-events", "Major events",
    String(stats.a), String(stats.b),
    stats.a, stats.b, 0,
  );

  const troublesText = (detail: CivDetail | null): string => {
    if (!detail) return UNKNOWN;
    return detail.troubles.length > 0 ? detail.troubles.join("; ") : "None";
  };
  add("history", "troubles", "Troubles", troublesText(aDetail), troublesText(bDetail));

  const planText = (detail: CivDetail | null): string => {
    if (!detail) return UNKNOWN;
    const plan = stripMarks(detail.plan).trim();
    return plan ? plan : "None";
  };
  add("history", "plan", "Current plan", planText(aDetail), planText(bDetail));

  const goodsText = (detail: CivDetail | null): string => {
    if (!detail) return UNKNOWN;
    return detail.goods.length > 0 ? detail.goods.join(", ") : "None";
  };
  add("history", "goods", "Goods", goodsText(aDetail), goodsText(bDetail));

  const sections: CompareSectionView[] = SECTION_ORDER.map((key) => ({
    key,
    title: SECTION_TITLES[key],
    rows: rows.filter((row) => row.section === key),
  })).filter((section) => section.rows.length > 0);

  const population = alignPopulation(a, aDetail, b, bDetail);
  const score: CompareScore = { a: 0, b: 0, tie: 0 };
  for (const row of rows) {
    if (row.winner === "a") score.a++;
    else if (row.winner === "b") score.b++;
    else if (row.winner === "tie") score.tie++;
  }

  const relation = headToHead(store, a, b, aDetail, bDetail);
  return {
    a,
    b,
    aDetail,
    bDetail,
    rows,
    sections,
    headToHead: relation,
    population,
    populationYears: Math.max(0, population.length - 1) * 10,
    score,
    summary: summarize(a, b, score),
  };
}

/** Looks up two realms by id. `details` is what `askCiv` has answered so far, keyed by civ id. */
export function compareByIds(
  store: Store,
  aId: number,
  bId: number,
  details?: ReadonlyMap<number, CivDetail | null> | null,
): CivComparison | null {
  const a = store.civs.get(aId);
  const b = store.civs.get(bId);
  if (!a || !b) return null;
  return compareCivs(store, a, b, details?.get(aId) ?? null, details?.get(bId) ?? null);
}

/** The row with this key, for a panel that wants to lift out one figure. */
export function rowOf(comparison: CivComparison, key: string): CompareRow | undefined {
  return comparison.rows.find((row) => row.key === key);
}

/** One plain sentence about the score. Same realm and empty comparisons are said plainly. */
export function summarize(a: Civ, b: Civ, score: CompareScore): string {
  if (a.id === b.id) return `${a.name} is compared with itself; every measure matches.`;
  const total = score.a + score.b + score.tie;
  if (total === 0) return `Nothing yet sets ${a.name} against ${b.name}.`;
  if (score.a === score.b) {
    if (score.tie === total) return `${a.name} and ${b.name} are level on every measure.`;
    return `${a.name} and ${b.name} are level, each ahead on ${score.a} of ${total} measures.`;
  }
  const [leader, trailer, ahead, behind] = score.a > score.b ? [a, b, score.a, score.b] : [b, a, score.b, score.a];
  return `${leader.name} is ahead on ${ahead} of ${total} measures; ${trailer.name} is ahead on ${behind}, and they are level on ${score.tie}.`;
}
