import type { HistoryEvent, WorldInfo } from "../contract";
import { chronicleFileName, chronicleMarkdown, type BookSource } from "../features/chronicle-markdown";
import { formatYear } from "../year";
import { EVENT_TYPES, plainText } from "./text";

/** What the book export is made of: the world name and seed, the current year, the events and the realms. */
export interface BookDetails {
  readonly info: Pick<WorldInfo, "name" | "seed">;
  readonly store: Pick<BookSource["store"], "year" | "events" | "civs">;
}

/** A file the page can save: its name, its MIME type and its text. */
export interface ExportFile {
  readonly name: string;
  readonly type: string;
  readonly text: string;
}

/** A format the export menu offers: plain text or the Markdown book. */
export type ExportFormat = "text" | "markdown";

/** The whole chronicle as plain text, one event per line, oldest first. */
export function chronicleText(events: readonly HistoryEvent[]): string {
  const lines = events.map((event) => {
    const type = EVENT_TYPES[event.type] ?? "Event";
    return `${formatYear(event.year)}\t${type}\t${plainText(event.text)}`;
  });
  return ["Chronicle", ...lines].join("\n") + "\n";
}

/** One event as a line to paste elsewhere: its year, its text and why it happened. */
export function lineText(event: Pick<HistoryEvent, "year" | "text" | "why">): string {
  const why = event.why ? ` (${event.why})` : "";
  return `${formatYear(event.year)}: ${plainText(event.text)}${why}`;
}

/** The whole chronicle as a Markdown book, chapter by century, oldest first. */
export function chronicleMarkdownFile(details: BookDetails): ExportFile {
  const source: BookSource = { info: details.info, store: details.store };
  return {
    name: chronicleFileName(source, "markdown"),
    type: "text/markdown;charset=utf-8",
    text: chronicleMarkdown(source),
  };
}

/** The plain-text log, still under the `chronicle.txt` name it has always had. */
export function chronicleTextFile(events: readonly HistoryEvent[]): ExportFile {
  return { name: "chronicle.txt", type: "text/plain;charset=utf-8", text: chronicleText(events) };
}

/** The file one export format writes for the world as it stands. */
export function chronicleFile(format: ExportFormat, details: BookDetails): ExportFile {
  return format === "markdown" ? chronicleMarkdownFile(details) : chronicleTextFile(details.store.events);
}

/** A Blob holding `file`, for the download link to point at. */
export function exportBlob(file: ExportFile): Blob {
  return new Blob([file.text], { type: file.type });
}

/** A hidden download anchor pointing at `url`. */
export function downloadLink(url: string, name: string): HTMLAnchorElement {
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.hidden = true;
  return link;
}

/** Saves `file` through a download link the page drops right after the click, and frees the blob URL once it had time to start. */
export function saveFile(file: ExportFile): HTMLAnchorElement {
  const url = URL.createObjectURL(exportBlob(file));
  const link = downloadLink(url, file.name);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return link;
}
