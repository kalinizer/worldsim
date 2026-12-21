/**
 * Ways to read the chronicle, one press of the button steps to the next.
 * 0858 reading: large serif type in the middle, the map dimmed behind it.
 * 0873 book: the same as an old printed page in sepia, for screenshots.
 * 0926 party: the map clear and large, the chronicle in large type down the side, the rest hidden,
 * for a second monitor or a stream.
 */
export const READING = ["off", "reading", "book", "party"] as const;
export type Reading = (typeof READING)[number];

export const nextReading = (mode: Reading): Reading => READING[(READING.indexOf(mode) + 1) % READING.length]!;

/** What the button says: the mode it shows now. */
export const readingLabel = (mode: Reading): string => ({ off: "Reading mode", reading: "Reading: large type", book: "Reading: book page", party: "Reading: watch party" })[mode];

/** Classes on the page body for a mode. The book page keeps the reading layout. */
export const readingClasses = (mode: Reading): string[] => (mode === "off" ? [] : mode === "book" ? ["reading", "book"] : [mode]);
