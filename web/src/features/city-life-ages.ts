/** What ordinary life is like in each age. Ages: 0 tribal, 1 ancient, 2 medieval, 3 sail, 4 industrial, 5 modern, 6 information, 7 space. */

export interface Job {
  name: string;
  from: number;
  /** The last age in which it is common, or null. */
  to: number | null;
  needs?: "coast" | "river";
}

export const JOBS: readonly Job[] = [
  { name: "hunter", from: 0, to: 2 },
  { name: "gatherer", from: 0, to: 1 },
  { name: "flint knapper", from: 0, to: 1 },
  { name: "hide scraper", from: 0, to: 2 },
  { name: "herder", from: 0, to: null },
  { name: "farmer", from: 0, to: null },
  { name: "potter", from: 1, to: null },
  { name: "brickmaker", from: 1, to: 4 },
  { name: "temple scribe", from: 1, to: 3 },
  { name: "water carrier", from: 1, to: 3 },
  { name: "stonemason", from: 1, to: null },
  { name: "ferryman", from: 1, to: 4, needs: "river" },
  { name: "boatwright", from: 1, to: null, needs: "coast" },
  { name: "weaver", from: 1, to: 4 },
  { name: "miller", from: 2, to: 4 },
  { name: "blacksmith", from: 2, to: 5 },
  { name: "town crier", from: 2, to: 3 },
  { name: "tanner", from: 2, to: 5 },
  { name: "groom", from: 2, to: 4 },
  { name: "baker", from: 2, to: null },
  { name: "sailmaker", from: 3, to: 4, needs: "coast" },
  { name: "chandler", from: 3, to: 4 },
  { name: "coachman", from: 3, to: 4 },
  { name: "printer", from: 3, to: 5 },
  { name: "clerk", from: 3, to: 5 },
  { name: "factory hand", from: 4, to: 5 },
  { name: "stoker", from: 4, to: 5 },
  { name: "lamplighter", from: 4, to: 5 },
  { name: "railway porter", from: 4, to: 5 },
  { name: "telegraph clerk", from: 4, to: 5 },
  { name: "ice cutter", from: 4, to: 5 },
  { name: "seamstress", from: 4, to: 5 },
  { name: "typist", from: 5, to: 5 },
  { name: "switchboard operator", from: 5, to: 5 },
  { name: "bus driver", from: 5, to: null },
  { name: "nurse", from: 5, to: null },
  { name: "electrician", from: 5, to: null },
  { name: "shop assistant", from: 5, to: null },
  { name: "call center worker", from: 6, to: 6 },
  { name: "delivery rider", from: 6, to: null },
  { name: "software tester", from: 6, to: null },
  { name: "web designer", from: 6, to: 6 },
  { name: "drone pilot", from: 6, to: null },
  { name: "air plant tender", from: 7, to: null },
  { name: "dome repairer", from: 7, to: null },
  { name: "orbital loader", from: 7, to: null },
];

/** A job taken from the town's own goods. */
export const GOOD_JOBS: Readonly<Record<string, string>> = {
  Grain: "miller", Horses: "horse breeder", Timber: "woodcutter", Spices: "spice porter", Salt: "salt boiler", Fish: "fisher", Furs: "trapper",
  Copper: "coppersmith", Iron: "ironworker", Gold: "gold panner", Gems: "gem cutter", Coal: "collier", Oil: "rig hand", "Rare earths": "refinery hand",
};

/** Morning, midday and evening of an ordinary day, three versions each per age. {food} {drink} {job} {town} are filled in. */
export const DAY: readonly (readonly [readonly string[], readonly string[], readonly string[]])[] = [
  [
    ["Wake with the light, eat {food} left from the night before, and send the children to the water.", "Rise before dawn, check the snares, and share {food} at the fire.", "The band wakes together and counts who is well, then eats {food}."],
    ["Midday is for resting in the shade and mending tools.", "The day's work is gathering, with the heat of noon spent asleep.", "Midday is shared work, hunting or gathering, and talk."],
    ["Evenings are for stories and the fire, and for guarding the young.", "After dark the elders tell what the weather was, in their time.", "Night is for songs, and for sleeping close."],
  ],
  [
    ["Wake at first light, eat {food}, and take the animals out.", "Work starts at dawn, in the field or at the wall, with {food} in the pocket.", "Sunrise, a drink of {drink}, and the walk to the fields."],
    ["Midday is a short rest and a bowl of {food} before the heat.", "At noon the bell calls the workers in, and the shade fills with people.", "Midday means a long rest and a trade of news at the well."],
    ["At dusk the day's tally is made, in grain or in clay marks.", "Evenings are for the shrine, the family and {drink}.", "Dusk brings the animals home and the doors shut early."],
  ],
  [
    ["The church or temple bell wakes {town}, and the day starts with {food} and prayer.", "Up at dawn, to the field or the shop, with {food} and a cup of {drink}.", "Dawn chores come first: the animals, the fire, the water."],
    ["Midday is the main meal, {food}, at the table with kin.", "At noon the market is full, and the lord's reeve counts the toll.", "Midday is for the long meal, and in some seasons, for the fair."],
    ["After the bell, the streets are dark except for one lantern at the gate.", "Evenings are for mending, small talk and {drink}.", "The family sits by the fire and the day ends with a prayer."],
  ],
  [
    ["The harbor wakes first, and then the rest of {town}, over {food} and {drink}.", "Up early, to the quay or the shop, with the morning's news from the ships.", "Dawn is the tide and the bells, and a quick {food}."],
    ["Midday is spent in the counting house, the yard or the market, with {food} on the way.", "Carters and sailors crowd the inns at noon, and the cheapest table is {food}.", "At noon the quay is loud and the shops open their shutters."],
    ["Evenings are for the tavern and the coffee house, and for letters to read aloud.", "Candles burn late in the shops that serve the ships.", "Night falls on the quay with lanterns, and a watchman calls the hours."],
  ],
  [
    ["The factory whistle wakes {town} before dawn, and breakfast is {food} on the way.", "Up by five, a cold wash, {food}, and the walk to the gate.", "The whistle goes, the street fills, and no one is late twice."],
    ["Midday is half an hour of {food} on the factory steps.", "The shift has no noon, only a bell for a quick meal.", "Dinner is carried to the gate by the children."],
    ["Evenings are dark with smoke, and the lamps are lit early.", "After the whistle, the pubs, chapels and night classes fill.", "Night is for sleep, and for those on the late shift, for the furnace."],
  ],
  [
    ["The alarm goes, the radio comes on, and breakfast is {food} before the bus.", "Up at seven, {drink}, and a rush to the stop.", "The morning is trams, buses and a paper under the arm."],
    ["Midday is lunch at the canteen or the counter, in a rush.", "At noon the shops are full of office workers on their hour.", "Lunch is {food} from a paper bag, and a bench in the sun."],
    ["Evenings are for the radio, the cinema and the neighbors.", "The family eats in front of the radio, then the new picture box.", "After work the town goes out for a drink or stays in for the football."],
  ],
  [
    ["The phone wakes {town}, and breakfast is whatever is quick, often {food}.", "Up at seven, the news on a screen, a commute by rail or on foot.", "The morning is messages, a coffee and the rush hour."],
    ["Midday is lunch at the desk or from a van, and a call to someone far off.", "At noon the street fills with delivery riders and office workers.", "Lunch is {food} between meetings, and a scroll through the news."],
    ["Evenings are screens, shared meals and a late walk.", "The family eats late, and everyone looks at something else.", "After dark the shopping comes to the door."],
  ],
  [
    ["The ring of the dome lights wakes {town}, and breakfast is grown on the same deck as the bed.", "Up by the station clock, {food} from the tray garden, and a lift to work.", "The day starts with a wash from the recycler and a queue for {drink}."],
    ["Midday is lunch in the commons, with a glance at the sky wall.", "At noon the corridors fill and the air plant hums louder.", "Lunch is {food} in a shared hall, and a quiet word with the shift boss."],
    ["Evenings are for the park deck, the games and the long calls home.", "After the shift the lights dim to dusk on schedule.", "Night is a recycled breeze and sleep in shifts."],
  ],
];

/** School, per age: more than one form for the stage at which it first appears. */
export const SCHOOL: readonly (readonly string[])[] = [
  ["There are no schools. Elders teach the young at the fire, and children learn by following.", "Children learn the land, the animals and the stories from their kin, and nothing is written."],
  ["A few boys from rich homes learn to read from a scribe, and the rest learn a trade at home.", "Writing belongs to the temple and the court, and a few learn it in return for service."],
  ["Monks and priests teach reading to a handful, and a guild takes boys as apprentices at about twelve.", "A church or temple school takes the clever poor, and the rest learn by doing."],
  ["Dame schools and parish schools teach reading, and merchants hire tutors for their sons.", "Children of seafarers learn numbers and charts from the pilots, and a few go to a grammar school."],
  ["Charity schools and then free schools open, and night classes fill with tired workers.", "Schooling is patchy: some children attend, some are at the factory by nine."],
  ["School is required until about fourteen, and it has a bell, a bench and a uniform.", "A state school teaches reading, sums and the national story, and a few go on to college."],
  ["Most young people study to eighteen or later, and the classroom has screens in it.", "School is long, and degrees are the price of a good job, and of debt."],
  ["Children learn in the same domes where they live, and lessons come from far-off teachers by link.", "School is part lesson, part shift, and children learn to repair the air plant from twelve."],
];

/** Women's place, five steps. A realm may be early or late for its age. */
export const WOMEN: readonly string[] = [
  "Women have no say in law. Fathers and husbands speak for them, and what they own is theirs only by custom.",
  "Women own things only as widows or through their families, and cannot give testimony alone.",
  "Women may hold land and run a trade of their own, but may not sit in the councils.",
  "Girls go to school and women take paid work, but only men sign the laws.",
  "Women vote in some matters and hold offices in the town, though the best seats go to men.",
  "Women vote and hold any office. The law names no difference, though pay and habit still do.",
];

/** Bondage as the core reports it, by level: 0 none, 1 debt, 2 serfdom, 3 slavery. Written plainly. */
export const BONDAGE: readonly string[] = [
  "No one is held in bondage here by law.",
  "Debt can bind a person to a creditor, and a family can be held until the sum is paid. The courts enforce it.",
  "Many people here are bound to the land or to a master, and their children are bound too. The law backs the owner.",
  "People are bought and sold here, and the law protects the owner. Those held have no say in who owns them.",
];

/** After bondage has ended, a few plain lines about what came next. */
export const AFTER_BONDAGE: readonly string[] = [
  "Many of those freed had no land and no pay, and some went back to work for their old owners.",
  "The old owners were slow to give up what they held, and the law was often ignored for years.",
  "Forced work still hides in debts and contracts, and the courts hear cases of it.",
];

/** Children and factory work, for the ages before there are factories. */
export const CHILD_EARLY: readonly string[] = [
  "Children work from the age they can carry a basket, and no one calls it work.",
  "Children herd, fetch and carry from five, and are taken for a season to the field at eight.",
  "Children of ten are bound to a master for a term, and the family is paid in goods.",
  "Boys of ten go to sea as cabin boys, and girls go into service in the houses of the rich.",
];
