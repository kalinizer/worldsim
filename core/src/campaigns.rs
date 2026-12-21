//! How wars are fought, on land and at sea: generals, winter, supply, passes, hired swords,
//! guerrillas, spies, pirates, blockades and the deals that end it all.
//!
//! `war.rs` asks this file two questions for every battle (how much do the roads, the
//! weather and the men in charge change the odds, and what came of a win or a failure), and
//! `march_campaigns` moves the slower things once a year. Each mechanic is small and mild.

use std::collections::{BTreeMap, BTreeSet};

use crate::{
    blocs::Puppet,
    contract::{age, biome, event, person_kind, size, stage, status},
    diplomacy::pair,
    effects::Effect,
    hash::StateHasher,
    history::{History, trace},
    minds::plan,
    worldgen::latitude,
};

/// Kinds of events that are rationed per civ, so one realm is not the whole story.
mod told {
    pub const GENERAL: u8 = 0;
    pub const COUP: u8 = 1;
    pub const WINTER: u8 = 2;
    pub const STARVED: u8 = 3;
    pub const PASS: u8 = 4;
    pub const STORM: u8 = 5;
    pub const LEVY: u8 = 6;
    pub const DESERT: u8 = 7;
    pub const GUERRILLA: u8 = 8;
    pub const SCORCHED: u8 = 9;
    pub const NIGHT: u8 = 10;
    pub const FESTIVAL: u8 = 11;
    pub const RANSOM: u8 = 12;
    pub const STAND: u8 = 13;
    pub const VETERANS: u8 = 14;
    pub const HIRED: u8 = 16;
    pub const MUTINY: u8 = 17;
    pub const BLOCKADE: u8 = 18;
    pub const PIRATES: u8 = 19;
    pub const FLEET: u8 = 20;
    pub const BUFFER: u8 = 21;
    pub const PROXY: u8 = 22;
    pub const RACE: u8 = 23;
    pub const STRAIT: u8 = 24;
    pub const CHARTER: u8 = 25;
    pub const CONFERENCE: u8 = 26;
    pub const LOOT: u8 = 27;
    pub const TERMS: u8 = 28;
    pub const VASSAL: u8 = 29;
    pub const DOUBLE: u8 = 30;
}

/// Why a war was started. Peace terms look back at it.
pub mod goal {
    pub const BORDER: u8 = 0;
    pub const GRUDGE: u8 = 1;
    pub const FAMINE: u8 = 2;
    pub const HOLY: u8 = 3;
    pub const TRADE: u8 = 4;
}

/// What a failed attack was most likely held up by.
#[derive(Clone, Copy, PartialEq)]
enum Cause {
    Storm,
    Pass,
    Winter,
    Starved,
}

struct General {
    person: u32,
    /// 0 to 1.
    skill: f64,
}

/// A spy planted in another realm's camp, and whether it has changed sides.
struct Spy {
    owner: u16,
    target: u16,
    /// True after it changed sides: it now serves its old target.
    turned: bool,
}

/// A band of hired soldiers.
struct Company {
    name: String,
    employer: u16,
    until: i32,
}

/// A nest of pirates on a coast nobody holds, close to the sea lanes.
struct Haven {
    region: u16,
    since: i32,
    raids: u16,
    /// A king who has given the pirates a charter against `enemy`, until the year given.
    charter: u16,
    enemy: u16,
    until: i32,
}

/// Two shores of a narrow sea. The holder charges the payer for passing.
struct Strait {
    holder: u16,
    payer: u16,
    shore: u16,
    far_shore: u16,
    until: i32,
}

/// Fighters left behind in rough country after it was taken.
struct Guerrilla {
    holder: u16,
    loser: u16,
    until: i32,
}

#[derive(Default)]
pub struct CampaignState {
    /// One general at a time for each civ at war.
    generals: BTreeMap<u16, General>,
    companies: Vec<Company>,
    hard_winter: bool,
    /// Civs caught at a feast this year, by war.
    caught: BTreeMap<(u16, u16), u16>,
    /// Civs that have called up every man, until the year.
    levy: BTreeMap<u16, i32>,
    /// Armies that melted away for lack of pay, until the year.
    deserted: BTreeMap<u16, i32>,
    guerrillas: BTreeMap<u16, Guerrilla>,
    /// A small realm between two giants, with the giants.
    buffers: BTreeMap<u16, (u16, u16)>,
    /// A small realm paid to trouble a target, with its patron and the year it ends.
    proxies: BTreeMap<u16, (u16, i32)>,
    havens: Vec<Haven>,
    /// Civs whose shipping was raided, until the year.
    plunder: BTreeMap<u16, i32>,
    /// Blockaded civ, the civ that blockades it and the year it ends.
    blockades: BTreeMap<u16, (u16, i32)>,
    /// Spies planted in another realm's camp.
    spies: Vec<Spy>,
    /// A realm that has learned an enemy's plans, by (informed, against), until the year.
    leaks: BTreeMap<(u16, u16), i32>,
    races: BTreeMap<(u16, u16), i32>,
    straits: Vec<Strait>,
    /// Winner, loser, regions gained and years of the war that just ended.
    last_peace: Option<(u16, u16, u32, i32, u8)>,
    /// Why each war running now was begun.
    goals: BTreeMap<(u16, u16), u8>,
    /// A beaten realm pays another until the year, by (payer, receiver).
    tributes: BTreeMap<(u16, u16), i32>,
    /// Realms whose temperament has been set from their culture.
    tempered: BTreeSet<u16>,
    told: BTreeMap<(u8, u16), i32>,
}

impl CampaignState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        for (&civ, general) in &self.generals {
            hasher.u16(civ);
            hasher.u32(general.person);
            hasher.f64(general.skill);
        }
        for company in &self.companies {
            hasher.str(&company.name);
            hasher.u16(company.employer);
            hasher.i32(company.until);
        }
        hasher.bytes(&[u8::from(self.hard_winter)]);
        for (&(a, b), &civ) in &self.caught {
            hasher.u16(a);
            hasher.u16(b);
            hasher.u16(civ);
        }
        for map in [&self.levy, &self.deserted, &self.plunder] {
            for (&civ, &year) in map {
                hasher.u16(civ);
                hasher.i32(year);
            }
        }
        for (&region, g) in &self.guerrillas {
            hasher.u16(region);
            hasher.u16(g.holder);
            hasher.u16(g.loser);
            hasher.i32(g.until);
        }
        for (&civ, &(a, b)) in &self.buffers {
            hasher.u16(civ);
            hasher.u16(a);
            hasher.u16(b);
        }
        for (&civ, &(patron, year)) in &self.proxies {
            hasher.u16(civ);
            hasher.u16(patron);
            hasher.i32(year);
        }
        for haven in &self.havens {
            hasher.u16(haven.region);
            hasher.i32(haven.since);
            hasher.u16(haven.raids);
            hasher.u16(haven.charter);
            hasher.u16(haven.enemy);
            hasher.i32(haven.until);
        }
        for (&civ, &(by, year)) in &self.blockades {
            hasher.u16(civ);
            hasher.u16(by);
            hasher.i32(year);
        }
        for spy in &self.spies {
            hasher.u16(spy.owner);
            hasher.u16(spy.target);
            hasher.bytes(&[u8::from(spy.turned)]);
        }
        for (&(a, b), &until) in &self.leaks {
            hasher.u16(a);
            hasher.u16(b);
            hasher.i32(until);
        }
        for (&(a, b), &year) in &self.races {
            hasher.u16(a);
            hasher.u16(b);
            hasher.i32(year);
        }
        for strait in &self.straits {
            hasher.u16(strait.holder);
            hasher.u16(strait.payer);
            hasher.u16(strait.shore);
            hasher.u16(strait.far_shore);
            hasher.i32(strait.until);
        }
        for (&(a, b), &goal) in &self.goals {
            hasher.u16(a);
            hasher.u16(b);
            hasher.bytes(&[goal]);
        }
        for (&(a, b), &year) in &self.tributes {
            hasher.u16(a);
            hasher.u16(b);
            hasher.i32(year);
        }
        for &civ in &self.tempered {
            hasher.u16(civ);
        }
        if let Some((w, l, gained, years, goal)) = self.last_peace {
            hasher.bytes(&[goal]);
            hasher.u16(w);
            hasher.u16(l);
            hasher.u32(gained);
            hasher.i32(years);
        }
        for (&(kind, civ), &year) in &self.told {
            hasher.bytes(&[kind]);
            hasher.u16(civ);
            hasher.i32(year);
        }
    }
}

/// Years that must pass between two stories of the same kind anywhere in the world.
const WORLD_GAP: [i32; 31] = [
    600, 400, 500, 600, 450, 450, 500, 500, 450, 500, 450, 450, 400, 450, 450, 0, 450, 700, 600,
    350, 450, 500, 500, 450, 450, 450, 450, 400, 300, 400, 300,
];

const CORSAIR_WORDS: [&str; 6] = ["Black", "Red", "Grey", "Iron", "Free", "Wolf"];
const COMPANY_WORDS: [&str; 6] = [
    "Lances", "Banners", "Swords", "Company", "Spears", "Brothers",
];

impl History {
    /// Runs once, when the world is made.
    pub fn begin_campaigns(&mut self) {}

    /// Runs every year, before the wars are fought.
    pub fn march_campaigns(&mut self) {
        self.tidy_campaigns();
        let year = self.year;
        let cold = 0.12 - 0.06 * self.climate.temperature;
        self.campaigns.hard_winter = self.dice.campaigns.chance(cold.clamp(0.04, 0.4));
        self.campaigns.caught.clear();
        self.campaigns.last_peace = None;
        let wars: Vec<(u16, u16)> = self
            .pacts
            .iter()
            .filter(|(_, pact)| pact.war.is_some())
            .map(|(&key, _)| key)
            .collect();
        for key in wars {
            self.open_fronts(key);
        }
        self.run_double_agents();
        for id in self.realms() {
            if self.is_alive(id) {
                self.plot_coup(id);
            }
        }
        self.pay_companies();
        self.serve_lords();
        self.cool_or_harden();
        self.harry_the_winners();
        self.keep_the_sea();
        if year % 5 == 0 {
            self.look_for_proxies();
            self.look_for_races();
            self.look_for_charters();
        }
        if year % 10 == 0 {
            self.look_for_buffers();
            self.look_for_straits();
        }
        if year % 20 == 0 {
            self.look_for_havens();
        }
        if year % 100 == 0 {
            self.campaigns
                .told
                .retain(|&(_, civ), &mut at| year - at < if civ == 0 { 800 } else { 120 });
        }
    }

    /// Drops what belongs to the dead and to deals that ran out.
    fn tidy_campaigns(&mut self) {
        let year = self.year;
        let alive = |id: u16, history: &History| history.is_alive(id);
        let c = std::mem::take(&mut self.campaigns);
        let mut c = c;
        c.generals
            .retain(|&civ, g| alive(civ, self) && self.person(g.person).died_year.is_none());
        c.companies.retain(|co| alive(co.employer, self));
        c.levy
            .retain(|&civ, &mut until| alive(civ, self) && until > year);
        c.deserted
            .retain(|&civ, &mut until| alive(civ, self) && until > year);
        c.plunder
            .retain(|&civ, &mut until| alive(civ, self) && until > year);
        c.proxies.retain(|&civ, &mut (patron, until)| {
            alive(civ, self) && alive(patron, self) && until > year
        });
        c.buffers
            .retain(|&civ, &mut (a, b)| alive(civ, self) && alive(a, self) && alive(b, self));
        c.blockades.retain(|&civ, &mut (by, until)| {
            alive(civ, self)
                && alive(by, self)
                && until > year
                && self.status_between(civ, by) == status::WAR
        });
        c.leaks
            .retain(|&(a, b), &mut until| alive(a, self) && alive(b, self) && until > year);
        c.spies.retain(|spy| {
            let at = self.status_between(spy.owner, spy.target);
            alive(spy.owner, self)
                && alive(spy.target, self)
                && at != status::ALLIED
                && (!spy.turned || at == status::WAR)
        });
        c.goals
            .retain(|&key, _| self.pacts.get(&key).is_some_and(|pact| pact.war.is_some()));
        c.tributes
            .retain(|&(a, b), &mut until| alive(a, self) && alive(b, self) && until > year);
        c.races
            .retain(|&(a, b), &mut until| alive(a, self) && alive(b, self) && until > year);
        c.guerrillas.retain(|&region, g| {
            alive(g.loser, self) && g.until > year && self.owner[region as usize] == g.holder
        });
        self.campaigns = c;
    }

    /// Whether a text may be told again for this civ. Marks it told if so.
    fn said(&mut self, kind: u8, civ: u16, years: i32) -> bool {
        let year = self.year;
        let recent = |key: (u8, u16), gap: i32| {
            self.campaigns
                .told
                .get(&key)
                .is_some_and(|&at| year - at < gap)
        };
        // Civ 0 holds the last time anyone heard it: each kind of story is rare in the world.
        if recent((kind, civ), years) || recent((kind, 0), WORLD_GAP[usize::from(kind)]) {
            return false;
        }
        self.campaigns.told.insert((kind, civ), year);
        self.campaigns.told.insert((kind, 0), year);
        true
    }

    /// Picks a text that fits in an event and logs it, with the earlier event behind it
    /// and a few words on why.
    #[allow(clippy::too_many_arguments)]
    fn camp_why(
        &mut self,
        kind: u8,
        civs: &[u16],
        region: u16,
        major: bool,
        texts: Vec<String>,
        cause: u32,
        why: &str,
    ) {
        let first = self.dice.campaigns.below(texts.len() as u32) as usize;
        let fitting = (0..texts.len())
            .map(|i| &texts[(first + i) % texts.len()])
            .find(|text| text.chars().count() <= 120);
        if let Some(text) = fitting.cloned() {
            self.log_why(kind, civs, region, major, text, cause, why);
        }
    }

    fn name(&self, civ: u16) -> String {
        self.civ(civ).name.clone()
    }

    fn spend(&mut self, civ: u16, years_of_income: f64) {
        let civ = self.civ_mut(civ);
        civ.treasury = (civ.treasury + years_of_income).clamp(-3.0, 6.0);
    }

    fn is_realm(&self, id: u16) -> bool {
        id != 0 && self.is_alive(id) && self.civ(id).stage > stage::TRIBE
    }

    // ---- What a war asks every battle ----

    /// 0511: whether the war between a pair was begun for the faith.
    pub fn holy_war(&self, key: (u16, u16)) -> bool {
        self.campaigns.goals.get(&key) == Some(&goal::HOLY)
    }

    /// The person who leads a realm's armies now, or 0. For the story layer.
    pub fn general_of(&self, civ: u16) -> u32 {
        self.campaigns
            .generals
            .get(&civ)
            .map_or(0, |general| general.person)
    }

    /// How much a side's general sways its luck, 0.8 to 1.3.
    pub fn general_edge(&self, civ: u16) -> f64 {
        self.campaigns
            .generals
            .get(&civ)
            .map_or(1.0, |general| 0.8 + 0.5 * general.skill)
    }

    fn is_cold(&self, region: u16) -> bool {
        let land = &self.world.regions[region as usize];
        matches!(land.biome, biome::TUNDRA | biome::SNOW)
            || latitude(f64::from(land.y)) > 0.6
            || self.has_state(region, crate::contract::land_state::FROZEN)
    }

    /// A landing from the sea: no land or short crossing leads to it from the attacker's own.
    fn is_landing(&self, region: u16, winner: u16) -> bool {
        let land = &self.world.regions[region as usize];
        let held = |list: &[u16]| list.iter().any(|&n| self.owner[n as usize] == winner);
        !held(&land.neighbors) && !held(&land.sea_links)
    }

    /// What slows an attacker on this ground, and how much, most severe first.
    fn hindrance(&self, winner: u16, loser: u16, region: u16) -> (f64, Option<Cause>) {
        let mut mult = 1.0;
        let mut worst = (1.0, None);
        let mut hold = |factor: f64, cause: Cause| {
            mult *= factor;
            if factor < worst.0 {
                worst = (factor, Some(cause));
            }
        };
        let land = &self.world.regions[region as usize];
        let attacker = self.civ(winner);
        if land.biome == biome::MOUNTAIN && self.strength(loser) < 0.8 * self.strength(winner) {
            hold(0.6, Cause::Pass);
        }
        if self.campaigns.hard_winter && self.is_cold(region) {
            hold(
                if attacker.age <= age::SAIL {
                    0.55
                } else {
                    0.75
                },
                Cause::Winter,
            );
        }
        let comfort = 60.0 + 70.0 * attacker.knowledge;
        if attacker.age < age::INDUSTRIAL && self.distance(attacker.home, region) > 1.25 * comfort {
            hold(0.7, Cause::Starved);
        }
        if self.is_landing(region, winner) {
            hold(0.8, Cause::Storm);
        }
        (mult, worst.1)
    }

    /// Everything beside strength that changes a battle for the attacker. 1 is neutral.
    pub fn campaign_odds(&self, winner: u16, loser: u16, region: u16) -> f64 {
        let mut odds =
            self.hindrance(winner, loser, region).0 * self.landscape_odds(winner, region);
        let caught = self.campaigns.caught.get(&pair(winner, loser));
        if caught == Some(&loser) {
            odds *= 1.4;
        }
        if self.campaigns.leaks.contains_key(&(winner, loser)) {
            odds *= 1.15;
        }
        if self.campaigns.leaks.contains_key(&(loser, winner)) {
            odds *= 0.87;
        }
        if self
            .campaigns
            .buffers
            .get(&loser)
            .is_some_and(|&(a, b)| winner == a || winner == b)
        {
            odds *= 0.55;
        }
        let rough = !matches!(
            self.world.regions[region as usize].biome,
            biome::MOUNTAIN | biome::FOREST | biome::JUNGLE
        );
        if rough && self.is_raider(winner) {
            odds *= 1.2;
        }
        let guerrillas = self
            .campaigns
            .guerrillas
            .values()
            .filter(|g| g.holder == winner)
            .count();
        odds * (1.0 - 0.04 * guerrillas as f64).max(0.8)
    }

    /// Steppe riders in the age of the horse.
    fn is_raider(&self, civ: u16) -> bool {
        let level = self.arms_level(civ);
        (2..=5).contains(&level) && self.steppe_share(civ) > 0.3
    }

    /// An attack failed. If the ground, the weather or the road was the cause, a story may be told.
    pub fn repulsed(&mut self, region: u16, winner: u16, loser: u16) {
        let (_, Some(cause)) = self.hindrance(winner, loser, region) else {
            return;
        };
        if !self.dice.campaigns.chance(0.3) {
            return;
        }
        let place = self.region_name(region).to_owned();
        let (w, l) = (self.name(winner), self.name(loser));
        let ids = [winner, loser];
        match cause {
            Cause::Storm => {
                self.civ_mut(winner).weariness += 0.08;
                self.spend(winner, -0.25);
                if !self.said(told::STORM, winner, 40) {
                    return;
                }
                let texts = vec![
                    format!(
                        "A storm broke the fleet of *{w}* off {place}, and the landing failed."
                    ),
                    format!(
                        "Gales scattered the ships of *{w}* bound for *{l}*, and many were lost."
                    ),
                    format!("*{w}* lost half its fleet to a storm before it reached {place}."),
                ];
                self.camp_why(event::WAR, &ids, region, false, texts, 0, "a storm at sea");
            }
            Cause::Pass => {
                if !self.said(told::PASS, loser, 30) {
                    return;
                }
                let texts = vec![
                    format!("A small host of *{l}* held the pass at {place} against *{w}*."),
                    format!("*{w}* could not force the mountains at {place}, and *{l}* held."),
                    format!("The narrow road at {place} stopped the army of *{w}*."),
                ];
                self.camp_why(
                    event::WAR,
                    &ids,
                    region,
                    false,
                    texts,
                    0,
                    "a narrow pass is easy to hold",
                );
            }
            Cause::Winter => {
                self.civ_mut(winner).weariness += 0.03;
                if !self.said(told::WINTER, winner, 25) {
                    return;
                }
                let texts = vec![
                    format!("Winter stopped the army of *{w}* at {place}, and it turned back."),
                    format!("Snow closed the roads to {place}, and *{w}* gave up the campaign."),
                    format!("A hard winter froze the army of *{w}* outside {place}."),
                ];
                self.camp_why(
                    event::WAR,
                    &ids,
                    region,
                    false,
                    texts,
                    0,
                    "winter came before the war was won",
                );
            }
            Cause::Starved => {
                self.civ_mut(winner).weariness += 0.04;
                if !self.said(told::STARVED, winner, 30) {
                    return;
                }
                let texts = vec![
                    format!("Far from its granaries, the army of *{w}* starved before {place}."),
                    format!(
                        "The supply wagons of *{w}* never reached {place}, and the army fell back."
                    ),
                    format!(
                        "*{w}* marched too far from home, and hunger undid the attack on {place}."
                    ),
                ];
                self.camp_why(
                    event::WAR,
                    &ids,
                    region,
                    false,
                    texts,
                    0,
                    "the army marched beyond its supplies",
                );
            }
        }
    }

    /// A region falls: sometimes there is a story to go with it, and it costs someone.
    /// Only one of these is told per capture.
    pub fn on_capture(&mut self, region: u16, winner: u16, loser: u16) {
        let slot = region as usize;
        let town = self.settled[slot];
        let capital = town != 0 && self.civ(loser).capital == town;
        let place = self.region_name(region).to_owned();
        let (w, l) = (self.name(winner), self.name(loser));
        let ids = [winner, loser];
        let key = pair(winner, loser);
        if capital && self.dice.campaigns.chance(0.35) {
            self.spend(winner, 0.8);
            self.spend(loser, -1.0);
            if !self.said(told::RANSOM, loser, 60) {
                return;
            }
            let texts = vec![
                format!(
                    "*{w}* took the ruler of *{l}* at {place} and sold him back for a fortune."
                ),
                format!("The ruler of *{l}* fell into the hands of *{w}* and was ransomed dear."),
                format!("*{l}* emptied its treasury to ransom its captive ruler from *{w}*."),
            ];
            self.camp_why(
                event::WAR,
                &ids,
                region,
                true,
                texts,
                0,
                "a ruler captured in battle",
            );
        } else if self.campaigns.caught.get(&key) == Some(&loser) {
            self.campaigns.caught.remove(&key);
            if !self.said(told::FESTIVAL, winner, 30) {
                return;
            }
            let texts = vec![
                format!(
                    "*{w}* struck {place} in the middle of a festival, and *{l}* was caught unarmed."
                ),
                format!("The feast days at {place} ended with the army of *{w}* at the gates."),
                format!("While *{l}* feasted, *{w}* took {place} by surprise."),
            ];
            self.camp_why(
                event::WAR,
                &ids,
                region,
                false,
                texts,
                0,
                "an attack timed for a festival",
            );
        } else if town != 0
            && self.settlements[town as usize].size >= size::TOWN
            && self.strength(loser) < 0.7 * self.strength(winner)
            && self.dice.campaigns.chance(0.15)
        {
            self.civ_mut(winner).weariness += 0.06;
            self.people[slot] *= 0.9;
            let civ = self.civ_mut(loser);
            civ.stability = (civ.stability + 0.08).min(1.0);
            let hero = self.campaigns.generals.get(&loser).map(|g| g.person);
            if let Some(person) = hero {
                self.end_person(person);
            }
            if !self.said(told::STAND, loser, 40) {
                return;
            }
            let texts = match hero {
                Some(person) => {
                    let name = self.full_name(person);
                    vec![
                        format!(
                            "*{name}* held {place} to the last man, and *{w}* paid dearly for it."
                        ),
                        format!("The last stand of *{name}* at {place} cost *{w}* a season."),
                    ]
                }
                None => vec![
                    format!(
                        "The people of {place} fought *{w}* to the last, and the song of it spread."
                    ),
                    format!("*{l}* made a last stand at {place}, and *{w}* took it over the dead."),
                ],
            };
            self.camp_why(
                event::WAR,
                &ids,
                region,
                false,
                texts,
                0,
                "defenders with nothing left to lose",
            );
        } else if self.civ(loser).weariness > 0.3 && self.dice.campaigns.chance(0.12) {
            self.ruin[slot] = (self.ruin[slot] + 0.3).min(0.8);
            self.people[slot] *= 0.8;
            if !self.said(told::SCORCHED, loser, 30) {
                return;
            }
            let texts = vec![
                format!(
                    "*{l}* burned the fields of {place} as it fell back, and *{w}* took ashes."
                ),
                format!("Retreating, *{l}* poisoned the wells and torched the barns of {place}."),
                format!("*{w}* won {place} from *{l}*, and found nothing left to eat."),
            ];
            self.camp_why(
                event::WAR,
                &ids,
                region,
                false,
                texts,
                0,
                "a retreating army left nothing behind",
            );
        } else if self.is_raider(winner)
            && self.dice.campaigns.chance(0.1)
            && self.said(told::NIGHT, winner, 40)
        {
            let texts = vec![
                format!("Riders of *{w}* struck {place} by night, and *{l}* never saw them come."),
                format!("*{w}* sent its horsemen against {place} in the dark, and the town fell."),
                format!("A night raid by the riders of *{w}* broke the defense of {place}."),
            ];
            self.camp_why(
                event::WAR,
                &ids,
                region,
                false,
                texts,
                0,
                "a raid under cover of night",
            );
        }
    }

    /// Rough country that is taken may keep fighting. Old soldiers settle on what they won.
    pub fn after_capture(&mut self, region: u16, winner: u16) {
        if self.owner[region as usize] != winner {
            return;
        }
        let year = self.year;
        let held = self.campaigns.guerrillas.contains_key(&region);
        let rough = matches!(
            self.world.regions[region as usize].biome,
            biome::JUNGLE | biome::FOREST | biome::MOUNTAIN
        );
        if rough && !held && self.dice.campaigns.chance(0.35) {
            let loser = self.latest_loser(region, winner);
            if loser != 0 {
                let until = year + self.dice.campaigns.between(8, 20);
                self.campaigns.guerrillas.insert(
                    region,
                    Guerrilla {
                        holder: winner,
                        loser,
                        until,
                    },
                );
            }
        }
        if self.civ(winner).age <= age::SAIL && self.dice.campaigns.chance(0.1) {
            let room = self.capacity(region);
            let slot = region as usize;
            self.people[slot] = (self.people[slot] + 0.15 * room).min(room);
            self.ruin[slot] *= 0.6;
            if self.said(told::VETERANS, winner, 25) {
                let (w, place) = (self.name(winner), self.region_name(region).to_owned());
                let texts = vec![
                    format!(
                        "Veterans of *{w}* took farms around {place} and stayed on as settlers."
                    ),
                    format!(
                        "Soldiers of *{w}* were given land at {place}, and the ruined fields were sown again."
                    ),
                    format!("*{w}* settled its old soldiers on the land it took at {place}."),
                ];
                self.camp_why(
                    event::WAR,
                    &[winner],
                    region,
                    false,
                    texts,
                    0,
                    "veterans wanted land for their service",
                );
            }
        }
    }

    /// The civ at war with the winner that held this region most recently: the one it was taken from.
    fn latest_loser(&self, region: u16, winner: u16) -> u16 {
        let land = &self.world.regions[region as usize];
        let near = land.neighbors.iter().chain(&land.sea_links);
        near.map(|&n| self.owner[n as usize])
            .filter(|&o| o != 0 && o != winner && self.status_between(winner, o) == status::WAR)
            .min()
            .unwrap_or(0)
    }

    // ---- The year of a war ----

    /// Generals, feasts, levies, spies, hired swords and trouble in the ranks for one war.
    fn open_fronts(&mut self, key: (u16, u16)) {
        if !self.is_realm(key.0) || !self.is_realm(key.1) {
            return;
        }
        for (us, them) in [key, (key.1, key.0)] {
            self.appoint(us);
            self.call_levy(us);
            self.hire_company(us, them);
            self.march_off(us);
            self.open_gate(us, them);
            self.blockade(us, them);
            self.plant_spy(us, them);
        }
        if self.dice.campaigns.chance(0.04) {
            let side = if self.dice.campaigns.chance(0.5) {
                key.0
            } else {
                key.1
            };
            self.campaigns.caught.insert(key, side);
        }
    }

    // ---- Spies and double agents ----

    /// 542: a realm past its tribal days plants a spy in the camp of an enemy at war.
    fn plant_spy(&mut self, owner: u16, target: u16) {
        if self.civ(owner).age < age::ANCIENT
            || self.status_between(owner, target) != status::WAR
            || self
                .campaigns
                .spies
                .iter()
                .any(|spy| spy.owner == owner && spy.target == target)
            || !self.dice.campaigns.chance(0.12)
        {
            return;
        }
        self.campaigns.spies.push(Spy {
            owner,
            target,
            turned: false,
        });
    }

    /// 542: a planted spy may change sides, leaking plans or wrecking stores.
    fn run_double_agents(&mut self) {
        for index in (0..self.campaigns.spies.len()).rev() {
            let (owner, target, turned) = {
                let spy = &self.campaigns.spies[index];
                (spy.owner, spy.target, spy.turned)
            };
            let at = self.status_between(owner, target);
            if !self.is_alive(owner)
                || !self.is_alive(target)
                || at == status::ALLIED
                || (turned && at != status::WAR)
            {
                self.campaigns.spies.remove(index);
                continue;
            }
            if turned || !self.dice.campaigns.chance(0.1) {
                continue;
            }
            let (a, b) = (self.name(owner), self.name(target));
            let home = self.civ(target).home;
            self.campaigns.spies[index].owner = target;
            self.campaigns.spies[index].target = owner;
            self.campaigns.spies[index].turned = true;
            let leak = self.dice.campaigns.chance(0.5);
            let (texts, why) = if leak {
                self.campaigns.leaks.insert((target, owner), self.year + 5);
                (
                    vec![
                        format!(
                            "A spy of *{a}* in *{b}* changed sides and gave *{b}* the secrets of *{a}*."
                        ),
                        format!(
                            "An agent of *{a}* in *{b}* turned his coat and sold what it knew to *{b}*."
                        ),
                        format!(
                            "*{b}* turned a spy of *{a}*, who leaked the plans of *{a}* to *{b}*."
                        ),
                    ],
                    "a spy changed sides and leaked secrets",
                )
            } else {
                let c = self.civ_mut(owner);
                c.stability = (c.stability - 0.05).max(0.0);
                self.spend(owner, -0.1);
                (
                    vec![
                        format!(
                            "A spy of *{a}* in *{b}* changed sides and wrecked the stores of *{a}*."
                        ),
                        format!(
                            "An agent of *{a}* in *{b}* turned his coat and burned supplies of *{a}*."
                        ),
                        format!(
                            "*{b}* turned a spy of *{a}*, who wrecked the camp of *{a}* from within."
                        ),
                    ],
                    "a spy changed sides and spoiled stores",
                )
            };
            if self.said(told::DOUBLE, owner, 40) {
                self.camp_why(event::WAR, &[owner, target], home, false, texts, 0, why);
            }
        }
    }

    /// 26: a named general takes command of an army in a war.
    fn appoint(&mut self, civ: u16) {
        if self.campaigns.generals.contains_key(&civ) || !self.dice.campaigns.chance(0.3) {
            return;
        }
        let skill = (self.dice.campaigns.fraction() + self.dice.campaigns.fraction()) / 2.0;
        let person = self.add_person(person_kind::CONQUEROR, civ, "", 36);
        let name = self.name(civ);
        self.person_mut(person).note = format!("general of {name}");
        self.campaigns
            .generals
            .insert(civ, General { person, skill });
        if skill > 0.72 && self.said(told::GENERAL, civ, 60) {
            let who = self.full_name(person);
            let home = self.civ(civ).home;
            let texts = vec![
                format!("*{who}* took command of the army of *{name}*, a soldier of rare gift."),
                format!(
                    "*{name}* gave its armies to *{who}*, and the enemy learned to fear the name."
                ),
                format!("*{who}* rose from the ranks of *{name}* to lead its war."),
            ];
            self.camp_why(
                event::WAR,
                &[civ],
                home,
                false,
                texts,
                0,
                "a long war needed a leader",
            );
        }
    }

    /// 27: a winning general of an unsteady realm turns on his ruler.
    fn plot_coup(&mut self, civ: u16) {
        let Some(general) = self.campaigns.generals.get(&civ) else {
            return;
        };
        let (person, skill) = (general.person, general.skill);
        let stability = self.civ(civ).stability;
        if skill < 0.6 || stability > 0.45 || self.civ(civ).stage < stage::KINGDOM {
            return;
        }
        if !self.dice.campaigns.chance(0.03) {
            return;
        }
        let (who, name, home) = (self.full_name(person), self.name(civ), self.civ(civ).home);
        if self.dice.campaigns.chance(0.55) {
            self.civ_mut(civ).stability = (stability - 0.25).max(0.0);
            self.spend(civ, -0.3);
            self.person_mut(person).kind = person_kind::REBEL;
            let texts = vec![
                format!(
                    "General *{who}* turned his army on the court of *{name}* and seized the capital."
                ),
                format!("The soldiers of *{name}* followed *{who}* against their own ruler."),
            ];
            self.campaigns.generals.remove(&civ);
            if self.said(told::COUP, civ, 50) {
                self.camp_why(
                    event::POLITICS,
                    &[civ],
                    home,
                    true,
                    texts,
                    0,
                    "a general more loved than the ruler",
                );
            }
        } else {
            self.civ_mut(civ).stability = (stability - 0.08).max(0.0);
            self.end_person(person);
            self.campaigns.generals.remove(&civ);
            let texts = vec![
                format!(
                    "General *{who}* plotted against the ruler of *{name}* and was hanged for it."
                ),
                format!(
                    "*{who}*, a general of *{name}*, was caught raising his army against the crown."
                ),
            ];
            if self.said(told::COUP, civ, 50) {
                self.camp_why(
                    event::POLITICS,
                    &[civ],
                    home,
                    false,
                    texts,
                    0,
                    "a plot found out in time",
                );
            }
        }
    }

    /// 33: a realm in danger calls up every man, and the fields go unharvested.
    fn call_levy(&mut self, civ: u16) {
        let weary = self.civ(civ).weariness;
        if self.campaigns.levy.contains_key(&civ) || weary < 0.1 || !self.dice.campaigns.chance(0.1)
        {
            return;
        }
        let until = self.year + self.dice.campaigns.between(3, 6);
        self.campaigns.levy.insert(civ, until);
        if self.said(told::LEVY, civ, 40) {
            let (name, home) = (self.name(civ), self.civ(civ).home);
            let texts = vec![
                format!(
                    "*{name}* called up every man of fighting age, and the fields went unharvested."
                ),
                format!("The levy of *{name}* emptied the farms for the war."),
                format!(
                    "*{name}* took the sons of its farmers for the army, and the harvest suffered."
                ),
            ];
            self.camp_why(
                event::WAR,
                &[civ],
                home,
                false,
                texts,
                0,
                "the war needed more soldiers",
            );
        }
    }

    /// 31: a realm that can pay hires a company. 32: one that cannot is looted by it.
    fn hire_company(&mut self, civ: u16, enemy: u16) {
        let c = self.civ(civ);
        let has = self.campaigns.companies.iter().any(|co| co.employer == civ);
        if has || c.age < age::ANCIENT || c.treasury < 0.1 || c.weariness < 0.2 {
            return;
        }
        if !self.dice.campaigns.chance(0.05) {
            return;
        }
        let word = *self.dice.campaigns.pick(&CORSAIR_WORDS);
        let kind = *self.dice.campaigns.pick(&COMPANY_WORDS);
        let name = format!("{word} {kind}");
        let until = self.year + self.dice.campaigns.between(4, 10);
        self.spend(civ, -0.15);
        self.campaigns.companies.push(Company {
            name: name.clone(),
            employer: civ,
            until,
        });
        if self.said(told::HIRED, civ, 30) {
            let (w, e, home) = (self.name(civ), self.name(enemy), self.civ(civ).home);
            let texts = vec![
                format!("*{w}* hired the {name} to fight *{e}*."),
                format!("The {name} sold their swords to *{w}* for the war with *{e}*."),
                format!("*{w}* paid good silver for the {name}, a company for hire."),
            ];
            self.camp_why(
                event::WAR,
                &[civ, enemy],
                home,
                false,
                texts,
                0,
                "the war needed more soldiers",
            );
        }
    }

    /// Hired companies cost money. Without it they take what they are owed.
    fn pay_companies(&mut self) {
        let companies = std::mem::take(&mut self.campaigns.companies);
        for company in companies {
            let civ = company.employer;
            // When the contract ends, a realm that cannot pay is plundered.
            let over = self.wars_of(civ).is_empty() || self.year >= company.until;
            if !over {
                self.spend(civ, -0.12);
            }
            let broke = self.civ(civ).treasury < if over { 0.0 } else { -0.6 };
            if !broke || (over && !self.dice.campaigns.chance(0.5)) {
                if !over {
                    self.campaigns.companies.push(company);
                }
                continue;
            }
            let lands = self.regions_of(civ);
            if lands.is_empty() {
                continue;
            }
            let region = *self.dice.campaigns.pick(&lands);
            self.people[region as usize] *= 0.88;
            self.ruin[region as usize] = (self.ruin[region as usize] + 0.25).min(0.8);
            let c = self.civ_mut(civ);
            c.stability = (c.stability - 0.08).max(0.0);
            let (name, place) = (self.name(civ), self.region_name(region).to_owned());
            let band = company.name;
            let texts = vec![
                format!("Unpaid, the {band} plundered {place} and left the service of *{name}*."),
                format!(
                    "*{name}* could not pay the {band}, and they took their wages from {place}."
                ),
            ];
            if self.said(told::LOOT, civ, 40) {
                self.camp_why(
                    event::WAR,
                    &[civ],
                    region,
                    false,
                    texts,
                    0,
                    "the treasury could not pay the soldiers",
                );
            }
        }
    }

    /// 46: soldiers go home when the pay stops. 71: sailors mutiny and the war ends.
    fn march_off(&mut self, civ: u16) {
        let (treasury, weariness) = (self.civ(civ).treasury, self.civ(civ).weariness);
        let name = self.name(civ);
        let home = self.civ(civ).home;
        let hired = self.campaigns.companies.iter().any(|co| co.employer == civ);
        if treasury < -1.0
            && !hired
            && !self.campaigns.deserted.contains_key(&civ)
            && self.dice.campaigns.chance(0.2)
        {
            let until = self.year + 6;
            self.campaigns.deserted.insert(civ, until);
            if self.said(told::DESERT, civ, 30) {
                let texts = vec![
                    format!(
                        "The pay of *{name}* ran out, and its soldiers drifted home by the thousand."
                    ),
                    format!("Unpaid and hungry, the army of *{name}* deserted."),
                    format!("*{name}* could not feed or pay its army, and the men walked away."),
                ];
                self.camp_why(
                    event::WAR,
                    &[civ],
                    home,
                    false,
                    texts,
                    0,
                    "the treasury could not pay the soldiers",
                );
            }
        }
        let coast = self.world.regions[home as usize].coast;
        if self.civ(civ).age < age::SAIL || !coast || weariness < 0.5 || treasury > 0.0 {
            return;
        }
        if !self.dice.campaigns.chance(0.05) {
            return;
        }
        let Some(&enemy) = self.wars_of(civ).first() else {
            return;
        };
        let key = pair(civ, enemy);
        self.civ_mut(civ).weariness = (weariness - 0.25).max(0.0);
        let c = self.civ_mut(civ);
        c.stability = (c.stability - 0.1).max(0.0);
        if self.said(told::MUTINY, civ, 40) {
            let e = self.name(enemy);
            let texts = vec![
                format!("The sailors of *{name}* mutinied over pay, and the war with *{e}* ended."),
                format!(
                    "The fleet of *{name}* refused to sail, and *{name}* made peace with *{e}*."
                ),
            ];
            self.camp_why(
                event::WAR,
                &[civ, enemy],
                home,
                false,
                texts,
                0,
                "the treasury could not pay the sailors",
            );
        }
        self.make_peace(key);
    }

    /// 44: a traitor opens the gate of a walled town, while towns still have gates.
    fn open_gate(&mut self, winner: u16, loser: u16) {
        let era = self.civ(winner).age;
        if !(age::ANCIENT..age::INDUSTRIAL).contains(&era) || !self.dice.campaigns.chance(0.012) {
            return;
        }
        let capital = self.civ(loser).capital;
        let gate = self.settlements_of(loser).into_iter().find(|&town| {
            let settlement = &self.settlements[town as usize];
            let land = &self.world.regions[settlement.region as usize];
            town != capital
                && settlement.size >= size::WALLED_TOWN
                && land
                    .neighbors
                    .iter()
                    .any(|&n| self.owner[n as usize] == winner)
        });
        let Some(town) = gate else { return };
        let region = self.settlements[town as usize].region;
        let place = self.settlements[town as usize].name.clone();
        let (w, l) = (self.name(winner), self.name(loser));
        let how = match self.dice.campaigns.below(3) {
            0 => format!("A traitor opened the gate of *{place}*, and *{w}* took it from *{l}*."),
            1 => format!("Spies of *{w}* bribed the guards, and *{place}* fell in a night."),
            _ => format!("*{place}* fell to *{w}* with no siege: a gate was left unbarred."),
        };
        let key = pair(winner, loser);
        let side = usize::from(key.1 == winner);
        if let Some(war) = self.pacts.get_mut(&key).and_then(|pact| pact.war.as_mut()) {
            war.taken[side] += 1;
        }
        self.civ_mut(loser).weariness += 0.05;
        self.capture(region, winner, loser, Some(how));
    }

    /// 57: a fleet shuts the harbors of an enemy, and its coast goes hungry.
    fn blockade(&mut self, by: u16, civ: u16) {
        let home = self.civ(civ).home;
        if self.civ(by).age < age::SAIL
            || !self.world.regions[home as usize].coast
            || !self.world.regions[self.civ(by).home as usize].coast
            || self.campaigns.blockades.contains_key(&civ)
            || self.strength(by) < 0.8 * self.strength(civ)
            || !self.dice.campaigns.chance(0.1)
        {
            return;
        }
        let until = self.year + self.dice.campaigns.between(3, 8);
        self.campaigns.blockades.insert(civ, (by, until));
        if self.said(told::BLOCKADE, civ, 30) {
            let (b, c) = (self.name(by), self.name(civ));
            let texts = vec![
                format!(
                    "The fleet of *{b}* closed the harbors of *{c}*, and its ports began to starve."
                ),
                format!("*{b}* blockaded the coast of *{c}*, and grain stopped coming in by sea."),
                format!("Ships of *{b}* cut *{c}* off from the sea, and the price of bread rose."),
            ];
            self.camp_why(
                event::WAR,
                &[by, civ],
                home,
                false,
                texts,
                0,
                "a war fought at sea",
            );
        }
    }

    /// Guerrillas wear out the holder of rough land, and sometimes win it back.
    fn harry_the_winners(&mut self) {
        let regions: Vec<u16> = self.campaigns.guerrillas.keys().copied().collect();
        for region in regions {
            self.people[region as usize] *= 0.99;
            if !self.dice.campaigns.chance(0.05) {
                continue;
            }
            let Some(g) = self.campaigns.guerrillas.remove(&region) else {
                continue;
            };
            if !self.is_alive(g.loser) || self.civ(g.loser).stage == stage::TRIBE {
                continue;
            }
            self.give(region, g.loser);
            if self.said(told::GUERRILLA, g.holder, 30) {
                let (h, l, place) = (
                    self.name(g.holder),
                    self.name(g.loser),
                    self.region_name(region).to_owned(),
                );
                let texts = vec![
                    format!(
                        "Guerrillas drove the garrison of *{h}* out of {place}, and *{l}* had it back."
                    ),
                    format!("*{h}* never pacified {place}: hidden fighters of *{l}* retook it."),
                    format!(
                        "The hills of {place} would not stay conquered, and *{h}* gave them up to *{l}*."
                    ),
                ];
                self.camp_why(
                    event::WAR,
                    &[g.holder, g.loser],
                    region,
                    false,
                    texts,
                    0,
                    "the conquered people never accepted the new rule",
                );
            }
        }
    }

    // ---- Peace and the giants ----

    /// Remembers how the war that just ended went, for the conference that may follow.
    pub fn note_peace(&mut self, winner: u16, loser: u16, gained: u32, years: i32) {
        let goal = self
            .campaigns
            .goals
            .remove(&pair(winner, loser))
            .unwrap_or(goal::BORDER);
        self.campaigns.last_peace = Some((winner, loser, gained, years, goal));
    }

    /// 50: a third power hosts the peace and several border lands change hands at once.
    pub fn hold_conference(&mut self) {
        let Some((w, l, gained, years, _)) = self.campaigns.last_peace.take() else {
            return;
        };
        if gained < 3 || years < 6 || !self.is_realm(w) || !self.is_realm(l) {
            return;
        }
        if self.civ(w).age.min(self.civ(l).age) < age::MEDIEVAL {
            return;
        }
        let host = self
            .contacts_of(w)
            .into_iter()
            .filter(|&m| m != l && self.is_realm(m) && self.civ(m).stage >= stage::KINGDOM)
            .filter(|&m| self.contacts_of(l).contains(&m))
            .filter(|&m| {
                self.status_between(m, w) != status::WAR && self.status_between(m, l) != status::WAR
            })
            .max_by(|&x, &y| {
                let (sx, sy) = (self.strength(x), self.strength(y));
                sx.total_cmp(&sy).then(y.cmp(&x))
            });
        let Some(host) = host else { return };
        if !self.dice.campaigns.chance(0.45) {
            return;
        }
        let border = |history: &History, region: u16, to: u16| {
            let land = &history.world.regions[region as usize];
            history.settled[region as usize] == 0
                && land
                    .neighbors
                    .iter()
                    .any(|&n| history.owner[n as usize] == to)
        };
        let gains: Vec<u16> = self
            .regions_of(l)
            .into_iter()
            .filter(|&r| border(self, r, w))
            .take(3)
            .collect();
        let back: Vec<u16> = self
            .regions_of(w)
            .into_iter()
            .filter(|&r| border(self, r, l) && self.ruin[r as usize] > 0.3)
            .take(2)
            .collect();
        if gains.len() + back.len() < 2 || self.regions_of(l).len() <= gains.len() + 2 {
            return;
        }
        for &region in &gains {
            self.give(region, w);
        }
        for &region in &back {
            self.give(region, l);
        }
        let key = pair(w, l);
        if let Some(pact) = self.pacts.get_mut(&key) {
            pact.truce += 15;
        }
        for id in [w, l] {
            let civ = self.civ_mut(id);
            civ.weariness = (civ.weariness - 0.1).max(0.0);
        }
        if !self.said(told::CONFERENCE, host, 40) {
            return;
        }
        let capital = self.civ(host).capital;
        let seat = if capital == 0 {
            self.region_name(self.civ(host).home).to_owned()
        } else {
            self.settlements[capital as usize].name.clone()
        };
        let (a, b, h) = (self.name(w), self.name(l), self.name(host));
        let focus = self.civ(host).home;
        let texts = vec![
            format!(
                "At *{seat}*, *{h}* hosted the peace and redrew the borders of *{a}* and *{b}*."
            ),
            format!("Envoys met at *{seat}* and drew a new line between *{a}* and *{b}*."),
            format!(
                "*{h}* brought *{a}* and *{b}* to a table at *{seat}*, and several border lands changed hands."
            ),
        ];
        self.camp_why(
            event::DIPLOMACY,
            &[host, w, l],
            focus,
            false,
            texts,
            0,
            "both sides were ready to end the war",
        );
    }

    /// 49: a small realm between two giants lives on, because neither will let the other have it.
    fn look_for_buffers(&mut self) {
        for id in self.realms() {
            if (self.year + i32::from(id)) % 10 != 0 || !self.is_alive(id) {
                continue;
            }
            let small = self.civ(id);
            let held = self.campaigns.buffers.contains_key(&id);
            let giants: Vec<u16> = self
                .contacts_of(id)
                .into_iter()
                .filter(|&g| {
                    self.is_realm(g)
                        && self.civ(g).regions >= 30
                        && self.civ(g).regions >= 3 * small.regions
                })
                .collect();
            let apart = giants.iter().enumerate().find_map(|(i, &a)| {
                giants[i + 1..].iter().find_map(|&b| {
                    let near = self.contacts_of(a).contains(&b);
                    let hostile = self.status_between(a, b) == status::RIVAL;
                    (self.status_between(a, b) != status::ALLIED && (!near || hostile))
                        .then_some((a, b))
                })
            });
            match apart {
                Some(ends) if !held && small.regions <= 14 => {
                    self.campaigns.buffers.insert(id, ends);
                    if self.said(told::BUFFER, id, 60) {
                        let (s, a, b) = (self.name(id), self.name(ends.0), self.name(ends.1));
                        let home = self.civ(id).home;
                        let texts = vec![
                            format!(
                                "*{s}* lived on between *{a}* and *{b}*, which each preferred it free."
                            ),
                            format!(
                                "Neither *{a}* nor *{b}* would let the other have *{s}*, and so it stayed free."
                            ),
                        ];
                        self.camp_why(
                            event::DIPLOMACY,
                            &[id, ends.0, ends.1],
                            home,
                            false,
                            texts,
                            0,
                            "two strong neighbors each feared the other",
                        );
                    }
                }
                None if held => {
                    self.campaigns.buffers.remove(&id);
                }
                _ => {}
            }
        }
    }

    /// 41: a rival pays a small neighbor of its enemy to make trouble.
    fn look_for_proxies(&mut self) {
        let rivals: Vec<(u16, u16)> = self
            .pacts
            .iter()
            .filter(|(_, pact)| pact.status == status::RIVAL && pact.war.is_none())
            .map(|(&key, _)| key)
            .collect();
        for key in rivals {
            let (patron, target) = if self.dice.campaigns.chance(0.5) {
                key
            } else {
                (key.1, key.0)
            };
            if !self.is_realm(patron)
                || !self.is_realm(target)
                || self.civ(patron).regions < 20
                || self.civ(patron).treasury < 0.2
                || !self.dice.campaigns.chance(0.06)
            {
                continue;
            }
            let theirs = self.strength(target);
            let proxy = self.contacts_of(target).into_iter().find(|&p| {
                p != patron
                    && self.is_realm(p)
                    && !self.campaigns.proxies.contains_key(&p)
                    && self.strength(p) < 0.6 * theirs
                    && self.status_between(p, target) != status::ALLIED
                    && self.wars_of(p).is_empty()
                    && self.year >= self.pacts[&pair(p, target)].truce
            });
            let Some(proxy) = proxy else { continue };
            let until = self.year + 12;
            self.campaigns.proxies.insert(proxy, (patron, until));
            self.plant_plan(proxy, plan::CONQUER, target, 12);
            self.spend(patron, -0.25);
            if self.said(told::PROXY, patron, 40) {
                let (a, p, t) = (self.name(patron), self.name(proxy), self.name(target));
                let home = self.civ(proxy).home;
                let texts = vec![
                    format!("*{a}* paid *{p}* to trouble *{t}*, and kept its own hands clean."),
                    format!("Gold from *{a}* put *{p}* up to a war against *{t}*."),
                ];
                self.camp_why(
                    event::DIPLOMACY,
                    &[patron, proxy, target],
                    home,
                    false,
                    texts,
                    0,
                    "a realm that wanted a war without fighting",
                );
            }
        }
    }

    // ---- The sea ----

    fn lanes(&self) -> Vec<u16> {
        self.routes
            .routes
            .iter()
            .filter(|route| {
                route.kind == crate::contract::route_kind::SEA
                    && route.closed_year.is_none()
                    && route.id != 0
            })
            .map(|route| route.id)
            .collect()
    }

    /// How close a sea lane comes to a region, in cells.
    fn lane_distance(&self, lane: u16, region: u16) -> f64 {
        let land = &self.world.regions[region as usize];
        let points = &self.routes.routes[lane as usize].points;
        points
            .windows(2)
            .step_by(4)
            .map(|p| {
                let dx = crate::plates::across(f64::from(land.x), f64::from(p[0]));
                let dy = f64::from(land.y) - f64::from(p[1]);
                (dx * dx + dy * dy).sqrt()
            })
            .fold(f64::MAX, f64::min)
    }

    fn lane_civs(&self, lane: u16) -> Vec<u16> {
        let route = &self.routes.routes[lane as usize];
        let mut civs: Vec<u16> = [route.from, route.to]
            .iter()
            .map(|&s| self.settlements[s as usize].civ)
            .filter(|&c| self.is_realm(c))
            .collect();
        civs.dedup();
        civs
    }

    /// 55: pirates settle on a lonely coast beside the sea lanes.
    fn look_for_havens(&mut self) {
        if self.campaigns.havens.len() >= 3 || !self.dice.campaigns.chance(0.5) {
            return;
        }
        let lanes = self.lanes();
        if lanes.is_empty() {
            return;
        }
        let lonely: Vec<u16> = (1..self.owner.len() as u16)
            .filter(|&r| {
                let land = &self.world.regions[r as usize];
                self.owner[r as usize] == 0
                    && land.coast
                    && self.settled[r as usize] == 0
                    && land.neighbors.iter().all(|&n| self.owner[n as usize] == 0)
                    && !self.campaigns.havens.iter().any(|h| h.region == r)
                    && lanes.iter().any(|&lane| self.lane_distance(lane, r) < 45.0)
            })
            .take(24)
            .collect();
        if lonely.is_empty() {
            return;
        }
        let region = *self.dice.campaigns.pick(&lonely);
        self.campaigns.havens.push(Haven {
            region,
            since: self.year,
            raids: 0,
            charter: 0,
            enemy: 0,
            until: 0,
        });
    }

    fn charter_holds(&self, haven: &Haven) -> bool {
        self.year < haven.until
            && self.is_realm(haven.charter)
            && self.is_realm(haven.enemy)
            && self.status_between(haven.charter, haven.enemy) == status::WAR
    }

    /// 63: a king at war gives the pirates a charter against his enemy.
    fn look_for_charters(&mut self) {
        for index in 0..self.campaigns.havens.len() {
            let region = self.campaigns.havens[index].region;
            if self.charter_holds(&self.campaigns.havens[index]) {
                continue;
            }
            let patron = self.realms().into_iter().find(|&id| {
                self.civ(id).age >= age::SAIL
                    && !self.wars_of(id).is_empty()
                    && self.distance(self.civ(id).home, region) < 250.0
            });
            let Some(patron) = patron else { continue };
            let Some(&enemy) = self.wars_of(patron).first() else {
                continue;
            };
            if !self.dice.campaigns.chance(0.2) {
                continue;
            }
            let until = self.year + self.dice.campaigns.between(8, 14);
            let haven = &mut self.campaigns.havens[index];
            (haven.charter, haven.enemy, haven.until) = (patron, enemy, until);
            if self.said(told::CHARTER, patron, 40) {
                let (a, b, place) = (
                    self.name(patron),
                    self.name(enemy),
                    self.region_name(region).to_owned(),
                );
                let texts = vec![
                    format!("*{a}* gave the corsairs of {place} a royal charter to prey on *{b}*."),
                    format!(
                        "Privateers sailed out of {place} with a letter from *{a}* against *{b}*."
                    ),
                ];
                self.camp_why(
                    event::ECONOMY,
                    &[patron, enemy],
                    region,
                    false,
                    texts,
                    0,
                    "a war fought by hired raiders at sea",
                );
            }
        }
    }

    /// 54: pirates raid the lanes. 55: strong sea powers burn their nests.
    /// 69: rivals race to build ships. 73: treasure fleets sail. 75: straits are tolled.
    fn keep_the_sea(&mut self) {
        self.campaigns
            .havens
            .retain(|h| self.owner[h.region as usize] == 0);
        for index in 0..self.campaigns.havens.len() {
            self.raid(index);
        }
        self.burn_nests();
        self.sail_treasure();
        self.run_races();
        self.toll_straits();
        let dead: Vec<u16> = self
            .campaigns
            .plunder
            .keys()
            .copied()
            .filter(|&c| !self.is_alive(c))
            .collect();
        for civ in dead {
            self.campaigns.plunder.remove(&civ);
        }
    }

    fn raid(&mut self, index: usize) {
        if !self.dice.campaigns.chance(0.07) {
            return;
        }
        let haven = &self.campaigns.havens[index];
        let (region, charter_ok) = (haven.region, self.charter_holds(haven));
        let (charter, enemy) = (haven.charter, haven.enemy);
        let near: Vec<u16> = self
            .lanes()
            .into_iter()
            .filter(|&lane| self.lane_distance(lane, region) < 50.0)
            .filter(|&lane| !charter_ok || self.lane_civs(lane).contains(&enemy))
            .collect();
        if near.is_empty() {
            return;
        }
        let lane = *self.dice.campaigns.pick(&near);
        let victims: Vec<u16> = self
            .lane_civs(lane)
            .into_iter()
            .filter(|&c| c != charter)
            .collect();
        let Some(&first) = victims.first() else {
            return;
        };
        let until = self.year + 5;
        for &victim in &victims {
            self.spend(victim, -0.12);
            self.campaigns.plunder.insert(victim, until);
        }
        if charter_ok {
            self.spend(charter, 0.15);
        }
        let raids = self.campaigns.havens[index].raids;
        self.campaigns.havens[index].raids += 1;
        let place = self.region_name(region).to_owned();
        let v = self.name(first);
        if raids == 0 {
            let texts = vec![
                format!("Corsairs made a nest at {place} and began to raid the sea lane of *{v}*."),
                format!("Pirates settled at {place} and fell on the merchant ships of *{v}*."),
            ];
            self.said(told::PIRATES, first, 0);
            self.camp_why(
                event::ECONOMY,
                &[first],
                region,
                false,
                texts,
                0,
                "rich ships on a sea lane close by",
            );
        } else if self.said(told::PIRATES, first, 25) {
            let texts = vec![
                format!("Corsairs out of {place} took a rich cargo bound for *{v}*."),
                format!("The merchants of *{v}* lost ships to the pirates of {place}."),
                format!("Pirates from {place} preyed on the shipping of *{v}* again."),
            ];
            self.camp_why(
                event::ECONOMY,
                &[first],
                region,
                false,
                texts,
                0,
                "rich ships on a sea lane close by",
            );
        }
    }

    fn burn_nests(&mut self) {
        let year = self.year;
        let mut index = 0;
        while index < self.campaigns.havens.len() {
            let (region, since) = (
                self.campaigns.havens[index].region,
                self.campaigns.havens[index].since,
            );
            if year - since < 20 || (year + index as i32) % 5 != 0 {
                index += 1;
                continue;
            }
            let ruler = self.realms().into_iter().find(|&id| {
                self.civ(id).age >= age::SAIL && self.distance(self.civ(id).home, region) < 120.0
            });
            match ruler {
                Some(id) if self.dice.campaigns.chance(0.1) => {
                    self.campaigns.havens.remove(index);
                    let (a, place) = (self.name(id), self.region_name(region).to_owned());
                    let texts = vec![
                        format!("*{a}* sent a fleet to burn the pirate nest at {place}."),
                        format!("The corsairs of {place} were hunted down by the ships of *{a}*."),
                    ];
                    self.camp_why(
                        event::ECONOMY,
                        &[id],
                        region,
                        false,
                        texts,
                        0,
                        "the pirates were costing too much trade",
                    );
                }
                _ => index += 1,
            }
        }
    }

    /// 73: realms with colonies send home a treasure fleet, and others try to take it.
    fn sail_treasure(&mut self) {
        for mother in self.realms() {
            let c = self.civ(mother);
            if c.age < age::SAIL || !self.dice.campaigns.chance(0.06) {
                continue;
            }
            let colonies = self.alive.iter().any(|&id| self.civ(id).overlord == mother);
            if !colonies {
                continue;
            }
            let rival = self
                .wars_of(mother)
                .into_iter()
                .find(|&e| self.is_realm(e) && self.civ(e).age >= age::SAIL);
            let charter = self
                .campaigns
                .havens
                .iter()
                .find(|h| h.enemy == mother && self.charter_holds(h));
            let pirates = !self.campaigns.havens.is_empty();
            let raider = match (charter.map(|h| h.charter), rival, pirates) {
                (Some(king), _, _) => Some(king),
                (None, Some(enemy), _) if self.dice.campaigns.chance(0.35) => Some(enemy),
                (None, None, true) if self.dice.campaigns.chance(0.3) => Some(0),
                _ => None,
            };
            let name = self.name(mother);
            let home = self.civ(mother).home;
            if let Some(raider) = raider {
                self.spend(mother, -0.3);
                let mut civs = vec![mother];
                if raider != 0 {
                    self.spend(raider, 0.6);
                    civs.push(raider);
                }
                let by = if raider == 0 {
                    String::new()
                } else {
                    self.name(raider)
                };
                if self.said(told::FLEET, mother, 30) {
                    let texts = if raider == 0 {
                        vec![
                            format!(
                                "Corsairs took the treasure fleet of *{name}*, and a year of colonial silver was gone."
                            ),
                            format!(
                                "The silver ships of *{name}* never reached home: pirates had them."
                            ),
                        ]
                    } else {
                        vec![
                            format!(
                                "*{by}* captured the treasure fleet of *{name}*, laden with colonial silver."
                            ),
                            format!("The silver ships of *{name}* fell to the fleet of *{by}*."),
                        ]
                    };
                    self.camp_why(
                        event::ECONOMY,
                        &civs,
                        home,
                        raider != 0,
                        texts,
                        0,
                        "a rich fleet at sea in wartime",
                    );
                }
            } else {
                self.spend(mother, 0.5);
                if self.dice.campaigns.chance(0.25) && self.said(told::FLEET, mother, 40) {
                    let texts = vec![
                        format!(
                            "The treasure fleet of *{name}* came home heavy with colonial silver."
                        ),
                        format!(
                            "Ships from the colonies of *{name}* unloaded a year of silver and spice."
                        ),
                    ];
                    self.camp_why(
                        event::ECONOMY,
                        &[mother],
                        home,
                        false,
                        texts,
                        0,
                        "silver from the colonies",
                    );
                }
            }
        }
    }

    /// 69: two rival coastal powers spend on ships and swing between fear and pride.
    fn look_for_races(&mut self) {
        let rivals: Vec<(u16, u16)> = self
            .pacts
            .iter()
            .filter(|(key, pact)| {
                pact.status == status::RIVAL && !self.campaigns.races.contains_key(key)
            })
            .map(|(&key, _)| key)
            .collect();
        for key in rivals {
            let sailors = |id: u16| {
                self.is_realm(id)
                    && self.civ(id).age >= age::SAIL
                    && self.world.regions[self.civ(id).home as usize].coast
            };
            if !sailors(key.0) || !sailors(key.1) || !self.dice.campaigns.chance(0.1) {
                continue;
            }
            let until = self.year + self.dice.campaigns.between(12, 20);
            self.campaigns.races.insert(key, until);
            if self.said(told::RACE, key.0, 40) {
                let (a, b) = (self.name(key.0), self.name(key.1));
                let home = self.civ(key.0).home;
                let texts = vec![
                    format!(
                        "*{a}* and *{b}* raced to build bigger fleets, and the shipyards never slept."
                    ),
                    format!("Each new ship of *{a}* was answered by two from *{b}*."),
                    format!(
                        "A race for ships began between *{a}* and *{b}*, and both treasuries felt it."
                    ),
                ];
                self.camp_why(
                    event::DIPLOMACY,
                    &[key.0, key.1],
                    home,
                    false,
                    texts,
                    0,
                    "fear of the rival navy",
                );
            }
        }
    }

    fn run_races(&mut self) {
        let races: Vec<((u16, u16), i32)> =
            self.campaigns.races.iter().map(|(&k, &v)| (k, v)).collect();
        for (key, until) in races {
            self.spend(key.0, -0.04);
            self.spend(key.1, -0.04);
            if self.year + 1 < until {
                continue;
            }
            let (win, lose) = if self.civ(key.0).wealth >= self.civ(key.1).wealth {
                key
            } else {
                (key.1, key.0)
            };
            let c = self.civ_mut(lose);
            c.stability = (c.stability - 0.03).max(0.0);
            if self.dice.campaigns.chance(0.5) && self.said(told::RACE, win, 40) {
                let (a, b, home) = (self.name(win), self.name(lose), self.civ(win).home);
                let texts = vec![
                    format!("*{a}* outbuilt *{b}* in the race for ships, and *{b}* gave up."),
                    format!(
                        "*{b}* could not pay for more ships, and the race with *{a}* was lost."
                    ),
                ];
                self.camp_why(
                    event::DIPLOMACY,
                    &[win, lose],
                    home,
                    false,
                    texts,
                    0,
                    "the treasury could not keep up",
                );
            }
        }
    }

    /// 75: the owner of one shore of a narrow sea charges the other for passing.
    fn look_for_straits(&mut self) {
        if self.campaigns.straits.len() >= 3 {
            return;
        }
        for region in 1..self.owner.len() as u16 {
            let holder = self.owner[region as usize];
            if !self.is_realm(holder) || self.civ(holder).age < age::SAIL {
                continue;
            }
            let land = &self.world.regions[region as usize];
            for &far in &land.sea_links {
                let payer = self.owner[far as usize];
                let other = &self.world.regions[far as usize];
                let busy = |id: u16| {
                    self.campaigns
                        .straits
                        .iter()
                        .any(|s| s.holder == id || s.payer == id)
                };
                if payer == holder
                    || !self.is_realm(payer)
                    || self.civ(payer).age < age::SAIL
                    || other.landmass == land.landmass
                    || self.distance(region, far) > 40.0
                    || busy(holder)
                    || busy(payer)
                    || self.civ(holder).regions < self.civ(payer).regions
                    || !self.dice.campaigns.chance(0.08)
                {
                    continue;
                }
                let until = self.year + self.dice.campaigns.between(15, 30);
                self.campaigns.straits.push(Strait {
                    holder,
                    payer,
                    shore: region,
                    far_shore: far,
                    until,
                });
                if self.said(told::STRAIT, holder, 40) {
                    let (a, b, place) = (
                        self.name(holder),
                        self.name(payer),
                        self.region_name(region).to_owned(),
                    );
                    let texts = vec![
                        format!(
                            "*{a}* began to charge every ship through the strait at {place}, and *{b}* called it theft."
                        ),
                        format!(
                            "*{a}* set a toll on the narrow sea at {place}, and *{b}* refused to pay."
                        ),
                        format!("The strait at {place} became a quarrel between *{a}* and *{b}*."),
                    ];
                    self.camp_why(
                        event::DIPLOMACY,
                        &[holder, payer],
                        region,
                        false,
                        texts,
                        0,
                        "a toll on a busy strait",
                    );
                }
                return;
            }
        }
    }

    fn toll_straits(&mut self) {
        let year = self.year;
        let straits = std::mem::take(&mut self.campaigns.straits);
        for strait in straits {
            let holds = self.owner[strait.shore as usize] == strait.holder
                && self.owner[strait.far_shore as usize] == strait.payer
                && self.is_realm(strait.holder)
                && self.is_realm(strait.payer);
            if !holds || year >= strait.until {
                continue;
            }
            self.spend(strait.holder, 0.04);
            self.spend(strait.payer, -0.03);
            if let Some(pact) = self.pacts.get_mut(&pair(strait.holder, strait.payer)) {
                pact.warmth = (pact.warmth - 0.01).max(-1.0);
            }
            self.campaigns.straits.push(strait);
        }
    }

    // ---- What it all does to a realm ----

    pub fn campaigns_effect(&self, civ: u16) -> Effect {
        let c = &self.campaigns;
        let year = self.year;
        let mut effect = Effect::NONE;
        if c.companies.iter().any(|co| co.employer == civ) {
            effect.arms *= 1.12;
        }
        if c.levy.contains_key(&civ) {
            effect.arms *= 1.1;
        }
        if c.deserted.contains_key(&civ) {
            effect.arms *= 0.9;
        }
        if c.proxies.contains_key(&civ) {
            effect.temper += 0.2;
            effect.arms *= 1.1;
        }
        if c.plunder.contains_key(&civ) {
            effect.wealth *= 0.94;
        }
        if c.blockades.contains_key(&civ) {
            effect.wealth *= 0.85;
            effect.stability -= 0.04;
        }
        if c.buffers.contains_key(&civ) {
            effect.stability += 0.03;
        }
        for (&(a, b), &until) in &c.races {
            if (a == civ || b == civ) && year < until {
                effect.wealth *= 0.97;
                effect.temper += 0.05;
                effect.arms *= 1.04;
            }
        }
        for strait in &c.straits {
            if strait.holder == civ {
                effect.wealth *= 1.02;
            } else if strait.payer == civ {
                effect.wealth *= 0.96;
                effect.temper += 0.08;
            }
        }
        effect
    }

    /// 33: the farms of a realm that has called up its men give less. 34: so does land at war
    /// in the hills. 57: a blockade hungers the coast.
    pub fn campaigns_food(&self, region: u16) -> f64 {
        let c = &self.campaigns;
        let mut food = 1.0;
        let owner = self.owner[region as usize];
        if owner != 0 {
            if c.levy.contains_key(&owner) {
                food *= 0.93;
            }
            if c.blockades.contains_key(&owner) && self.world.regions[region as usize].coast {
                food *= 0.88;
            }
        }
        if c.guerrillas.contains_key(&region) {
            food *= 0.9;
        }
        food
    }
}

// ---- Why wars start, and how they end ----

impl History {
    /// Picks the aim of a new war and remembers it until the peace.
    pub fn note_war(&mut self, attacker: u16, defender: u16, focus: u16) -> u8 {
        let (fa, fd) = (self.civ(attacker).faith, self.civ(defender).faith);
        let dry = self
            .regions_of(attacker)
            .iter()
            .filter(|&&r| self.drought[r as usize] > 0)
            .count();
        let hungry =
            dry * 4 > self.civ(attacker).regions as usize || self.civ(attacker).treasury < -0.5;
        let goal = if self.grudge_against(attacker, defender).is_some() {
            goal::GRUDGE
        } else if hungry && self.dice.campaigns.chance(0.6) {
            goal::FAMINE
        } else if fa != 0 && fd != 0 && fa != fd && self.dice.campaigns.chance(0.3) {
            goal::HOLY
        } else if !self.goods_of(focus).is_empty() && self.dice.campaigns.chance(0.4) {
            goal::TRADE
        } else {
            goal::BORDER
        };
        self.campaigns.goals.insert(pair(attacker, defender), goal);
        goal
    }

    /// The earlier event behind a war and a few words on why it began.
    pub fn war_cause(&self, goal: u8, attacker: u16) -> (u32, &'static str) {
        match goal {
            goal::GRUDGE => (
                self.trace_of(trace::LOST_CAPITAL, u32::from(attacker), 90),
                "revenge for a lost capital",
            ),
            goal::FAMINE => (
                self.trace_of(trace::HUNGER, u32::from(attacker), 12),
                "hunger at home",
            ),
            goal::HOLY => (0, "a quarrel between faiths"),
            goal::TRADE => (0, "a struggle over trade goods"),
            _ => (0, "a dispute over the border"),
        }
    }

    /// The declaration of war, which says what it is for.
    pub fn goal_line(
        &mut self,
        goal: u8,
        attacker: u16,
        defender: u16,
        focus: u16,
        war: &str,
    ) -> String {
        let (a, d) = (self.name(attacker), self.name(defender));
        let p = self.region_name(focus).to_owned();
        let w = war;
        let options = match goal {
            goal::GRUDGE => {
                let t = self.grudge_against(attacker, defender).unwrap_or_default();
                [
                    format!("*{a}* declared war on *{d}* to avenge the fall of *{t}*."),
                    format!("*{a}* marched on *{d}* to take revenge for *{t}*."),
                    format!("*{a}* never forgave the loss of *{t}*, and the {w} began."),
                ]
            }
            goal::FAMINE => [
                format!("Famine drove *{a}* to raid the granaries of *{d}* around {p}."),
                format!("*{a}* went to war with *{d}* to feed its hungry people from {p}."),
                format!("Hungry *{a}* sent its host to take the harvest of {p} from *{d}*."),
            ],
            goal::HOLY => [
                format!("*{a}* called a holy war against the faith of *{d}*."),
                format!("*{a}* declared a holy war on *{d}*, and its priests blessed the host."),
                format!("The priests of *{a}* called for war on *{d}*, and the {w} began."),
            ],
            goal::TRADE => {
                let goods = self.goods_of(focus);
                let good = goods.first().cloned().unwrap_or_default().to_lowercase();
                [
                    format!("*{a}* went to war with *{d}* for the {good} of {p}."),
                    format!("*{a}* marched on *{d}* to seize the {good} of {p}."),
                    format!("*{a}* fought *{d}* over the {good} of {p}, and the {w} began."),
                ]
            }
            _ => [
                format!("*{a}* declared war on *{d}* over the border at {p}."),
                format!("*{a}* laid claim to {p}. *{d}* chose to fight."),
                format!("A border dispute at {p} grew into war between *{a}* and *{d}*."),
            ],
        };
        let text = self.dice.campaigns.pick(&options).clone();
        if text.chars().count() <= 120 {
            text
        } else {
            format!("*{a}* declared war on *{d}*.")
        }
    }

    /// The terms of a peace follow how the war went: a vassal, a cession, tribute or nothing.
    pub fn settle_terms(&mut self) {
        let Some((w, l, gained, years, goal)) = self.campaigns.last_peace else {
            return;
        };
        if !self.is_realm(w) || !self.is_realm(l) {
            return;
        }
        let peace = self.trace_of(trace::DEFEAT, u32::from(l), 2);
        let (a, b) = (self.name(w), self.name(l));
        let home = self.civ(l).home;
        if gained < 3 {
            // Neither side won. Both walk away.
            if years >= 3 && self.said(told::TERMS, w, 40) {
                let texts = vec![
                    format!("*{a}* and *{b}* made a white peace, and neither gave up an acre."),
                    format!("The war ended with *{a}* and *{b}* where they began."),
                ];
                self.camp_why(
                    event::DIPLOMACY,
                    &[w, l],
                    home,
                    false,
                    texts,
                    peace,
                    "the terms of the peace",
                );
            }
            return;
        }
        let ratio = self.strength(w) / self.strength(l).max(1.0);
        let free = |h: &History, id: u16| {
            h.civ(id).overlord == 0
                && !h.blocs.puppets.iter().any(|p| p.civ == id || p.lord == id)
                && !h.alive.iter().any(|&o| h.civ(o).overlord == id)
        };
        if ratio > 2.2
            && self.civ(l).regions >= 4
            && self.civ(w).stage >= stage::KINGDOM
            && free(self, w)
            && free(self, l)
            && self.dice.campaigns.chance(0.35)
        {
            let until = self.year + self.dice.campaigns.between(30, 60);
            self.civ_mut(l).overlord = w;
            self.blocs.puppets.push(Puppet {
                civ: l,
                lord: w,
                until,
            });
            if self.said(told::VASSAL, w, 40) {
                let texts = vec![
                    format!(
                        "*{b}* bent the knee to *{a}*, and agreed to pay tribute and follow it to war."
                    ),
                    format!("Beaten, *{b}* became a vassal of *{a}*."),
                    format!("*{a}* let *{b}* keep its crown, on terms of tribute and service."),
                ];
                self.camp_why(
                    event::DIPLOMACY,
                    &[w, l],
                    home,
                    false,
                    texts,
                    peace,
                    "the terms of the peace",
                );
            }
        } else if matches!(goal, goal::BORDER | goal::GRUDGE | goal::TRADE)
            && self.dice.campaigns.chance(0.5)
        {
            let lands: Vec<u16> = self
                .regions_of(l)
                .into_iter()
                .filter(|&r| {
                    let land = &self.world.regions[r as usize];
                    self.settled[r as usize] == 0
                        && land.neighbors.iter().any(|&n| self.owner[n as usize] == w)
                })
                .take(2)
                .collect();
            if lands.is_empty() || self.regions_of(l).len() <= lands.len() + 2 {
                return;
            }
            let place = self.region_name(lands[0]).to_owned();
            for &region in &lands {
                self.give(region, w);
            }
            if self.said(told::TERMS, l, 40) {
                let texts = vec![
                    format!("*{b}* ceded {place} to *{a}* to end the war."),
                    format!("In the peace, *{a}* kept {place} and *{b}* gave it up."),
                ];
                self.camp_why(
                    event::DIPLOMACY,
                    &[w, l],
                    lands[0],
                    false,
                    texts,
                    peace,
                    "the terms of the peace",
                );
            }
        } else {
            let until = self.year + self.dice.campaigns.between(10, 20);
            self.campaigns.tributes.insert((l, w), until);
            if self.said(told::TERMS, w, 40) {
                let texts = vec![
                    format!("*{b}* agreed to pay *{a}* a yearly tribute for peace."),
                    format!("*{a}* won tribute from *{b}* in the peace."),
                ];
                self.camp_why(
                    event::DIPLOMACY,
                    &[w, l],
                    home,
                    false,
                    texts,
                    peace,
                    "the terms of the peace",
                );
            }
        }
    }

    /// Tribute is paid. Vassals follow their lords into war.
    fn serve_lords(&mut self) {
        let tributes: Vec<(u16, u16)> = self.campaigns.tributes.keys().copied().collect();
        for (payer, taker) in tributes {
            self.spend(payer, -0.03);
            self.spend(taker, 0.03);
        }
        let vassals: Vec<(u16, u16)> = self.blocs.puppets.iter().map(|p| (p.civ, p.lord)).collect();
        for (vassal, lord) in vassals {
            if !self.is_realm(vassal) || !self.is_realm(lord) {
                continue;
            }
            self.spend(vassal, -0.03);
            self.spend(lord, 0.03);
            for enemy in self.wars_of(lord) {
                let key = pair(vassal, enemy);
                let ready = self.pacts.get(&key).is_some_and(|pact| {
                    pact.border > 0 && pact.war.is_none() && pact.status != status::ALLIED
                });
                if enemy == vassal || !ready || !self.dice.campaigns.chance(0.25) {
                    continue;
                }
                let name = self
                    .pacts
                    .get(&pair(lord, enemy))
                    .and_then(|pact| pact.war.as_ref())
                    .map_or_else(|| "Overlord's War".to_owned(), |war| war.name.clone());
                self.begin_war(vassal, enemy, name);
                if self.said(told::VASSAL, vassal, 40) {
                    let (v, l, e) = (self.name(vassal), self.name(lord), self.name(enemy));
                    let home = self.civ(vassal).home;
                    let texts = vec![
                        format!("*{v}* sent its levies to fight for *{l}* against *{e}*."),
                        format!("Bound by its oath, *{v}* followed *{l}* into war with *{e}*."),
                    ];
                    self.camp_why(
                        event::WAR,
                        &[vassal, lord, enemy],
                        home,
                        false,
                        texts,
                        0,
                        "an oath to its overlord",
                    );
                }
            }
        }
    }

    /// A realm's taste for war starts from its culture and follows its history: war hardens
    /// it, long peace calms it.
    fn cool_or_harden(&mut self) {
        for id in self.realms() {
            if self.campaigns.tempered.insert(id) {
                let bias = f64::from(self.civ(id).culture % 7) / 7.0 * 0.6 + 0.2;
                let civ = self.civ_mut(id);
                civ.temper = 0.6 * civ.temper + 0.4 * bias;
            }
            let at_war = !self.wars_of(id).is_empty();
            let civ = self.civ_mut(id);
            let step = if at_war { 0.0015 } else { -0.001 };
            civ.temper = (civ.temper + step).clamp(0.08, 0.95);
        }
    }
}
