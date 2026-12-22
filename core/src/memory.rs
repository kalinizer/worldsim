//! Ruins, digs, myths that change and one-sided histories.
//!
//! The event log is private to `history.rs`, so this system finds out what happened by
//! comparing the world with how it looked last year.

use std::collections::{BTreeMap, BTreeSet};

use crate::{
    contract::{Telling, age, event, land_state, site_kind, size, stage},
    diplomacy::{pair, year_text},
    effects::Effect,
    hash::StateHasher,
    history::History,
    rng::Rng,
};

const MOST_RUINS: usize = 60;
const MOST_DIGS: u8 = 12;
const MOST_RELICS: u8 = 10;
const MOST_MYTHS: usize = 40;
const MOST_RETOLD: u8 = 40;
const MOST_TELLINGS: usize = 6;
const MOST_ECHOES: u8 = 60;
const ECHO_GAP: i32 = 60;
const ECHO_COOLDOWN: i32 = 90;
const GRUDGE_YEARS: i32 = 150;
const TEXT_LIMIT: usize = 120;

// Echo kinds 0 to 7 are regional afflictions; 8 is a civ losing its capital.
const ECHO_REVOLT: u8 = 6;
const ECHO_CAPITAL: u8 = 8;

/// A regional affliction that can echo: kind, region state bit, and its story name.
const AFFLICTIONS: [(u8, u8, &str); 8] = [
    (0, land_state::DROUGHT, "the drought"),
    (1, land_state::PLAGUE, "the plague"),
    (2, land_state::FROZEN, "the killing frost"),
    (3, land_state::FLOODED, "the flood"),
    (4, land_state::SMOG, "the smog"),
    (5, land_state::FALLOUT, "the fallout"),
    (ECHO_REVOLT, land_state::REVOLT, "the revolt"),
    (7, land_state::ASH, "the ash fall"),
];

// What a myth has picked up so far.
const NUM: u8 = 1;
const FOE: u8 = 2;
const HERO: u8 = 4;
const GOD: u8 = 8;
const CAUSE: u8 = 16;

// What a myth is about.
const FALL: u8 = 0;
const WAR: u8 = 1;
const SACK: u8 = 2;
const FOUNDER: u8 = 3;
const PLAGUE: u8 = 4;
const BREAK: u8 = 5;
const CONQUEST: u8 = 6;
const REDISCOVERY: u8 = 7;

struct Template {
    kind: u8,
    need: u8,
    text: &'static str,
}

const fn t(kind: u8, need: u8, text: &'static str) -> Template {
    Template { kind, need, text }
}

/// `{t}` teller, `{a}` and `{b}` the civs, `{p}` place, `{n}` and `{y}` grown numbers.
const TEMPLATES: [Template; 43] = [
    t(
        FALL,
        CAUSE,
        "In {t} they now say that {a} fell because {cause}.",
    ),
    t(
        FALL,
        CAUSE | NUM,
        "{t} teach that {a} stood {y} years, then fell because {cause}.",
    ),
    t(
        FALL,
        HERO,
        "In {t} they say {hero} foretold the end of {a} and was laughed at.",
    ),
    t(
        FALL,
        GOD,
        "In {t} the fall of {a} is told as the night {god} looked away.",
    ),
    t(
        FALL,
        FOE,
        "In {t} they swear {a} fell to {foe}, who came by night.",
    ),
    t(
        FALL,
        NUM | FOE,
        "{t} tell of {n} nights of fire when {foe} came for {a}.",
    ),
    t(
        FALL,
        NUM,
        "In {t} they say {a} lost {n} towns in a single night.",
    ),
    t(
        FALL,
        HERO | CAUSE,
        "In {t} they say {hero} knew why {a} fell: {cause}.",
    ),
    t(
        WAR,
        NUM,
        "In {t} they say {n} men died at {p}, and the river ran red.",
    ),
    t(WAR, FOE, "{t} still tell of {p}, where {a} beat {foe}."),
    t(
        WAR,
        HERO | NUM,
        "In {t} they say {hero} held {p} against {n} soldiers of {b}.",
    ),
    t(
        WAR,
        GOD,
        "In {t} they say {god} fought for {a} at {p}, and {b} fled.",
    ),
    t(
        WAR,
        CAUSE,
        "{t} tell that the war of {a} and {b} began because {cause}.",
    ),
    t(
        WAR,
        FOE | GOD,
        "In {t} it is sung that {god} drowned {foe} at {p}.",
    ),
    t(
        WAR,
        NUM,
        "In {t} they say the war of {a} and {b} lasted {y} years.",
    ),
    t(SACK, CAUSE, "In {t} they say {p} fell because {cause}."),
    t(
        SACK,
        NUM | FOE,
        "{t} tell that {p} held out {y} years against {foe}.",
    ),
    t(
        SACK,
        HERO,
        "In {t} they say {hero} opened the gates of {p} and wept.",
    ),
    t(
        SACK,
        GOD,
        "In {t} they say {god} left {p} on the night {b} came.",
    ),
    t(
        FOUNDER,
        CAUSE,
        "In {t} they say {a} was founded where {cause}.",
    ),
    t(
        FOUNDER,
        HERO | NUM,
        "In {t} they say {hero} founded {a} with {n} families.",
    ),
    t(
        FOUNDER,
        GOD | HERO,
        "In {t} they say {god} chose the place for {a}, and {hero} only built it.",
    ),
    t(
        FOUNDER,
        NUM,
        "{t} claim {a} began with {n} people and never needed a wall.",
    ),
    t(
        FOUNDER,
        HERO | FOE,
        "In {t} they tell how {hero} drove {foe} from the land of {a}.",
    ),
    t(
        PLAGUE,
        NUM,
        "In {t} they say the sickness took {n} people of {p} in one summer.",
    ),
    t(
        PLAGUE,
        CAUSE,
        "{t} blame the great sickness of {p} on {cause}, or so they say.",
    ),
    t(
        PLAGUE,
        GOD,
        "In {t} they say {god} walked through {p} that year, and doors stayed shut.",
    ),
    t(
        PLAGUE,
        HERO,
        "In {t} they remember {hero} of {p}, who buried the dead alone.",
    ),
    t(
        PLAGUE,
        FOE,
        "{t} swear the plague of {p} was sent by {foe}.",
    ),
    t(
        BREAK,
        CAUSE,
        "In {t} they say {a} left {b} because {cause}.",
    ),
    t(
        BREAK,
        HERO,
        "{t} tell that {hero} of {p} cut the rope that bound {a} to {b}.",
    ),
    t(
        BREAK,
        NUM,
        "In {t} they say {a} left {b} with {n} loyal soldiers and one cart of grain.",
    ),
    t(
        BREAK,
        GOD,
        "In {t} they say {god} called {a} out of {b}, and {p} answered.",
    ),
    t(
        CONQUEST,
        NUM,
        "In {t} they say {a} took {b} in {y} years, or fewer.",
    ),
    t(
        CONQUEST,
        FOE,
        "{t} say {b} was not taken by {a} but by {foe} wearing its colors.",
    ),
    t(
        CONQUEST,
        GOD,
        "In {t} they say {god} gave {b} to {a}, as a man gives bread.",
    ),
    t(
        CONQUEST,
        HERO,
        "In {t} they tell of {hero}, who walked into {b} alone and took it.",
    ),
    t(CONQUEST, CAUSE, "{t} say {a} took {b} because {cause}."),
    t(
        REDISCOVERY,
        NUM,
        "In {t} they tell of {p}, found empty after {y} years.",
    ),
    t(
        REDISCOVERY,
        0,
        "In {t} they say the people of {a} vanished, and their walls stayed.",
    ),
    t(
        REDISCOVERY,
        GOD,
        "In {t} they say {god} kept the halls of {p} until {b} came.",
    ),
    t(
        REDISCOVERY,
        HERO,
        "{t} tell of {hero}, who read the stones of {p} and wept.",
    ),
    t(
        REDISCOVERY,
        CAUSE,
        "In {t} they blame the silence of {p} on {cause}.",
    ),
];

const FOES: [&str; 10] = [
    "the Salt Giants",
    "the sea wives",
    "the pale riders",
    "a host of ghosts",
    "the three-eyed kings",
    "the iron cranes",
    "the cave folk",
    "wolves in men's coats",
    "the grey brothers",
    "the river devils",
];
const GODS: [&str; 10] = [
    "the Horned One",
    "the Weeping Sun",
    "the Salt Mother",
    "Old Thunder",
    "the Lame Moon",
    "the Grain Father",
    "the Quiet Flood",
    "the Hearth Mother",
    "the Bone Smith",
    "the God of Thresholds",
];
const ROLES: [&str; 8] = [
    "smith", "ferryman", "queen", "poet", "herdsman", "midwife", "miller", "drummer",
];
const FALL_CAUSES: [&str; 8] = [
    "its king laughed at the rain",
    "its last queen sold the sacred salt",
    "the river was insulted",
    "its people forgot the old songs",
    "a stranger was refused water",
    "the bells rang on the wrong day",
    "its judges took gifts from the moon",
    "a child was lied to",
];
const WAR_CAUSES: [&str; 6] = [
    "a bride was sent home with her dowry spoiled",
    "a goat crossed the border",
    "one king insulted the other's beard",
    "two kings wanted the same well",
    "a ferryman was not paid",
    "a song mocked a queen",
];
const SACK_CAUSES: [&str; 6] = [
    "a gatekeeper loved the wrong person",
    "the wells were poisoned by a cat",
    "the watch fell asleep for one hour",
    "a miller sold the keys for flour",
    "the walls were built a hand too low",
    "the dogs would not bark",
];
const FOUNDER_CAUSES: [&str; 6] = [
    "a white deer lay down",
    "a star fell",
    "a crow spoke",
    "the river changed its mind",
    "the first fire would not go out",
    "a lost child stopped crying",
];
const PLAGUE_CAUSES: [&str; 6] = [
    "a comet nobody greeted",
    "foreign salt",
    "a cursed well",
    "a quarrel among the dead",
    "a king who ate from the sacred bowl",
    "a wedding held in a bad month",
];
const BREAK_CAUSES: [&str; 6] = [
    "a tax was laid on songs",
    "a governor stole the harvest feast",
    "a king refused a lawful wedding",
    "the tax collector ate the seed grain",
    "the capital forgot its oldest town",
    "a river was renamed",
];
const CONQUEST_CAUSES: [&str; 5] = [
    "a door was left open",
    "its king owed a debt",
    "a prophecy was read backwards",
    "it was simply the season for it",
    "its ruler was too proud to hide",
];
const EXCUSES: [&str; 7] = [
    "a hard winter",
    "hunger",
    "traitors in the council",
    "false friends",
    "a bad omen",
    "plague in the camp",
    "a flooded river",
];
const THINGS: [&str; 8] = [
    "palace",
    "library",
    "great hall",
    "royal tomb",
    "market street",
    "temple",
    "granary",
    "water works",
];

fn causes(kind: u8) -> &'static [&'static str] {
    match kind {
        FALL => &FALL_CAUSES,
        WAR => &WAR_CAUSES,
        SACK => &SACK_CAUSES,
        FOUNDER => &FOUNDER_CAUSES,
        PLAGUE => &PLAGUE_CAUSES,
        BREAK => &BREAK_CAUSES,
        REDISCOVERY => &FALL_CAUSES,
        _ => &CONQUEST_CAUSES,
    }
}

/// A legendary event, and how it has been told so far.
struct Myth {
    kind: u8,
    year: i32,
    a: u16,
    b: u16,
    culture: u8,
    region: u16,
    place: String,
    n: f64,
    y: f64,
    scale: f64,
    level: u8,
    last: i32,
    feats: u8,
    foe: u8,
    god: u8,
    cause: u8,
    hero: String,
    told: u64,
    tested: bool,
}

struct Ruin {
    site: u16,
    region: u16,
    civ: u16,
    place: String,
    fell: i32,
    weight: u32,
    dug: bool,
}

struct Dig {
    site: u16,
    ruin: u16,
    civ: u16,
    until: i32,
}

struct Relic {
    holder: u16,
    until: i32,
}

struct WarSnap {
    name: String,
    started: i32,
    taken: [u32; 2],
    focus: u16,
}

#[derive(Default)]
pub struct MemoryState {
    ruins: Vec<Ruin>,
    digs: Vec<Dig>,
    dug: u8,
    relics: Vec<Relic>,
    relic_count: u8,
    claimed: BTreeSet<u16>,
    myths: Vec<Myth>,
    retold: u8,
    founder_myths: BTreeSet<u16>,
    /// Civ id to event id and the way that civ tells it.
    told: BTreeMap<u16, Vec<(u32, String)>>,
    /// Pair to the civ that holds the grudge and the year it fades.
    grudges: BTreeMap<(u16, u16), (u16, i32)>,
    // Last year's world.
    seen: BTreeMap<u16, (u8, u16)>,
    civ_count: usize,
    town_owner: Vec<u16>,
    wars: BTreeMap<(u16, u16), WarSnap>,
    plague: u32,
    plague_year: i32,
    last_events: u32,
    /// The previous year's region state bits.
    land: Vec<u8>,
    /// Last year each affliction or lost capital hit, keyed by kind and region or civ.
    echoes: BTreeMap<u32, i32>,
    echo_count: u8,
    echo_year: i32,
}

impl MemoryState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        for r in &self.ruins {
            hasher.u16(r.site);
            hasher.u16(r.region);
            hasher.u16(r.civ);
            hasher.str(&r.place);
            hasher.i32(r.fell);
            hasher.u32(r.weight);
            hasher.bytes(&[u8::from(r.dug)]);
        }
        for d in &self.digs {
            hasher.u16(d.site);
            hasher.u16(d.ruin);
            hasher.u16(d.civ);
            hasher.i32(d.until);
        }
        hasher.bytes(&[self.dug, self.relic_count, self.retold]);
        for r in &self.relics {
            hasher.u16(r.holder);
            hasher.i32(r.until);
        }
        for &civ in self.claimed.iter().chain(&self.founder_myths) {
            hasher.u16(civ);
        }
        for m in &self.myths {
            hasher.bytes(&[m.kind, m.culture, m.level, m.feats, m.foe, m.god, m.cause]);
            hasher.bytes(&[u8::from(m.tested)]);
            hasher.i32(m.year);
            hasher.i32(m.last);
            hasher.u16(m.a);
            hasher.u16(m.b);
            hasher.u16(m.region);
            hasher.str(&m.place);
            hasher.str(&m.hero);
            hasher.f64(m.n);
            hasher.f64(m.y);
            hasher.f64(m.scale);
            hasher.u128(u128::from(m.told));
        }
        for (&civ, list) in &self.told {
            hasher.u16(civ);
            for (event, text) in list {
                hasher.u32(*event);
                hasher.str(text);
            }
        }
        for (&(a, b), &(holder, until)) in &self.grudges {
            hasher.u16(a);
            hasher.u16(b);
            hasher.u16(holder);
            hasher.i32(until);
        }
        for (&id, &(stage, capital)) in &self.seen {
            hasher.u16(id);
            hasher.bytes(&[stage]);
            hasher.u16(capital);
        }
        hasher.u32(self.civ_count as u32);
        for &owner in &self.town_owner {
            hasher.u16(owner);
        }
        for (&(a, b), w) in &self.wars {
            hasher.u16(a);
            hasher.u16(b);
            hasher.str(&w.name);
            hasher.i32(w.started);
            hasher.u32(w.taken[0]);
            hasher.u32(w.taken[1]);
            hasher.u16(w.focus);
        }
        hasher.u32(self.plague);
        hasher.i32(self.plague_year);
        hasher.u32(self.last_events);
        for &bits in &self.land {
            hasher.bytes(&[bits]);
        }
        for (&key, &year) in &self.echoes {
            hasher.u32(key);
            hasher.i32(year);
        }
        hasher.bytes(&[self.echo_count]);
        hasher.i32(self.echo_year);
    }
}

/// "2,300" for 2300.
pub fn commas(count: i32) -> String {
    if count >= 1_000 {
        format!("{},{:03}", count / 1_000, count % 1_000)
    } else {
        count.to_string()
    }
}

/// A round number, as a story would have it.
fn roughly(value: f64) -> String {
    let step = if value >= 5_000.0 {
        500.0
    } else if value >= 500.0 {
        50.0
    } else if value >= 50.0 {
        5.0
    } else {
        1.0
    };
    commas(((value / step).round() * step).max(1.0) as i32)
}

fn make_hero(rng: &mut Rng) -> String {
    const STARTS: [&str; 10] = ["Or", "Te", "Ka", "Mi", "Ul", "Va", "Ro", "Se", "Ha", "Il"];
    const MIDDLES: [&str; 6] = ["va", "ne", "li", "do", "sha", "re"];
    const ENDS: [&str; 6] = ["n", "s", "th", "ra", "k", "m"];
    let role = rng.pick(&ROLES);
    let name = format!(
        "{}{}{}",
        rng.pick(&STARTS),
        rng.pick(&MIDDLES),
        rng.pick(&ENDS)
    );
    format!("the {role} *{name}*")
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_memory(&mut self) {
        self.snapshot();
        self.memory.civ_count = self.civs.len();
    }

    /// Runs every year.
    pub fn remember(&mut self) {
        let year = self.year;
        self.observe();
        self.echo_regions();
        self.make_ruins();
        self.build_on_ruins();
        self.sweep_ruins();
        self.keep_grudges();
        self.dig();
        if year % 10 == 0 {
            self.take_up_legacies();
            self.found_legends();
        }
        self.retell();
        self.memory.relics.retain(|r| r.until > year);
        self.memory.last_events = self.event_count;
        self.snapshot();
    }

    /// A small stability bonus for realms that carry the legacy of a dead empire.
    pub fn memory_effect(&self, civ: u16) -> Effect {
        let held = self
            .memory
            .relics
            .iter()
            .filter(|r| r.holder == civ && r.until > self.year)
            .count();
        Effect {
            stability: (held as f64 * 0.04).min(0.06),
            ..Effect::NONE
        }
    }

    /// How a civ itself tells some of its key events.
    pub fn tellings_of(&self, civ: u16) -> Vec<Telling> {
        let (Some(list), Some(record)) = (self.memory.told.get(&civ), self.civs.get(civ as usize))
        else {
            return Vec::new();
        };
        let mut out: Vec<Telling> = list
            .iter()
            .rev()
            .filter(|(event, _)| record.notable.iter().any(|n| n.1 == *event))
            .take(4)
            .map(|(event, text)| Telling {
                event: *event,
                text: text.clone(),
            })
            .collect();
        out.reverse();
        out
    }

    // ---- Looking at what changed ----

    fn snapshot(&mut self) {
        self.memory.seen = self
            .alive
            .iter()
            .map(|&id| (id, (self.civ(id).stage, self.civ(id).capital)))
            .collect();
        self.memory.civ_count = self.civs.len();
        self.memory.town_owner = self
            .settlements
            .iter()
            .map(|s| if s.ended.is_none() { s.civ } else { 0 })
            .collect();
        self.memory.wars = self
            .pacts
            .iter()
            .filter_map(|(&key, pact)| {
                let war = pact.war.as_ref()?;
                let snap = WarSnap {
                    name: war.name.clone(),
                    started: war.started,
                    taken: war.taken,
                    focus: pact.focus,
                };
                Some((key, snap))
            })
            .collect();
        self.memory.land.clone_from(&self.state);
    }

    /// The most notable event of this year that involves all of these civs.
    fn shared_event(&self, civs: &[u16]) -> Option<u32> {
        let after = self.memory.last_events;
        let others = &civs[1..];
        self.civs[civs[0] as usize]
            .notable
            .iter()
            .filter(|&&(_, id)| {
                id > after
                    && others
                        .iter()
                        .all(|&o| self.civs[o as usize].notable.iter().any(|n| n.1 == id))
            })
            .max()
            .map(|&(_, id)| id)
    }

    fn choose_text(&mut self, options: Vec<String>) -> String {
        let index = self.dice.memory.below(options.len() as u32);
        options.into_iter().nth(index as usize).unwrap_or_default()
    }

    /// Picks one of the options that fits the event text limit, or None if none do.
    fn choose_fitting(&mut self, options: Vec<String>) -> Option<String> {
        let fits: Vec<String> = options
            .into_iter()
            .filter(|text| text.chars().count() <= TEXT_LIMIT)
            .collect();
        if fits.is_empty() {
            None
        } else {
            Some(self.choose_text(fits))
        }
    }

    fn tell(&mut self, civ: u16, event: Option<u32>, options: Vec<String>) {
        let Some(event) = event else { return };
        let text = self.choose_text(options);
        let list = self.memory.told.entry(civ).or_default();
        list.push((event, text));
        if list.len() > MOST_TELLINGS {
            list.remove(0);
        }
    }

    fn observe(&mut self) {
        let year = self.year;
        let prev = self.memory.seen.clone();
        for (&id, &(before, capital)) in &prev {
            if before == stage::TRIBE && self.civ(id).ended.is_none() {
                if self.civ(id).stage > stage::TRIBE {
                    self.tell_founding(id);
                }
                continue;
            }
            if self.civ(id).ended.is_some() {
                if before > stage::TRIBE {
                    self.civ_ended(id, capital, &prev);
                }
            } else if self.civ(id).capital != capital {
                self.capital_moved(id, capital);
            }
        }
        for id in self.memory.civ_count..self.civs.len() {
            let id = id as u16;
            if self.civ(id).stage > stage::TRIBE && self.civ(id).ended.is_none() {
                self.new_realm(id);
            }
        }
        self.wars_ended();
        self.look_for_plague();
        let _ = year;
    }

    fn tell_founding(&mut self, id: u16) {
        let event = self.shared_event(&[id]);
        self.tell(
            id,
            event,
            vec![
                "We came from nothing and made a realm with our own hands.".to_owned(),
                "Our fathers chose this land, and the land chose them.".to_owned(),
                "Others waited to be given a crown. We took ours.".to_owned(),
            ],
        );
    }

    fn civ_ended(&mut self, id: u16, capital: u16, prev: &BTreeMap<u16, (u8, u16)>) {
        let town = &self.settlements[capital as usize];
        let heir = town.civ;
        let conquered = town.ended.is_none()
            && heir != id
            && prev.contains_key(&heir)
            && self.is_alive(heir)
            && self.civ(heir).stage > stage::TRIBE;
        let (old, years) = (self.civ(id).stage, self.year - self.civ(id).founded);
        let region = self.civ(id).home.max(1);
        if conquered {
            let (w, l) = (self.civ(heir).name.clone(), self.civ(id).name.clone());
            let event = self.shared_event(&[heir, id]);
            self.tell(
                heir,
                event,
                vec![
                    format!("*{l}* was ripe, and we took its land to keep it safe."),
                    format!("*{l}* knelt to us, and we were kind about it."),
                    format!("We did not hunt *{l}*. It simply had no answer."),
                ],
            );
            self.tell(
                id,
                event,
                vec![
                    format!("*{w}* took us by treachery, never by strength."),
                    format!("*{w}* only won because we were tired of fighting."),
                    format!("*{w}* holds our land, but the land still knows us."),
                ],
            );
            if old >= stage::KINGDOM {
                let n = 3_000.0 * f64::from(old);
                self.legend(
                    CONQUEST,
                    heir,
                    id,
                    region,
                    String::new(),
                    n,
                    f64::from(years) / 20.0 + 2.0,
                );
            }
        } else {
            let event = self.shared_event(&[id]);
            self.tell(
                id,
                event,
                vec![
                    "Our realm did not fall. It was split by envy.".to_owned(),
                    "We ended as we lived: loudly, and with a feast.".to_owned(),
                    "Every realm ends. Ours ended because others wished it.".to_owned(),
                ],
            );
            if old >= stage::KINGDOM || years >= 150 {
                self.legend(
                    FALL,
                    id,
                    0,
                    region,
                    String::new(),
                    f64::from(years) * 3.0,
                    f64::from(years),
                );
            }
        }
    }

    fn capital_moved(&mut self, id: u16, old_capital: u16) {
        let town = &self.settlements[old_capital as usize];
        let winner = town.civ;
        if town.ended.is_some() || winner == id || !self.is_alive(winner) {
            return;
        }
        let place = format!("*{}*", town.name);
        let (l, w) = (self.civ(id).name.clone(), self.civ(winner).name.clone());
        let event = self.shared_event(&[winner, id]);
        let stage_then = self.civ(id).stage;
        self.tell(
            winner,
            event,
            vec![
                format!("We took {place} from *{l}* in a single night."),
                format!("{place} was the heart of *{l}*, and we cut it out."),
                format!("The gates of {place} opened for us. *{l}* had few friends."),
            ],
        );
        self.tell(
            id,
            event,
            vec![
                format!("{place} was sold by traitors, and *{w}* only walked in."),
                format!("*{w}* burned {place}, but our court lived on."),
                format!("They call it a sack. We call it a bad winter night for {place}."),
            ],
        );
        self.memory
            .grudges
            .insert(pair(id, winner), (id, self.year + GRUDGE_YEARS));
        if stage_then >= stage::KINGDOM {
            let region = self.settlements[old_capital as usize].region;
            self.legend(SACK, id, winner, region, place, 0.0, 5.0);
        }
        self.echo_capital_lost(id, winner, old_capital);
    }

    fn new_realm(&mut self, id: u16) {
        let capital = self.civ(id).capital;
        let parent = self
            .memory
            .town_owner
            .get(capital as usize)
            .copied()
            .unwrap_or(0);
        let name = self.civ(id).name.clone();
        let region = self.settlements[capital as usize].region;
        if parent == 0 || parent == id {
            return;
        }
        let parent_name = self.civ(parent).name.clone();
        let event = self.shared_event(&[id, parent]);
        if self.is_alive(parent) {
            self.envoys_breakaway(id, parent);
            self.tell(
                id,
                event,
                vec![
                    format!("We left *{parent_name}* because it took our grain and gave nothing."),
                    format!("*{parent_name}* forgot who fed it, so we stopped."),
                    format!("Freedom was ours to take from *{parent_name}*, so we took it."),
                ],
            );
            self.tell(
                parent,
                event,
                vec![
                    format!("*{name}* was a rebel province that forgot who fed it."),
                    format!("*{name}* left in a fit of pride, and will come crawling back."),
                    format!("A few ungrateful towns followed *{name}*. We lost nothing."),
                ],
            );
            self.memory
                .grudges
                .insert(pair(id, parent), (parent, self.year + GRUDGE_YEARS));
            if self.civ(parent).stage >= stage::KINGDOM {
                let place = format!("*{}*", self.settlements[capital as usize].name);
                self.legend(BREAK, id, parent, region, place, 400.0, 3.0);
            }
        } else {
            self.tell(
                id,
                event,
                vec![
                    format!("We rose from the ashes of *{parent_name}* and kept what mattered."),
                    format!("*{parent_name}* is gone. We are what it meant to be."),
                    format!("When *{parent_name}* broke, we picked up the best of it."),
                ],
            );
        }
    }

    fn wars_ended(&mut self) {
        let wars = std::mem::take(&mut self.memory.wars);
        for (key, snap) in wars {
            let over = self.pacts.get(&key).is_some_and(|pact| pact.war.is_none());
            if !over || !self.is_alive(key.0) || !self.is_alive(key.1) {
                continue;
            }
            let [first, second] = snap.taken;
            let gained = first.abs_diff(second);
            let years = self.year - snap.started;
            let event = self.shared_event(&[key.0, key.1]);
            let (winner, loser) = if first >= second {
                (key.0, key.1)
            } else {
                (key.1, key.0)
            };
            let war = snap.name.clone();
            if gained >= 3 {
                let (w, l) = (self.civ(winner).name.clone(), self.civ(loser).name.clone());
                let excuse = *self.dice.memory.pick(&EXCUSES);
                self.tell(
                    winner,
                    event,
                    vec![
                        format!("*{l}* struck at us and was broken for it. The {war} was ours."),
                        format!("We beat *{l}* in the end, whatever they may sing about it."),
                        format!("In the {war} our spears taught *{l}* where its border ends."),
                    ],
                );
                self.tell(
                    loser,
                    event,
                    vec![
                        format!("*{w}* won the {war} through {excuse}, never through courage."),
                        format!("We were not beaten in the {war}. We were undone by {excuse}."),
                        format!("The {war} was lost to {excuse}, and *{w}* took the credit."),
                    ],
                );
            } else {
                for (me, other) in [(key.0, key.1), (key.1, key.0)] {
                    let o = self.civ(other).name.clone();
                    self.tell(
                        me,
                        event,
                        vec![
                            format!("We stood against *{o}* in the {war} and did not yield."),
                            format!("In the {war} neither of us fell, but *{o}* blinked first."),
                            format!("The {war} ended when *{o}* tired, and we let it go."),
                        ],
                    );
                }
            }
            let both_big = self.civ(key.0).stage.min(self.civ(key.1).stage) >= stage::KINGDOM;
            if years >= 25 || (gained >= 6 && both_big) {
                let place = self.region_name(snap.focus.max(1)).to_owned();
                let region = snap.focus.max(1);
                let n = 800.0 * f64::from(1 + first + second);
                self.legend(WAR, winner, loser, region, place, n, f64::from(years));
            }
        }
    }

    // ---- Echoes ----

    /// The first year of a new rise of an affliction, or of a lost capital, marks a repeat.
    fn echo_due(&mut self, key: u32) -> Option<i32> {
        let year = self.year;
        let earlier = self.memory.echoes.insert(key, year)?;
        if year - earlier < ECHO_GAP {
            return None;
        }
        if self.memory.echo_count >= MOST_ECHOES {
            return None;
        }
        if self.memory.echo_count > 0 && year - self.memory.echo_year < ECHO_COOLDOWN {
            return None;
        }
        Some(earlier)
    }

    fn note_echo(&mut self) {
        self.memory.echo_count += 1;
        self.memory.echo_year = self.year;
    }

    fn echo_regions(&mut self) {
        for region in 1..self.state.len() {
            let now = self.state[region];
            let before = self.memory.land.get(region).copied().unwrap_or(0);
            let fresh = now & !before;
            if fresh == 0 {
                continue;
            }
            let owner = self.owner[region];
            if owner == 0 || !self.is_alive(owner) {
                continue;
            }
            for (kind, bit, noun) in AFFLICTIONS {
                if fresh & bit != 0 {
                    self.echo_region(kind, region as u16, owner, noun);
                }
            }
        }
    }

    fn echo_region(&mut self, kind: u8, region: u16, civ: u16, noun: &'static str) {
        let key = (u32::from(kind) << 16) | u32::from(region);
        let Some(earlier) = self.echo_due(key) else {
            return;
        };
        let when = year_text(earlier);
        let name = self.civ(civ).name.clone();
        let place = self.region_name(region).to_owned();
        let options = vec![
            format!("As in {when}, {noun} returned to *{name}* in {place}."),
            format!("In {place}, *{name}* met {noun} again, as in {when}."),
            format!("History repeated in {place}: *{name}* faced {noun} again, as in {when}."),
            format!("As in {when}, {place} felt {noun} once more under *{name}*."),
        ];
        let Some(text) = self.choose_fitting(options) else {
            return;
        };
        let kind_event = if kind == ECHO_REVOLT {
            event::POLITICS
        } else {
            event::DISASTER
        };
        self.log(kind_event, &[civ], region, false, text);
        self.set_last_why(0, &format!("the same struck this place in {when}"));
        self.note_echo();
    }

    fn echo_capital_lost(&mut self, civ: u16, winner: u16, old_capital: u16) {
        let key = (u32::from(ECHO_CAPITAL) << 16) | u32::from(civ);
        let Some(earlier) = self.echo_due(key) else {
            return;
        };
        let when = year_text(earlier);
        let (l, w) = (self.civ(civ).name.clone(), self.civ(winner).name.clone());
        let options = vec![
            format!("As in {when}, *{l}* lost its capital to *{w}* again."),
            format!("*{w}* took the capital of *{l}* once more, as in {when}."),
            format!("History repeated: *{w}* took the capital of *{l}* again, as in {when}."),
        ];
        let Some(text) = self.choose_fitting(options) else {
            return;
        };
        let region = self.settlements[old_capital as usize].region;
        self.log(event::WAR, &[civ, winner], region, false, text);
        self.set_last_why(0, &format!("the same capital fell to them in {when}"));
        self.note_echo();
    }

    fn look_for_plague(&mut self) {
        let mut hit: BTreeMap<u16, (u32, u16)> = BTreeMap::new();
        let mut count = 0;
        for region in 1..self.state.len() {
            if self.state[region] & crate::contract::land_state::PLAGUE != 0 {
                count += 1;
                let owner = self.owner[region];
                let entry = hit.entry(owner).or_insert((0, region as u16));
                entry.0 += 1;
            }
        }
        let outbreak = count >= 8 && self.memory.plague < 4;
        self.memory.plague = count;
        if !outbreak || self.year - self.memory.plague_year < 60 {
            return;
        }
        let worst = hit
            .iter()
            .filter(|&(&owner, _)| owner != 0)
            .max_by_key(|&(&owner, &(regions, _))| (regions, std::cmp::Reverse(owner)));
        if let Some((&owner, &(_, region))) = worst {
            self.memory.plague_year = self.year;
            let place = self.region_name(region).to_owned();
            self.legend(
                PLAGUE,
                owner,
                0,
                region,
                place,
                f64::from(count) * 2_500.0,
                1.0,
            );
        }
    }

    // ---- Myths ----

    #[allow(clippy::too_many_arguments)]
    fn legend(&mut self, kind: u8, a: u16, b: u16, region: u16, place: String, n: f64, y: f64) {
        if self.memory.myths.len() >= MOST_MYTHS {
            let oldest = (0..self.memory.myths.len())
                .min_by_key(|&i| (self.memory.myths[i].last, i))
                .unwrap_or(0);
            self.memory.myths.remove(oldest);
        }
        let hero = if kind == FOUNDER {
            make_hero(&mut self.dice.memory)
        } else {
            String::new()
        };
        let feats = NUM | if kind == FOUNDER { HERO } else { 0 };
        let myth = Myth {
            kind,
            year: self.year,
            a,
            b,
            culture: self.civ(a).culture,
            region,
            place,
            n,
            y,
            scale: 1.0,
            level: 0,
            last: self.year,
            feats,
            foe: 0,
            god: 0,
            cause: 0,
            hero,
            told: 0,
            tested: false,
        };
        self.memory.myths.push(myth);
    }

    /// A land found empty long after its people ended becomes a story among the finders.
    pub fn remember_lost_land(
        &mut self,
        finder: u16,
        lost: u16,
        region: u16,
        place: String,
        years: i32,
    ) {
        self.legend(
            REDISCOVERY,
            lost,
            finder,
            region,
            place,
            f64::from(years),
            f64::from(years),
        );
    }

    fn found_legends(&mut self) {
        for id in self.realms() {
            let civ = self.civ(id);
            let old = self.year - civ.founded >= 250;
            let home = civ.home.max(1);
            if old && civ.stage >= stage::KINGDOM && !self.memory.founder_myths.contains(&id) {
                self.memory.founder_myths.insert(id);
                self.legend(FOUNDER, id, 0, home, String::new(), 40.0, 1.0);
            }
        }
    }

    /// Some people of the same culture or region tell an old story again, changed.
    fn retell(&mut self) {
        let year = self.year;
        if self.memory.retold >= MOST_RETOLD || !self.dice.memory.chance(0.0075) {
            return;
        }
        let ready: Vec<usize> = (0..self.memory.myths.len())
            .filter(|&i| {
                let m = &self.memory.myths[i];
                year - m.last >= if m.level == 0 { 150 } else { 250 }
            })
            .collect();
        if ready.is_empty() {
            return;
        }
        let index = ready[self.dice.memory.below(ready.len() as u32) as usize];
        let (a, b, culture, region) = {
            let m = &self.memory.myths[index];
            (m.a, m.b, m.culture, m.region)
        };
        let tellers: Vec<u16> = self
            .realms()
            .into_iter()
            .filter(|&id| {
                let civ = self.civ(id);
                id != a
                    && id != b
                    && (civ.culture == culture || self.distance(civ.home, region) < 70.0)
            })
            .collect();
        if tellers.is_empty() {
            return;
        }
        let teller = tellers[self.dice.memory.below(tellers.len() as u32) as usize];
        let fresh = self.embellish(index);
        let text = self.retelling(index, teller, fresh);
        let mut civs = vec![teller, a];
        if b != 0 && b != teller {
            civs.push(b);
        }
        let home = self.civ(teller).home;
        self.log(event::CULTURE, &civs, home, false, text);
        self.set_last_why(0, "an old story told again, a little grander");
        self.memory.retold += 1;
    }

    /// The story changes a little. Returns the new detail it picked up, or 0.
    fn embellish(&mut self, index: usize) -> u8 {
        let year = self.year;
        let rng = &mut self.dice.memory;
        let m = &mut self.memory.myths[index];
        m.level += 1;
        m.last = year;
        m.scale *= rng.range(1.4, 2.2);
        let missing: Vec<u8> = [FOE, HERO, GOD, CAUSE]
            .into_iter()
            .filter(|bit| m.feats & bit == 0)
            .collect();
        if missing.is_empty() {
            return 0;
        }
        let fresh = *rng.pick(&missing);
        m.feats |= fresh;
        match fresh {
            FOE => m.foe = rng.below(FOES.len() as u32) as u8,
            GOD => m.god = rng.below(GODS.len() as u32) as u8,
            HERO => m.hero = make_hero(rng),
            _ => m.cause = rng.below(causes(m.kind).len() as u32) as u8,
        }
        fresh
    }

    fn retelling(&mut self, index: usize, teller: u16, fresh: u8) -> String {
        let (kind, feats, told) = {
            let m = &self.memory.myths[index];
            (m.kind, m.feats, m.told)
        };
        let fits: Vec<usize> = (0..TEMPLATES.len())
            .filter(|&i| TEMPLATES[i].kind == kind && TEMPLATES[i].need & !feats == 0)
            .collect();
        let unused: Vec<usize> = fits
            .iter()
            .copied()
            .filter(|&i| told >> i & 1 == 0)
            .collect();
        let newest: Vec<usize> = unused
            .iter()
            .copied()
            .filter(|&i| fresh == 0 || TEMPLATES[i].need & fresh != 0)
            .collect();
        let pool = [newest, unused, fits]
            .into_iter()
            .find(|pool| !pool.is_empty())
            .unwrap_or_default();
        let start = if pool.is_empty() {
            0
        } else {
            self.dice.memory.below(pool.len() as u32) as usize
        };
        for step in 0..pool.len() {
            let i = pool[(start + step) % pool.len()];
            let text = self.fill(index, teller, TEMPLATES[i].text);
            if text.chars().count() <= TEXT_LIMIT {
                self.memory.myths[index].told |= 1 << i;
                return text;
            }
        }
        let m = &self.memory.myths[index];
        let (t, a) = (self.civ(teller).name.clone(), self.civ(m.a).name.clone());
        format!("In *{t}* they still tell of *{a}*.")
    }

    fn fill(&self, index: usize, teller: u16, template: &str) -> String {
        let m = &self.memory.myths[index];
        let star = |id: u16| format!("*{}*", self.civ(id).name);
        template
            .replace("{t}", &star(teller))
            .replace("{a}", &star(m.a))
            .replace("{b}", &star(m.b))
            .replace("{p}", &m.place)
            .replace("{n}", &roughly(m.n * m.scale))
            .replace("{y}", &roughly((m.y * m.scale).max(2.0)))
            .replace("{foe}", FOES[m.foe as usize])
            .replace("{god}", GODS[m.god as usize])
            .replace("{hero}", &m.hero)
            .replace(
                "{cause}",
                causes(m.kind)[m.cause as usize % causes(m.kind).len()],
            )
    }

    // ---- Ruins ----

    /// Towns that ended this year leave ruins. Villages leave nothing.
    fn make_ruins(&mut self) {
        let year = self.year;
        for id in 1..self.settlements.len() {
            let s = &self.settlements[id];
            if s.ended != Some(year) || s.size < size::TOWN {
                continue;
            }
            let region = s.region;
            if self.settled[region as usize] != 0
                || self.memory.ruins.iter().any(|r| r.region == region)
            {
                continue;
            }
            let peak = s.record.iter().copied().max().unwrap_or(0);
            let (place, civ) = (s.name.clone(), s.civ);
            let weight = u32::from(s.size) * 1_000 + peak / 10;
            let site = self.add_site(site_kind::RUIN, civ, region, format!("Ruins of {place}"));
            self.memory.ruins.push(Ruin {
                site,
                region,
                civ,
                place,
                fell: year,
                weight,
                dug: false,
            });
        }
        while self.memory.ruins.len() > MOST_RUINS {
            let faded = (0..self.memory.ruins.len())
                .min_by_key(|&i| {
                    let r = &self.memory.ruins[i];
                    (r.weight, r.fell, r.site)
                })
                .unwrap_or(0);
            let ruin = self.memory.ruins.remove(faded);
            self.end_site(ruin.site);
        }
    }

    /// A new settlement on old stones ends the ruin, and sometimes makes a story.
    fn build_on_ruins(&mut self) {
        let mut built = Vec::new();
        self.memory.ruins.retain(|r| {
            let over = self.settled[r.region as usize] != 0;
            if over {
                built.push((r.site, r.region, r.civ, r.place.clone()));
            }
            !over
        });
        for (site, region, old_civ, old) in built {
            self.end_site(site);
            let town = self.settled[region as usize];
            let (name, civ) = (
                self.settlements[town as usize].name.clone(),
                self.settlements[town as usize].civ,
            );
            if self.is_alive(civ) && self.dice.memory.chance(0.4) {
                let owner = self.civ(civ).name.clone();
                let options = if name == old {
                    vec![
                        format!("*{owner}* rebuilt *{name}* from its own fallen stones."),
                        format!(
                            "*{name}* stood again under *{owner}*, on its own old foundations."
                        ),
                        format!(
                            "The ruins of *{name}* were cleared, and *{owner}* built there again."
                        ),
                    ]
                } else {
                    vec![
                        format!("*{owner}* raised *{name}* on the old stones of *{old}*."),
                        format!("Builders of *{name}* reused the fallen stones of *{old}*."),
                        format!(
                            "*{name}* rose where *{old}* once stood, on stones already ancient."
                        ),
                    ]
                };
                let text = self.choose_text(options);
                let mut civs = vec![civ];
                if old_civ != civ && old_civ != 0 {
                    civs.push(old_civ);
                }
                self.log(event::CULTURE, &civs, region, false, text);
                self.set_last_why(0, "old stones were close at hand");
            }
        }
    }

    /// No ruin of any kind stays under a living settlement.
    fn sweep_ruins(&mut self) {
        let buried: Vec<u16> = self
            .sites_of_kind(site_kind::RUIN)
            .filter(|site| site.region != 0 && self.settled[site.region as usize] != 0)
            .map(|site| site.id)
            .collect();
        for site in buried {
            self.end_site(site);
        }
    }

    /// Grudges other realms still hold against this one, for the story layer.
    pub fn grudges_against(&self, civ: u16) -> u32 {
        let year = self.year;
        self.memory
            .grudges
            .iter()
            .filter(|&(&(a, b), &(holder, until))| {
                (a == civ || b == civ) && holder != civ && until > year
            })
            .count() as u32
    }

    /// Whether either of two realms holds a grudge against the other.
    pub fn grudge_between(&self, a: u16, b: u16) -> bool {
        let key = if a < b { (a, b) } else { (b, a) };
        self.memory
            .grudges
            .get(&key)
            .is_some_and(|&(_, until)| until > self.year)
    }

    /// An apology ends the grudge between two realms.
    pub fn forgive_grudge(&mut self, key: (u16, u16)) {
        self.memory.grudges.remove(&key);
    }

    fn keep_grudges(&mut self) {
        let year = self.year;
        let grudges = std::mem::take(&mut self.memory.grudges);
        for (key, (holder, until)) in grudges {
            if year >= until || !self.is_alive(key.0) || !self.is_alive(key.1) {
                continue;
            }
            if let Some(pact) = self.pacts.get_mut(&key) {
                pact.warmth = (pact.warmth - 0.002).max(-1.0);
            }
            self.memory.grudges.insert(key, (holder, until));
        }
    }

    // ---- Relics and digs ----

    /// A realm near the ruins of a greater, dead empire takes up its legacy.
    fn take_up_legacies(&mut self) {
        if self.memory.relic_count >= MOST_RELICS {
            return;
        }
        for id in self.realms() {
            if !self.dice.memory.chance(0.05) || self.civ(id).stage < stage::KINGDOM {
                continue;
            }
            let (home, people) = (self.civ(id).home, self.civ(id).population);
            let found = self.memory.ruins.iter().find(|r| {
                let dead = self.civ(r.civ);
                dead.ended.is_some_and(|end| self.year - end >= 40)
                    && dead.stage >= stage::KINGDOM
                    && !self.memory.claimed.contains(&r.civ)
                    && f64::from(dead.record.iter().copied().max().unwrap_or(0)) > people * 0.8
                    && (self.owner[r.region as usize] == id || self.distance(home, r.region) < 45.0)
            });
            let Some(ruin) = found else { continue };
            let (dead, region) = (ruin.civ, ruin.region);
            let (x, y) = (self.civ(id).name.clone(), self.civ(dead).name.clone());
            self.memory.claimed.insert(dead);
            self.memory.relic_count += 1;
            let until = self.year + self.dice.memory.between(40, 90);
            self.memory.relics.push(Relic { holder: id, until });
            let text = self.choose_text(vec![
                format!("*{x}* took up the crown of fallen *{y}* and ruled as its heir."),
                format!("Scholars of *{x}* copied the laws of dead *{y}* as their own."),
                format!("*{x}* adopted the old title of the kings of *{y}*."),
                format!("*{x}* dated its years from the fall of *{y}* and kept its calendar."),
                format!(
                    "The court of *{x}* put on the robes of *{y}*, and called it the same crown."
                ),
                format!("A seal of *{y}* was dug from old ruins and became a banner of *{x}*."),
            ]);
            self.log(event::CULTURE, &[id, dead], region, false, text);
            self.set_last_why(0, "a fallen realm's name still carried weight");
            return;
        }
    }

    fn dig(&mut self) {
        let year = self.year;
        let done: Vec<Dig> = {
            let (done, going) = std::mem::take(&mut self.memory.digs)
                .into_iter()
                .partition(|d| d.until <= year);
            self.memory.digs = going;
            done
        };
        for dig in done {
            self.end_site(dig.site);
            self.report_find(dig);
        }
        let ready = self.furthest >= age::INDUSTRIAL
            && self.memory.dug < MOST_DIGS
            && self.memory.digs.len() < 2
            && year % 5 == 0;
        if !ready {
            return;
        }
        for id in self.realms() {
            if self.civ(id).age < age::INDUSTRIAL || !self.dice.memory.chance(0.12) {
                continue;
            }
            let home = self.civ(id).home;
            let target = self.memory.ruins.iter().position(|r| {
                let dead = self.civ(r.civ).ended.is_some();
                let near = self.owner[r.region as usize] == id
                    || (self.owner[r.region as usize] == 0 && self.distance(home, r.region) < 60.0);
                !r.dug && dead && year - r.fell >= 200 && near
            });
            let Some(target) = target else { continue };
            let until = year + self.dice.memory.between(3, 7);
            let (region, place, ruin) = {
                let r = &mut self.memory.ruins[target];
                r.dug = true;
                (r.region, r.place.clone(), r.site)
            };
            let site = self.add_site(site_kind::DIG, id, region, format!("Dig at {place}"));
            self.memory.dug += 1;
            self.memory.digs.push(Dig {
                site,
                ruin,
                civ: id,
                until,
            });
            return;
        }
    }

    fn report_find(&mut self, dig: Dig) {
        let Some(ruin) = self.memory.ruins.iter().find(|r| r.site == dig.ruin) else {
            return;
        };
        if !self.is_alive(dig.civ) {
            return;
        }
        let (dead, region, place, fell) = (ruin.civ, ruin.region, ruin.place.clone(), ruin.fell);
        let (x, y) = (self.civ(dig.civ).name.clone(), self.civ(dead).name.clone());
        let ago = self.year - self.civ(dead).ended.unwrap_or(fell);
        let ago = commas(if ago >= 1_000 {
            ago / 100 * 100
        } else {
            ago / 10 * 10
        });
        let thing = *self.dice.memory.pick(&THINGS);
        let proof = self
            .memory
            .myths
            .iter()
            .position(|m| !m.tested && (m.a == dead || m.b == dead));
        let text = match proof {
            Some(i) if self.dice.memory.chance(0.8) => {
                self.memory.myths[i].tested = true;
                let right = self.dice.memory.chance(0.5);
                let foe = FOES[self.memory.myths[i].foe as usize];
                if right {
                    self.choose_text(vec![
                        format!("Diggers from *{x}* found *{y}* burned, as the old tale said."),
                        format!("Diggers from *{x}* found the {thing} of *{y}*, and the old tale held true."),
                        format!("Diggers from *{x}* at *{place}* proved the old tale of *{y}* right."),
                    ])
                } else {
                    self.choose_text(vec![
                        format!("Diggers from *{x}* found no sign of {foe} at *{y}*. The old tale was wrong."),
                        format!("Diggers from *{x}* found the {thing} of *{y}* whole. The old tale was false."),
                        format!("Diggers from *{x}* at *{place}* proved the old tale of *{y}* wrong."),
                    ])
                }
            }
            _ => self.choose_text(vec![
                format!("Diggers from *{x}* uncovered the {thing} of *{y}*, lost for {ago} years."),
                format!("Diggers from *{x}* found the {thing} of *{y}*, buried for {ago} years."),
                format!("After years of digging, *{x}* brought up the {thing} of *{y}*, silent for {ago} years."),
            ]),
        };
        self.log(event::CULTURE, &[dig.civ, dead], region, false, text);
        self.set_last_why(0, "diggers searching the old ruins");
    }
}
