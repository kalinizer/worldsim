/** Proverbs for each culture, made from templates and that culture's everyday things. Pure and deterministic. */

/** What the adapter needs to know about a realm: its id, and its leading people. */
export interface ProverbRealm {
  readonly id: number;
  readonly folk: number;
}

/** What the adapter needs to know about a people: the culture it belongs to. */
export interface ProverbFolk {
  readonly culture: number;
}

interface Slots {
  readonly food: string;
  readonly drink: string;
  readonly beast: string;
  readonly weather: string;
  readonly craft: string;
  readonly road: string;
}

interface CultureProverbs {
  readonly slots: Slots;
  readonly templates: readonly string[];
}

/** One row per culture, in the order of TRADITIONS and the core's culture table. */
const TABLE: readonly CultureProverbs[] = [
  {
    slots: { food: "rye bread", drink: "sour malt drink", beast: "the yard dog", weather: "the first snow", craft: "the potter's wheel", road: "the river road" },
    templates: [
      "Share the {food} with a stranger, and {weather} will seem less cold.",
      "A guest at the table is a lamp in the window.",
      "Do not curse {weather}; it feeds the spring.",
      "Measure twice at {craft}, and once in your speech.",
      "Even {beast} barks at strangers and wags at friends; be slower than the dog.",
      "What you carry down {road}, you carry back threefold.",
      "Too much {drink} loosens the tongue and tightens the debt.",
      "A roof raised by many hands does not leak.",
      "Old songs are bread for a long winter.",
      "Who hides the last loaf has already eaten it alone.",
    ],
  },
  {
    slots: { food: "wheat bread", drink: "watered wine", beast: "the house cat", weather: "the noon heat", craft: "the olive press", road: "the hill road" },
    templates: [
      "Count the olives after {weather}, not before.",
      "A small cup shared is better than a full jar hidden.",
      "Let {drink} wait until the work is done.",
      "Even {beast} watches the door better than a hired guard.",
      "Let {craft} turn slowly; hurry cracks the jar.",
      "Who walks {road} with open hands comes home with full ones.",
      "Share the {food}, and no one at the table is a stranger.",
      "Do not ask the sea for an apology; learn to swim.",
      "A kind word costs less than a coin and buys more.",
      "The shadow of a guest is a blessing on the floor.",
    ],
  },
  {
    slots: { food: "flatbread", drink: "mint tea", beast: "the camel", weather: "the dry wind", craft: "the loom", road: "the caravan road" },
    templates: [
      "Tie the camel first, then give thanks.",
      "A carpet woven at {craft} outlasts {weather}.",
      "Salt and {food} bind a promise.",
      "Who hurries across {road} arrives with empty hands and a full heart.",
      "Water is a guest; welcome it while it stays.",
      "A closed door keeps out the thief and the blessing alike.",
      "Show me your companions, and I will tell you your road.",
      "Even {beast} remembers the well that you forgot.",
      "A lie saves a moment and costs a year.",
      "Drink {drink} slowly, and let anger cool first.",
    ],
  },
  {
    slots: { food: "barley bread", drink: "sour ale", beast: "the gray hound", weather: "the winter gale", craft: "the forge", road: "the fjord path" },
    templates: [
      "A strong hull is built on the shore, not at sea.",
      "Feed {beast} before you ask it to guard the door.",
      "A ship that hides from {weather} never finds a harbor.",
      "Words at the hearth should be as honest as iron.",
      "Share {food} before a quarrel grows; a full table has few enemies.",
      "Pass {drink} after the oars are stowed, not before.",
      "Who walks {road} with an open hand finds the door open.",
      "At {craft}, strike while the metal is soft.",
      "Gold is cold at the funeral feast; a good name is warm.",
      "No one remembers how long a brave deed took.",
    ],
  },
  {
    slots: { food: "oat cakes", drink: "mead", beast: "the herding dog", weather: "the mist", craft: "the loom", road: "the moor path" },
    templates: [
      "A fence between friends keeps the friendship standing; a plate of {food} keeps it warm.",
      "The oldest stone remembers the hands that raised it.",
      "Sing to the cattle, and they come home through {weather}.",
      "A borrowed cup returned full with {drink} keeps the hearth warm.",
      "Do not mistake a loud voice for a true word.",
      "Let {beast} lead when {weather} hides the hill.",
      "A song at {craft} makes the work short.",
      "What is told in the hall is heard in the valley.",
      "A small fire warms the hands; a small grudge burns the house.",
      "Walk {road} slowly, and you will meet yourself sooner.",
    ],
  },
  {
    slots: { food: "taro", drink: "coconut water", beast: "the village pig", weather: "the coming storm", craft: "the outrigger canoe", road: "the reef path" },
    templates: [
      "The wave you fear is the one you did not watch.",
      "Plant {food} before you boast of the harvest.",
      "Even {beast} knows the house that feeds it.",
      "Read {weather} in the birds before it reaches the reef.",
      "Build {craft} with the whole village, and it will carry the whole village.",
      "Offer {drink} to a paddler, and the voyage grows shorter.",
      "Speak softly in the canoe; the water hears everything.",
      "A guest is a tide; make them welcome while it is high.",
      "Walk {road} at low tide, and let the sea keep its secrets.",
      "Do not tie your boat to a stone you cannot lift.",
    ],
  },
  {
    slots: { food: "steamed millet", drink: "hot tea", beast: "the ox", weather: "the spring rain", craft: "the brush", road: "the canal road" },
    templates: [
      "Take the first step before you measure {road}.",
      "The patient farmer does not pull the rice to make it grow.",
      "A single tree makes no forest; many hands make a roof.",
      "Put your words in ink, and your doubts in action.",
      "Even {beast} walks slowly and arrives before dusk.",
      "Wait for {weather}, and the seed will wait with you.",
      "A cup of {drink} settles the meeting before it starts.",
      "A single careful stroke of {craft} is worth a hundred hasty ones.",
      "Do not show your back to {road}; walk it with a friend.",
      "A shared bowl of {food} settles more quarrels than a hall of judges.",
    ],
  },
  {
    slots: { food: "rice", drink: "green tea", beast: "the cricket in its cage", weather: "the plum rain", craft: "the brush", road: "the mountain path" },
    templates: [
      "Let {drink} cool before you drink it, and your words before you speak them.",
      "A single stroke of {craft} can mend a letter or ruin it.",
      "Even {beast} sings loudest when no one is listening.",
      "In {weather}, mend the roof you have; do not dream of another.",
      "A folded paper keeps its creases; a harsh word keeps its fold.",
      "Autumn leaves fall one by one; the tree is ready.",
      "Who climbs {road} with empty hands carries stones from the valley.",
      "The straightest pine grew in the wind, not against it.",
      "A good teacher opens the door and steps aside.",
      "A bowl of {food} is worth more than a fine speech.",
    ],
  },
  {
    slots: { food: "lentil flatbread", drink: "buttermilk", beast: "the temple elephant", weather: "the monsoon rain", craft: "the potter's wheel", road: "the river road" },
    templates: [
      "Even {beast} steps aside for the ant when the road is narrow.",
      "A guest in the house is a festival in the heart, and {food} is the feast.",
      "Wash the rice before it cooks; weigh the word before it leaves.",
      "When {weather} comes, the river fills and the roof is tested.",
      "A lamp lit for one lights the street.",
      "Patience at {craft} turns clay into a lamp.",
      "A rupee spent on a guest returns as a story.",
      "Who sings along {road} shortens the journey.",
      "Where {drink} is poured with love, even a small cup is enough.",
      "Do not count the seeds before the harvest dance.",
    ],
  },
  {
    slots: { food: "flatbread with dates", drink: "spiced coffee", beast: "the falcon", weather: "the sandstorm", craft: "the tile kiln", road: "the desert track" },
    templates: [
      "Offer {food} and salt to a guest, and the door stays open.",
      "Plant a tree whose shade you will not sit under.",
      "Let {craft} teach patience: fire slowly, and the wall lasts.",
      "Measure the water before you promise the garden.",
      "A closed hand holds sand; an open hand holds water.",
      "When {weather} comes, the wall you built together holds.",
      "Even {beast} returns to the glove that fed it.",
      "Let {drink} be bitter; let counsel be sweeter.",
      "Walk {road} by morning; the noon sun argues with fools.",
      "A kind welcome opens a door that no key fits.",
    ],
  },
  {
    slots: { food: "millet porridge", drink: "palm wine", beast: "the goat", weather: "the harmattan wind", craft: "the mud wall", road: "the market road" },
    templates: [
      "Who builds {craft} must know the rain.",
      "A baobab grows slowly, and the village rests under it.",
      "When the drums speak, the feet answer before the mind.",
      "Raise the roof with your neighbors; the storm will ask who helped.",
      "Share {food} with a traveler, and the road will remember you.",
      "Pour {drink} for the elders first, and strangers become guests.",
      "Do not show the granary to a hungry stranger without opening it.",
      "Words are like {weather}: once loose, they dry everything.",
      "Do not blame {beast} for wandering when the gate stands open.",
      "Walk {road} early, before the sun makes every bargain heavy.",
    ],
  },
  {
    slots: { food: "maize porridge", drink: "soured milk", beast: "the calf", weather: "the first rain", craft: "the painted wall", road: "the cattle path" },
    templates: [
      "A village is a circle; every wall holds the next.",
      "Let {craft} tell who lives inside; let the door tell who is welcome.",
      "Count your cattle by the footprints, not by the dust.",
      "Prepare the field before {weather}, and the earth will keep its promise.",
      "Call {beast} home before dark, and it will know your voice.",
      "Offer {drink} to the guest, and the second cup makes them kin.",
      "Share {food} from one pot, and no one leaves hungry.",
      "A stranger is a guest until the morning; then make them family.",
      "Walk {road} with the herd, and you will never lose the way.",
      "The drum does not lie about the feet.",
    ],
  },
  {
    slots: { food: "maize cakes", drink: "frothy chocolate", beast: "the turkey", weather: "the summer storm", craft: "the mason's chisel", road: "the causeway" },
    templates: [
      "Feed {beast} before the feast, and the feast will feed you.",
      "The rain comes from the mountain; the corn comes from the hand.",
      "A house on {road} must be built before the water rises.",
      "Write it in stone if it is true; if it is not, leave it in dust.",
      "The sun counts the days and never hurries.",
      "A gift of {food} is a gift of the whole year.",
      "The jaguar sleeps; do not take its silence for sleep.",
      "When {weather} comes, the field drinks; the hand fills the granary.",
      "Offer {drink} to the elders, and the foam settles the talk.",
      "At {craft}, patience cuts the stone that strength cannot lift.",
    ],
  },
  {
    slots: { food: "boiled potatoes", drink: "maize beer", beast: "the llama", weather: "the mountain frost", craft: "the terrace wall", road: "the mountain path" },
    templates: [
      "Who lays {craft} stone by stone feeds the village.",
      "Even {beast} carries what it is given, not what you brag of.",
      "Climb slowly, and the mountain lets you pass.",
      "When {weather} arrives at dawn, bring the herd home by dusk.",
      "Do not weave your words too tightly; leave room for the wind.",
      "The stone that fits was cut before it was moved.",
      "Share the {food}, and the cold loses its teeth.",
      "Who stores the harvest takes the winter from the children's bowl.",
      "A trail made by one is a path; made by all, it becomes {road}.",
      "Pass {drink} at the work party, and the wall rises faster.",
    ],
  },
  {
    slots: { food: "sticky rice", drink: "coconut milk", beast: "the water buffalo", weather: "the flood tide", craft: "the raised house", road: "the river path" },
    templates: [
      "Build {craft} on posts, and let the water pass beneath.",
      "The river feeds the field and asks for its name on the deed.",
      "Plant the rice with a song; harvest it with a neighbor.",
      "Even {beast} knows the mud better than the merchant.",
      "A roof of leaves is thin; a roof of kin is thick.",
      "When {weather} rises, the whole village becomes one roof.",
      "Offer {drink} to the guest, and the road grows shorter.",
      "Share {food} with the fishermen, and the catch will last.",
      "Walk {road} after the rain, and count the bridges first.",
      "Who throws the net must pull it.",
    ],
  },
  {
    slots: { food: "boiled mutton and dumplings", drink: "fermented mare's milk", beast: "the horse", weather: "the white blizzard", craft: "the felt tent", road: "the open steppe" },
    templates: [
      "Let {craft} take an hour to raise and a lifetime to keep warm.",
      "Even {beast} knows the way home through {weather}.",
      "Do not count the herd in spring; count it after winter.",
      "A stranger is sent by the sky; set out {drink} before you ask their name.",
      "Across {road}, a promise is the only fence that travels.",
      "A bow at rest is not weak; it is waiting for the right moment.",
      "Share {food} with a traveler, and the fire burns warmer.",
      "A young rider who races alone reaches the finish with no one to see.",
      "The felt wall keeps out the wind, not a brother's advice.",
      "Move camp before the grass is gone, not after.",
    ],
  },
  {
    slots: { food: "barley bread and onions", drink: "date beer", beast: "the ox", weather: "the flood", craft: "the stone block", road: "the river road" },
    templates: [
      "When {weather} rises on its own time, your field must be ready.",
      "A wall painted for the gods also keeps out the dust.",
      "Count the grain in the store before {weather} comes.",
      "Remember {beast} that pulls the plow and shares the harvest.",
      "A small measure honest twice is better than a large one honest once.",
      "Who digs the canal drinks the water with the whole town.",
      "Walk {road} at dawn, and the day will be yours.",
      "Break {food} in the field, and it tastes of the harvest.",
      "Cut {craft} true, and the wall will not argue.",
      "Pour {drink} for the workers before the sun is high.",
    ],
  },
  {
    slots: { food: "corn mush and beans", drink: "pine needle tea", beast: "the horse", weather: "the cold wind", craft: "the loom", road: "the mesa trail" },
    templates: [
      "The corn remembers who planted it.",
      "Walk lightly on the earth, and it will carry your children.",
      "A story told by the fire is a wall against {weather}.",
      "Offer {drink} to a guest, and the cold stays at the door.",
      "At {craft}, the hand learns patience with the thread.",
      "Share the last of {food}, and the circle stays whole.",
      "Do not speak for the river; listen to it first.",
      "Who walks {road} with open ears learns the land.",
      "Even {beast} carries you far; the blessing of the fire brings you home.",
      "When you take from the earth, leave something for the next snow.",
    ],
  },
];

function fill(template: string, slots: Slots): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => slots[key as keyof Slots] ?? "");
}

/** Safe index for any number, wrapping into 0 to length - 1. */
function wrap(value: number, length: number): number {
  if (!Number.isFinite(value)) return 0;
  const n = Math.trunc(value) % length;
  return n < 0 ? n + length : n;
}

/** FNV-style mix of the culture and seed, used only to choose a template. */
function hash(culture: number, seed: number): number {
  let h = 0x811c9dc5;
  for (const part of [culture, seed]) {
    h = Math.imul(h ^ (part | 0), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
  }
  return h;
}

const FILLED: readonly (readonly string[])[] = TABLE.map(({ slots, templates }) => templates.map((template) => fill(template, slots)));

/** Number of culture rows, the same as TRADITIONS. */
export const PROVERB_CULTURES = TABLE.length;

/** Normalizes any culture number to one of the rows, wrapping around. */
export function cultureRow(culture: number): number {
  return wrap(culture, TABLE.length);
}

/** How many proverbs the culture has. */
export function proverbCount(culture: number): number {
  return FILLED[cultureRow(culture)]!.length;
}

/** The proverb at a fixed position, wrapping around. */
export function proverbAt(culture: number, index: number): string {
  const list = FILLED[cultureRow(culture)]!;
  return list[wrap(index, list.length)]!;
}

/** One proverb for a culture, chosen from its templates by seed. Same inputs always give the same text. */
export function proverbOf(culture: number, seed: number): string {
  const row = cultureRow(culture);
  const list = FILLED[row]!;
  return list[hash(row, seed) % list.length]!;
}

/** The culture's proverbs in template order, up to count when given. */
export function proverbsOf(culture: number, count: number = Number.POSITIVE_INFINITY): string[] {
  const list = FILLED[cultureRow(culture)]!;
  const limit = Number.isFinite(count) ? Math.max(0, Math.min(list.length, Math.trunc(count))) : list.length;
  return list.slice(0, limit);
}

/**
 * The culture a realm speaks with: the culture of its leading people, or, when the
 * record does not say yet, a stable pick by realm id (the same mixer as `hash`).
 */
export function realmCulture(civ: ProverbRealm, folks: ReadonlyMap<number, ProverbFolk>): number {
  const folk = folks.get(civ.folk);
  if (folk) return cultureRow(folk.culture);
  return cultureRow(hash(0, civ.id));
}

/** A few of a realm's proverbs, chosen only by the realm's id so the lines stay put as years pass. */
export function realmProverbs(civ: ProverbRealm, folks: ReadonlyMap<number, ProverbFolk>, count = 3): string[] {
  const culture = realmCulture(civ, folks);
  const total = proverbCount(culture);
  const wanted = Math.max(1, Math.min(total, Math.trunc(count) || 0));
  const picked: string[] = [];
  const start = Math.abs(Math.trunc(civ.id)) || 0;
  for (let step = 0; step < total && picked.length < wanted; step++) {
    const line = proverbAt(culture, start * 7 + step * 3);
    if (!picked.includes(line)) picked.push(line);
  }
  // A short table could step through fewer lines than asked; fill the rest in template order.
  if (picked.length < wanted) {
    for (const line of proverbsOf(culture)) {
      if (picked.length >= wanted) break;
      if (!picked.includes(line)) picked.push(line);
    }
  }
  return picked;
}
