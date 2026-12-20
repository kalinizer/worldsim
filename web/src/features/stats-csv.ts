import type { Civ, Stat } from "../contract";

/** Pure CSV helpers for the world statistics and the list of every civ. */

export type CsvValue = string | number | boolean | null | undefined;

const STAT_FIELDS = [
  "year",
  "population",
  "civs",
  "settlements",
  "wars",
  "richest",
  "poorest",
  "temperature",
  "furthestAge",
  "laggingAge",
  "plagueDead",
] as const satisfies readonly (keyof Stat)[];

const CIV_FIELDS = [
  "id",
  "name",
  "stage",
  "age",
  "color",
  "emblem",
  "capital",
  "population",
  "foundedYear",
  "endedYear",
  "government",
  "flag",
  "ruler",
  "faith",
  "folk",
  "path",
  "overlord",
  "wealth",
  "golden",
] as const satisfies readonly (keyof Civ)[];

/** One CSV field, quoted only when RFC 4180 requires it. Missing values become empty cells. */
export function csvField(value: CsvValue): string {
  if (value === null || value === undefined) return "";
  const text = typeof value === "string" ? value : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** A header and rows as a CSV document with CRLF line endings and a final newline. */
export function csvTable(header: readonly string[], rows: readonly (readonly CsvValue[])[]): string {
  const lines = [header.map(csvField).join(",")];
  for (const row of rows) lines.push(row.map(csvField).join(","));
  return `${lines.join("\r\n")}\r\n`;
}

/** Every decade's world totals, oldest first, with one column per Stat field. */
export function statsCsv(stats: readonly Stat[]): string {
  return csvTable(
    STAT_FIELDS,
    stats.map((stat) => STAT_FIELDS.map((field) => stat[field])),
  );
}

function isCivMap(civs: ReadonlyMap<number, Civ> | Iterable<Civ>): civs is ReadonlyMap<number, Civ> {
  return typeof (civs as ReadonlyMap<number, Civ>).get === "function";
}

/** Every civ ever, living and dead, by id, with one column per Civ field. */
export function civsCsv(civs: ReadonlyMap<number, Civ> | Iterable<Civ>): string {
  const list = isCivMap(civs) ? [...civs.values()] : [...civs];
  list.sort((a, b) => a.id - b.id);
  return csvTable(
    CIV_FIELDS,
    list.map((civ) => CIV_FIELDS.map((field) => civ[field])),
  );
}
