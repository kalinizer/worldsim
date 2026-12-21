/** 1108: a seed from the date in UTC, so everyone who asks on the same day visits the same world. */
export function seedOfTheDay(date: Date): number {
  const day = `${date.getUTCFullYear()}-${date.getUTCMonth() + 1}-${date.getUTCDate()}`;
  // FNV-1a over the date text: a spread-out 32-bit number.
  let h = 0x811c9dc5;
  for (let i = 0; i < day.length; i++) {
    h ^= day.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
