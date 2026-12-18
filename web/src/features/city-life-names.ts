import { hash, pick } from "./city-life-hash";

/** Name stems for each culture, in the order of `TABLE` in core/src/names.rs. */
const STARTS: readonly (readonly string[])[] = [
  ["Ostr", "Vael", "Bor", "Drav", "Kov", "Mil", "Rad", "Stav", "Vol", "Zor", "Tver", "Lub", "Gor", "Bel", "Pol", "Dorn"],
  ["Sef", "Cal", "Ar", "Cor", "Lir", "Mar", "Sol", "Tal", "Vel", "Ner", "Os", "Pal", "Sun", "Tir", "Leth", "Am"],
  ["Khar", "Tam", "Ul", "Ash", "Sar", "Qar", "Bas", "Nur", "Tem", "Dar", "Kaz", "Jal", "Oz", "Har", "Zin", "Tash"],
  ["Bren", "Hesk", "Skar", "Thor", "Ulf", "Grim", "Hal", "Sten", "Var", "Eld", "Frost", "Hol", "Ran", "Sig", "Torv", "Vin"],
  ["Nym", "Idr", "Ael", "Bryn", "Caer", "Elan", "Fion", "Gwen", "Lys", "Myr", "Rhos", "Syl", "Tal", "Wyn", "Ith", "Avel"],
  ["Or", "Tan", "Mak", "Lo", "Hani", "Kai", "Pel", "Ra", "Tuma", "Wai", "Nalu", "Keo", "Mano", "Sefa", "Ano", "Tiki"],
  ["Lian", "Shuo", "Qing", "Wei", "Bai", "Jun", "Ling", "Hua", "Zhen", "Yun", "Tian", "Rong", "Shen", "Fei", "Min", "Xun"],
  ["Aki", "Haru", "Kuro", "Mori", "Taka", "Yama", "Hoshi", "Kaze", "Natsu", "Shira", "Toma", "Fuyu", "Iwa", "Kiri", "Sawa", "Mizu"],
  ["Vira", "Chandra", "Indu", "Kali", "Raja", "Surya", "Padma", "Deva", "Amra", "Nila", "Gaja", "Hema", "Jaya", "Megha", "Ratna", "Tara"],
  ["Zahr", "Qasim", "Rash", "Naj", "Wadi", "Safir", "Hadr", "Yath", "Mawd", "Faris", "Jabr", "Khal", "Sahl", "Tariq", "Bahr", "Dhar"],
  ["Oyan", "Dama", "Kanu", "Segu", "Bama", "Ifan", "Tombo", "Kuma", "Ada", "Nuru", "Jolo", "Sanga", "Wolo", "Zama", "Eko", "Mandu"],
  ["Zima", "Kilu", "Mba", "Tanda", "Nya", "Chi", "Moro", "Lumba", "Sofa", "Zuka", "Kazi", "Mapu", "Tengo", "Ndola", "Shoma", "Bula"],
  ["Tik", "Chak", "Ixil", "Kaan", "Yax", "Pakal", "Tepe", "Xoch", "Balam", "Koba", "Uxma", "Itzel", "Mixt", "Akbal", "Naab", "Zama"],
  ["Kusi", "Anta", "Inti", "Waman", "Pacha", "Sinchi", "Illa", "Wari", "Chan", "Moch", "Tupa", "Rumi", "Urqu", "Sacha", "Quri", "Yana"],
  ["Suko", "Ayu", "Lava", "Chai", "Phra", "Nakho", "Sri", "Sima", "Vien", "Kanda", "Batta", "Mala", "Bagu", "Thani", "Ubo", "Champi"],
  ["Bator", "Temu", "Ogo", "Altan", "Khul", "Bur", "Orkho", "Dalan", "Sukh", "Togho", "Chag", "Erde", "Gan", "Jarg", "Khent", "Uyan"],
  ["Ankh", "Nefer", "Meroe", "Kher", "Seti", "Amen", "Thut", "Hapi", "Nub", "Taha", "Khem", "Userk", "Wase", "Djed", "Sakka", "Meri"],
  ["Tawa", "Chaco", "Holata", "Wicha", "Oneka", "Kiona", "Dakla", "Mesa", "Chenoa", "Sika", "Aneko", "Mohana", "Tusko", "Pawa", "Shano", "Yula"],
];

const ENDS: readonly (readonly string[])[] = [
  ["an", "ka", "mir", "ena", "oslav", "ila"],
  ["io", "ia", "us", "elle", "ano", "ina"],
  ["im", "a", "ir", "ara", "id", "een"],
  ["a", "ulf", "i", "hild", "var", "un"],
  ["wyn", "en", "iel", "a", "oc", "eth"],
  ["o", "ani", "oa", "ina", "eki", "ua"],
  ["hua", "ming", "lan", "feng", "jun", "yi"],
  ["ko", "maru", "ro", "mi", "yuki", "to"],
  ["vati", "dev", "ni", "jit", "mala", "ndra"],
  ["ah", "im", "id", "iya", "een", "un"],
  ["ye", "tunde", "bola", "ma", "kou", "ba"],
  ["isa", "weli", "andi", "ndo", "zwa", "ika"],
  ["tl", "nik", "bal", "al", "itza", "oc"],
  ["llu", "ka", "sisa", "ma", "wari", "pa"],
  ["rak", "chai", "wan", "thip", "da", "porn"],
  ["bat", "jin", "gerel", "dei", "sukh", "tai"],
  ["is", "hotep", "mose", "ankh", "et", "ra"],
  ["wa", "yan", "ha", "kah", "lo", "nita"],
];

/** Years a fashion in names lasts. */
export const ERA = 140;

const isVowel = (letter: string): boolean => "aeiou".includes(letter.toLowerCase());

/** Joins a stem and an ending without doubling a vowel or a letter at the seam. */
export function joinName(start: string, end: string): string {
  const last = start.charAt(start.length - 1);
  const next = end.charAt(0);
  const skip = last === next || (isVowel(last) && isVowel(next) && end.length > 1);
  return start + (skip ? end.slice(1) : end);
}

const sized = <T>(table: readonly (readonly T[])[], culture: number): readonly T[] => table[((culture % table.length) + table.length) % table.length]!;

function nameAt(culture: number, start: number, end: number): string {
  const starts = sized(STARTS, culture);
  const ends = sized(ENDS, culture);
  return joinName(starts[start % starts.length]!, ends[end % ends.length]!);
}

/** The four names most often given to children born in an era. Each era has its own four. */
export function popularNames(culture: number, year: number): string[] {
  const era = Math.floor(year / ERA);
  const out: string[] = [];
  for (let i = 0; out.length < 4 && i < 12; i++) {
    const name = nameAt(culture, hash(culture, era, i), hash(culture, era, i + 40));
    if (!out.includes(name)) out.push(name);
  }
  return out;
}

/** A name for someone born in `year`: usually one of the fashionable ones, sometimes an odd one. */
export function personName(culture: number, year: number, seed: number): string {
  if (hash(seed, 7) % 10 < 7) return pick(popularNames(culture, year), seed, 1);
  return nameAt(culture, hash(seed, 2), hash(seed, 3));
}

/** A family name. */
export function familyName(culture: number, seed: number): string {
  return nameAt(culture, hash(seed, 11), hash(seed, 12) + 1);
}
