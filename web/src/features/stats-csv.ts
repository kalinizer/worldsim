import type { Civ, Stat } from "../contract";
import { make } from "../ui/dom";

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

/** The two exports the graphs panel's save buttons offer. */
export type ExportPick = "stats" | "civs";

/** What the export reads from the store: the readings and every civ, alive or dead. */
export interface CsvSource {
  readonly stats: readonly Stat[];
  readonly civs: ReadonlyMap<number, Civ>;
}

/** Builds the text of one export from the store as it is right now. */
export function exportText(store: CsvSource, pick: ExportPick): string {
  return pick === "stats" ? statsCsv(store.stats) : civsCsv(store.civs);
}

/** The file each export is saved under. */
export const EXPORT_NAMES: Readonly<Record<ExportPick, string>> = { stats: "world-stats.csv", civs: "civilizations.csv" };

/** Lets the browser save a text file under `filename`, the way the chronicle's export does. */
export function saveFile(filename: string, text: string, type = "text/csv;charset=utf-8"): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = make("a", { href: url, download: filename, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
