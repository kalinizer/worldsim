import type { HistoryEvent } from "../contract";

/** What kind of thing happened to a town, read from the core's event type and wording. */
export type Tag = "plague" | "famine" | "drought" | "flood" | "quake" | "ash" | "fire" | "sack" | "victory" | "peace" | "war" | "faith" | "founding" | "other";

export interface Fact {
  tag: Tag;
  year: number;
  id: number;
  major: boolean;
  /** The core's sentence, without the asterisks. */
  text: string;
}

const RULES: readonly [Tag, RegExp][] = [
  ["plague", /\bsick\b|the dead|burial|graves|\bdeaths\b|plague|pox|fever|epidemic|pandemic|outbreak|took hold|pestilence|cholera|\bflu\b/],
  ["famine", /famine|starv|hunger|hungry|harvest failed|crops failed|granar/],
  ["drought", /drought|rains failed|dried up|dust bowl/],
  ["quake", /earthquake|quake|ground split|great shaking/],
  ["flood", /flood|tsunami|great wave|sea rose|wall of water|river burst/],
  ["ash", /eruption|erupted|volcano|ash fell/],
  ["fire", /\bfire\b|burned down|burnt|blaze|conflagration/],
  ["sack", /sacked|razed|stormed|fell to|besieg|siege|plunder|captured|taken by storm/],
  ["victory", /victory|\bwon\b|defeated|routed|crushed|drove off|beat back/],
  ["peace", /peace|truce|treaty|ended with no clear winner|armistice/],
];

/** Reads one event. Types follow EVENT_TYPES in ui/text.ts: 0 war, 1 founding, 5 religion, 6 disaster. */
export function tagOf(event: Pick<HistoryEvent, "type" | "text">): Tag {
  const text = event.text.toLowerCase();
  for (const [tag, rule] of RULES) {
    // Wording about the sick or the dead in a war report is not a plague.
    if (tag === "plague" && event.type !== 6) continue;
    if (rule.test(text)) return tag;
  }
  if (event.type === 6 && /crossed into|\bcaught\b/.test(text)) return "plague";
  if (event.type === 0) return "war";
  if (event.type === 5) return "faith";
  if (event.type === 1) return "founding";
  return "other";
}

export function factOf(event: HistoryEvent): Fact {
  return { tag: tagOf(event), year: event.year, id: event.id, major: event.major, text: event.text.replaceAll("*", "") };
}

const HARD: readonly Tag[] = ["plague", "famine", "drought", "flood", "quake", "ash", "fire", "sack", "war"];

export const isHard = (fact: Fact): boolean => HARD.includes(fact.tag);

/** Facts of a town, oldest first, up to `year`. */
export function factsUntil(facts: readonly Fact[], year: number): Fact[] {
  return facts.filter((fact) => fact.year <= year).sort((a, b) => a.year - b.year || a.id - b.id);
}

/** The ones a life would remember: hard things first, then the rest, at most `count`, back in order of time. */
export function memorable(facts: readonly Fact[], count: number): Fact[] {
  const rank = (fact: Fact): number => (isHard(fact) ? 0 : 1) + (fact.major ? 0 : 0.5);
  return [...facts].sort((a, b) => rank(a) - rank(b) || a.year - b.year).slice(0, count).sort((a, b) => a.year - b.year || a.id - b.id);
}

/** A plain name for what happened, for sentences that must not repeat the core's own wording. */
export const TAG_NAME: Readonly<Record<Tag, string>> = {
  plague: "the plague", famine: "the famine", drought: "the drought", flood: "the flood", quake: "the earthquake", ash: "the ash fall", fire: "the fire",
  sack: "the sack of the town", victory: "the victory", peace: "the peace", war: "the war", faith: "the change of faith", founding: "the new beginning", other: "the news",
};
