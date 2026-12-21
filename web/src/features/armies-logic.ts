import type { Army } from "../contract";

/** 0622: 8x8 army markers by kind: foot, riders, siege train, fleet, modern columns, air.
 * 1 ink, 2 paper, 3 stone, 5 and 6 the realm's colors. */
export const ARMY_GRIDS: readonly (readonly string[])[] = [
  // Foot: a banner over a shield.
  ["..1.....", "..155...", "..1556..", "..1.....", ".11111..", ".15551..", ".15651..", "..111..."],
  // Riders: a horse's head and a lance.
  [".....1..", "....1...", "..111...", ".15551..", "155651..", "15.551..", "...1.1..", "...1.1.."],
  // Siege train: a ram on wheels.
  ["........", ".1111111", ".1555551", "11666661", "1.1...1.", "131..131", ".1....1.", "........"],
  // Fleet: a sail on a hull.
  ["...1....", "...15...", "...155..", "...1555.", "...1....", "11111111", ".166661.", "..1111.."],
  // Modern columns: a tank.
  ["........", "...11111", "..1555..", ".111111.", "15555551", "16666661", "1.1.1.1.", ".111111."],
  // Air: a plane seen from above.
  ["...11...", "...15...", "11.15.11", "15555551", "11.15.11", "...15...", "..1551..", "..1111.."],
];

/** 0623: 3x5 pixel digits for the strength badge, 1 to 9. */
export const DIGITS: readonly (readonly string[])[] = [
  ["", "", "", "", ""],
  [".1.", "11.", ".1.", ".1.", "111"],
  ["11.", "..1", ".1.", "1..", "111"],
  ["11.", "..1", ".1.", "..1", "11."],
  ["1.1", "1.1", "111", "..1", "..1"],
  ["111", "1..", "11.", "..1", "11."],
  [".11", "1..", "111", "1.1", "111"],
  ["111", "..1", ".1.", ".1.", ".1."],
  ["111", "1.1", "111", "1.1", "111"],
  ["111", "1.1", "111", "..1", "11."],
];

/** 0655: three frames of a dust cloud where two armies clash. 3 stone, 4 sand. */
export const DUST: readonly (readonly string[])[] = [
  ["........", "........", "...33...", "..3443..", "..3443..", "...33...", "........", "........"],
  ["........", "..3..3..", ".344443.", ".34..43.", ".34..43.", ".344443.", "..3..3..", "........"],
  [".3....3.", "3......3", "..4..4..", ".4....4.", ".4....4.", "..4..4..", "3......3", ".3....3."],
];

/** 0247: siege works: a ring of stakes and earth around a besieged town, 12x12 with the town
 * in the empty middle. 1 ink, 3 stone, 8 dark earth. */
export const SIEGE_RING: readonly string[] = [
  "....1..1....",
  "..18888881..",
  ".18......81.",
  ".8........8.",
  "18........81",
  ".8........8.",
  ".8........8.",
  "18........81",
  ".8........8.",
  ".18......81.",
  "..18888881..",
  "....1..1....",
];

/** How long one frame of dust shows, in ms. */
export const DUST_FRAME_MS = 220;

/** The strength badge as one digit: the largest army in the field is 9. */
export function strengthDigit(strength: number): number {
  return Math.min(9, Math.max(1, Math.ceil(strength * 9)));
}

/** A point part of the way from one place to another. */
export function along(from: { x: number; y: number }, to: { x: number; y: number }, t: number): { x: number; y: number } {
  const k = Math.min(1, Math.max(0, t));
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
}

/** Where an army marker stands: a little way out from its own region toward its target, so the
 * march reads at a glance and a besieger sits against the walls. */
export function markerPlace(army: Army, at: (region: number) => { x: number; y: number } | undefined): { x: number; y: number } | null {
  const from = at(army.region);
  if (!from) return null;
  const to = at(army.toward) ?? from;
  return along(from, to, army.region === army.toward ? 0 : army.besieging ? 0.7 : 0.4);
}

/** The text a screen reader or hover shows for an army. */
export function armyLabel(army: Army, civ: string, enemy: string): string {
  const kinds = ["Army", "Riders", "Siege train", "Fleet", "Armored column", "Air wing"];
  return `${kinds[army.kind] ?? "Army"} of ${civ} against ${enemy}, strength ${strengthDigit(army.strength)} of 9`;
}
