import type { HistoryEvent } from "../contract";
import { formatYear } from "../year";
import { EVENT_TYPES, plainText } from "./text";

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
