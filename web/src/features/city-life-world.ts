import { GOVERNMENTS } from "../ui/text";
import { TRADITIONS } from "../map/deep/traditions";
import { AFTER_BONDAGE, BONDAGE, CHILD_EARLY, DAY, SCHOOL, WOMEN } from "./city-life-ages";
import { COMING, COMING_AGE, FUNERAL, FUNERAL_AGE, WEDDING, WEDDING_AGE } from "./city-life-culture";
import { climateOf, dressOf, foodOf, jobChanges, lower, petsOf, row, year } from "./city-life-base";
import { factsUntil, isHard, TAG_NAME } from "./city-life-facts";
import { article, capital, fill, hash, pick, pickSome } from "./city-life-hash";
import { ERA, popularNames, personName } from "./city-life-names";
import type { Item, TownContext } from "./city-life-types";

const para = (text: string): Item => ({ kind: "p", text });
const clampAge = (age: number): number => Math.max(0, Math.min(7, age));

/** One day (354): morning, midday and evening, by age and culture. */
export function aDay(ctx: TownContext): Item[] {
  const food = foodOf(ctx.culture);
  const parts = DAY[clampAge(ctx.civAge)]!;
  const values = { food: food.grain, drink: food.drink, town: ctx.name };
  return parts.map((variants, index) => {
    const label = ["Morning", "Midday", "Evening"][index]!;
    const line = fill(pick(variants, ctx.id, index, 354), values);
    return para(line.startsWith(label) ? line : `${label}. ${line}`);
  });
}

/** Typical meals (357): from the culture, the coast and river, the town's goods and the age. */
export function meals(ctx: TownContext): Item[] {
  const food = foodOf(ctx.culture);
  const age = clampAge(ctx.civAge);
  const seed = hash(ctx.id, 357);
  const goods = ctx.goods.map((good) => good.toLowerCase());
  const extras: string[] = [];
  if (ctx.coast || goods.includes("fish")) extras.push(pick(["fish, dried or fresh, most days", "shellfish from the shallows on feast days", "salt fish for the winter"], seed, 1));
  if (ctx.river && !ctx.coast) extras.push(pick(["river fish fried in a pan", "eels and reed shoots", "mud-baked carp"], seed, 2));
  if (goods.includes("spices")) extras.push("spices in everything, even the porridge");
  if (goods.includes("salt")) extras.push("meat salted in the autumn to last the year");
  if (goods.includes("grain") && ctx.life?.staple) extras.push(`${ctx.life.staple} in more shapes than anyone can count`);
  const kitchen = ["cooked on an open fire", "cooked in a clay pot", "cooked in a pot on the hearth", "cooked on a coal range", "cooked on gas rings", "heated in a box with a timer", "ordered by phone and brought to the door", "grown in trays in the next corridor"][age]!;
  const morning = pick([`${capital(food.grain)} with ${food.drink}.`, `A slice of ${food.grain}, and ${food.drink}.`, `${capital(food.drink)} and ${food.grain}, standing up.`], seed, 3);
  const main = pick([`${capital(food.side)} and ${food.grain}, ${kitchen}.`, `A bowl of ${food.side}, ${kitchen}, with ${food.grain} to mop it up.`, `${capital(food.grain)} and ${food.side}, ${kitchen}.`], seed, 4);
  const items = [para(`Breakfast: ${morning}`), para(`Main meal: ${main}`)];
  if (extras.length > 0) items.push(para(`${capital(extras.join("; "))}.`));
  const poor = ["Hunger is a season, not an accident.", "The poor eat the same meal as the rich without the meat.", "In lean years bread is cut with bark and acorns.", "The ships bring food from afar that few can afford.", "Tinned food has arrived, and cheap sugar.", "Food is cheap and plentiful, and many eat badly by choice.", "Food comes from three continents and spoils in the fridge.", "Every meal is counted in the ledger of the shared kitchen."][age]!;
  items.push(para(poor));
  return items;
}

/** Clothes by climate and age (358), and pets (374). */
export function dressAndPets(ctx: TownContext): Item[] {
  const { cloth, warm, head } = dressOf(ctx.culture);
  const climate = climateOf(ctx.biome);
  const age = clampAge(ctx.civAge);
  const seed = hash(ctx.id, 358);
  const wear = age >= 5 ? pick(["Most people wear mass-made cotton, with a local touch at the collar.", "Clothes come off a rack, and the old styles come out on feast days.", "Ready-made clothes are cheap, and the old garments are kept for weddings."], seed, 1)
    : age === 4 ? "Factory cloth has taken over from home weaving, and a second coat is a luxury."
    : `People wear ${cloth}.`;
  const weather = climate === "cold" ? `In the cold months, ${warm}, and ${head}.` : climate === "hot" ? `In the heat, little is worn, and ${head} keeps off the sun.` : `When it rains, ${warm}; in summer, ${head}.`;
  const pets = pickSome(petsOf(ctx.culture), 2, seed, 2);
  const petLine = pick([`Pets here include ${pets[0]} and ${pets[1]}.`, `People keep ${pets[0]}, or ${pets[1]}, and treat them as kin.`, `Many homes have ${pets[0]}. Some have ${pets[1]}.`], seed, 3);
  const items: Item[] = [para(wear), para(weather), para(petLine)];
  items.push(para(["Children go bare in summer and wear their elders' cloth in winter.", "Children are dressed as small adults, and aprons are the only difference.", "Children wear what the older ones have grown out of, and everything is patched.", "Children have clothes cut for them, and a Sunday set that must be kept clean.", "Children wear factory clothes, and the older ones wear their father's cap.", "Children wear bright clothes, and a school badge.", "Children wear what the screen shows, and what they can wash.", "Children wear fitted suits in the commons, and play in the same all week."][age]!));
  return items;
}

/** Wedding, funeral, coming of age (359 to 361). */
export function customs(ctx: TownContext): Item[] {
  const age = clampAge(ctx.civAge);
  return [
    { kind: "label", text: "Weddings" }, para(`${row(WEDDING, ctx.culture)} ${WEDDING_AGE[age]}`),
    { kind: "label", text: "Funerals" }, para(`${row(FUNERAL, ctx.culture)} ${FUNERAL_AGE[age]}`),
    { kind: "label", text: "Coming of age" }, para(`${row(COMING, ctx.culture)} ${COMING_AGE[age]}`),
  ];
}

const schoolWords = (share: number): string => {
  if (share < 0.02) return "Almost no child goes to school.";
  const about = Math.round(share * 100);
  if (share < 0.2) return `Only about ${about} in 100 children go to school.`;
  if (share < 0.6) return `About ${about} in 100 children go to school.`;
  if (share < 0.95) return `About ${about} in 100 children go to school, and most of the rest are working.`;
  return "Nearly every child goes to school.";
};

const hoursWords = (hours: number): string => {
  if (hours >= 66) return `A usual working week is ${hours} hours, with one day of rest at best.`;
  if (hours >= 55) return `A usual working week is ${hours} hours, most of it on one's feet.`;
  if (hours >= 45) return `A usual working week is ${hours} hours.`;
  return `A usual working week is ${hours} hours, and getting shorter.`;
};

/** School (363), the jobs that come and go (364), factory hours (365), children freed from work (366). The numbers are the core's. */
export function workAndSchool(ctx: TownContext): Item[] {
  const age = clampAge(ctx.civAge);
  const seed = hash(ctx.id, 363);
  const life = ctx.life;
  const items: Item[] = [{ kind: "label", text: "School" }, para(pick(SCHOOL[age]!, seed, 1))];
  if (life) items.push(para(schoolWords(life.schooling)));
  if (life) items.push({ kind: "label", text: "Hours of work" }, para(hoursWords(life.workHours)));
  if (age >= 4 && life) {
    const banned = life.childWorkBanned;
    items.push({ kind: "label", text: "Children and work" });
    items.push(para(banned !== null ? `Children have been barred from factory work since ${year(banned)}, and school has taken their place.` : "No law yet bars children from factory work, and many work in mills and mines."));
  } else if (age < 4) {
    items.push({ kind: "label", text: "Children and work" }, para(CHILD_EARLY[age]!));
  }
  const { gone, fresh } = jobChanges(ctx);
  if (fresh.length > 0) items.push({ kind: "label", text: "New work" }, para(`In this age ${ctx.name} has its first ${pickSome(fresh, 3, seed, 4).join(", ")}.`.replace(/, ([^,]*)\.$/, " and $1.")));
  if (gone.length > 0) items.push({ kind: "label", text: "Work that is gone" }, para(`No one in ${ctx.name} works as ${pickSome(gone, 3, seed, 5).map((job) => article(job)).join(", ").replace(/, ([^,]*)$/, " or $1")} any more.`));
  return items;
}

const womenText = (rights: number): string => WOMEN[Math.max(0, Math.min(5, rights))]!;

function bondageText(life: { bondage: number; bondageEnded: number | null }, seed: number): string {
  if (life.bondage === 0 && life.bondageEnded !== null) return `Bondage ended here in ${year(life.bondageEnded)}. ${pick(AFTER_BONDAGE, seed, 1)}`;
  return BONDAGE[Math.max(0, Math.min(3, life.bondage))]!;
}

/** Women's place (367) and bondage (368), as plainly as the sources allow. All of it from the core's record of the realm, as of now. */
export function rights(ctx: TownContext): Item[] {
  const life = ctx.life;
  if (!life) return [];
  const now = year(ctx.nowYear);
  const items: Item[] = [{ kind: "label", text: `Women, in ${ctx.civName} as of ${now}` }, para(womenText(life.womenRights))];
  const far = ctx.foreign;
  const other = ctx.foreignLife;
  if (far && other) {
    items.push(para(other.womenRights === life.womenRights ? `In ${far.civName}, the law is much the same.` : `In ${far.civName}, women have ${other.womenRights > life.womenRights ? "more" : "less"} say: ${lower(womenText(other.womenRights))}`));
  }
  items.push({ kind: "label", text: `Bondage, in ${ctx.civName} as of ${now}` }, para(bondageText(life, hash(ctx.id, 368))));
  if (far && other && (other.bondage !== life.bondage || other.bondageEnded !== life.bondageEnded)) {
    items.push(para(other.bondage === 0 ? `In ${far.civName}, ${other.bondageEnded !== null ? `bondage ended in ${year(other.bondageEnded)}.` : "no one is held in bondage."}` : `In ${far.civName}, bondage still holds, ${["", "by debt", "as serfdom", "as slavery"][other.bondage]}.`));
  }
  return items;
}

/** How long people live (356): the core's own record, which dips in plague, hunger and war years. */
export function lifeExpectancy(ctx: TownContext): Item[] {
  const life = ctx.life;
  if (!life) return [];
  const history = life.lifeHistory;
  const items: Item[] = [{ kind: "p", text: `A child born in ${ctx.civName} this year can expect about ${life.lifeExpectancy} years of life.` }];
  if (history.length > 3) {
    items.push({ kind: "spark", values: history, text: `Expected years of life in ${ctx.civName}, one value for each ten years` });
    const low = Math.min(...history);
    const high = Math.max(...history);
    const at = ctx.lifeYear - (history.length - 1 - history.lastIndexOf(low)) * 10;
    const dip = ctx.facts.filter((fact) => fact.year <= at && fact.year >= at - 10 && isHard(fact)).at(-1);
    if (low < high - 3) items.push(para(`It was lowest, at about ${low}, around ${year(at)}${dip ? `, in the years of ${TAG_NAME[dip.tag]}` : ""}.`));
  }
  return items;
}

/** Common names that change over time (355). */
export function commonNames(ctx: TownContext): Item[] {
  const items: Item[] = [];
  const stamps: number[] = [];
  for (let at = ctx.nowYear; stamps.length < 4 && at >= ctx.foundedYear - ERA; at -= ERA * 2) stamps.push(at);
  for (const at of stamps) items.push(para(`${year(at)}: ${popularNames(ctx.culture, at).join(", ")}.`));
  items.push(para("The fashion for a name lasts a generation or two, and then the grandchildren pick another."));
  return items;
}

const TOOLS = ["a digging stick", "a wooden plow", "an ox plow", "an iron plow", "a steam thresher on hire", "a tractor", "a self-steering tractor", "a drone seeder and trays"];
const SEASON: Readonly<Record<string, readonly string[]>> = {
  mild: ["Rain and mud, and the first green in the ditch.", "Long days and a warm wind, with the fields standing high.", "The light turns amber, and the barns fill.", "Frost on the roofs, and the animals brought in."],
  cold: ["Thaw comes late, and the ground is hard until the end of the month.", "The summer is short, and every hour of light counts.", "Frost comes early, and the harvest is a race.", "The snow is already to the knee, and the paths are lost."],
  hot: ["The last cool weeks, when everything must be planted.", "Heat that no one works through at noon.", "The rains come at last, and the work all day is to catch them.", "The cooler season, with pests in the store."],
};

/** A farmer's year (352), with what really happened in the town that year folded in. */
export function diary(ctx: TownContext, at: number): Item[] {
  const seed = hash(ctx.id, at, 352);
  const age = clampAge(ctx.civAge);
  const climate = climateOf(ctx.biome);
  const grain = ctx.life?.staple || "grain";
  const near = factsUntil(ctx.facts, at).filter((fact) => fact.year === at || fact.year === at - 1);
  const names = ["Spring", "Summer", "Autumn", "Winter"];
  const farmer = personName(ctx.culture, at - 30, seed);
  const lines = [
    `Sowed the ${grain} with ${TOOLS[age]}. ${SEASON[climate]![0]}`,
    `Weeded, mended, and watched the sky. ${SEASON[climate]![1]}`,
    `Brought in the ${grain}. ${SEASON[climate]![2]}`,
    `Sat by the fire with the accounts, and mended the tools. ${SEASON[climate]![3]}`,
  ];
  const items: Item[] = [{ kind: "label", text: `Diary of ${farmer}, near ${ctx.name}, ${year(at)}` }];
  const slotFor = (fact: { id: number }): number => hash(seed, fact.id) % 4;
  lines.forEach((line, index) => {
    const extra = near.filter((fact) => slotFor(fact) === index).map((fact) => ` Word came to the farm: ${fact.text}`).join("");
    items.push(para(`${names[index]}. ${line}${extra}`));
  });
  if (near.length === 0) items.push(para(pick(["A year of no great news. Counted twice, and the sums agreed.", "Nothing came from the town but the usual prices.", "Nothing happened that the old ones will repeat."], seed, 9)));
  return items;
}

const HAULS = ["The caravan takes {n} days.", "The ship sails on the tide.", "The train takes a night.", "The truck comes on Thursdays.", "The air post is quick, if costly."];
const KIND_NAME = ["caravan road", "sea lane", "railway", "highway", "air route"];

/** Letters between this town and another on the same route (353). */
export function letters(ctx: TownContext, at: number): Item[] {
  const link = ctx.link;
  if (!link) return [];
  const seed = hash(ctx.id, link.openedYear, 353);
  const mine = personName(ctx.culture, at - 30, seed);
  const theirs = personName(link.culture, at - 40, seed + 1);
  const good = ctx.goods[0]?.toLowerCase() ?? "cloth";
  const back = foodOf(link.culture);
  const haul = fill(HAULS[Math.min(4, link.kind)]!, { n: 5 + (seed % 20) });
  const news = ctx.facts.filter((fact) => fact.year <= at).at(-1);
  const open = pick(["Dear {to}, I write from {town}.", "To {to} of {their}, from {from}.", "{to}, a line from {town} before the post goes."], seed, 1);
  const first = `${fill(open, { to: theirs, town: ctx.name, their: link.town, from: mine })} ${haul} I send ${good} with this, and ask for ${back.grain} in return. ${news ? `News here: ${news.text}` : "Nothing new here."}`;
  const reply = `${pick(["Dear {to}.", "{to}, your letter came.", "To {to} in {town}."], seed, 2).replace("{to}", mine).replace("{town}", ctx.name)} The ${KIND_NAME[Math.min(4, link.kind)]} between us has served since ${year(link.openedYear)}. ${link.news ? `Here: ${link.news}` : `${link.town} is as it was.`}`;
  return [{ kind: "label", text: `By ${KIND_NAME[Math.min(4, link.kind)]} between ${ctx.name} and ${link.town} in ${link.civName}` }, { kind: "quote", text: first, by: mine }, { kind: "quote", text: reply, by: theirs }];
}

const TOOLS_CMP = ["older in its tools than ours", "about our equal in tools", "ahead of us in its tools"];

/** A traveler who wrote about a foreign land (373). */
export function traveler(ctx: TownContext, at: number): Item[] {
  const far = ctx.foreign;
  if (!far) return [];
  const seed = hash(ctx.id, far.civId, 373);
  const name = personName(ctx.culture, at - 35, seed);
  const food = foodOf(far.culture);
  const mine = foodOf(ctx.culture);
  const dress = dressOf(far.culture);
  const style = lower(row(TRADITIONS, far.culture).name);
  const compare = TOOLS_CMP[Math.sign(far.civAge - ctx.civAge) + 1]!;
  const rule = (GOVERNMENTS[far.government] ?? "Monarchy").toLowerCase();
  const notes = [
    `Their houses are of ${style}, and nothing like ours.`,
    `They eat ${food.grain} where we eat ${mine.grain}, and drink ${food.drink}.`,
    `They wear ${dress.cloth}.`,
    `They are ${compare}.`,
    `They are ruled as a ${rule}, and it is not spoken of loudly.`,
  ];
  const chosen = pickSome(notes, 4, seed, 2);
  return [
    { kind: "p", text: `${name} of ${ctx.name} traveled to ${far.town} in ${far.civName}, and wrote down what was seen.` },
    { kind: "quote", text: `${chosen.join(" ")} ${pick(["I was treated well, and cheated once.", "I would go again, but not in winter.", "It is a long way, and I came home glad."], seed, 3)}`, by: name },
  ];
}
