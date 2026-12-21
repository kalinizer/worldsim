import { CONTRACT_VERSION, type WorldSettings } from "../contract";
import { settingsSearch } from "../settings";

/** 1165: everything needed to see the same world again, as text to paste into a bug report. */
export function bugReport(r: { seed: number; settings: WorldSettings; year: number; origin: string; agent: string; note?: string }): string {
  const link = `${r.origin}/?seed=${r.seed}${settingsSearch(r.settings)}`;
  return [
    "World history sim bug report",
    `Map seed: ${r.seed}`,
    `History seed: ${r.settings.history ?? "not set"}`,
    `Year when reported: ${r.year}`,
    `Contract version: ${CONTRACT_VERSION}`,
    `Same world: ${link}`,
    `Browser: ${r.agent}`,
    "",
    "What happened:",
    r.note ?? "",
  ].join("\n");
}
