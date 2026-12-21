/** 0078: a seed as four plain words, like "amber-river-falcon-stone", for easy sharing.
 * Each word carries one byte, so every seed from 0 to 4,294,967,295 has exactly one spelling. */

const WORDS: readonly string[] = [
  "amber", "river", "falcon", "stone", "oak", "willow", "birch", "cedar", "maple", "pine", "ash", "elm",
  "hazel", "heath", "moss", "fern", "reed", "rush", "sedge", "thorn", "bramble", "ivy", "clover", "daisy",
  "poppy", "tulip", "lily", "iris", "rose", "sage", "mint", "thyme", "basil", "laurel", "myrtle", "olive",
  "plum", "pear", "apple", "cherry", "peach", "quince", "fig", "grape", "lemon", "lime", "melon", "berry",
  "acorn", "chestnut", "walnut", "almond", "barley", "wheat", "oats", "rye", "millet", "rice", "bean", "pea",
  "lentil", "corn", "hops", "flax", "cotton", "silk", "wool", "linen", "hemp", "leather", "copper", "bronze",
  "iron", "silver", "gold", "tin", "lead", "salt", "glass", "clay", "brick", "slate", "chalk", "flint",
  "marble", "granite", "basalt", "quartz", "jade", "pearl", "coral", "ivory", "ember", "cinder", "smoke", "flame",
  "spark", "torch", "lantern", "candle", "beacon", "hearth", "forge", "anvil", "hammer", "chisel", "needle", "loom",
  "spindle", "wheel", "cart", "wagon", "sled", "boat", "raft", "canoe", "oar", "sail", "anchor", "harbor",
  "quay", "bridge", "tower", "gate", "wall", "moat", "keep", "castle", "abbey", "chapel", "temple", "shrine",
  "altar", "bell", "drum", "flute", "harp", "lute", "horn", "song", "hymn", "rune", "scroll", "book",
  "quill", "ink", "map", "compass", "star", "moon", "sun", "comet", "cloud", "rain", "snow", "frost",
  "hail", "mist", "storm", "thunder", "breeze", "gale", "wind", "dawn", "dusk", "noon", "night", "winter",
  "spring", "summer", "autumn", "north", "south", "east", "west", "island", "valley", "canyon", "meadow", "prairie",
  "desert", "dune", "oasis", "glacier", "fjord", "delta", "marsh", "bog", "lake", "pond", "brook", "creek",
  "well", "fountain", "cliff", "ridge", "summit", "peak", "hill", "mound", "cave", "grotto", "forest", "grove",
  "thicket", "orchard", "garden", "field", "fox", "wolf", "bear", "lynx", "otter", "badger", "hare", "deer",
  "elk", "moose", "bison", "horse", "pony", "goat", "sheep", "ram", "eagle", "hawk", "owl", "raven",
  "crow", "heron", "crane", "swan", "goose", "duck", "robin", "wren", "lark", "finch", "sparrow", "dove",
  "salmon", "trout", "pike", "carp", "eel", "crab", "shell", "whale", "seal", "walrus", "turtle", "frog",
  "newt", "viper", "adder", "beetle",
];

const INDEX = new Map(WORDS.map((word, at) => [word, at]));

/** The seed in four words, highest byte first. */
export function seedWords(seed: number): string {
  const bytes = [seed >>> 24, (seed >>> 16) & 255, (seed >>> 8) & 255, seed & 255];
  return bytes.map((byte) => WORDS[byte]!).join("-");
}

/** The seed that four words spell, or null. Case and spaces or hyphens between words do not matter. */
export function wordsSeed(text: string): number | null {
  const parts = text.trim().toLowerCase().split(/[\s-]+/);
  if (parts.length !== 4) return null;
  let seed = 0;
  for (const part of parts) {
    const byte = INDEX.get(part);
    if (byte === undefined) return null;
    seed = seed * 256 + byte;
  }
  return seed;
}

export const SEED_WORD_COUNT = WORDS.length;
