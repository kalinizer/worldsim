import { factsUntil, isHard, memorable, TAG_NAME, type Fact, type Tag } from "./city-life-facts";
import { article, capital, fill, hash, pick, pickFresh } from "./city-life-hash";
import { dressOf, jobsOf, lifeAt, petsOf, relative, stapleOf, year } from "./city-life-base";
import { familyName, personName } from "./city-life-names";
import type { Item, Owner, PersonCard, Pick, TownContext } from "./city-life-types";

const AGES = [11, 16, 21, 26, 31, 36, 42, 49, 56, 64, 73];

/** Keeps a witness or bystander's age within what the core says people live in that year. */
function capAge(ctx: TownContext, at: number, age: number): number {
  const expected = lifeAt(ctx, at);
  return expected === null ? age : Math.max(5, Math.min(age, Math.round(expected * 1.3)));
}

/** Oldest age a town could plausibly hold in a year, or 0 when the core has not said. */
function oldestAge(ctx: TownContext, at: number): number {
  const expected = lifeAt(ctx, at);
  return expected === null ? 0 : Math.max(5, Math.round(expected * 1.3));
}

/** A lived moment, in the person's own words, for each kind of thing that can happen to a town. Three or more each. */
const MOMENTS: Readonly<Record<Tag, readonly string[]>> = {
  plague: [
    "The sickness of {y} reached {town} when {name} was {age}. It took {rel}, and the house was quiet for a year.",
    "In {y} a plague came. {name} was {age}, and was sent to a cousin outside the town, and came back to find {rel} gone.",
    "{name} lived through the plague of {y} at {age}, and still will not drink from the well {rel} drank from.",
  ],
  famine: [
    "In {y} the harvest failed. {name} was {age}, and ate {bad} for a winter.",
    "The hunger of {y} sent {rel} to look for work elsewhere. {name}, {age}, stayed with the goats, and did not see them again.",
    "{name} was {age} in the hungry year of {y}, when the family sold {sold} for flour.",
  ],
  drought: [
    "In {y} the rains did not come. {name}, {age}, carried water from two hours away, twice a day.",
    "The dry year of {y} cracked the fields. {name} was {age} and remembers the dust more than the hunger.",
    "{name} was {age} when the wells fell in {y}, and the whole street queued at the one that held.",
  ],
  flood: [
    "In {y} the water came into {town}. {name}, {age}, spent three nights on a roof with {rel}'s goats.",
    "The flood of {y} took the low houses. {name} was {age} and helped carry the old up the hill.",
    "{name} was {age} when the water rose in {y}, and has kept the high-water mark painted on the door.",
  ],
  quake: [
    "The ground shook in {y}. {name} was {age}, and ran out in the dark with one shoe.",
    "In the quake of {y}, {name}, {age}, was pulled from under a roof beam by a neighbor.",
    "{name} was {age} the year {town} shook, {y}, and sleeps in the open on warm nights still.",
  ],
  ash: [
    "The mountain burned in {y}, and ash lay on {town} like gray snow. {name} was {age} and swept roofs for a month.",
    "In {y} ash fell for three days. {name}, {age}, tied a wet cloth over the face and carried on.",
    "{name} was {age} when the ash came in {y}, and remembers that the sky was brown at noon.",
  ],
  fire: [
    "In {y} fire went through {town}. {name} was {age} and passed buckets until the sun came up.",
    "{name}, {age}, lost the family house to the fire of {y}, and rebuilt it in stone.",
    "A great fire burned in {y}. {name} was {age}, and the smell of smoke still turns the stomach.",
  ],
  sack: [
    "In {y} {town} was taken. {name} was {age}, and hid in {hide} until the soldiers had gone.",
    "The soldiers of {y} took what they pleased. {name}, {age}, kept quiet in {hide}, and the family did the same for years.",
    "{name} was {age} when {town} fell in {y}, and has never told anyone what was seen from {hide}.",
  ],
  victory: [
    "In {y} the side of {town} won. {name}, {age}, remembers the bells and the free bread.",
    "The victory of {y} sent the street into the square. {name} was {age} and was lifted onto a shoulder.",
    "When news of the win came in {y}, {name}, {age}, was already at the gate.",
  ],
  peace: [
    "Peace came in {y}. {name} was {age}, and the first sign of it was salt in the market again.",
    "In {y} the fighting ended. {name}, {age}, remembers the quiet more than the cheering.",
    "{name} was {age} when the peace of {y} was signed, and the family planted a tree for it.",
  ],
  war: [
    "War came in {y}. {name}, {age}, carried water to the soldiers and watched the road for news of {rel}.",
    "In {y} the men and women of {town} marched. {name} was {age} and was left to mind the shop.",
    "{name} was {age} in the war of {y}, and learned to eat whatever there was.",
  ],
  faith: [
    "In {y} the temples changed. {name}, {age}, followed the new customs with some doubts.",
    "The faith of {town} shifted in {y}. {name} was {age}, and kept the old words at home.",
    "{name} was {age} when the priests changed in {y}, and the festival days moved with them.",
  ],
  founding: [
    "In {y}, when {name} was {age}, something new began in {town}, and the street talked of little else.",
    "{name}, {age}, was there in {y} when {town} took a new step, and held a lamp for the work.",
    "Something new began in {y}. {name} was {age} and carried the first load.",
  ],
  other: [
    "In {y} something changed in {town}. {name} was {age}, and remembers the argument it started.",
    "{name}, {age}, remembers {y} as the year the street got a new subject to argue about.",
    "The news of {y} reached {name}, {age}, in the middle of the market, and every stall went quiet.",
  ],
};

const BAD = ["boiled bark", "acorn flour", "the seed grain", "boiled leather", "nettles and not much else"];
const SOLD = ["the good blanket", "the best pot", "the cart", "the goat", "the wedding cloth"];
const HIDE = ["a dry well", "the grain bin", "a reed bed", "the loft", "a neighbor's cistern", "the cellar"];

const CALM = [
  "{name} has seen no great disaster in {town}. The years have gone by in seasons, one very like the next.",
  "Nothing is recorded to have happened to {town} in {name}'s time that its people would call a disaster, and {name} counts that as luck.",
  "It has been a quiet life in {town}. The big events were weddings, harvests and the odd argument over a boundary.",
];

function slots(ctx: TownContext, name: string, fact: Fact, born: number, seed: number): Record<string, string | number> {
  return {
    y: year(fact.year),
    town: ctx.name,
    name,
    age: Math.max(1, fact.year - born),
    rel: relative(seed, fact.id).some,
    bad: pick(BAD, seed, fact.id, 1),
    sold: pick(SOLD, seed, fact.id, 2),
    hide: pick(HIDE, seed, fact.id, 3),
  };
}

/** The job of a person of this age. Children and the very old have their own. */
export function jobOf(ctx: TownContext, age: number, seed: number): string {
  if (age < 13) {
    if (ctx.life && ctx.life.schooling >= 0.8) return "a schoolchild";
    return "a child";
  }
  const trade = pick(jobsOf(ctx), seed, 6);
  return article(trade);
}

/** Someone who lives in the town in the given year: a name, a trade, a short life tied to what happened. */
export function buildPerson(ctx: TownContext, pickOf: Pick): PersonCard {
  const at = Math.min(pickOf.year, ctx.endedYear ?? pickOf.year);
  const seed = hash(ctx.id, pickOf.nth, at);
  const expected = lifeAt(ctx, at);
  const ceiling = expected === null ? null : Math.round(expected * 1.3);
  const eligible = ceiling === null ? AGES : AGES.filter((age) => age <= Math.max(14, ceiling));
  const age = pick(eligible, seed, 4);
  const born = at - age;
  const name = personName(ctx.culture, born, seed);
  const job = jobOf(ctx, age, seed);
  const past = factsUntil(ctx.facts, at);
  const lived = memorable(past.filter((fact) => fact.year >= born + 4), 3);
  const earlier = memorable(past.filter((fact) => fact.year < born + 4 && fact.year >= born - 70 && isHard(fact)), 1);
  const story: string[] = [];

  const first = ctx.owners.find((owner) => owner.from <= born && (owner.to === null || owner.to > born));
  const now = ctx.owners.find((owner) => owner.from <= at && (owner.to === null || owner.to > at));
  if (first && now && first.civ !== now.civ) {
    story.push(`${name} was born in ${year(born)}, when ${ctx.name} belonged to ${first.name}. It belongs to ${now.name} now.`);
  } else {
    story.push(pick([`${name} was born in ${year(born)} in ${ctx.name}.`, `${name} has lived in ${ctx.name} since ${year(born)}.`, `${name} came into the world in ${ctx.name} in ${year(born)}.`], seed, 9));
  }
  if (earlier[0]) {
    const old = earlier[0];
    story.push(pick([`Before that, ${name}'s parents lived through ${TAG_NAME[old.tag]} of ${year(old.year)}, and talk of it was part of growing up.`, `${name} grew up on stories of ${TAG_NAME[old.tag]} of ${year(old.year)}, told by the old.`, `The family still spoke of ${TAG_NAME[old.tag]} of ${year(old.year)} when ${name} was small.`], seed, 14));
  }
  const used = new Set<string>();
  for (const fact of lived) story.push(fill(pickFresh(MOMENTS[fact.tag], used, seed, fact.id), slots(ctx, name, fact, born, seed)));
  if (lived.length === 0) story.push(fill(pick(CALM, seed, 10), { name, town: ctx.name }));

  const food = stapleOf(ctx);
  const pet = pick(petsOf(ctx.culture), seed, 12);
  const lines = food
    ? [
        "{name} is {job}. Supper is {food}, and at home there is {pet}.",
        "These days {name} is {job}, eats {food} most nights, and keeps {pet}.",
        "{name} is {job}. The house has {pet} and a pot of {food} on the fire.",
      ]
    : [
        "{name} is {job}, and at home there is {pet}.",
        "These days {name} is {job}, and keeps {pet}.",
        "{name} is {job}. The house has {pet}.",
      ];
  story.push(fill(pick(lines, seed, 13), { name, job, food: food ?? "", pet }));
  return { name, age, job, year: at, story, facts: [...earlier, ...lived], look: { id: hash(ctx.id, pickOf.nth, at, 77) % 100000 + 1, age } };
}

/** A person who is not the one on the card, for the sections about a street or a witness. */
function someone(ctx: TownContext, seed: number, at: number, age: number): { name: string; job: string } {
  return { name: personName(ctx.culture, at - age, seed), job: article(pick(jobsOf(ctx), seed, 6)) };
}

const WITNESS: Readonly<Record<Tag, readonly string[]>> = {
  plague: ["I was {age}. We shut the shutters and left bread outside the doors of the sick. Not all of it was taken.", "It came in through the market. By the second week every house had someone ill, and the bells never stopped.", "I was {age}. My {kin} went in three days. We did not burn anything, we only waited."],
  famine: ["I was {age}. We ate once a day, then once every two. The grain price doubled every month.", "The fields gave nothing. We watched the road for carts that did not come.", "I was {age}. We sold the tools first, then the beds."],
  drought: ["I was {age}. The river became a road of stones, and we walked up it to find water.", "The sky stayed blue all summer. By harvest there was nothing to bring in.", "I was {age}. The old men said they had never seen the well so low."],
  flood: ["I was {age}. The water came at night, quietly, and was at the beds before anyone woke.", "We lost the low field and two houses. It was a week before the mud dried.", "I was {age}. A man from the next street swam out with a rope, and we pulled six people to the roof."],
  quake: ["I was {age}. The noise came first, then the floor moved, then the roof was in the room.", "It lasted less time than a prayer, and took half the street.", "I was {age}. For a month we slept in the square, and no one wanted to go indoors."],
  ash: ["I was {age}. At midday we lit lamps. The ash was in the bread and the water.", "It fell soft at first. Then the roofs began to creak.", "I was {age}. The animals knew before we did and would not stay in the yard."],
  fire: ["I was {age}. The wind took it from roof to roof, and there was nothing to do but run.", "We formed a line to the river. It was no use, but we kept on.", "I was {age}. After the fire, the streets were wider, and we were poorer."],
  sack: ["I was {age}. They came at dawn. Some of us ran, and some were not fast enough.", "The gates were opened from inside, so the old men said.", "I was {age}. We hid in the cellar and listened to boots overhead for a day."],
  victory: ["I was {age}. We heard the news at noon, and by evening the whole street was singing. Some were silent, for who they had lost.", "The bells rang until the ropes wore through. I will not forget it.", "I was {age}. I remember the smell of roast meat, and a neighbor who wept and laughed at the same time."],
  peace: ["I was {age}. The soldiers came home thin. We fed them what we had.", "It did not feel like a victory. It felt like the end of a long cough.", "I was {age}. The day after, someone opened the old inn, and we sat there and said nothing."],
  war: ["I was {age}. The young ones left in spring. Some of them came back.", "We could hear it, some days, from the hill. The rest of the time we planted.", "I was {age}. Prices rose, the roads emptied, and no one spoke of it at table."],
  faith: ["I was {age}. The old words were forbidden for a year, then tolerated, then taught.", "The priests changed and the bells changed. The grandmothers did not.", "I was {age}. We went to the new house of prayer once to be seen, and the old one for the rest."],
  founding: ["I was {age}. I carried stones for it, and was paid in bread.", "We watched it go up for a year, and complained all the while. Then it was done, and we were proud.", "I was {age}. They let the children in on the first day, to see."],
  other: ["I was {age}. It was talked of for months, and then another subject came.", "I do not remember the details, only that no one agreed on them.", "I was {age}. The street had two stories about it, and both were wrong."],
};

/** For each memorable event, someone who was there. */
export function witnesses(ctx: TownContext, at: number): Item[] {
  const items: Item[] = [];
  const used = new Set<string>();
  for (const fact of memorable(factsUntil(ctx.facts, at), 4)) {
    const age = capAge(ctx, fact.year, pick([9, 14, 19, 24, 31, 40], ctx.id, fact.id));
    const who = someone(ctx, hash(ctx.id, fact.id, 370), fact.year, age);
    items.push({ kind: "label", text: `${year(fact.year)}: ${fact.text}` });
    items.push({ kind: "quote", text: fill(pickFresh(WITNESS[fact.tag], used, ctx.id, fact.id, 3), { age, kin: relative(ctx.id, fact.id, 5).bare }), by: `${who.name}, ${who.job}` });
  }
  return items;
}

const KIND: Readonly<Record<string, readonly string[]>> = {
  plague: ["{name}, {job}, left bread on the doorsteps of the sick and knocked once.", "{name}, {job}, sat with the dying at night so the family could sleep, and caught nothing, to everyone's surprise.", "{name}, {job}, carried water to the shut houses of {town} through the whole season."],
  famine: ["{name}, {job}, shared a sack of {grain} with the neighbors and told no one.", "In the hungry year, {name}, {job}, cooked a pot every evening at the end of the street, and anyone could come.", "{name}, {job}, gave the seed grain to a family that had none, and went without for the spring."],
  drought: ["{name}, {job}, let the whole street draw from a private well.", "{name}, {job}, walked water to the old each morning, before work.", "{name}, {job}, shared the last of a barrel with a family of strangers."],
  flood: ["{name}, {job}, rowed back three times for children that were not their own.", "{name}, {job}, opened the upper floor to forty people for a week.", "{name}, {job}, dried the blankets of a whole street over their own stove."],
  quake: ["{name}, {job}, dug through the night for a stranger's family, and found them at dawn.", "{name}, {job}, fed everyone sleeping in the square with the stock of the shop.", "{name}, {job}, held up a beam with both arms until it could be propped."],
  ash: ["{name}, {job}, swept the roofs of the old, and would take no pay.", "{name}, {job}, handed wet cloths to passers-by on the road out of town.", "{name}, {job}, took in the animals of a neighbor who could not feed them."],
  fire: ["{name}, {job}, took in a burned-out family for a winter.", "{name}, {job}, passed buckets all night, and lent the house for the rescued.", "{name}, {job}, rebuilt a neighbor's door before their own."],
  sack: ["{name}, {job}, hid six children in a cellar when the soldiers came, and said they were hers.", "{name}, {job}, fed a wounded stranger of the other side, and no one asked about it.", "{name}, {job}, buried the dead of the street, whichever side they had been on."],
  war: ["{name}, {job}, wrote letters for soldiers who could not write, for no fee.", "{name}, {job}, fed the wounded of both sides at the same table.", "{name}, {job}, kept a candle in the window all war for the late-comers on the road."],
};

/** Small kindnesses recorded next to the hard years. */
export function kindnesses(ctx: TownContext, at: number): Item[] {
  const items: Item[] = [];
  const used = new Set<string>();
  const grain = stapleOf(ctx);
  const hard = memorable(factsUntil(ctx.facts, at).filter((fact) => fact.tag in KIND), 4);
  for (const fact of hard) {
    const age = capAge(ctx, fact.year, 30);
    const who = someone(ctx, hash(ctx.id, fact.id, 375), fact.year, age);
    const tag = fact.tag;
    const lines = KIND[tag]!.filter((line) => grain !== null || (!line.includes("{grain}") && !line.includes("grain")));
    items.push({ kind: "label", text: `${year(fact.year)}: ${fact.text}` });
    items.push({ kind: "p", text: fill(pickFresh(lines, used, ctx.id, fact.id, 4), { name: who.name, job: who.job, town: ctx.name, grain: grain ?? "" }) });
  }
  return items;
}

const NOBLE = [
  ["a minor chief", "a clan elder", "a hunter of renown"],
  ["a landholder", "a temple steward", "a master of a great house"],
  ["a minor lord", "a lord's steward", "a knight with no manor"],
  ["a shipowner", "a merchant prince", "a gentleman of the council"],
  ["a mill owner", "a landlord", "an old family heir"],
  ["a landowner", "an old family heir", "a member of the board"],
  ["an investor", "a landlord with six buildings", "a retired official"],
  ["a stakeholder in the dome fund", "a ring councilor", "a holder of old shares"],
];

/** A beggar, a noble and a merchant on one street, in the same year. */
export function oneStreet(ctx: TownContext, at: number): Item[] {
  const seed = hash(ctx.id, at, 369);
  const age = Math.max(0, Math.min(7, ctx.civAge));
  const fact = memorable(factsUntil(ctx.facts, at).filter(isHard), 1)[0];
  const beggar = someone(ctx, hash(seed, 1), at, capAge(ctx, at, 60));
  const lord = someone(ctx, hash(seed, 2), at, capAge(ctx, at, 45));
  const trader = someone(ctx, hash(seed, 3), at, capAge(ctx, at, 38));
  const rank = pick(NOBLE[age]!, seed, 4);
  const goods = ctx.goods[0]?.toLowerCase() ?? "cloth";
  const cause = fact ? `lost everything in ${TAG_NAME[fact.tag]} of ${year(fact.year)}` : "has no kin left in town";
  return [
    { kind: "p", text: `${beggar.name} sits by the well with a bowl. They ${cause}, and ask for little.` },
    { kind: "p", text: `${lord.name}, ${rank}, walks past without looking down, dressed in ${dressOf(ctx.culture).cloth}, the finest of their kind.` },
    { kind: "p", text: `${trader.name}, a trader in ${goods}, nods to both, and sells to the one who can pay.` },
    { kind: "p", text: pick(["All three drink from the same well, and complain about the same weather.", "At night all three hear the same bell, and wake to the same price of bread.", `All three belong to ${ctx.name}, and none of them thinks the others do.`], seed, 5) },
  ];
}

/** An old person who remembers the town under a realm that is gone. */
export function remembered(ctx: TownContext, at: number): Item[] {
  const gone = ctx.owners.filter((owner) => owner.to !== null && owner.to <= at);
  const lost = gone.filter((owner) => owner.gone).at(-1) ?? gone.at(-1);
  if (!lost || lost.to === null) {
    const old = ctx.formerNames.at(-1);
    return old ? [{ kind: "p", text: `${ctx.name} was once called ${old}. Only the oldest still use the name, and only at home.` }] : [];
  }
  return rememberLost(ctx, at, lost);
}

function rememberLost(ctx: TownContext, at: number, lost: Owner): Item[] {
  const seed = hash(ctx.id, lost.civ, 371);
  const oldest = oldestAge(ctx, at);
  const years = Math.max(1, at - (lost.to ?? at));
  // The name shown is a resident's name; the age comes only from what the core says
  // people live, and a memory that must be older than any resident is told as a story kept.
  const oldAge = oldest === 0 ? 30 : Math.max(13, oldest);
  const old = someone(ctx, seed, at, oldAge);
  const ended = lost.gone ? `${lost.name} is no more` : `${ctx.name} belongs to another realm now`;
  if (oldest === 0 || years <= oldest - 5) {
    const age = oldAge - years;
    const was = oldest === 0 ? "" : `I was ${age} when `;
    const line = oldest === 0
      ? pick([`My parents told me of the day their banners came down in ${year(lost.to!)}. The day after, the tax collector had a new coat.`, `${lost.name} was ours for ${lost.to! - lost.from} years, and the old ones still miss the way the roads were kept.`, `The old ones remember when it ended, in ${year(lost.to!)}. Children now ask what it was like, as if it were a story.`], seed, 2)
      : pick([`${was}their banners came down in ${year(lost.to!)}. The day after, the tax collector had a new coat.`, `${was}${lost.name} was ours for ${lost.to! - lost.from} years, and I miss the way the roads were kept.`, `${was}it ended, in ${year(lost.to!)}. Children now ask me what it was like, as if it were a story.`], seed, 2);
    return [
      { kind: "p", text: `${old.name}, ${old.job}, is the last in ${ctx.name} who remembers ${lost.name}. ${capital(ended)}.` },
      { kind: "quote", text: line, by: old.name },
    ];
  }
  return [
    { kind: "p", text: `No one alive remembers ${lost.name}, which held ${ctx.name} from ${year(lost.from)} to ${year(lost.to!)}. ${capital(ended)}.` },
    { kind: "quote", text: pick([`My grandmother's grandmother told of ${lost.name}. The songs are ours, though the names have changed.`, `There is a boundary stone from the time of ${lost.name} behind the old well. Children ask whose it is.`, `We still keep a feast day from the time of ${lost.name}, and no one recalls why.`], seed, 3), by: old.name },
  ];
}

const HOLIDAY: Partial<Record<Tag, readonly [readonly string[], readonly string[]]>> = {
  plague: [["Open Doors Day", "The Day of Lanterns", "The Quiet Feast"], ["Doors are left unbarred all day, and a lantern burns for everyone lost.", "Every house puts out a light, and the street eats together, the first time sick and well share a table.", "Bells ring once for each ward, and people bring bread to the neighbors they did not see that year."]],
  famine: [["Full Bowl Day", "The Day of Bread", "Granary Night"], ["Every household feeds a stranger at the table.", "A great pot is cooked in the square, and no one is asked to pay.", "The granary doors are opened and the children are allowed to count the sacks."]],
  victory: [["Victory Day", "The Day of Bells", "Return Day"], ["Bells ring at noon, and the old ones tell the story again.", "The street is hung with banners, and the children march with sticks.", "The names of the fallen are read, then the feast begins."]],
  peace: [["Peace Day", "The Day of Open Roads", "Salt Day"], ["The gates are left open for a day, and anyone may pass.", "Neighbors who quarreled share a cup in the square.", "A feast is held with food from both sides of the old line."]],
  flood: [["High Water Day", "The Day of the Roof", "Boat Day"], ["Boats are carried through the streets and children are taken up to the mark.", "People climb to a high place at dawn, and eat there.", "Lanterns are floated on the river for those the water took."]],
  quake: [["Standing Day", "The Day of the Square", "Rebuilding Day"], ["Everyone sleeps in the open for one night, and the old tell the tale.", "A new stone is set on a wall of the town, one for each year.", "The day starts with a moment of silence, and the work begins at the first stroke of a hammer."]],
  fire: [["Cold Ash Day", "Bucket Day", "Wide Street Day"], ["Every house leaves a bucket of water on the doorstep.", "The street gathers with water and bread in memory of the fire.", "The old stones of the burned part are touched by all who pass."]],
  sack: [["Gate Day", "Remembrance Day", "The Day of the Cellar"], ["The gates are closed at noon and opened at dusk, and the children are told why.", "A candle is lit in each window, and no one goes out.", "Families eat in their cellars once a year, to remember the ones who hid."]],
  drought: [["Rain Day", "The Day of the Well", "Cup Day"], ["The first rain of the year is welcomed with a cup poured on the ground.", "The well is cleaned and blessed, and the water is given away.", "Every child carries a cup of water to a neighbor."]],
  ash: [["Gray Day", "Ashfall Day", "The Day of Wet Cloths"], ["People wear gray and sweep the stairs of the old.", "A small mound of ash is raised in the square and taken down at dusk.", "Children are dressed in gray, and sweets are handed out."]],
};

const FOUNDERS: readonly [readonly string[], readonly string[]] = [["Founders' Day", "The Day of the First Fire", "Founding Day"], ["The oldest family lights a fire in the square, and the town counts the years.", "The founding story is told again, a little different each time.", "A new stone is added to the pile by the first well."]];

/** Holidays that grew out of what really happened in the town. */
export function holidays(ctx: TownContext, at: number): Item[] {
  const past = factsUntil(ctx.facts, at - 1);
  const order: Tag[] = ["plague", "victory", "peace", "famine", "flood", "quake", "sack", "fire", "drought", "ash"];
  const items: Item[] = [];
  for (const tag of order) {
    const fact = past.find((entry) => entry.tag === tag && (tag !== "plague" || /ended|faded|burned out|last/i.test(entry.text))) ?? past.find((entry) => entry.tag === tag);
    const set = HOLIDAY[tag];
    if (!fact || !set || items.length >= 8) continue;
    const seed = hash(ctx.id, fact.id, 362);
    const times = Math.max(1, at - fact.year);
    items.push({ kind: "label", text: `${pick(set[0], seed, 1)}, from ${year(fact.year)}` });
    items.push({ kind: "p", text: `${pick(set[1], seed, 2)} It has been kept ${times === 1 ? "once" : `${times.toLocaleString("en-US")} times`}. It began after this: ${fact.text}` });
  }
  const kept = at - ctx.foundedYear;
  if (kept >= 1) {
    const seed = hash(ctx.id, 362);
    items.push({ kind: "label", text: `${pick(FOUNDERS[0], seed, 1)}, from ${year(ctx.foundedYear + 1)}` });
    items.push({ kind: "p", text: `${pick(FOUNDERS[1], seed, 2)} It has been kept ${kept === 1 ? "once" : `${kept.toLocaleString("en-US")} times`}, counting from the founding of ${ctx.name}.` });
  }
  return items.slice(0, 8);
}

/** A family shop that has lasted. Only for a town old enough. */
export function familyShop(ctx: TownContext, at: number): Item[] {
  const townYears = at - ctx.foundedYear;
  if (townYears < 100) return [];
  const years = Math.min(300, townYears - 15);
  const since = at - years;
  const seed = hash(ctx.id, 372);
  const family = familyName(ctx.culture, seed);
  const good = ctx.goods[0];
  const trade = pick(good ? [`${good.toLowerCase()} stall`, "bakery", "dye works", "smithy"] : ["bakery", "dye works", "smithy", "tailor's"], seed, 2);
  const gens = Math.max(2, Math.round(years / 27));
  const stayed = memorable(factsUntil(ctx.facts, at).filter((fact) => fact.year >= since && isHard(fact)), 3);
  const items: Item[] = [{ kind: "p", text: `The ${family} ${trade} on the main street of ${ctx.name} has stayed in one family since about ${year(since)}, ${years} years and ${gens} generations of the family.` }];
  for (const fact of stayed) items.push({ kind: "p", text: pick([`It stayed open through ${TAG_NAME[fact.tag]} of ${year(fact.year)}.`, `The shutters were closed in ${year(fact.year)}, for ${TAG_NAME[fact.tag]}, and opened again.`, `It is said that after ${TAG_NAME[fact.tag]} of ${year(fact.year)}, the family sold the lamps to keep the door.`], seed, fact.id) });
  items.push({ kind: "p", text: pick(["The sign has been repainted nine times. The counter is the original.", "The same family has kept the counter through every good and bad year.", "They say the oldest ledger is in a language no one reads now."], seed, 4) });
  return items;
}
