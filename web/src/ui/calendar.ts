// 0011: each people counts years in its own way, from the founding of the realm, under an era name
// of its culture. The global year stays beside it. One entry per entry of TRADITIONS, in its order.

export const ERA_NAMES: readonly string[] = [
  "of the Founding",
  "since the City was walled",
  "of the Sacred Flame",
  "after the First Hall",
  "since the Stones were raised",
  "of the Gate of Dawn",
  "of the Mandate",
  "of the Quiet Throne",
  "of the Carved Crown",
  "since the Well was dug",
  "of the Red Wall",
  "of the Painted Drum",
  "of the Fifth Sun",
  "of the Terraces",
  "since the Stilts were set",
  "under the Open Sky",
  "of the Living Throne",
  "of the Great Mound",
];

/** The realm's own year, counted from its founding: year 1 is the founding year. */
export function realmYear(founded: number, year: number): number {
  return Math.max(1, year - founded + 1);
}

/** "Year 412 of the Mandate", or null for a culture with no era name. */
export function calendarText(culture: number | undefined, founded: number, year: number): string | null {
  const era = culture === undefined ? undefined : ERA_NAMES[culture];
  return era ? `Year ${realmYear(founded, year)} ${era}` : null;
}
