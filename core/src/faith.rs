//! Religions: they are founded, spread, split into sects and start holy wars.
//!
//! Every culture starts with a folk belief. Prophets found a few organized
//! faiths in the ancient and medieval ages. Faiths then creep from region to
//! region, become the state religion of realms, split into sects and sour the
//! relations of neighbors. From the industrial age on, secular ideologies join.
//!
//! Each faith also keeps a calendar of feasts. Their years lift the realms that
//! hold the faith, and now and then a feast is told in the chronicle.

use crate::{
    contract::{Faith, age, biome, event, faith_kind, person_kind, size, stage, status},
    effects::Effect,
    hash::StateHasher,
    history::{History, pair_key, trace},
    names::CULTURES,
    plates::across,
    records::hash_records,
    rng::Rng,
};

/// Window in which prophets arise, roughly 1200 BCE to 900 CE. Late ones may still come.
const FIRST_PROPHET: i32 = -1200;
const LAST_PROPHET: i32 = 900;
const PROPHETS_GIVE_UP: i32 = 1500;
/// Share of the land one faith may reach by spreading. Sects split it up beyond that.
const MOST_SHARE: u32 = 70;
const MOST_HOLY_WARS: u8 = 4;
const MOST_IDEOLOGIES: u8 = 4;
const MOST_SECTS: usize = 11;
/// Years between two schisms, so they spread over history.
const SECT_GAP: i32 = 130;
/// Base chance that a region takes up a faith when the pull is 1.
const SPREAD_RATE: f64 = 0.1;
/// Years between two pilgrim stories for one holy city.
const PILGRIM_QUIET: i32 = 120;
/// Years between pilgrim stories in the whole world.
const PILGRIM_GAP: i32 = 50;
/// Pilgrim stories told in all, so they stay worth reading.
const MOST_PILGRIM_TALES: u8 = 90;

/// A faith's chief holy city, where its pilgrims go.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct HolyCity {
    /// Settlement id, or 0 while the faith has no city.
    settlement: u16,
    /// The year the city became holy.
    since: i32,
    /// The civ that held it when it was last seen, to tell a conquest.
    holder: u16,
    /// Pilgrims counted so far.
    pilgrims: u32,
    /// The year its pilgrims were last told of.
    told: i32,
}

pub struct FaithState {
    /// Indexed by id. Slot 0 is a placeholder.
    pub faiths: Vec<Faith>,
    /// Years in which the next prophets are due, soonest first.
    founding_years: Vec<i32>,
    /// Food taboo per faith, indexed by id. 0 means no taboo.
    taboos: Vec<u8>,
    holy_wars: u8,
    next_holy_war: i32,
    ideologies: u8,
    /// Feast calendars, indexed by id. Slot 0 is empty.
    calendars: Vec<Vec<Feast>>,
    /// Year each faith last told of a feast, indexed by id, or `NEVER_TOLD`.
    last_feast: Vec<i32>,
    /// Per civ: how well the realm and its regions agree on faith, 0 to 1.
    agreement: Vec<f64>,
    /// Chief holy city per faith, indexed by id. Slot 0 is a placeholder.
    holy: Vec<HolyCity>,
    /// Pilgrim stories told so far, against `MOST_PILGRIM_TALES`.
    pilgrim_tales: u8,
    /// The year of the last pilgrim story, so they spread over history.
    last_pilgrim: i32,
    // Counted again at the start of every year, so not part of the state.
    /// Regions per faith.
    counts: Vec<u32>,
    /// Regions per civ and faith, as `civ * stride + faith`.
    tally: Vec<u32>,
    stride: usize,
}

impl Default for FaithState {
    fn default() -> Self {
        FaithState {
            faiths: vec![Faith {
                id: 0,
                name: String::new(),
                kind: 0,
                parent: 0,
                culture: 0,
                color: 0,
                founder: 0,
                holy_region: 0,
                creed: String::new(),
                founded_year: 0,
                ended_year: Some(0),
            }],
            founding_years: Vec::new(),
            taboos: vec![0],
            holy_wars: 0,
            next_holy_war: 0,
            ideologies: 0,
            calendars: vec![Vec::new()],
            last_feast: vec![NEVER_TOLD],
            agreement: Vec::new(),
            holy: vec![HolyCity::default()],
            pilgrim_tales: 0,
            last_pilgrim: i32::MIN,
            counts: Vec::new(),
            tally: Vec::new(),
            stride: 0,
        }
    }
}

impl FaithState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        hash_records(&self.faiths, hasher);
        for &year in &self.founding_years {
            hasher.i32(year);
        }
        hasher.u32(self.taboos.len() as u32);
        hasher.bytes(&self.taboos);
        hasher.bytes(&[self.holy_wars, self.ideologies]);
        hasher.i32(self.next_holy_war);
        hasher.u32(self.calendars.len() as u32);
        for calendar in &self.calendars {
            hasher.u32(calendar.len() as u32);
            for feast in calendar {
                hasher.u16(feast.day);
                hasher.bytes(&[feast.every, feast.offset, feast.kind]);
            }
        }
        for &year in &self.last_feast {
            hasher.i32(year);
        }
        for &value in &self.agreement {
            hasher.f64(value);
        }
        for city in &self.holy {
            hasher.u16(city.settlement);
            hasher.i32(city.since);
            hasher.u16(city.holder);
            hasher.u32(city.pilgrims);
            hasher.i32(city.told);
        }
        hasher.u16(self.pilgrim_tales.into());
        hasher.i32(self.last_pilgrim);
    }

    fn get(&self, id: u16) -> &Faith {
        &self.faiths[id as usize]
    }

    fn alive(&self, id: u16) -> bool {
        id != 0 && self.faiths[id as usize].ended_year.is_none()
    }

    fn taboo(&self, id: u16) -> u8 {
        self.taboos.get(id as usize).copied().unwrap_or(0)
    }

    /// The greatest feast of a faith that falls in a year, if any.
    fn feast_of(&self, faith: u16, year: i32) -> Option<&Feast> {
        let founded = self.get(faith).founded_year;
        self.calendars
            .get(faith as usize)?
            .iter()
            .filter(|feast| feast.falls(year, founded))
            .max_by_key(|feast| feast.every)
    }

    /// Living faiths of one kind, in id order.
    fn of_kind(&self, kind: u8) -> impl Iterator<Item = &Faith> {
        self.faiths
            .iter()
            .skip(1)
            .filter(move |faith| faith.kind == kind && faith.ended_year.is_none())
    }

    fn followers(&self, civ: u16, faith: u16) -> u32 {
        let (civ, faith) = (civ as usize, faith as usize);
        if faith >= self.stride {
            return 0;
        }
        self.tally
            .get(civ * self.stride + faith)
            .copied()
            .unwrap_or(0)
    }

    /// How hard two faiths rub against each other, per year. 0 for no friction.
    fn friction(&self, a: u16, b: u16) -> f64 {
        let (a, b) = (self.get(a), self.get(b));
        let kin = a.parent == b.id || b.parent == a.id || (a.parent != 0 && a.parent == b.parent);
        match () {
            _ if a.kind == faith_kind::FOLK || b.kind == faith_kind::FOLK => 0.0,
            _ if a.kind == faith_kind::IDEOLOGY || b.kind == faith_kind::IDEOLOGY => 0.004,
            _ if kin => 0.015,
            _ => 0.006,
        }
    }
}

// ---- Words ----

const NATURE: [[&str; 8]; CULTURES as usize] = [
    [
        "River", "Birch", "Hearth", "Thaw", "Wolf", "Grain", "Marsh", "Oak",
    ],
    [
        "Sun", "Olive", "Sea", "Vine", "Hill", "Salt", "Dove", "Harvest",
    ],
    [
        "Wind", "Horse", "Sand", "Sky", "Hawk", "Well", "Dune", "Star",
    ],
    [
        "Frost", "Raven", "Storm", "Bear", "Ice", "Hall", "Fjord", "Ash",
    ],
    [
        "Grove", "Stag", "Moon", "Stream", "Mist", "Fern", "Owl", "Yew",
    ],
    [
        "Wave", "Turtle", "Reef", "Tide", "Palm", "Star", "Fire", "Shell",
    ],
    [
        "River", "Plum", "Jade", "Crane", "Mountain", "Lotus", "Cloud", "Ancestor",
    ],
    [
        "Cedar", "Fox", "Moon", "Maple", "Spring", "Crane", "Snow", "Bamboo",
    ],
    [
        "Lotus", "River", "Elephant", "Monsoon", "Banyan", "Peacock", "Dawn", "Fire",
    ],
    [
        "Star", "Well", "Palm", "Falcon", "Dune", "Moon", "Salt", "Rain",
    ],
    [
        "Baobab", "River", "Drum", "Leopard", "Iron", "Rain", "Kola", "Ancestor",
    ],
    [
        "Stone", "Cattle", "Rain", "Lion", "Drum", "Hill", "Baobab", "Dawn",
    ],
    [
        "Maize", "Jaguar", "Serpent", "Rain", "Star", "Cacao", "Quetzal", "Cave",
    ],
    [
        "Sun", "Condor", "Mountain", "Llama", "Lake", "Snow", "Maize", "Thunder",
    ],
    [
        "Rice", "Naga", "River", "Lotus", "Monsoon", "Banyan", "Tiger", "Moon",
    ],
    [
        "Sky", "Horse", "Eagle", "Wolf", "Hearth", "Grass", "Wind", "Star",
    ],
    [
        "River", "Reed", "Falcon", "Sun", "Flood", "Scarab", "Ibis", "Lion",
    ],
    [
        "Corn", "Thunder", "Turtle", "Buffalo", "Cedar", "Coyote", "Mesa", "Rain",
    ],
];

const DEITY_STARTS: [[&str; 5]; CULTURES as usize] = [
    ["Vel", "Mor", "Svar", "Dazh", "Yar"],
    ["Ael", "Ish", "Mar", "Sol", "Ven"],
    ["Tengr", "Kul", "Aza", "Mur", "Ush"],
    ["Odr", "Thr", "Bal", "Fre", "Hel"],
    ["Bel", "Cer", "Dan", "Mab", "Lug"],
    ["Kan", "Lono", "Pele", "Tan", "Maui"],
    ["Shen", "Lao", "Tian", "Yue", "Long"],
    ["Ama", "Hiru", "Kaga", "Susu", "Toyo"],
    ["Asha", "Rudi", "Vayu", "Mitha", "Usha"],
    ["Hub", "Manat", "Wadd", "Shams", "Nasr"],
    ["Olo", "Nya", "Shan", "Osu", "Fara"],
    ["Mwa", "Leza", "Ruwa", "Nzam", "Mula"],
    ["Chaac", "Itzam", "Kinich", "Yum", "Tepeu"],
    ["Inti", "Vira", "Mama", "Illa", "Kon"],
    ["Phra", "Naga", "Mera", "Indra", "Siri"],
    ["Ten", "Umay", "Erle", "Gal", "Dayi"],
    ["Sob", "Anu", "Ten", "Khep", "Maa"],
    ["Wakan", "Masau", "Kachi", "Nana", "Tawa"],
];

const DEITY_ENDS: [[&str; 4]; CULTURES as usize] = [
    ["es", "ibog", "ana", "ota"],
    ["ios", "ara", "uth", "ine"],
    ["ai", "uk", "ath", "ura"],
    ["in", "ir", "unn", "ja"],
    ["ona", "wen", "ath", "oc"],
    ["a", "ua", "ika", "oa"],
    ["wu", "mu", "gong", "ling"],
    ["te", "nami", "no", "miko"],
    ["ni", "tra", "yana", "sha"],
    ["al", "at", "ir", "an"],
    ["run", "me", "go", "ro"],
    ["ri", "nga", "mbi", "ba"],
    ["ab", "na", "ku", "al"],
    ["ya", "cocha", "pa", "ra"],
    ["wati", "rin", "sak", "mani"],
    ["gri", "kan", "su", "tar"],
    ["is", "ek", "ut", "ra"],
    ["tah", "wu", "bo", "ka"],
];

const OBJECTS: [&str; 20] = [
    "Lantern", "Flame", "Scale", "Crown", "Wheel", "Veil", "Lamp", "Tree", "Star", "Chalice",
    "Anvil", "Book", "Gate", "Bridge", "Stone", "Dawn", "Mirror", "Key", "Eye", "Dove",
];

const ADJECTIVES: [&str; 8] = [
    "Burning",
    "Silent",
    "Open",
    "Golden",
    "Sleepless",
    "Hidden",
    "Rising",
    "Last",
];

const IDEOLOGIES: [&str; 11] = [
    "Collectivism",
    "Nationalism",
    "Humanism",
    "Rationalism",
    "Corporatism",
    "Libertarianism",
    "Solidarism",
    "Populism",
    "Progressivism",
    "Agrarianism",
    "Federalism",
];

fn deity(rng: &mut Rng, culture: u8) -> String {
    let c = culture as usize;
    format!("{}{}", rng.pick(&DEITY_STARTS[c]), rng.pick(&DEITY_ENDS[c]))
}

fn folk_name(rng: &mut Rng, culture: u8) -> String {
    let n = *rng.pick(&NATURE[culture as usize]);
    match rng.below(9) {
        0 => format!("Ways of the {n}"),
        1 => format!("The {n} Spirits"),
        2 => format!("Cult of {}", deity(rng, culture)),
        3 => format!("Children of the {n}"),
        4 => format!(
            "The Old {}",
            rng.pick(&["Songs", "Ways", "Tales", "Rites", "Words"])
        ),
        5 => format!("{n}-Speakers"),
        6 => format!("Rites of {}", deity(rng, culture)),
        7 => format!("{} {n}", rng.pick(&["Mother", "Father"])),
        _ => format!("The {n} Kin"),
    }
}

fn organized_name(rng: &mut Rng, culture: u8, place: &str) -> String {
    let o = *rng.pick(&OBJECTS);
    match rng.below(10) {
        0 | 1 => format!("{o} Faith"),
        2 => format!("Way of the {o}"),
        3 => format!("Order of the {o}"),
        4 => format!("The {} {o}", rng.pick(&ADJECTIVES)),
        5 => format!("Cult of {}", deity(rng, culture)),
        6 => format!("Path of {}", deity(rng, culture)),
        7 => format!("Faith of {place}"),
        8 => format!("The {place} Rite"),
        _ => format!("Children of the {o}"),
    }
}

fn sect_name(rng: &mut Rng, root: &str, prophet: &str, place: &str) -> String {
    let base = strip_the(root);
    match rng.below(12) {
        0 => format!("Reformed {base}"),
        1 => format!("{base} of {place}"),
        2 => format!("Old {base}"),
        3 => format!("True {base}"),
        4 => format!("Church of {place}"),
        5 => format!("The {place} Rite"),
        6 | 7 => format!("Followers of {prophet}"),
        8 => format!("Way of {prophet}"),
        9 => format!("Brethren of {place}"),
        10 => format!("{prophet}'s Covenant"),
        _ => format!("The {} Assembly", rng.pick(&ADJECTIVES)),
    }
}

fn ideology_name(rng: &mut Rng) -> String {
    let word = *rng.pick(&IDEOLOGIES);
    match rng.below(6) {
        0 => format!("New {word}"),
        1 => format!("Popular {word}"),
        2 => format!("Civic {word}"),
        _ => word.to_owned(),
    }
}

fn strip_the(name: &str) -> &str {
    name.strip_prefix("The ").unwrap_or(name)
}

/// The faith in a sentence, with or without "the" in front, as its name allows.
pub fn faith_ref(faith: &Faith) -> String {
    match faith.kind {
        faith_kind::IDEOLOGY => format!("*{}*", faith.name),
        _ if faith.name.starts_with("The ") || faith.name.contains("'s ") => {
            format!("*{}*", faith.name)
        }
        _ => format!("the *{}*", faith.name),
    }
}

/// The text with a capital first letter, also behind an asterisk.
fn sentence(text: &str) -> String {
    let at = usize::from(text.starts_with('*'));
    let (head, tail) = text.split_at(at);
    let mut letters = tail.chars();
    match letters.next() {
        Some(first) => format!("{head}{}{}", first.to_uppercase(), letters.as_str()),
        None => head.to_owned(),
    }
}

/// The first text that fits an event, else the last (the shortest).
fn fit(mut texts: Vec<String>) -> String {
    let last = texts.pop().unwrap_or_default();
    texts
        .into_iter()
        .find(|text| text.chars().count() <= 120)
        .unwrap_or(last)
}

fn folk_creed(rng: &mut Rng, culture: u8) -> String {
    let n = NATURE[culture as usize][rng.below(8) as usize].to_lowercase();
    match rng.below(3) {
        0 => format!("Walk gently where the {n} sleeps."),
        1 => format!("The {n} gives, and the people give thanks."),
        _ => format!("Honor the {n}, and the year will be kind."),
    }
}

fn organized_creed(rng: &mut Rng) -> String {
    for _ in 0..8 {
        let text = match rng.below(4) {
            0 => format!(
                "{} is the only road to {}.",
                rng.pick(&[
                    "Mercy", "Patience", "Honesty", "Labor", "Humility", "Courage"
                ]),
                rng.pick(&[
                    "peace",
                    "the light",
                    "rest",
                    "the next world",
                    "wisdom",
                    "grace"
                ])
            ),
            1 => format!(
                "Honor the {}, and they will keep you.",
                rng.pick(&["dead", "elders", "poor", "gods", "ancestors", "strangers"])
            ),
            2 => format!(
                "All who {} shall {}.",
                rng.pick(&[
                    "keep the oath",
                    "tend the fire",
                    "feed the poor",
                    "walk in the light"
                ]),
                rng.pick(&[
                    "be forgiven",
                    "find rest",
                    "be remembered",
                    "be spared the dark"
                ])
            ),
            _ => format!(
                "{} first, then {}.",
                rng.pick(&["Mercy", "Duty", "Faith", "Silence", "Work"]),
                rng.pick(&["justice", "joy", "bread", "wisdom", "judgment"])
            ),
        };
        if text.chars().count() <= 70 {
            return text;
        }
    }
    "Be kind, and be kept.".to_owned()
}

fn ideology_creed(rng: &mut Rng) -> String {
    match rng.below(3) {
        0 => format!(
            "Every {} deserves {}.",
            rng.pick(&["worker", "child", "citizen", "neighbor"]),
            rng.pick(&[
                "a say in the law",
                "bread and a roof",
                "a fair wage",
                "land of their own"
            ])
        ),
        1 => format!(
            "{} is the engine of the world.",
            rng.pick(&["Labor", "Reason", "Trade", "Freedom", "Progress", "Unity"])
        ),
        _ => format!(
            "Let the {} rule, not the {}.",
            rng.pick(&["many", "workers", "citizens"]),
            rng.pick(&["few", "kings", "priests", "lords"])
        ),
    }
}

const TABOOS: [&str; 5] = [
    "",
    "eat no pork",
    "drink no wine",
    "eat no flesh on holy days",
    "fast from dawn to dusk",
];

fn pick_taboo(rng: &mut Rng) -> u8 {
    match rng.below(12) {
        0 | 1 => 0,
        2..=4 => 1,
        5..=7 => 2,
        8 | 9 => 3,
        _ => 4,
    }
}

/// A short word on a faith's food rule, naming the realm and the faith.
fn taboo_text(civ: &str, faith: &str, taboo: u8) -> String {
    let rule = TABOOS.get(taboo as usize).copied().unwrap_or("");
    fit(vec![
        format!("Followers of {faith} in *{civ}* {rule}."),
        format!("*{civ}* follows {faith}, whose people {rule}."),
        format!("*{civ}* keeps {faith}: its people {rule}."),
    ])
}

// ---- Festivals ----

/// Feasts every faith keeps in its calendar.
const FEASTS: usize = 3;
/// Years between the feasts of one faith: a common feast, a season feast and a great one.
const FEAST_CYCLES: [(i32, i32); FEASTS] = [(2, 4), (5, 9), (11, 23)];
/// Days in the festival year, so each feast has a season.
const DAYS_IN_YEAR: u16 = 360;
/// Years before the same faith's feast is told of again.
const FEAST_QUIET: i32 = 120;
/// Chance that a feast is told of once the quiet years have passed.
const FEAST_CHANCE: f64 = 0.3;
/// Marks a faith whose feast was never told.
const NEVER_TOLD: i32 = i32::MIN;

/// One feast in a faith's calendar.
#[derive(Clone, Copy)]
struct Feast {
    /// Day of the year, 1 to 360.
    day: u16,
    /// Years between celebrations.
    every: u8,
    /// Years from the founding of the faith to its first celebration.
    offset: u8,
    /// What it marks, an index into `FEAST_NAMES`.
    kind: u8,
}

const SEASONS: [&str; 4] = ["spring", "summer", "autumn", "winter"];

/// Feast kinds that suit each season, so the names sit right in the calendar.
const SEASON_KINDS: [[u8; 2]; 4] = [
    [0, 3], // spring: the founding and the dawn
    [4, 3], // summer: the pilgrimage and the dawn
    [1, 2], // autumn: the harvest and the remembrance
    [2, 5], // winter: the remembrance and the fast
];

const FEAST_NAMES: [&str; 6] = [
    "founding feast",
    "harvest feast",
    "feast of remembrance",
    "dawn feast",
    "great gathering",
    "long fast",
];

impl Feast {
    /// Whether it falls in a year, counted from the founding of its faith.
    fn falls(&self, year: i32, founded: i32) -> bool {
        let first = founded + i32::from(self.offset);
        year >= first && (year - first).rem_euclid(i32::from(self.every)) == 0
    }

    /// 0 for spring to 3 for winter.
    fn season(&self) -> u8 {
        ((self.day - 1) / (DAYS_IN_YEAR / 4)) as u8
    }

    /// Its name with the season in front, like "autumn harvest feast".
    fn name(&self) -> String {
        format!(
            "{} {}",
            SEASONS[self.season() as usize],
            FEAST_NAMES[self.kind as usize]
        )
    }
}

/// A few feasts for a new faith. Their cycles and days follow its founding date and id,
/// so every faith keeps a calendar of its own.
fn calendar_of(faith: &Faith) -> Vec<Feast> {
    let founded = faith.founded_year;
    let seed = u32::from(faith.id)
        .wrapping_mul(7)
        .wrapping_add(founded.unsigned_abs());
    (0..FEASTS)
        .map(|index| {
            let (low, high) = FEAST_CYCLES[index];
            let span = (high - low + 1) as u32;
            let every = low as u32 + (seed + index as u32 * 3) % span;
            let offset = (seed + index as u32 * 5) % every;
            let day = (founded.rem_euclid(i32::from(DAYS_IN_YEAR)) as u16
                + index as u16 * (DAYS_IN_YEAR / FEASTS as u16))
                % DAYS_IN_YEAR
                + 1;
            let season = ((day - 1) / (DAYS_IN_YEAR / 4)) as usize;
            let kind = SEASON_KINDS[season][((u32::from(faith.id) + index as u32) % 2) as usize];
            Feast {
                day,
                every: every as u8,
                offset: offset as u8,
                kind,
            }
        })
        .collect()
}

// ---- The system ----

impl History {
    /// Runs once, when the world is made.
    pub fn begin_faith(&mut self) {
        let mut cultures: Vec<u8> = self.world.regions[1..].iter().map(|r| r.culture).collect();
        cultures.sort_unstable();
        cultures.dedup();
        // Steps of five colors, so up to twelve cultures all differ.
        let offset = self.dice.faith.below(12) as usize;
        for (index, &culture) in cultures.iter().enumerate() {
            let name = self.namer.special(|rng| folk_name(rng, culture));
            let creed = folk_creed(&mut self.dice.faith, culture);
            let id = self.faith.faiths.len() as u16;
            let holy_region = self.centre_of(culture);
            let faith = Faith {
                id,
                name,
                kind: faith_kind::FOLK,
                parent: 0,
                culture,
                color: ((offset + index * 5) % 12) as u8 + 1,
                founder: 0,
                holy_region,
                creed,
                founded_year: self.year,
                ended_year: None,
            };
            let calendar = calendar_of(&faith);
            self.faith.faiths.push(faith);
            self.faith.taboos.push(0);
            self.faith.calendars.push(calendar);
            self.faith.last_feast.push(NEVER_TOLD);
            for region in 1..self.world.regions.len() {
                if self.world.regions[region].culture == culture {
                    self.faith_of[region] = id;
                }
            }
        }
        let target = self.dice.faith.between(3, 7);
        let span = (LAST_PROPHET - FIRST_PROPHET) / target;
        for step in 0..target {
            let year = FIRST_PROPHET + step * span + self.dice.faith.below(span as u32) as i32;
            self.faith.founding_years.push(year);
        }
        self.count_followers();
    }

    /// The region of a culture nearest to the middle of its land.
    fn centre_of(&self, culture: u8) -> u16 {
        let own: Vec<usize> = (1..self.world.regions.len())
            .filter(|&r| self.world.regions[r].culture == culture)
            .collect();
        let first = own
            .first()
            .map_or(0.0, |&r| f64::from(self.world.regions[r].x));
        let spot = |r: usize| {
            let land = &self.world.regions[r];
            (across(first, f64::from(land.x)), f64::from(land.y))
        };
        let count = own.len().max(1) as f64;
        let mx = own.iter().map(|&r| spot(r).0).sum::<f64>() / count;
        let my = own.iter().map(|&r| spot(r).1).sum::<f64>() / count;
        let far = |r: usize| (spot(r).0 - mx).powi(2) + (spot(r).1 - my).powi(2);
        own.iter()
            .copied()
            .min_by(|&a, &b| far(a).total_cmp(&far(b)))
            .unwrap_or(1) as u16
    }

    /// Runs every year.
    pub fn spread_faiths(&mut self) {
        self.count_followers();
        self.found_prophets();
        if self.year.rem_euclid(10) == 3 {
            self.found_ideologies();
        }
        self.convert_regions();
        self.adopt_state_faiths();
        self.keep_festivals();
        if self.year.rem_euclid(5) == 0 {
            self.split_sects();
        }
        self.push_holy_wars();
        if self.year.rem_euclid(6) == 0 {
            self.declare_holy_causes();
        }
        self.end_dead_faiths();
        self.keep_holy_cities();
    }

    /// Counts regions per faith and per realm, and how well realms agree with their land.
    fn count_followers(&mut self) {
        let (faiths, civs) = (self.faith.faiths.len(), self.civs.len());
        let mut counts = vec![0; faiths];
        let mut tally = vec![0; faiths * civs];
        let mut owned = vec![0u32; civs];
        for region in 1..self.owner.len() {
            let faith = self.faith_of[region] as usize;
            counts[faith] += 1;
            let owner = self.owner[region] as usize;
            if owner != 0 {
                tally[owner * faiths + faith] += 1;
                owned[owner] += 1;
            }
        }
        let mut agreement = vec![0.55; civs];
        for &id in &self.alive {
            let own = owned[id as usize];
            if own == 0 {
                continue;
            }
            let row = &tally[id as usize * faiths..][..faiths];
            let state = self.civs[id as usize].faith as usize;
            let agreeing = if state != 0 {
                row[state]
            } else {
                row.iter().copied().max().unwrap_or(0)
            };
            agreement[id as usize] = f64::from(agreeing) / f64::from(own);
        }
        let state = &mut self.faith;
        state.counts = counts;
        state.tally = tally;
        state.stride = faiths;
        state.agreement = agreement;
    }

    fn land_regions(&self) -> u32 {
        self.owner.len() as u32 - 1
    }

    fn add_faith(&mut self, mut faith: Faith, taboo: u8) -> u16 {
        let id = u16::try_from(self.faith.faiths.len()).expect("ran out of faith ids");
        faith.id = id;
        faith.founded_year = self.year;
        self.faith.calendars.push(calendar_of(&faith));
        self.faith.last_feast.push(NEVER_TOLD);
        self.faith.faiths.push(faith);
        self.faith.taboos.push(taboo);
        id
    }

    /// The living faith colors in use least, starting from a random color. Never `not`.
    fn pick_color(&mut self, not: u8) -> u8 {
        let mut used = [0u32; 12];
        for faith in self
            .faith
            .faiths
            .iter()
            .skip(1)
            .filter(|f| f.ended_year.is_none())
        {
            used[faith.color as usize - 1] += 1;
        }
        let start = self.dice.faith.below(12) as usize;
        let best = (0..12)
            .map(|step| (start + step) % 12)
            .filter(|&color| color + 1 != usize::from(not))
            .min_by_key(|&color| used[color])
            .unwrap_or(0);
        best as u8 + 1
    }

    /// Where a realm keeps its holy seat: its capital, or its home.
    fn seat_of(&self, civ: u16) -> u16 {
        let civ = self.civ(civ);
        match civ.capital {
            0 => civ.home,
            town => self.settlements[town as usize].region,
        }
    }

    /// A region and the nearest ones that the realm owns, at most `most` of them.
    fn cluster(&self, civ: u16, start: u16, most: usize) -> Vec<u16> {
        let mut found = vec![start];
        let mut next = 0;
        while next < found.len() && found.len() < most {
            for &n in &self.world.regions[found[next] as usize].neighbors {
                if self.owner[n as usize] == civ && !found.contains(&n) && found.len() < most {
                    found.push(n);
                }
            }
            next += 1;
        }
        found
    }

    /// A civ to name in events about a faith.
    fn faith_civ(&self, faith: u16) -> u16 {
        let founder = self.person(self.faith.get(faith).founder).civ;
        if founder != 0 && self.is_alive(founder) {
            return founder;
        }
        let owner = self.owner[self.faith.get(faith).holy_region as usize];
        if owner != 0 {
            return owner;
        }
        self.alive.first().copied().unwrap_or(1)
    }

    fn major_for(&self, civ: u16) -> bool {
        self.civ(civ).stage >= stage::KINGDOM
    }

    // ---- Founding ----

    fn found_prophets(&mut self) {
        let Some(&due) = self.faith.founding_years.first() else {
            return;
        };
        if self.year > PROPHETS_GIVE_UP {
            self.faith.founding_years.clear();
        }
        if self.year < due {
            return;
        }
        let realms: Vec<(u16, f64)> = self
            .realms()
            .into_iter()
            .filter(|&id| self.civ(id).age >= age::ANCIENT)
            .map(|id| {
                let civ = self.civ(id);
                // Unrest and crowds breed prophets.
                let crowd = self.contacts_of(id).len().min(6) as f64;
                let held = self.faith.get(civ.faith);
                let settled = civ.faith != 0 && held.kind == faith_kind::ORGANIZED;
                let calm = if settled { 0.3 } else { 1.0 };
                (
                    id,
                    calm * (0.3 + 1.5 * (1.0 - civ.stability.clamp(0.0, 1.0)) + 0.12 * crowd),
                )
            })
            .collect();
        let total: f64 = realms.iter().map(|r| r.1).sum();
        if realms.is_empty() {
            return;
        }
        let mut roll = self.dice.faith.fraction() * total;
        let chosen = realms
            .iter()
            .find(|r| {
                roll -= r.1;
                roll < 0.0
            })
            .unwrap_or(&realms[realms.len() - 1])
            .0;
        self.faith.founding_years.remove(0);
        self.found_organized(chosen);
    }

    fn found_organized(&mut self, civ: u16) {
        let culture = self.civ(civ).culture;
        let holy = self.seat_of(civ);
        let place = self.region_name(holy).to_owned();
        let name = self
            .namer
            .special(|rng| organized_name(rng, culture, &place));
        let creed = organized_creed(&mut self.dice.faith);
        let first = self.faith.of_kind(faith_kind::ORGANIZED).next().is_none()
            && !self
                .faith
                .faiths
                .iter()
                .any(|f| f.kind == faith_kind::ORGANIZED);
        let years = self.dice.faith.between(28, 55);
        let prophet = self.add_person(person_kind::PROPHET, civ, "", years);
        let person = self.person_mut(prophet);
        person.region = holy;
        person.note = format!("who founded the {}", strip_the(&name));
        let color = self.pick_color(0);
        let taboo = pick_taboo(&mut self.dice.faith);
        let id = self.add_faith(
            Faith {
                id: 0,
                name,
                kind: faith_kind::ORGANIZED,
                parent: 0,
                culture,
                color,
                founder: prophet,
                holy_region: holy,
                creed,
                founded_year: 0,
                ended_year: None,
            },
            taboo,
        );
        for region in self.cluster(civ, holy, 5) {
            self.faith_of[region as usize] = id;
        }
        self.faith_of[holy as usize] = id;
        if self.civ(civ).faith == 0 || self.dice.faith.chance(0.5) {
            self.civ_mut(civ).faith = id;
        }
        self.count_followers();

        let (c, p) = (
            self.civ(civ).name.clone(),
            self.person(prophet).name.clone(),
        );
        let f = faith_ref(self.faith.get(id));
        let text = fit(vec![
            match self.dice.faith.below(3) {
                0 => format!("*{p}* of *{c}* began to preach {f}."),
                1 => format!("A new faith, {f}, rose in *{c}* under the prophet *{p}*."),
                _ => format!("The prophet *{p}* taught {f} to the people of *{c}*."),
            },
            format!("*{c}* gave rise to {f}."),
        ]);
        let (cause, why) = self.faith_roots(civ);
        let event = self.log_why(event::RELIGION, &[civ], holy, true, text, cause, why);
        self.trace_set(trace::FAITH, u32::from(civ), event);
        if first {
            self.mark_epoch(event);
        }
        if taboo != 0 {
            let text = taboo_text(&c, &f, taboo);
            self.log(event::RELIGION, &[civ], holy, false, text);
            self.set_last_why(event, "a teaching of the new faith");
        }
    }

    fn found_ideologies(&mut self) {
        if self.faith.ideologies >= MOST_IDEOLOGIES || self.furthest < age::INDUSTRIAL {
            return;
        }
        let candidates: Vec<u16> = self
            .realms()
            .into_iter()
            .filter(|&id| self.civ(id).age >= age::INDUSTRIAL)
            .collect();
        for civ in candidates {
            let unrest = 1.0 - self.civ(civ).stability.clamp(0.0, 1.0);
            if self.dice.faith.chance(0.03 + 0.1 * unrest) {
                self.found_ideology(civ);
                return;
            }
        }
    }

    fn found_ideology(&mut self, civ: u16) {
        let culture = self.civ(civ).culture;
        let holy = self.seat_of(civ);
        let name = self.namer.special(ideology_name);
        let creed = ideology_creed(&mut self.dice.faith);
        let years = self.dice.faith.between(30, 60);
        let thinker = self.add_person(person_kind::THINKER, civ, "", years);
        let person = self.person_mut(thinker);
        person.region = holy;
        person.note = format!("who wrote the case for {name}");
        let color = self.pick_color(0);
        let id = self.add_faith(
            Faith {
                id: 0,
                name,
                kind: faith_kind::IDEOLOGY,
                parent: 0,
                culture,
                color,
                founder: thinker,
                holy_region: holy,
                creed,
                founded_year: 0,
                ended_year: None,
            },
            0,
        );
        self.faith.ideologies += 1;
        for region in self.cluster(civ, holy, 9) {
            self.faith_of[region as usize] = id;
        }
        if self.dice.faith.chance(0.5) {
            self.civ_mut(civ).faith = id;
        }
        self.count_followers();
        let (c, t) = (
            self.civ(civ).name.clone(),
            self.person(thinker).name.clone(),
        );
        let f = faith_ref(self.faith.get(id));
        let text = fit(vec![
            match self.dice.faith.below(3) {
                0 => format!("*{t}* of *{c}* wrote down {f}, and crowds took it up."),
                1 => format!("A new idea, {f}, took hold in *{c}*."),
                _ => format!("In *{c}*, {f} found its first followers through *{t}*."),
            },
            format!("{} took hold in *{c}*.", sentence(&f)),
        ]);
        let (cause, _) = self.faith_roots(civ);
        let why = "thinkers found a new answer to old troubles";
        let event = self.log_why(event::RELIGION, &[civ], holy, true, text, cause, why);
        self.trace_set(trace::FAITH, u32::from(civ), event);
    }

    /// The trouble a new faith grew out of: an earlier event and a few words.
    fn faith_roots(&self, civ: u16) -> (u32, &'static str) {
        let id = u32::from(civ);
        let hunger = self.trace_of(trace::HUNGER, id, 25);
        let lost = self.trace_of(trace::LOST_CAPITAL, id, 40);
        let defeat = self.trace_of(trace::DEFEAT, id, 40);
        let upheaval = self.trace_of(trace::UPHEAVAL, id, 25);
        if hunger != 0 {
            (hunger, "a prophet spoke to a hungry people")
        } else if lost != 0 || defeat != 0 {
            (lost.max(defeat), "a prophet spoke to a beaten people")
        } else if upheaval != 0 {
            (upheaval, "a prophet rose in a time of unrest")
        } else {
            (0, "a prophet whom many came to hear")
        }
    }

    // ---- Spreading ----

    /// Faiths of each realm's trade partners, indexed by civ id.
    fn partner_faiths(&self) -> Vec<Vec<u16>> {
        let mut partners = vec![Vec::new(); self.civs.len()];
        for (&(a, b), pact) in &self.pacts {
            if pact.border == 0 || !matches!(pact.status, status::TRADE | status::ALLIED) {
                continue;
            }
            for (to, from) in [(a, b), (b, a)] {
                let faith = self.civ(from).faith;
                if faith != 0 {
                    partners[to as usize].push(faith);
                }
            }
        }
        partners
    }

    /// Whether a faith may enter a region now.
    fn may_enter(&self, faith: u16, owner: u16) -> bool {
        let state = &self.faith;
        if !state.alive(faith) {
            return false;
        }
        let kind = state.get(faith).kind;
        let crowded = state.counts[faith as usize] * 100 > self.land_regions() * MOST_SHARE;
        !crowded
            && kind != faith_kind::FOLK
            && (kind != faith_kind::IDEOLOGY
                || (owner != 0 && self.civ(owner).age >= age::INDUSTRIAL))
    }

    fn convert_regions(&mut self) {
        if self.faith.faiths.iter().all(|f| f.kind == faith_kind::FOLK) {
            return;
        }
        let partners = self.partner_faiths();
        let holy = self.holy_towns();
        let turn = self.year.rem_euclid(4) as usize;
        for region in (1..self.owner.len()).skip(turn).step_by(4) {
            let Some(to) = self.convert(region as u16, &partners, &holy) else {
                continue;
            };
            let from = self.faith_of[region] as usize;
            self.faith.counts[from] -= 1;
            self.faith.counts[to as usize] += 1;
            self.faith_of[region] = to;
        }
    }

    /// The faith a region takes up this year, if any.
    fn convert(&mut self, region: u16, partners: &[Vec<u16>], holy: &[u16]) -> Option<u16> {
        let current = self.faith_of[region as usize];
        let land = &self.world.regions[region as usize];
        let owner = self.owner[region as usize];
        let mut pulls: Vec<(u16, f64)> = Vec::new();
        let links = land
            .neighbors
            .iter()
            .map(|&n| (n, 1.0))
            .chain(land.sea_links.iter().map(|&n| (n, 0.45)));
        for (n, strength) in links {
            let faith = self.faith_of[n as usize];
            if faith == current || !self.may_enter(faith, owner) {
                continue;
            }
            let there = &self.world.regions[n as usize];
            let mut pull = strength * terrain_ease(land.biome).min(terrain_ease(there.biome));
            if there.culture == land.culture {
                pull *= 1.3;
            }
            // A realm's own religion runs along its roads.
            if owner != 0 && self.owner[n as usize] == owner && self.civ(owner).faith == faith {
                pull *= 2.5;
            }
            add_pull(&mut pulls, faith, pull);
            // A holy city draws the land around it.
            let shrine = holy
                .get(self.settled[n as usize] as usize)
                .copied()
                .unwrap_or(0);
            if shrine != 0 && shrine != current && self.may_enter(shrine, owner) {
                add_pull(&mut pulls, shrine, 0.4 * strength);
            }
        }
        // The holy city itself holds to its faith.
        let here = self.settled[region as usize];
        let shrine = holy.get(here as usize).copied().unwrap_or(0);
        if shrine != 0 && shrine != current && self.may_enter(shrine, owner) {
            add_pull(&mut pulls, shrine, 1.2);
        }
        if owner != 0 {
            let civ = self.civ(owner);
            if civ.faith != current && self.may_enter(civ.faith, owner) {
                add_pull(&mut pulls, civ.faith, 0.5 + 0.2 * f64::from(civ.stage));
            }
            for &faith in &partners[owner as usize] {
                if faith != current && self.may_enter(faith, owner) {
                    add_pull(&mut pulls, faith, 0.35);
                }
            }
        }
        let total: f64 = pulls.iter().map(|p| p.1).sum();
        if total == 0.0 {
            return None;
        }
        let mut mult = SPREAD_RATE * total * self.susceptibility(current, owner);
        if self.settled[region as usize] != 0 {
            mult *= 1.8;
        }
        let rolled = self.dice.faith.fraction();
        if rolled >= mult.min(0.5) {
            return None;
        }
        // Ideologies race through an information age.
        let info = self.furthest >= age::INFORMATION;
        let weight = |faith: u16, pull: f64| {
            let ideology = self.faith.get(faith).kind == faith_kind::IDEOLOGY;
            pull * if ideology && info { 3.0 } else { 1.0 }
        };
        let mut roll =
            self.dice.faith.fraction() * pulls.iter().map(|&(f, p)| weight(f, p)).sum::<f64>();
        let picked = pulls
            .iter()
            .find(|&&(faith, pull)| {
                roll -= weight(faith, pull);
                roll < 0.0
            })
            .or(pulls.last())?
            .0;
        // Modern realms drift from the old faiths but never empty them.
        let (old, new) = (self.faith.get(current), self.faith.get(picked));
        let thin = self.faith.counts[current as usize] <= 8;
        if old.kind != faith_kind::FOLK
            && old.kind != faith_kind::IDEOLOGY
            && new.kind == faith_kind::IDEOLOGY
            && thin
        {
            return None;
        }
        Some(picked)
    }

    /// How easily a region gives up its faith.
    fn susceptibility(&self, current: u16, owner: u16) -> f64 {
        let kind = self.faith.get(current).kind;
        let mut open = match kind {
            faith_kind::FOLK => 1.0,
            // A young movement holds on to its first believers.
            faith_kind::IDEOLOGY if self.year - self.faith.get(current).founded_year < 80 => 0.05,
            faith_kind::IDEOLOGY => 0.5,
            _ => 0.4,
        };
        if owner != 0 {
            let civ = self.civ(owner);
            if civ.faith == current {
                open *= 0.35;
            }
            let rich = civ.age >= age::MODERN && civ.wealth >= 50.0;
            if rich && matches!(kind, faith_kind::ORGANIZED | faith_kind::SECT) {
                open *= 2.5;
            }
            // Cities, ships and printing carry ideas.
            open *= 1.0 + 0.15 * f64::from(civ.age);
        }
        open
    }

    // ---- Realms ----

    fn adopt_state_faiths(&mut self) {
        for id in self.realms() {
            if (i32::from(id) + self.year).rem_euclid(5) == 0 {
                self.consider_state_faith(id);
            }
        }
    }

    fn consider_state_faith(&mut self, id: u16) {
        let owned = self.civ(id).regions;
        if owned == 0 {
            return;
        }
        let state = self.civ(id).faith;
        if state != 0 && self.faith.followers(id, state) == 0 {
            self.civ_mut(id).faith = 0;
        }
        let state = self.civ(id).faith;
        let seat = self.faith_of[self.seat_of(id) as usize];
        let top = (1..self.faith.faiths.len() as u16)
            .filter(|&f| self.faith.alive(f) && self.faith.get(f).kind != faith_kind::FOLK)
            .max_by_key(|&f| (self.faith.followers(id, f), std::cmp::Reverse(f)))
            .unwrap_or(0);
        let wanted = if self.faith.alive(seat) && self.faith.get(seat).kind != faith_kind::FOLK {
            seat
        } else {
            top
        };
        let backing = self.faith.followers(id, wanted);
        if wanted == 0 || wanted == state || backing * 4 < owned {
            return;
        }
        let ready = match state {
            0 => self.dice.faith.chance(0.5),
            _ => backing > 2 * self.faith.followers(id, state) && self.dice.faith.chance(0.3),
        };
        if !ready {
            return;
        }
        self.civ_mut(id).faith = wanted;
        let name = self.civ(id).name.clone();
        let faith = self.faith.get(wanted);
        let (f, ideology) = (faith_ref(faith), faith.kind == faith_kind::IDEOLOGY);
        let text = fit(vec![
            match (ideology, self.dice.faith.below(3)) {
                (true, 0) => format!("*{name}* rebuilt its government on {f}."),
                (true, 1) => format!("The rulers of *{name}* declared for {f}."),
                (true, _) => format!("*{name}* made {f} its creed of state."),
                (false, 0) => format!("*{name}* took up {f} as its state faith."),
                (false, 1) => format!("The ruler of *{name}* embraced {f}."),
                (false, _) => format!("*{name}* made {f} the faith of the realm."),
            },
            format!("*{name}* adopted {f}."),
        ]);
        let region = self.seat_of(id);
        let major = self.major_for(id);
        let why = if ideology {
            "the old order had lost its hold"
        } else {
            "its neighbours and its people already held the faith"
        };
        let cause = self.trace_of(trace::FAITH, u32::from(self.faith_civ(wanted)), 400);
        self.log_why(event::RELIGION, &[id], region, major, text, cause, why);
    }

    // ---- Sects ----

    fn split_sects(&mut self) {
        let sects = self.faith.of_kind(faith_kind::SECT).count();
        let last = self
            .faith
            .of_kind(faith_kind::SECT)
            .map(|f| f.founded_year)
            .max();
        if last.is_some_and(|year| self.year - year < SECT_GAP) {
            return;
        }
        let big = (self.land_regions() / 10).clamp(40, 120);
        for faith in 1..self.faith.faiths.len() as u16 {
            let record = self.faith.get(faith);
            let count = self.faith.counts[faith as usize];
            let adult = self.year - record.founded_year > 150;
            let fit = matches!(record.kind, faith_kind::ORGANIZED | faith_kind::SECT);
            if !fit || !adult || record.ended_year.is_some() || count <= big || sects >= MOST_SECTS
            {
                continue;
            }
            let share = f64::from(count) / f64::from(self.land_regions());
            let odds =
                0.008 * f64::from(count) / f64::from(big) * if share > 0.5 { 3.0 } else { 1.0 };
            if self.dice.faith.chance(odds) {
                self.split(faith);
                return;
            }
        }
    }

    /// A far realm of a faith breaks away, with the regions around it.
    fn split(&mut self, parent: u16) {
        let holy = self.faith.get(parent).holy_region;
        let holy_owner = self.owner[holy as usize];
        let mut best: Option<(f64, u16)> = None;
        for region in 1..self.owner.len() as u16 {
            let owner = self.owner[region as usize];
            if self.faith_of[region as usize] != parent || owner == 0 {
                continue;
            }
            let apart = if owner == holy_owner { 1.0 } else { 1.5 };
            let score = self.distance(holy, region) * apart * self.dice.faith.range(0.6, 1.4);
            if best.is_none_or(|b| score > b.0) {
                best = Some((score, region));
            }
        }
        let Some((_, seed)) = best else { return };
        let civ = self.owner[seed as usize];
        let land: Vec<u16> = (1..self.owner.len() as u16)
            .filter(|&r| {
                self.faith_of[r as usize] == parent
                    && self.owner[r as usize] == civ
                    && self.distance(seed, r) <= 60.0
            })
            .collect();
        if land.len() < 3 {
            return;
        }
        let mut root = self.faith.get(parent);
        while root.kind == faith_kind::SECT && root.parent != 0 {
            root = self.faith.get(root.parent);
        }
        let root_name = root.name.clone();
        let color = self.pick_color(self.faith.get(parent).color);
        let parent_taboo = self.faith.taboo(parent);
        let taboo = if parent_taboo != 0 && self.dice.faith.chance(0.6) {
            parent_taboo
        } else {
            pick_taboo(&mut self.dice.faith)
        };
        let creed = organized_creed(&mut self.dice.faith);
        let years = self.dice.faith.between(30, 55);
        let prophet = self.add_person(person_kind::PROPHET, civ, "", years);
        let (by, place) = (
            self.person(prophet).name.clone(),
            self.civ(civ).name.clone(),
        );
        let name = self
            .namer
            .special(|rng| sect_name(rng, &root_name, &by, &place));
        let person = self.person_mut(prophet);
        person.region = seed;
        person.note = format!("who broke away to found the {}", strip_the(&name));
        let id = self.add_faith(
            Faith {
                id: 0,
                name,
                kind: faith_kind::SECT,
                parent,
                culture: self.civ(civ).culture,
                color,
                founder: prophet,
                holy_region: seed,
                creed,
                founded_year: 0,
                ended_year: None,
            },
            taboo,
        );
        for &region in &land {
            self.faith_of[region as usize] = id;
        }
        if self.civ(civ).faith == parent && self.dice.faith.chance(0.7) {
            self.civ_mut(civ).faith = id;
        }
        // The old church and the breakaway start out cold towards each other.
        for (&(a, b), pact) in self.pacts.iter_mut() {
            let other = if a == civ {
                b
            } else if b == civ {
                a
            } else {
                continue;
            };
            if self.civs[other as usize].faith == parent {
                pact.warmth = (pact.warmth - 0.2).max(-1.0);
            }
        }
        self.count_followers();
        let (c, old) = (self.civ(civ).name.clone(), self.faith.get(parent));
        let (old, new) = (faith_ref(old), faith_ref(self.faith.get(id)));
        let text = fit(vec![
            match self.dice.faith.below(3) {
                0 => format!("*{c}* broke with {old} and began {new}."),
                1 => format!("A schism in {old} gave *{c}* a church of its own, {new}."),
                _ => format!("Preachers in *{c}* denounced {old} and founded {new}."),
            },
            format!("*{c}* founded {new}."),
        ]);
        let major = self.major_for(civ);
        let cause = self.trace_of(trace::FAITH, u32::from(self.faith_civ(parent)), 600);
        let why = "a quarrel over what the old faith taught";
        let event = self.log_why(event::RELIGION, &[civ], seed, major, text, cause, why);
        self.trace_set(trace::FAITH, u32::from(civ), event);
        if taboo != 0 {
            let text = taboo_text(&c, &new, taboo);
            self.log(event::RELIGION, &[civ], seed, false, text);
            self.set_last_why(event, "a teaching of the new faith");
        }
    }

    // ---- Festivals ----

    /// Now and then a feast in a faith's calendar is told in the chronicle.
    fn keep_festivals(&mut self) {
        let year = self.year;
        for faith in 1..self.faith.faiths.len() as u16 {
            if !self.faith.alive(faith) {
                continue;
            }
            let Some(feast) = self.faith.feast_of(faith, year).copied() else {
                continue;
            };
            let told = self.faith.last_feast[faith as usize];
            if year.saturating_sub(told) < FEAST_QUIET {
                continue;
            }
            let Some(civ) = self.festival_civ(faith) else {
                continue;
            };
            if !self.dice.faith.chance(FEAST_CHANCE) {
                continue;
            }
            self.faith.last_feast[faith as usize] = year;
            let name = self.civ(civ).name.clone();
            let f = faith_ref(self.faith.get(faith));
            let feast = feast.name();
            let chosen = match self.dice.faith.below(4) {
                0 => format!("*{name}* kept the {feast} of {f}, and the streets were full."),
                1 => format!("The {feast} of {f} drew the faithful to *{name}*."),
                2 => format!("The {feast} of {f} filled the markets of *{name}*."),
                _ => {
                    format!("*{name}* gave bread away at the {feast} of {f}, and all were welcome.")
                }
            };
            let text = fit(vec![chosen, format!("*{name}* kept the {feast} of {f}.")]);
            let region = self.seat_of(civ);
            self.log_why(
                event::RELIGION,
                &[civ],
                region,
                false,
                text,
                0,
                "a feast day in the calendar of its faith",
            );
        }
    }

    /// A civ to name when a faith keeps a feast: one that holds it as its state faith,
    /// else the owner of its holy seat.
    fn festival_civ(&self, faith: u16) -> Option<u16> {
        if let Some(&civ) = self.alive.iter().find(|&&id| self.civ(id).faith == faith) {
            return Some(civ);
        }
        let holy = self.faith.get(faith).holy_region;
        let owner = self.owner[holy as usize];
        (owner != 0 && self.faith_of[holy as usize] == faith).then_some(owner)
    }

    /// The lift of a feast year: a little faith, culture and wealth for the realm that keeps it.
    fn feast_effect(&self, civ: u16) -> Effect {
        let state = self.civ(civ);
        if !self.faith.alive(state.faith) {
            return Effect::NONE;
        }
        let Some(feast) = self.faith.feast_of(state.faith, self.year) else {
            return Effect::NONE;
        };
        // A greater feast lifts more, and so does a realm whose land shares its faith.
        let share = self
            .faith
            .agreement
            .get(civ as usize)
            .copied()
            .unwrap_or(0.55)
            .clamp(0.0, 1.0);
        let weight = f64::from(feast.every) / 23.0;
        let lift = (0.25 + 0.75 * weight) * (0.4 + 0.6 * share);
        Effect {
            stability: 0.012 * lift,
            learning: 1.0 + 0.012 * lift,
            wealth: 1.0 + 0.02 * lift,
            ..Effect::NONE
        }
    }

    // ---- Holy wars ----

    /// Realms with unlike state faiths grow cooler towards each other every year.
    fn push_holy_wars(&mut self) {
        // A holy city in the wrong hands is the bitterest quarrel of all.
        let contested: Vec<(u16, u16)> = self
            .pacts
            .keys()
            .copied()
            .filter(|&(a, b)| {
                let (fa, fb) = (self.civ(a).faith, self.civ(b).faith);
                (fa != 0 && self.holy_city_held_by(fa, b) != 0)
                    || (fb != 0 && self.holy_city_held_by(fb, a) != 0)
            })
            .collect();
        let state = &self.faith;
        for (&(a, b), pact) in self.pacts.iter_mut() {
            if pact.border == 0 || pact.status == status::WAR {
                continue;
            }
            let (fa, fb) = (self.civs[a as usize].faith, self.civs[b as usize].faith);
            if fa == 0 || fb == 0 || fa == fb || !state.alive(fa) || !state.alive(fb) {
                continue;
            }
            pact.warmth = (pact.warmth - state.friction(fa, fb)).max(-1.0);
            if contested.contains(&(a, b)) {
                pact.warmth = (pact.warmth - 0.01).max(-1.0);
            }
        }
    }

    /// Now and then a realm calls for a holy war. War.rs starts the fighting.
    fn declare_holy_causes(&mut self) {
        if self.faith.holy_wars >= MOST_HOLY_WARS || self.year < self.faith.next_holy_war {
            return;
        }
        let mut options: Vec<((u16, u16), f64)> = Vec::new();
        for (&key, pact) in &self.pacts {
            let (fa, fb) = (self.civ(key.0).faith, self.civ(key.1).faith);
            let open = pact.border > 0
                && self.year >= pact.truce
                && matches!(pact.status, status::NEUTRAL | status::RIVAL)
                && pact.warmth < 0.0;
            let faiths = fa != 0 && fb != 0 && fa != fb;
            if open && faiths && self.faith.friction(fa, fb) >= 0.006 {
                // A schism is the bitterest quarrel, and a captive holy city worse.
                let contested = self.holy_city_held_by(fa, key.1) != 0
                    || self.holy_city_held_by(fb, key.0) != 0;
                let zeal = if contested { 3.0 } else { 1.0 };
                options.push((key, self.faith.friction(fa, fb) * 100.0 * zeal));
            }
        }
        for (key, odds) in options {
            if !self.dice.faith.chance(0.02 * odds / 0.6) {
                continue;
            }
            let (a, b) = (self.civ(key.0), self.civ(key.1));
            let (zealot, target) = if a.temper >= b.temper {
                (key.0, key.1)
            } else {
                (key.1, key.0)
            };
            let focus = self.pacts[&key].focus;
            if let Some(pact) = self.pacts.get_mut(&key) {
                pact.warmth = -0.95;
            }
            self.faith.holy_wars += 1;
            self.faith.next_holy_war = self.year + self.dice.faith.between(60, 160);
            let (z, t) = (self.civ(zealot).name.clone(), self.civ(target).name.clone());
            let f = faith_ref(self.faith.get(self.civ(zealot).faith));
            let shrine = self.holy_city_held_by(self.civ(zealot).faith, target);
            let text = if shrine != 0 {
                let place = self.settlements[shrine as usize].name.clone();
                fit(vec![
                    format!(
                        "*{z}* called a holy war to win back *{place}*, holy city of {f}, from *{t}*."
                    ),
                    format!("For *{place}*, holy city of {f}, *{z}* declared war on *{t}*."),
                    format!("*{z}* went to war with *{t}* for *{place}*, holiest city of {f}."),
                ])
            } else {
                fit(vec![
                    match self.dice.faith.below(3) {
                        0 => format!(
                            "*{z}* called a holy war on the unbelievers of *{t}* in the name of {f}."
                        ),
                        1 => format!(
                            "Priests of {f} preached a holy cause against *{t}*, and *{z}* took it up."
                        ),
                        _ => {
                            format!(
                                "*{z}* proclaimed a holy cause against *{t}* for the sake of {f}."
                            )
                        }
                    },
                    format!("*{z}* proclaimed a holy cause against *{t}*."),
                ])
            };
            let major = self.major_for(zealot) && self.major_for(target);
            let why = if shrine != 0 {
                "a holy city held by another faith"
            } else {
                "unlike faiths on a shared border"
            };
            self.log_why(
                event::RELIGION,
                &[zealot, target],
                focus,
                major,
                text,
                0,
                why,
            );
            return;
        }
    }

    // ---- Endings ----

    fn end_dead_faiths(&mut self) {
        for faith in 1..self.faith.faiths.len() as u16 {
            if !self.faith.alive(faith) || self.faith.counts[faith as usize] > 0 {
                continue;
            }
            let civ = self.faith_civ(faith);
            self.faith.faiths[faith as usize].ended_year = Some(self.year);
            for index in 0..self.alive.len() {
                let id = self.alive[index];
                if self.civ(id).faith == faith {
                    self.civ_mut(id).faith = 0;
                }
            }
            let name = self.civ(civ).name.clone();
            let f = faith_ref(self.faith.get(faith));
            let text = fit(vec![
                match self.dice.faith.below(3) {
                    0 => format!("The last believers of {f} died or turned away in *{name}*."),
                    1 => format!(
                        "{} faded from the land, and *{name}* kept no trace of it.",
                        sentence(&f)
                    ),
                    _ => format!(
                        "In *{name}*, the last priest of {f} was gone, and the faith with him."
                    ),
                },
                format!("{} died out in *{name}*.", sentence(&f)),
            ]);
            let region = self.faith.get(faith).holy_region;
            self.log_why(
                event::RELIGION,
                &[civ],
                region,
                false,
                text,
                0,
                "no one was left to follow it",
            );
        }
    }

    // ---- Holy cities ----

    /// Keeps each living faith's holy city, its pilgrims and its fortunes.
    fn keep_holy_cities(&mut self) {
        let faiths = self.faith.faiths.len();
        self.faith.holy.resize(faiths, HolyCity::default());
        let traffic = self.pilgrim_traffic();
        for faith in 1..faiths as u16 {
            let kind = self.faith.get(faith).kind;
            if !self.faith.alive(faith) || !matches!(kind, faith_kind::ORGANIZED | faith_kind::SECT)
            {
                continue;
            }
            let town = self.faith.holy[faith as usize].settlement;
            if town == 0 || self.settlements[town as usize].ended.is_some() {
                if let Some(town) = self.holiest_town(faith) {
                    self.make_holy(faith, town);
                }
                continue;
            }
            self.watch_holy_city(faith, town, &traffic);
        }
    }

    /// The town that best deserves to be a faith's holy city: where it was born,
    /// then the largest town of its followers.
    fn holiest_town(&self, faith: u16) -> Option<u16> {
        let record = self.faith.get(faith);
        for region in [record.holy_region, self.person(record.founder).region] {
            let town = self.settled.get(region as usize).copied().unwrap_or(0);
            if town != 0 && self.settlements[town as usize].ended.is_none() {
                return Some(town);
            }
        }
        (1..self.settlements.len() as u16)
            .filter(|&id| {
                let town = &self.settlements[id as usize];
                town.ended.is_none() && self.faith_of[town.region as usize] == faith
            })
            .max_by_key(|&id| {
                let town = &self.settlements[id as usize];
                (
                    town.size,
                    self.people_rounded[town.region as usize],
                    std::cmp::Reverse(id),
                )
            })
    }

    /// Makes a town a faith's holy city and tells of it.
    fn make_holy(&mut self, faith: u16, town: u16) {
        let region = self.settlements[town as usize].region;
        let holder = self.settlements[town as usize].civ;
        let old = self.faith.holy[faith as usize].settlement;
        let slot = &mut self.faith.holy[faith as usize];
        slot.settlement = town;
        slot.since = self.year;
        slot.holder = holder;
        slot.told = self.year;
        let civ = if holder != 0 {
            holder
        } else {
            self.faith_civ(faith)
        };
        let name = self.civ(civ).name.clone();
        let place = self.settlements[town as usize].name.clone();
        let f = faith_ref(self.faith.get(faith));
        let mut lines = if old != 0 && old != town {
            let lost = self.settlements[old as usize].name.clone();
            vec![
                format!("The relic of {f} was carried to *{place}*, its new holy city."),
                format!("With *{lost}* gone, *{place}* became the holy city of {f}."),
                format!("The faithful carried {f} from *{lost}* to *{place}*, new holy city."),
            ]
        } else {
            vec![
                format!("*{place}* became the holy city of {f} in *{name}*."),
                format!("In *{name}*, the people named *{place}* the holiest city of {f}."),
                format!("The priests of {f} in *{name}* made *{place}* their holy seat."),
            ]
        };
        let turn = (usize::from(town) + self.year.rem_euclid(3) as usize) % lines.len();
        lines.rotate_left(turn);
        let text = fit(lines);
        let major = self.major_for(civ);
        let cause = self.trace_of(trace::FAITH, u32::from(civ), 600);
        self.log_why(
            event::RELIGION,
            &[civ],
            region,
            major,
            text,
            cause,
            "the city where the faith was born",
        );
    }

    /// Tells of a holy city changing hands, and counts its pilgrims.
    fn watch_holy_city(&mut self, faith: u16, town: u16, traffic: &[u16]) {
        let now = self.settlements[town as usize].civ;
        let was = self.faith.holy[faith as usize].holder;
        if now != was {
            self.faith.holy[faith as usize].holder = now;
            let lost = now != 0
                && was != 0
                && self.civ(was).faith == faith
                && self.civ(now).faith != faith;
            if lost {
                self.tell_holy_capture(faith, town, was, now);
            }
        }
        let carried = 1 + u32::from(traffic.get(town as usize).copied().unwrap_or(0)) / 2;
        let slot = &mut self.faith.holy[faith as usize];
        slot.pilgrims = slot.pilgrims.saturating_add(carried);
        self.tell_pilgrims(faith, town, traffic);
    }

    /// Tells of a holy city taken by a realm of another faith.
    fn tell_holy_capture(&mut self, faith: u16, town: u16, from: u16, to: u16) {
        let region = self.settlements[town as usize].region;
        let place = self.settlements[town as usize].name.clone();
        let f = faith_ref(self.faith.get(faith));
        let (a, b) = (self.civ(from).name.clone(), self.civ(to).name.clone());
        let mut lines = vec![
            format!("*{place}*, holy city of {f}, was taken by *{b}* from *{a}*."),
            format!("*{a}* lost *{place}*, holiest city of {f}, to *{b}*."),
            format!("Armies of *{b}* entered *{place}*, holy city of {f}, held by *{a}*."),
        ];
        let turn = (usize::from(town) + usize::from(to)) % lines.len();
        lines.rotate_left(turn);
        let text = fit(lines);
        let civs = if from == to { vec![to] } else { vec![to, from] };
        let major = self.major_for(to) && self.major_for(from);
        let cause = self.trace_of(trace::WAR, pair_key(from, to), 40);
        self.log_why(
            event::RELIGION,
            &civs,
            region,
            major,
            text,
            cause,
            "a holy city changed hands in war",
        );
    }

    /// Tells now and then of the pilgrims a holy city draws.
    fn tell_pilgrims(&mut self, faith: u16, town: u16, traffic: &[u16]) {
        let slot = &self.faith.holy[faith as usize];
        let flow = traffic.get(town as usize).copied().unwrap_or(0);
        if self.faith.pilgrim_tales >= MOST_PILGRIM_TALES
            || self.year.saturating_sub(slot.told) < PILGRIM_QUIET
            || self.year.saturating_sub(self.faith.last_pilgrim) < PILGRIM_GAP
            || (flow == 0 && self.settlements[town as usize].size < size::TOWN)
        {
            return;
        }
        self.faith.pilgrim_tales += 1;
        self.faith.last_pilgrim = self.year;
        self.faith.holy[faith as usize].told = self.year;
        let place = self.settlements[town as usize].name.clone();
        let holder = self.settlements[town as usize].civ;
        let civ = if holder != 0 {
            holder
        } else {
            self.faith_civ(faith)
        };
        let name = self.civ(civ).name.clone();
        let f = faith_ref(self.faith.get(faith));
        let mut lines = match self.busiest_road(town) {
            Some(other) => {
                let from = self.settlements[other as usize].name.clone();
                vec![
                    format!("Pilgrims came to *{place}* from *{from}*, holy city of {f}."),
                    format!(
                        "The road from *{from}* carried pilgrims to *{place}*, holy city of {f}."
                    ),
                    format!("Pilgrims walked from *{from}* to *{place}*, holiest city of {f}."),
                ]
            }
            None => vec![
                format!("Pilgrims came on foot to *{place}*, holy city of {f}."),
                format!("In *{name}*, crowds of pilgrims filled *{place}*, holy city of {f}."),
                format!("*{name}* saw pilgrims gather at *{place}*, holy city of {f}."),
            ],
        };
        let pick = (usize::from(town) + usize::from(self.faith.pilgrim_tales)) % lines.len();
        lines.rotate_left(pick);
        let text = fit(lines);
        let region = self.settlements[town as usize].region;
        self.log(event::RELIGION, &[civ], region, false, text);
    }

    /// Traffic of open routes at each settlement, indexed by settlement id.
    fn pilgrim_traffic(&self) -> Vec<u16> {
        let mut traffic = vec![0u16; self.settlements.len()];
        for route in &self.routes.routes {
            if route.closed_year.is_some() {
                continue;
            }
            let load = u16::from(route.traffic);
            for end in [route.from, route.to] {
                let slot = &mut traffic[end as usize];
                *slot = slot.saturating_add(load);
            }
        }
        traffic
    }

    /// The town at the other end of the busiest open route through this one.
    fn busiest_road(&self, town: u16) -> Option<u16> {
        self.routes
            .routes
            .iter()
            .filter(|r| r.closed_year.is_none() && (r.from == town || r.to == town))
            .max_by_key(|r| (r.traffic, std::cmp::Reverse(r.id)))
            .map(|r| if r.from == town { r.to } else { r.from })
    }

    /// Faith of each settlement that is a holy city, indexed by settlement id.
    fn holy_towns(&self) -> Vec<u16> {
        let mut holy = vec![0; self.settlements.len()];
        for (index, city) in self.faith.holy.iter().enumerate().skip(1) {
            if city.settlement != 0 && self.faith.alive(index as u16) {
                holy[city.settlement as usize] = index as u16;
            }
        }
        holy
    }

    /// A faith's holy city held by a civ, or 0.
    fn holy_city_held_by(&self, faith: u16, civ: u16) -> u16 {
        if civ == 0 || !self.faith.alive(faith) {
            return 0;
        }
        let Some(city) = self.faith.holy.get(faith as usize) else {
            return 0;
        };
        if city.settlement == 0 {
            return 0;
        }
        let town = &self.settlements[city.settlement as usize];
        if town.ended.is_none() && town.civ == civ {
            city.settlement
        } else {
            0
        }
    }

    /// What holy cities in a realm's hands do for it, or to it: a wealth
    /// multiplier and a shift in stability.
    fn holy_effect(&self, civ: u16) -> (f64, f64) {
        let mut wealth = 1.0f64;
        let mut stability = 0.0f64;
        let state = self.civ(civ).faith;
        for (index, city) in self.faith.holy.iter().enumerate().skip(1) {
            let faith = index as u16;
            if city.settlement == 0 || !self.faith.alive(faith) {
                continue;
            }
            let town = &self.settlements[city.settlement as usize];
            if town.ended.is_some() || town.civ != civ {
                continue;
            }
            let pilgrims = f64::from((city.pilgrims / 400).min(4));
            if state == faith {
                wealth += 0.01 * (1.0 + pilgrims);
                stability += 0.004;
            } else if state != 0 {
                // A holy city of another faith is a nest of unrest.
                stability -= 0.006;
            }
        }
        (wealth.min(1.25), stability.clamp(-0.02, 0.02))
    }

    // ---- Effects ----

    pub fn faith_effect(&self, civ: u16) -> Effect {
        let own = self.civ(civ);
        let agree = self
            .faith
            .agreement
            .get(civ as usize)
            .copied()
            .unwrap_or(0.55);
        // A realm that shares its people's faith holds together. A mixed one does not.
        // A shared food rule binds the table and steadies the realm a little.
        let rule = if self.faith.taboo(own.faith) != 0 {
            0.01
        } else {
            0.0
        };
        let stability = (((agree - 0.55) * 0.14).clamp(-0.06, 0.06) + rule).clamp(-0.06, 0.07);
        let (holy_wealth, holy_stability) = self.holy_effect(civ);
        let stability = (stability + holy_stability).clamp(-0.06, 0.07);
        let faith = self.faith.get(own.faith);
        let old = own.faith != 0
            && matches!(faith.kind, faith_kind::ORGANIZED | faith_kind::SECT)
            && self.year - faith.founded_year >= 200;
        // Monasteries copy books.
        let learning = if old && own.age == age::MEDIEVAL {
            1.05
        } else {
            1.0
        };
        let feast = self.feast_effect(civ);
        Effect {
            stability: stability + feast.stability,
            learning: learning * feast.learning,
            wealth: holy_wealth + feast.wealth,
            ..Effect::NONE
        }
    }
}

/// Mountains and deserts slow a faith down.
fn terrain_ease(terrain: u8) -> f64 {
    match terrain {
        biome::MOUNTAIN | biome::SNOW => 0.45,
        biome::DESERT => 0.55,
        biome::TUNDRA => 0.8,
        _ => 1.0,
    }
}

fn add_pull(pulls: &mut Vec<(u16, f64)>, faith: u16, pull: f64) {
    match pulls.iter_mut().find(|p| p.0 == faith) {
        Some(entry) => entry.1 += pull,
        None => pulls.push((faith, pull)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        names::Namer,
        rng::{Rng, Stream},
        worldgen::World,
    };

    fn sample_faith(id: u16, founded: i32) -> Faith {
        Faith {
            id,
            name: String::new(),
            kind: faith_kind::ORGANIZED,
            parent: 0,
            culture: 0,
            color: 1,
            founder: 0,
            holy_region: 1,
            creed: String::new(),
            founded_year: founded,
            ended_year: None,
        }
    }

    #[test]
    fn calendars_keep_a_few_feasts_on_their_own_cycles() {
        for id in 1..=12 {
            for founded in [-2999, -1200, 0, 640] {
                let calendar = calendar_of(&sample_faith(id, founded));
                assert_eq!(calendar.len(), FEASTS);
                let days: std::collections::BTreeSet<u16> =
                    calendar.iter().map(|feast| feast.day).collect();
                assert_eq!(days.len(), FEASTS, "two feasts share a day");
                for feast in &calendar {
                    assert!((1..=DAYS_IN_YEAR).contains(&feast.day));
                    assert!(feast.every >= 2, "a feast every year");
                    let falls = (0..100)
                        .filter(|&step| feast.falls(founded + step, founded))
                        .count();
                    assert!(
                        (1..=50).contains(&falls),
                        "{falls} feasts in a hundred years"
                    );
                }
            }
        }
    }

    #[test]
    fn a_feast_year_lifts_the_realm_that_keeps_its_faith() {
        let mut namer = Namer::new(Rng::new(7, Stream::Names));
        namer.world();
        let world = World::generate(&mut Rng::new(7, Stream::Terrain), &mut namer);
        let mut history = History::new(7, world, namer);
        let civ = history.alive[0];
        history.civ_mut(civ).faith = 1;
        let start = history.year;
        let feast_year = (start..start + 60)
            .find(|&year| history.faith.feast_of(1, year).is_some())
            .expect("no feast in sixty years");
        let quiet_year = (start..start + 120)
            .find(|&year| history.faith.feast_of(1, year).is_none())
            .expect("no quiet year in a hundred and twenty");
        history.year = feast_year;
        let lifted = history.faith_effect(civ);
        history.year = quiet_year;
        let plain = history.faith_effect(civ);
        assert!(lifted.wealth > plain.wealth);
        assert!(lifted.learning > plain.learning);
        assert!(lifted.stability > plain.stability);
    }
}
