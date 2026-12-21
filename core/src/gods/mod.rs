//! The god game: one god is the player, the others are played by the core.
//!
//! Asleep until someone asks to be a god, and then every act arrives as a request
//! between two years. Without acts this system does nothing at all, rolls no dice
//! and leaves history exactly as it is. All its dice are its own.

mod acts;
mod laws;
mod legacy;
mod life;
mod others;
mod prayers;
pub mod view;

use serde::Serialize;

use crate::{
    contract::{event, stage},
    effects::Effect,
    hash::StateHasher,
    history::History,
    names::Namer,
    rng::{Rng, Stream},
};

/// The player is always the first god.
const PLAYER: usize = 0;
const MOST_FAVOR: f64 = 160.0;
/// Deeds listen this long for what comes of them.
const ECHO_YEARS: i32 = 160;

/// Added up like `Effect`, but plain numbers, so a table of them stays readable.
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize)]
pub struct Push {
    pub stability: f64,
    pub temper: f64,
    /// The rest are shares: 0.1 is 10% more.
    pub learning: f64,
    pub arms: f64,
    pub governs: f64,
    pub wealth: f64,
    pub food: f64,
    /// Extra growth of the people per year.
    pub births: f64,
    /// Will to start wars.
    pub wars: f64,
}

impl Push {
    const NONE: Push = Push {
        stability: 0.0,
        temper: 0.0,
        learning: 0.0,
        arms: 0.0,
        governs: 0.0,
        wealth: 0.0,
        food: 0.0,
        births: 0.0,
        wars: 0.0,
    };

    fn add(&mut self, other: Push, times: f64) {
        self.stability += other.stability * times;
        self.temper += other.temper * times;
        self.learning += other.learning * times;
        self.arms += other.arms * times;
        self.governs += other.governs * times;
        self.wealth += other.wealth * times;
        self.food += other.food * times;
        self.births += other.births * times;
        self.wars += other.wars * times;
    }

    /// No pile of blessings makes a people invincible.
    fn limited(self) -> Push {
        Push {
            stability: self.stability.clamp(-0.25, 0.20),
            temper: self.temper.clamp(-0.3, 0.3),
            learning: self.learning.clamp(-0.5, 0.4),
            arms: self.arms.clamp(-0.5, 0.4),
            governs: self.governs.clamp(-0.4, 0.35),
            wealth: self.wealth.clamp(-0.6, 0.5),
            food: self.food.clamp(-0.75, 0.4),
            births: self.births.clamp(-0.03, 0.02),
            wars: self.wars.clamp(-0.85, 1.5),
        }
    }
}

/// A blessing or a curse that lasts for a time.
#[derive(Clone, Debug, Serialize)]
struct Boon {
    god: usize,
    deed: u32,
    name: &'static str,
    civ: u16,
    /// One region only, or 0 for all the land of the civ.
    region: u16,
    until: i32,
    push: Push,
}

/// Something that came of a deed.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct Echo {
    year: i32,
    /// Event id, or 0.
    event: u32,
    text: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct Deed {
    id: u32,
    god: usize,
    year: i32,
    act: u8,
    choice: u32,
    civ: u16,
    region: u16,
    took: bool,
    text: String,
    echoes: Vec<Echo>,
    /// Place in the list of everything the player asked for, or none for servants and others.
    nth: Option<u32>,
}

/// How a people is, from -1 to 1. See `TRAITS`.
type Soul = [f64; 6];

/// Trait names for the low and the high end.
const TRAITS: [(&str, &str); 6] = [
    ("hasty", "patient"),
    ("closed", "open"),
    ("humble", "proud"),
    ("hard", "merciful"),
    ("careful", "bold"),
    ("settled in its ways", "curious"),
];
mod soul {
    pub const PATIENCE: usize = 0;
    pub const OPENNESS: usize = 1;
    pub const PRIDE: usize = 2;
    pub const MERCY: usize = 3;
    pub const COURAGE: usize = 4;
    pub const CURIOSITY: usize = 5;
}

#[derive(Clone, Debug, Serialize)]
struct God {
    name: String,
    /// What other peoples call it: the culture and the name.
    names: Vec<(u8, String)>,
    /// `others::NATURES` for the computer's gods, `acts::DOMAINS` for the player.
    nature: u8,
    /// The people it looks after, or 0 when it has none.
    civ: u16,
    /// Every realm it looked after, with the year.
    flocks: Vec<(u16, i32)>,
    favor: f64,
    /// How alive the faith is, 0 to 1.
    fervor: f64,
    /// How much the people rely on miracles, 0 to 1.
    spoiled: f64,
    kind: u32,
    cruel: u32,
    /// Per region, 0 to 1.
    belief: Vec<f64>,
    believers: f64,
    /// What it feels for the player, -1 to 1.
    feeling: f64,
    /// Year until which it and the player leave each other alone.
    pact: i32,
    next: i32,
    ended: Option<i32>,
}

pub struct Gods {
    dice: Rng,
    namer: Namer,
    /// Bits from `acts::mode`.
    mode: u8,
    gift: u8,
    flaw: u8,
    since: i32,
    gods: Vec<God>,
    soul: Soul,
    boons: Vec<Boon>,
    deeds: Vec<Deed>,
    laws: Vec<laws::Law>,
    prayers: Vec<prayers::Prayer>,
    next_prayer: u32,
    children: Vec<life::Child>,
    family: Option<life::Family>,
    life: Option<life::Life>,
    /// Lives the player has lived: the name, what they were, born and died.
    lives: Vec<(String, &'static str, i32, i32)>,
    offers: Vec<others::Offer>,
    next_offer: u32,
    next_council: i32,
    broken_pacts: u32,
    kindnesses: Vec<(i32, String)>,
    last_kindness: i32,
    /// Region and share of extra food that stays for good.
    springs: Vec<(u16, f64)>,
    shields: Vec<(u16, i32)>,
    wish: u8,
    /// A disaster the player has seen coming: year, region or 0, and whether the people were warned.
    omen: Option<(i32, u16, bool)>,
    spoke: bool,
    /// How many requests were done so far, the first one being "look after this people".
    asked: u32,
    asking: Option<u32>,
    apostle: Option<legacy::Apostle>,
    relics: Vec<legacy::Relic>,
    usurper: Option<legacy::Usurper>,
    last_usurper: i32,
    /// Year someone last broke a law out of kindness.
    last_trial_case: i32,
    /// Fallen peoples whose memory the player carries.
    carried: Vec<u16>,
    /// How far the god people pray to has moved away from the real one, 0 to 1.
    image: f64,
    /// The year of the great trial, if there is one.
    trial: Option<i32>,
    ending: Option<view::Ending>,
    // Worked out again every year, so not part of the state.
    pushes: Vec<Push>,
    land_food: Vec<f64>,
    // Reporting only.
    round: Option<view::Snapshot>,
    /// Per region: the god most people there believe in, and how strongly, for the map.
    pub leading: Vec<u8>,
    pub strength: Vec<u8>,
}

/// Everything in `Gods` that is state, in one piece for the hash.
#[allow(clippy::type_complexity)]
#[derive(Serialize)]
struct State<'a> {
    flags: (u8, u8, u8, i32, u8, bool, i32, u32, i32),
    /// Ids of the next prayer and offer, and of the requests done and under way.
    counters: (u32, u32, u32, Option<u32>),
    gods: &'a [God],
    soul: &'a Soul,
    boons: &'a [Boon],
    deeds: &'a [Deed],
    laws: &'a [laws::Law],
    prayers: &'a [prayers::Prayer],
    children: &'a [life::Child],
    family: &'a Option<life::Family>,
    life: &'a Option<life::Life>,
    offers: &'a [others::Offer],
    springs: &'a [(u16, f64)],
    shields: &'a [(u16, i32)],
    omen: &'a Option<(i32, u16, bool)>,
    #[allow(clippy::type_complexity)]
    legacy: (
        &'a Option<legacy::Apostle>,
        &'a [legacy::Relic],
        &'a Option<legacy::Usurper>,
        &'a [u16],
        f64,
        Option<i32>,
        i32,
        i32,
    ),
}

impl Gods {
    pub fn hash(&self, hasher: &mut StateHasher) {
        hasher.u128(self.dice.position());
        hasher.u128(self.namer.position());
        let state = State {
            flags: (
                self.mode,
                self.gift,
                self.flaw,
                self.since,
                self.wish,
                self.spoke,
                self.next_council,
                self.broken_pacts,
                self.last_kindness,
            ),
            counters: (self.next_prayer, self.next_offer, self.asked, self.asking),
            gods: &self.gods,
            soul: &self.soul,
            boons: &self.boons,
            deeds: &self.deeds,
            laws: &self.laws,
            prayers: &self.prayers,
            children: &self.children,
            family: &self.family,
            life: &self.life,
            offers: &self.offers,
            springs: &self.springs,
            shields: &self.shields,
            omen: &self.omen,
            legacy: (
                &self.apostle,
                &self.relics,
                &self.usurper,
                &self.carried,
                self.image,
                self.trial,
                self.last_usurper,
                self.last_trial_case,
            ),
        };
        hasher.str(&serde_json::to_string(&state).expect("the state always converts to JSON"));
    }

    /// Adds a line to what came of a deed.
    fn echo(&mut self, deed: u32, year: i32, event: u32, text: String) {
        if let Some(deed) = self.deeds.iter_mut().find(|d| d.id == deed)
            && deed.echoes.len() < 12
            && deed.echoes.iter().all(|e| e.event != event || event == 0)
        {
            deed.echoes.push(Echo { year, event, text });
        }
    }

    fn nudge(&mut self, which: usize, by: f64) {
        self.soul[which] = (self.soul[which] + by).clamp(-1.0, 1.0);
    }

    fn rivals(&self) -> bool {
        self.mode & acts::mode::ALONE == 0
    }
}

impl History {
    /// Starts the god game. Returns false if that people cannot be looked after.
    fn wake_gods(&mut self, civ: u16, choice: u32) -> bool {
        let known = civ != 0 && (civ as usize) < self.civs.len();
        if self.gods.is_some() || !known || !self.is_alive(civ) {
            return false;
        }
        let digit = |place: u32| (choice / 10u32.pow(place)) % 10;
        let mut gods = Gods {
            dice: Rng::new(self.seed, Stream::Gods),
            namer: Namer::new(Rng::new(self.seed, Stream::GodNames)),
            mode: digit(3) as u8,
            gift: digit(1) as u8,
            flaw: digit(2) as u8,
            since: self.year,
            gods: Vec::new(),
            soul: [0.0; 6],
            boons: Vec::new(),
            deeds: Vec::new(),
            laws: Vec::new(),
            prayers: Vec::new(),
            next_prayer: 1,
            children: Vec::new(),
            family: None,
            life: None,
            lives: Vec::new(),
            offers: Vec::new(),
            next_offer: 1,
            next_council: self.year + 200,
            broken_pacts: 0,
            kindnesses: Vec::new(),
            last_kindness: self.year - 10,
            springs: Vec::new(),
            shields: Vec::new(),
            wish: 0,
            omen: None,
            spoke: false,
            asked: 1,
            asking: None,
            apostle: None,
            relics: Vec::new(),
            usurper: None,
            last_usurper: self.year - 400,
            last_trial_case: self.year,
            carried: Vec::new(),
            image: 0.0,
            trial: None,
            ending: None,
            pushes: Vec::new(),
            land_food: vec![1.0; self.owner.len()],
            round: None,
            leading: vec![0; self.owner.len()],
            strength: vec![0; self.owner.len()],
        };
        for trait_ in &mut gods.soul {
            *trait_ = gods.dice.range(-0.25, 0.25);
        }
        if gods.mode & acts::mode::TRIAL != 0 {
            gods.trial = Some(self.year + 2_000);
        }
        self.add_god(&mut gods, digit(0) as u8, civ);
        if gods.rivals() {
            self.add_rivals(&mut gods);
        }
        self.listen(&mut gods);
        self.tend_belief(&mut gods);
        self.weigh_pushes(&mut gods);
        let name = gods.gods[PLAYER].name.clone();
        let people = self.civ(civ).name.clone();
        let home = self.civ(civ).home;
        self.gods = Some(Box::new(gods));
        self.log(
            event::RELIGION,
            &[civ],
            home,
            true,
            format!("The *{people}* felt watched by someone new, and called it *{name}*."),
        );
        true
    }

    fn add_god(&mut self, gods: &mut Gods, nature: u8, civ: u16) {
        let culture = self.civ(civ).culture;
        let name = gods.namer.person(culture);
        let mut belief = vec![0.0; self.owner.len()];
        for region in self.lands_of(civ) {
            belief[region as usize] = 0.55;
        }
        gods.gods.push(God {
            names: vec![(culture, name.clone())],
            name,
            nature,
            civ,
            flocks: vec![(civ, self.year)],
            favor: 30.0,
            fervor: 0.45,
            spoiled: 0.0,
            kind: 0,
            cruel: 0,
            belief,
            believers: 0.0,
            feeling: 0.0,
            pact: self.year,
            next: self.year + 8,
            ended: None,
        });
    }

    /// The land of a realm, or the one region where a tribe camps.
    fn lands_of(&self, civ: u16) -> Vec<u16> {
        if civ == 0 || !self.is_alive(civ) {
            Vec::new()
        } else if self.civ(civ).stage == stage::TRIBE {
            vec![self.civ(civ).home]
        } else {
            self.regions_of(civ)
        }
    }

    /// Whose people live here: the owner, or the tribe whose camp stands there.
    fn folk_at(&self, region: usize) -> u16 {
        match (self.owner[region], self.settled[region]) {
            (0, 0) => 0,
            (0, town) => self.settlements[town as usize].civ,
            (owner, _) => owner,
        }
    }

    /// Average belief of a civ's people in one god.
    fn belief_in(&self, god: &God, civ: u16) -> f64 {
        let (mut people, mut faithful) = (0.0, 0.0);
        for region in self.lands_of(civ) {
            let here = self.people[region as usize];
            people += here;
            faithful += here * god.belief[region as usize];
        }
        faithful / f64::max(people, 1.0)
    }

    /// Runs once a year, after everything else has happened.
    pub fn watch_over(&mut self) {
        let Some(mut gods) = self.gods.take() else {
            return;
        };
        self.follow_flocks(&mut gods);
        self.tend_belief(&mut gods);
        self.hear_echoes(&mut gods);
        self.keep_laws(&mut gods);
        self.raise_children(&mut gods);
        self.follow_family(&mut gods);
        self.live_among_them(&mut gods);
        self.serve_wish(&mut gods);
        self.heed_omen(&mut gods);
        self.keep_shields(&gods);
        if self.year % 10 == 0 {
            self.listen(&mut gods);
        }
        self.move_others(&mut gods);
        self.hold_council(&mut gods);
        self.settle_offers(&mut gods);
        self.tend_legacy(&mut gods);
        let year = self.year;
        gods.boons.retain(|b| b.until > year);
        gods.shields.retain(|s| s.1 > year);
        self.weigh_pushes(&mut gods);
        self.shape_people(&mut gods);
        self.find_ending(&mut gods);
        self.gods = Some(gods);
    }

    /// When a realm falls, its god goes where most of the faithful went.
    fn follow_flocks(&mut self, gods: &mut Gods) {
        let everyone: f64 = self.people.iter().sum();
        for index in 0..gods.gods.len() {
            let god = &gods.gods[index];
            if god.ended.is_some() || (god.civ != 0 && self.is_alive(god.civ)) {
                continue;
            }
            // Too few prayers among strangers and nobody takes the god in.
            let enough = everyone * if index == PLAYER { 0.0006 } else { 0.0025 };
            let before = god.civ;
            let mut tally = vec![0.0; self.civs.len()];
            for region in 1..self.owner.len() {
                tally[self.folk_at(region) as usize] += self.people[region] * god.belief[region];
            }
            let mut best = (enough.max(4.0), 0u16);
            for (civ, &count) in tally.iter().enumerate().skip(1) {
                let taken = gods
                    .gods
                    .iter()
                    .any(|g| g.ended.is_none() && g.civ == civ as u16);
                let count = if taken { count * 0.4 } else { count };
                if count > best.0 && self.is_alive(civ as u16) {
                    best = (count, civ as u16);
                }
            }
            let god = &mut gods.gods[index];
            god.civ = best.1;
            if best.1 == 0 {
                god.fervor *= 0.97;
                if index != PLAYER {
                    god.ended = Some(self.year);
                }
                continue;
            }
            god.flocks.push((best.1, self.year));
            if index == PLAYER && before != 0 {
                let (old, new) = (self.civ(before).name.clone(), self.civ(best.1).name.clone());
                let name = god.name.clone();
                let home = self.civ(best.1).home;
                self.log(
                    event::RELIGION,
                    &[best.1],
                    home,
                    true,
                    format!("*{old}* is gone, but *{new}* kept the altars of *{name}*."),
                );
            }
        }
    }

    /// Belief grows where a god is alive, creeps to the neighbors and fades with doubt.
    fn tend_belief(&mut self, gods: &mut Gods) {
        let slots = self.owner.len();
        let turn = self.year.rem_euclid(4) as usize;
        for index in 0..gods.gods.len() {
            if gods.gods[index].ended.is_some() {
                continue;
            }
            let god = &gods.gods[index];
            let (civ, fervor) = (god.civ, god.fervor);
            let mut next = Vec::with_capacity(slots / 4 + 1);
            for region in (1..slots).skip(turn).step_by(4) {
                let here = god.belief[region];
                if self.people[region] < 1.0 {
                    next.push((region, 0.0));
                    continue;
                }
                let folk = self.folk_at(region);
                let mut near: f64 = 0.0;
                for &n in &self.world.regions[region].neighbors {
                    let kin = if self.folk_at(n as usize) == folk {
                        0.85
                    } else {
                        0.45
                    };
                    near = near.max(god.belief[n as usize] * kin);
                }
                let known = self.knowledge[region];
                let doubt = (0.07 * (known - 3.0)).clamp(0.0, 0.32);
                let aim = if folk == civ && civ != 0 {
                    0.25 + 0.72 * fervor - doubt
                } else {
                    near * (0.35 + 0.6 * fervor) - doubt
                }
                .clamp(0.0, 1.0);
                // Faith comes faster than it goes.
                let pace = if aim > here { 0.07 } else { 0.022 };
                next.push((region, here + pace * (aim - here)));
            }
            let god = &mut gods.gods[index];
            for (region, value) in next {
                god.belief[region] = value;
            }
        }
        // Nobody can believe in everything at once.
        for region in (1..slots).skip(turn).step_by(4) {
            let sum: f64 = gods.gods.iter().map(|g| g.belief[region]).sum();
            if sum > 1.0 {
                for god in &mut gods.gods {
                    god.belief[region] /= sum;
                }
            }
        }
        let hard = gods.mode & acts::mode::HARD != 0;
        let year = self.year;
        for (index, god) in gods.gods.iter_mut().enumerate() {
            god.believers = (1..slots).map(|r| self.people[r] * god.belief[r]).sum();
            if god.ended.is_some() {
                continue;
            }
            let income = 0.072 * libm::log10(1.0 + god.believers) * (0.6 + god.fervor);
            // A false voice collects the prayers.
            let income = if index == PLAYER && gods.usurper.is_some() {
                income * 0.5
            } else {
                income
            };
            let income = if hard && index == PLAYER {
                income * 0.7
            } else {
                income
            };
            god.favor = (god.favor * 0.997 + income).min(MOST_FAVOR);
            god.fervor = (god.fervor - 0.004 * (god.fervor - 0.18)).clamp(0.0, 1.0);
            god.spoiled = (god.spoiled - 0.0035).max(0.0);
            if god.believers < 1.0 {
                god.ended = Some(year);
            }
        }
        for region in 1..slots {
            let mut best = (0.04, 0);
            for (index, god) in gods.gods.iter().enumerate() {
                if god.ended.is_none() && god.belief[region] > best.0 {
                    best = (god.belief[region], index + 1);
                }
            }
            gods.leading[region] = best.1 as u8;
            gods.strength[region] = if best.1 == 0 {
                0
            } else {
                (best.0 * 255.0) as u8
            };
        }
    }

    /// Adds up what gods do to every civ and region this year.
    fn weigh_pushes(&mut self, gods: &mut Gods) {
        let mut pushes = vec![Push::NONE; self.civs.len()];
        gods.land_food.fill(1.0);
        for boon in &gods.boons {
            if boon.region == 0 {
                pushes[boon.civ as usize].add(boon.push, 1.0);
            } else {
                gods.land_food[boon.region as usize] *= 1.0 + boon.push.food;
            }
        }
        for &(region, share) in &gods.springs {
            gods.land_food[region as usize] *= 1.0 + share;
        }
        for law in &gods.laws {
            for &(civ, kept) in &law.keepers {
                pushes[civ as usize].add(law.push(), kept);
            }
        }
        let flock = gods.gods[PLAYER].civ;
        if flock != 0 {
            let push = &mut pushes[flock as usize];
            push.add(acts::GIFTS[gods.gift as usize % acts::GIFTS.len()].2, 1.0);
            push.add(acts::FLAWS[gods.flaw as usize % acts::FLAWS.len()].2, 1.0);
            push.add(soul_push(&gods.soul), 1.0);
        }
        for god in &gods.gods {
            if god.ended.is_none() && god.civ != 0 {
                // A shared faith holds a people together. Waiting for miracles does not.
                let push = &mut pushes[god.civ as usize];
                push.stability += 0.04 * god.fervor - 0.10 * (god.spoiled - 0.3).max(0.0);
                push.learning -= 0.30 * (god.spoiled - 0.3).max(0.0);
            }
        }
        self.legacy_pushes(gods, &mut pushes);
        for push in &mut pushes {
            *push = push.limited();
        }
        for region in 1..self.owner.len() {
            let folk = self.folk_at(region);
            if folk != 0 {
                let births = pushes[folk as usize].births;
                gods.land_food[region] *= 1.0 + pushes[folk as usize].food;
                let full = self.people[region] > self.capacity(region as u16);
                if births != 0.0 && !(births > 0.0 && full) {
                    self.people[region] *= 1.0 + births;
                }
            }
        }
        gods.pushes = pushes;
    }

    /// A people slowly becomes what its laws, its luck and its god make of it.
    fn shape_people(&mut self, gods: &mut Gods) {
        for value in &mut gods.soul {
            *value *= 0.998;
        }
        let flock = gods.gods[PLAYER].civ;
        if flock == 0 {
            return;
        }
        let war = !self.wars_of(flock).is_empty();
        let civ = self.civ(flock);
        let (tired, golden) = (civ.weariness > 0.5, civ.golden_until > self.year);
        if war {
            gods.nudge(soul::COURAGE, 0.003);
            gods.nudge(soul::MERCY, -0.003);
        }
        if tired {
            gods.nudge(soul::MERCY, 0.004);
            gods.nudge(soul::COURAGE, -0.004);
        }
        if golden {
            gods.nudge(soul::PRIDE, 0.004);
            gods.nudge(soul::CURIOSITY, 0.004);
        }
        let leanings: Vec<(usize, f64)> = gods
            .laws
            .iter()
            .filter_map(|law| {
                let kept = law.kept_by(flock);
                let (which, by) = laws::LAWS[law.kind as usize].soul;
                (kept > 0.0).then_some((which, by * kept * 0.004))
            })
            .collect();
        for (which, by) in leanings {
            gods.nudge(which, by);
        }
    }

    /// Looks through the year's news for what a deed may have led to.
    fn hear_echoes(&mut self, gods: &mut Gods) {
        let news = self.news_of_year();
        let mut heard = Vec::new();
        for (id, kind, civs, region, text) in &news {
            for deed in gods.deeds.iter().rev() {
                let age = self.year - deed.year;
                if age > ECHO_YEARS {
                    break;
                }
                if deed.god != PLAYER || deed.year == self.year || !deed.took {
                    continue;
                }
                if acts::leads_to(deed.act, deed.choice, *kind, age)
                    && (civs.contains(&deed.civ) || (deed.region != 0 && deed.region == *region))
                {
                    heard.push((deed.id, *id, text.clone()));
                    break;
                }
            }
        }
        for (deed, event, text) in heard {
            gods.echo(deed, self.year, event, text);
        }
    }

    // ---- What the other systems ask ----

    pub fn gods_effect(&self, id: u16) -> Effect {
        let Some(push) = self
            .gods
            .as_ref()
            .and_then(|gods| gods.pushes.get(id as usize))
        else {
            return Effect::NONE;
        };
        Effect {
            stability: push.stability,
            temper: push.temper,
            learning: 1.0 + push.learning,
            arms: 1.0 + push.arms,
            governs: 1.0 + push.governs,
            wealth: 1.0 + push.wealth,
        }
    }

    pub fn gods_food(&self, region: u16) -> f64 {
        self.gods
            .as_ref()
            .map_or(1.0, |gods| gods.land_food[region as usize])
    }

    /// What its god's laws and signs do to a realm's will to start a war.
    pub fn gods_will(&self, attacker: u16) -> f64 {
        self.gods
            .as_ref()
            .and_then(|gods| gods.pushes.get(attacker as usize))
            .map_or(1.0, |push| 1.0 + push.wars)
    }
}

/// What the character of a people does to its fate. Small on purpose.
fn soul_push(soul: &Soul) -> Push {
    let mut push = Push::NONE;
    push.stability += 0.04 * soul[soul::PATIENCE];
    push.learning -= 0.04 * soul[soul::PATIENCE];
    push.wealth += 0.08 * soul[soul::OPENNESS];
    push.learning += 0.05 * soul[soul::OPENNESS];
    push.arms -= 0.04 * soul[soul::OPENNESS];
    push.arms += 0.05 * soul[soul::PRIDE];
    push.wars += 0.15 * soul[soul::PRIDE];
    push.stability += 0.03 * soul[soul::MERCY];
    push.arms -= 0.06 * soul[soul::MERCY];
    push.wars -= 0.25 * soul[soul::MERCY];
    push.arms += 0.10 * soul[soul::COURAGE];
    push.wars += 0.25 * soul[soul::COURAGE];
    push.learning += 0.10 * soul[soul::CURIOSITY];
    push.stability -= 0.02 * soul[soul::CURIOSITY];
    push
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::worldgen::World;

    fn history(seed: u32) -> History {
        let mut namer = Namer::new(Rng::new(seed, Stream::Names));
        namer.world();
        let world = World::generate(&mut Rng::new(seed, Stream::Terrain), &mut namer);
        History::new(seed, world, namer)
    }

    fn hash(history: &History) -> String {
        let mut hasher = StateHasher::new();
        history.hash(&mut hasher);
        hasher.finish_hex()
    }

    /// Every counter the gods keep must be part of the hash.
    #[test]
    fn gods_counters_are_hashed() {
        let mut history = history(42);
        let civ = history.alive[0];
        assert!(history.wake_gods(civ, 0));
        type Change = fn(&mut Gods);
        let changes: [(&str, Change); 4] = [
            ("next prayer", |gods| gods.next_prayer += 1),
            ("next offer", |gods| gods.next_offer += 1),
            ("asked", |gods| gods.asked += 1),
            ("asking", |gods| gods.asking = Some(1)),
        ];
        for (what, change) in changes {
            let before = hash(&history);
            change(history.gods.as_mut().unwrap());
            assert_ne!(before, hash(&history), "{what} must be hashed");
        }
    }
}
