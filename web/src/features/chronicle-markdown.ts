import type { HistoryEvent, WorldInfo } from "../contract";
import { seedsText } from "../seed";
import type { Store } from "../store";
import { EVENT_TYPES, plainText } from "../ui/text";
import { centuryOf, formatCentury, formatYear } from "../year";

/** What the book is made from. The store and world info already hold all of it. */
export interface BookSource {
  readonly info: Pick<WorldInfo, "name" | "seed"> & { readonly settings?: Pick<WorldInfo["settings"], "history"> };
  readonly store: Pick<Store, "year" | "events" | "civs">;
}

/** A full chronicle as a book. */
export type BookFormat = "md" | "markdown" | "html";

interface Chapter {
  century: number;
  events: HistoryEvent[];
}

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Collapses line breaks and runs of space, and drops the core's asterisk emphasis. */
function clean(value: string): string {
  return plainText(value).replace(/\s+/g, " ").trim();
}

/** Escapes text for Markdown so event wording can never become markup. */
function markdownText(value: string): string {
  return clean(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/[\\`*_{}\[\]~#]/g, "\\$&");
}

/** Escapes text for HTML so event wording can never become tags or attributes. */
function htmlText(value: string): string {
  return clean(value).replace(/[&<>"']/g, (one) => HTML_ESCAPES[one] ?? one);
}

function sortedEvents(events: readonly HistoryEvent[]): HistoryEvent[] {
  return [...events].sort((a, b) => a.year - b.year || a.id - b.id);
}

function chaptersOf(events: readonly HistoryEvent[]): Chapter[] {
  const found = new Map<number, HistoryEvent[]>();
  for (const event of events) {
    const century = centuryOf(event.year);
    const list = found.get(century);
    if (list) list.push(event);
    else found.set(century, [event]);
  }
  return [...found].map(([century, list]) => ({ century, events: list })).sort((a, b) => a.century - b.century);
}

function typeName(event: HistoryEvent): string {
  return EVENT_TYPES[event.type] ?? "Event";
}

function bookTitle(source: BookSource): string {
  const name = clean(source.info.name) || "A World";
  return `${name}: A Chronicle`;
}

function metaLine(source: BookSource, events: readonly HistoryEvent[]): string {
  const first = events[0];
  const last = events.at(-1);
  const endYear = Math.max(source.store.year, last?.year ?? source.store.year);
  const span = first ? `${formatYear(first.year)} to ${formatYear(endYear)}` : `Up to ${formatYear(endYear)}`;
  const count = events.length.toLocaleString("en-US");
  return `${seedsText(source.info.seed, source.info.settings?.history)} · ${span} · ${count} ${count === "1" ? "entry" : "entries"}`;
}

/** The whole chronicle as a Markdown book, chapter by century, oldest first. */
export function chronicleMarkdown(source: BookSource): string {
  const events = sortedEvents(source.store.events);
  const lines = [`# ${markdownText(bookTitle(source))}`, "", `_${markdownText(metaLine(source, events))}_`, ""];
  if (events.length === 0) {
    lines.push("Nothing was written down.", "", "*Here ends the chronicle.*", "");
    return lines.join("\n");
  }
  for (const chapter of chaptersOf(events)) {
    lines.push(`## ${formatCentury(chapter.century)}`, "");
    for (const event of chapter.events) {
      const turning = event.epoch ? " · Turning point" : "";
      lines.push(`**${formatYear(event.year)}** · ${markdownText(typeName(event))}${turning} — ${markdownText(event.text)}`, "");
      if (event.why) lines.push(`_Why: ${markdownText(event.why)}_`, "");
    }
  }
  lines.push("---", "", "_Here ends the chronicle._", "");
  return lines.join("\n");
}

function htmlEvent(event: HistoryEvent): string[] {
  const classes = ["event", event.major ? "major" : "", event.epoch ? "epoch" : ""].filter(Boolean).join(" ");
  const turning = event.epoch ? ` <span class="tag">Turning point</span>` : "";
  const lines = [
    `      <li class="${classes}" id="event-${event.id}">`,
    `        <p class="entry"><span class="year">${htmlText(formatYear(event.year))}</span> <span class="sep" aria-hidden="true">·</span> <span class="kind">${htmlText(typeName(event))}</span>${turning} <span class="sep" aria-hidden="true">—</span> <span class="text">${htmlText(event.text)}</span></p>`,
  ];
  if (event.why) lines.push(`        <p class="why">Why: ${htmlText(event.why)}</p>`);
  lines.push("      </li>");
  return lines;
}

const STYLE = `
:root { color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; background: #11100e; color: #f3eee4; font-family: "Instrument Sans", system-ui, sans-serif; font-size: 16px; line-height: 1.6; }
.book { max-width: 46rem; margin: 0 auto; padding: 3rem 1.25rem 4rem; }
.title-page { padding-bottom: 1.5rem; border-bottom: 1px solid #3a3730; }
.eyebrow { margin: 0 0 0.4rem; color: #d4a85a; font-size: 0.72rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; }
h1, h2 { margin: 0; font-family: "EB Garamond", Georgia, serif; font-weight: 500; line-height: 1.15; }
h1 { font-size: clamp(2rem, 6vw, 3rem); }
h2 { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; padding-bottom: 0.35rem; border-bottom: 1px solid #3a3730; color: #d4a85a; font-size: 1.45rem; }
.count { color: #b3ac9f; font-family: "Instrument Sans", system-ui, sans-serif; font-size: 0.75rem; font-weight: 400; }
.meta { margin: 0.75rem 0 0; color: #b3ac9f; font-size: 0.875rem; }
.chapter { margin-top: 2.25rem; }
.events { list-style: none; margin: 0; padding: 0; }
.event { padding: 0.85rem 0; border-bottom: 1px solid #26241f; }
.event:last-child { border-bottom: 0; }
.entry { margin: 0; }
.year { color: #b3ac9f; font-weight: 600; white-space: nowrap; }
.sep, .kind { color: #b3ac9f; }
.kind { font-size: 0.75rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; }
.tag { display: inline-block; padding: 0.05rem 0.4rem; border: 1px solid #d4a85a; border-radius: 999px; color: #d4a85a; font-size: 0.68rem; letter-spacing: 0.06em; text-transform: uppercase; }
.epoch .text { color: #f3eee4; font-weight: 600; }
.why { margin: 0.3rem 0 0; color: #b3ac9f; font-size: 0.875rem; font-style: italic; }
.empty { margin-top: 2.25rem; color: #b3ac9f; }
footer { margin-top: 3rem; padding-top: 1rem; border-top: 1px solid #3a3730; color: #7d776c; font-size: 0.8rem; font-style: italic; }
@media (max-width: 560px) { .book { padding-top: 2rem; } }
`.trim();

/** The whole chronicle as one standalone HTML page, chapter by century, oldest first. */
export function chronicleHtml(source: BookSource): string {
  const events = sortedEvents(source.store.events);
  const title = bookTitle(source);
  const lines = [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${htmlText(title)}</title>`,
    `<style>\n${STYLE}\n</style>`,
    "</head>",
    "<body>",
    '<main class="book">',
    '  <header class="title-page">',
    '    <p class="eyebrow">A chronicle</p>',
    `    <h1>${htmlText(clean(source.info.name) || "A World")}</h1>`,
    `    <p class="meta">${htmlText(metaLine(source, events))}</p>`,
    "  </header>",
  ];
  if (events.length === 0) {
    lines.push('  <p class="empty">Nothing was written down.</p>');
  } else {
    for (const chapter of chaptersOf(events)) {
      const id = chapter.century < 0 ? `bce-${-chapter.century}` : `ce-${chapter.century}`;
      const count = chapter.events.length.toLocaleString("en-US");
      lines.push(
        `  <section class="chapter" aria-labelledby="century-${id}">`,
        `    <h2 id="century-${id}">${formatCentury(chapter.century)} <span class="count">${count} ${count === "1" ? "entry" : "entries"}</span></h2>`,
        '    <ol class="events">',
      );
      for (const event of chapter.events) lines.push(...htmlEvent(event));
      lines.push("    </ol>", "  </section>");
    }
  }
  lines.push("  <footer>Here ends the chronicle.</footer>", "</main>", "</body>", "</html>", "");
  return lines.join("\n");
}

/** A safe download name such as `world-42-chronicle.md`. */
export function chronicleFileName(source: Pick<BookSource, "info">, format: BookFormat): string {
  const base = clean(source.info.name)
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const extension = format === "html" ? "html" : "md";
  return `${base || "world"}-${source.info.seed}-chronicle.${extension}`;
}
