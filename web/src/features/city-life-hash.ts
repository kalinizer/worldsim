/** Small hashes for text that must look varied but never change between runs. No dice, no clock. */
export function hash(...parts: number[]): number {
  let h = 0x811c9dc5;
  for (const part of parts) {
    h = Math.imul(h ^ (part | 0), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
  }
  return h;
}

/** A stable number for a word. */
export function wordHash(word: string): number {
  let h = 5381;
  for (let i = 0; i < word.length; i++) h = (Math.imul(h, 33) + word.charCodeAt(i)) >>> 0;
  return h;
}

/** One item from a list, chosen by the seed. */
export function pick<T>(list: readonly T[], ...seed: number[]): T {
  return list[hash(...seed) % list.length]!;
}

/** Up to `count` different items, chosen by the seed, in a stable order. */
export function pickSome<T>(list: readonly T[], count: number, ...seed: number[]): T[] {
  const left = [...list];
  const out: T[] = [];
  for (let i = 0; i < count && left.length > 0; i++) out.push(left.splice(hash(...seed, i) % left.length, 1)[0]!);
  return out;
}

/** Fills {name} slots in a template. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
}

/** "a flute" or "an owl". */
export function article(word: string): string {
  return /^[aeiou]/i.test(word) ? `an ${word}` : `a ${word}`;
}

export function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Like `pick`, but skips lines already used in the panel, so two events of one kind read differently. */
export function pickFresh(list: readonly string[], used: Set<string>, ...seed: number[]): string {
  const start = hash(...seed) % list.length;
  for (let i = 0; i < list.length; i++) {
    const line = list[(start + i) % list.length]!;
    if (!used.has(line)) {
      used.add(line);
      return line;
    }
  }
  return list[start]!;
}
