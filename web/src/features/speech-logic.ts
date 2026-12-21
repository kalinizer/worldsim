/** 1264: events at least this important are read aloud. */
export const SPEAK_FROM = 60;
/** Lines waiting at most; older ones are dropped so the voice keeps up with the years. */
export const SPEAK_QUEUE = 2;

/** The words to say for an event: the chronicle's markup taken out. */
export function spokenText(text: string): string {
  return text.replace(/\*/g, "").replace(/\s+/g, " ").trim();
}

/** Which of a year's events to read: the most important first, at most `SPEAK_QUEUE`. */
export function toSpeak(events: readonly { text: string; importance: number }[]): string[] {
  return events
    .filter((e) => e.importance >= SPEAK_FROM)
    .sort((a, b) => b.importance - a.importance)
    .slice(0, SPEAK_QUEUE)
    .map((e) => spokenText(e.text));
}
