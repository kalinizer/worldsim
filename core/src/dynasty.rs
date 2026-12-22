//! Rulers, their families, royal marriages and succession wars.
//!
//! Every realm has one living ruler. Hereditary realms keep a few kin as
//! persons (up to three children, plus the ruler's siblings), so the family
//! tree stays small. Elected realms swap rulers and houses every few years.

use std::collections::BTreeMap;

use crate::{
    contract::{START_YEAR, event, government, land_state, person_kind, stage, status},
    diplomacy::pair,
    effects::Effect,
    hash::StateHasher,
    history::{History, trace},
    plates::across,
};

/// No more events than this in one world, spread over the whole history.
const EVENT_CAP: u32 = 170;
/// Below this age a ruler counts as a child.
const CHILD: i32 = 16;
/// Royal unions in one world.
const MOST_UNIONS: u8 = 3;

#[derive(Clone, Copy)]
struct Traits {
    skill: f64,
    boldness: f64,
    mercy: f64,
}

/// Why a ruler's time ended.
#[derive(Clone, Copy, PartialEq)]
enum Cause {
    Age,
    War,
    Plague,
    Murder,
    Term,
}

/// The ruling family of one realm.
#[derive(Clone, Default)]
struct Court {
    house: String,
    /// Year the house first ruled.
    since: i32,
    ruler: u32,
    crowned: i32,
    /// Whether the crown passes to kin.
    dynastic: bool,
    /// Year an elected ruler steps down, or 0.
    term_end: i32,
    /// Person ruling while the ruler is a child, or 0.
    regent: u32,
    dispute: f64,
    dispute_from: i32,
    dispute_until: i32,
    start_regions: u32,
    peak: u32,
    peak_centre: (f64, f64),
    /// What the ruler is remembered for, as written in the person's note.
    byname: String,
    /// 0545: year a council stops ruling in place of a crowned ruler, or 0.
    council_until: i32,
    /// Whether the chronicle told of the council, so it also tells of its end.
    council_told: bool,
    /// Living children and siblings of the ruler.
    kin: Vec<u32>,
    /// Ids among `kin` who were born out of wedlock.
    illegitimate: Vec<u32>,
    /// Realms a ruler of this house married into, with the year.
    ties: Vec<(u16, i32)>,
    flag: u8,
}

/// A realm that ended: its kin may still become rulers of its heirs.
struct Fallen {
    civ: u16,
    year: i32,
    house: String,
    since: i32,
    kin: Vec<u32>,
}

/// What the story layer may read about a court. A copy, so reading it changes nothing.
pub struct CourtView {
    pub ruler: u32,
    pub regent: u32,
    pub disputed: bool,
    pub kin: Vec<u32>,
}

/// One ruler's time on the throne, kept so the genealogy can be read back later.
#[derive(Clone, Copy)]
pub struct Reign {
    /// Person id.
    pub person: u32,
    /// Year the ruler was crowned.
    pub crowned: i32,
    /// Year the reign ended, or 0 while it lasts.
    pub ended: i32,
}

#[derive(Default)]
pub struct DynastyState {
    courts: BTreeMap<u16, Court>,
    traits: BTreeMap<u32, Traits>,
    fallen: Vec<Fallen>,
    /// Heirs coming home from exile: the realm they will rule, with their house and its year.
    promised: BTreeMap<u16, (u32, String, i32)>,
    /// 0458: the house and the name without its number of every ruler crowned in a realm, oldest first.
    crowned: BTreeMap<u16, Vec<(String, String)>>,
    /// Every reign of every realm, oldest first. Kept after a house falls.
    reigns: BTreeMap<u16, Vec<Reign>>,
    unions: u8,
    spoken: u32,
}

impl DynastyState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        hasher.u32(self.spoken);
        hasher.bytes(&[self.unions]);
        for (&id, court) in &self.courts {
            hasher.u16(id);
            hasher.str(&court.house);
            hasher.i32(court.since);
            hasher.u32(court.ruler);
            hasher.i32(court.crowned);
            hasher.bytes(&[u8::from(court.dynastic), court.flag]);
            hasher.i32(court.term_end);
            hasher.u32(court.regent);
            hasher.f64(court.dispute);
            hasher.i32(court.dispute_from);
            hasher.i32(court.dispute_until);
            hasher.u32(court.start_regions);
            hasher.u32(court.peak);
            hasher.f64(court.peak_centre.0);
            hasher.f64(court.peak_centre.1);
            hasher.str(&court.byname);
            hasher.i32(court.council_until);
            hasher.bytes(&[u8::from(court.council_told)]);
            for &kin in &court.kin {
                hasher.u32(kin);
            }
            for &kin in &court.illegitimate {
                hasher.u32(kin);
            }
            for &(civ, year) in &court.ties {
                hasher.u16(civ);
                hasher.i32(year);
            }
        }
        for (&id, traits) in &self.traits {
            hasher.u32(id);
            hasher.f64(traits.skill);
            hasher.f64(traits.boldness);
            hasher.f64(traits.mercy);
        }
        for fallen in &self.fallen {
            hasher.u16(fallen.civ);
            hasher.i32(fallen.year);
            hasher.str(&fallen.house);
            hasher.i32(fallen.since);
            for &kin in &fallen.kin {
                hasher.u32(kin);
            }
        }
        for (&civ, names) in &self.crowned {
            hasher.u16(civ);
            for (house, name) in names {
                hasher.str(house);
                hasher.str(name);
            }
        }
        for (&civ, (person, house, since)) in &self.promised {
            hasher.u16(civ);
            hasher.u32(*person);
            hasher.str(house);
            hasher.i32(*since);
        }
        for (&civ, reigns) in &self.reigns {
            hasher.u16(civ);
            for reign in reigns {
                hasher.u32(reign.person);
                hasher.i32(reign.crowned);
                hasher.i32(reign.ended);
            }
        }
    }

    /// A realm's reigns, oldest first.
    pub fn reigns_of(&self, civ: u16) -> &[Reign] {
        self.reigns.get(&civ).map_or(&[], Vec::as_slice)
    }
}

/// What one pass over the map says about every civ.
struct Scan {
    regions: Vec<u32>,
    plague: Vec<u32>,
    sum_x: Vec<f64>,
    sum_y: Vec<f64>,
    at_war: Vec<bool>,
}

impl Scan {
    fn centre(&self, id: u16) -> (f64, f64) {
        let n = f64::from(self.regions[id as usize].max(1));
        (self.sum_x[id as usize] / n, self.sum_y[id as usize] / n)
    }
}

/// Some(true) passes to kin, Some(false) is elected, None is decided per ruler.
fn hereditary(gov: u8) -> Option<bool> {
    match gov {
        government::CHIEFDOM | government::MONARCHY | government::EMPIRE => Some(true),
        government::DICTATORSHIP => None,
        _ => Some(false),
    }
}

/// Yearly odds of death. `ease` is below 1 in later ages.
fn hazard(age: i32, ease: f64) -> f64 {
    if age > 100 {
        return 1.0;
    }
    let base = match age {
        ..5 => 0.012,
        5..16 => 0.003,
        _ => 0.003 + 0.0035 * f64::from((age - 40).max(0)),
    };
    (base * ease).min(0.6)
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_dynasty(&mut self) {}

    /// Runs every year.
    pub fn follow_dynasties(&mut self) {
        let scan = self.scan();
        self.bury_the_fallen();
        for id in self.alive.clone() {
            if !self.is_alive(id) || self.civ(id).stage == stage::TRIBE {
                continue;
            }
            match self.dynasty.courts.remove(&id) {
                Some(mut court) => {
                    if self.step(id, &mut court, &scan) {
                        self.dynasty.courts.insert(id, court);
                    }
                }
                None => {
                    let court = self.found_court(id, &scan);
                    self.dynasty.courts.insert(id, court);
                }
            }
        }
        let year = self.year;
        for old in std::mem::take(&mut self.dynasty.fallen) {
            if year - old.year < 3 {
                self.dynasty.fallen.push(old);
            } else {
                let fled = self.send_into_exile(&old.kin, old.civ, &old.house, old.since);
                old.kin
                    .into_iter()
                    .filter(|&kin| Some(kin) != fled)
                    .for_each(|kin| self.finish(kin));
            }
        }
        self.arrange_marriages();
    }

    pub fn dynasty_effect(&self, civ: u16) -> Effect {
        let Some(court) = self.dynasty.courts.get(&civ) else {
            return Effect::NONE;
        };
        let age = self.year - self.person(court.ruler).born_year;
        let governor = if court.regent != 0 && age < CHILD {
            court.regent
        } else {
            court.ruler
        };
        let t = self.traits_of(governor);
        let mut stability = (t.skill - 0.5) * 0.12 + (t.mercy - 0.5) * 0.03;
        let mut arms = 1.0 + (t.skill - 0.5) * 0.2 + (t.boldness - 0.5) * 0.1;
        if age < CHILD {
            let regency = court.regent != 0;
            stability -= if regency { 0.02 } else { 0.06 };
            arms *= if regency { 0.96 } else { 0.88 };
        }
        if self.year < court.council_until {
            // 0545: the great families rule as a council while they argue over the crown.
            stability -= 0.05;
            arms *= 0.92;
        }
        if self.year < court.dispute_until {
            let length = f64::from((court.dispute_until - court.dispute_from).max(1));
            let left = f64::from(court.dispute_until - self.year);
            stability -= court.dispute * left / length;
        }
        Effect {
            stability,
            temper: (t.boldness - 0.5) * 0.2,
            arms,
            governs: 1.0 + (t.skill - 0.5) * 0.15,
            wealth: 1.0 + (t.skill - 0.5) * 0.1,
            ..Effect::NONE
        }
    }

    // ---- Looking at the world ----

    fn scan(&self) -> Scan {
        let n = self.civs.len();
        let mut scan = Scan {
            regions: vec![0; n],
            plague: vec![0; n],
            sum_x: vec![0.0; n],
            sum_y: vec![0.0; n],
            at_war: vec![false; n],
        };
        for region in 1..self.owner.len() {
            let owner = self.owner[region] as usize;
            if owner == 0 {
                continue;
            }
            let land = &self.world.regions[region];
            scan.regions[owner] += 1;
            // Counted from the home of the realm, which may lie across the map edge.
            let home = f64::from(self.world.regions[self.civs[owner].home as usize].x);
            scan.sum_x[owner] += home + across(home, f64::from(land.x));
            scan.sum_y[owner] += f64::from(land.y);
            if self.state[region] & land_state::PLAGUE != 0 {
                scan.plague[owner] += 1;
            }
        }
        for (key, pact) in &self.pacts {
            if pact.war.is_some() {
                scan.at_war[key.0 as usize] = true;
                scan.at_war[key.1 as usize] = true;
            }
        }
        scan
    }

    fn traits_of(&self, person: u32) -> Traits {
        self.dynasty.traits.get(&person).copied().unwrap_or(Traits {
            skill: 0.5,
            boldness: 0.5,
            mercy: 0.5,
        })
    }

    /// Ends a person and forgets their traits.
    fn finish(&mut self, id: u32) {
        self.end_person(id);
        self.dynasty.traits.remove(&id);
    }

    /// Starts a reign for the person now on the throne, ending the one before it.
    fn open_reign(&mut self, civ: u16, person: u32) {
        let year = self.year;
        let reigns = self.dynasty.reigns.entry(civ).or_default();
        if let Some(last) = reigns.last_mut()
            && last.ended == 0
        {
            last.ended = year;
        }
        reigns.push(Reign {
            person,
            crowned: year,
            ended: 0,
        });
    }

    /// Ends the open reign of a realm, if it has one.
    fn close_reign(&mut self, civ: u16) {
        let year = self.year;
        if let Some(last) = self
            .dynasty
            .reigns
            .get_mut(&civ)
            .and_then(|reigns| reigns.last_mut())
            && last.ended == 0
        {
            last.ended = year;
        }
    }

    /// Says something, if the world has not talked enough about rulers yet.
    fn speak(&mut self, civs: &[u16], region: u16, major: bool, odds: f64, text: String) -> u32 {
        let allowed = 20 + EVENT_CAP * (self.year - START_YEAR).max(0) as u32 / 5_500;
        if self.dynasty.spoken >= EVENT_CAP.min(allowed) || !self.dice.dynasty.chance(odds) {
            return 0;
        }
        self.dynasty.spoken += 1;
        self.log(event::POLITICS, civs, region, major, text)
    }

    /// Like `speak`, with the earlier event behind it and a few words on why. Returns the event
    /// id, or 0 when nothing was said.
    #[allow(clippy::too_many_arguments)]
    fn speak_why(
        &mut self,
        civs: &[u16],
        region: u16,
        major: bool,
        odds: f64,
        text: String,
        cause: u32,
        why: &str,
    ) -> u32 {
        let event = self.speak(civs, region, major, odds, text);
        if event != 0 {
            self.set_why(event, cause, why);
        }
        event
    }

    /// Whether the crown of a realm is in dispute right now.
    /// The name of the ruling house of a realm, if it has one.
    /// The court of a realm, for the story layer.
    pub fn court_view(&self, civ: u16) -> Option<CourtView> {
        let court = self.dynasty.courts.get(&civ)?;
        Some(CourtView {
            ruler: court.ruler,
            regent: court.regent,
            disputed: self.year < court.dispute_until && court.dispute > 0.0,
            kin: court.kin.clone(),
        })
    }

    pub fn house_of(&self, civ: u16) -> Option<&str> {
        let court = self.dynasty.courts.get(&civ)?;
        Some(court.house.as_str()).filter(|house| !house.is_empty())
    }

    /// Counts a person among the kin of a realm's ruler, so the crown may pass to them.
    pub fn adopt_kin(&mut self, civ: u16, person: u32) -> bool {
        match self.dynasty.courts.get_mut(&civ) {
            Some(court) => {
                court.kin.push(person);
                true
            }
            None => false,
        }
    }

    pub fn crown_in_dispute(&self, id: u16) -> bool {
        self.dynasty
            .courts
            .get(&id)
            .is_some_and(|court| self.year < court.dispute_until)
    }

    fn bury_the_fallen(&mut self) {
        let gone: Vec<u16> = self
            .dynasty
            .courts
            .keys()
            .copied()
            .filter(|&id| !self.is_alive(id) || self.civ(id).stage == stage::TRIBE)
            .collect();
        for id in gone {
            let mut court = self.dynasty.courts.remove(&id).expect("court exists");
            self.end_regency(&mut court);
            self.finish(court.ruler);
            self.close_reign(id);
            if self.is_alive(id) {
                court.kin.into_iter().for_each(|kin| self.finish(kin));
            } else {
                self.dynasty.fallen.push(Fallen {
                    civ: id,
                    year: self.year,
                    house: court.house,
                    since: court.since,
                    kin: court.kin,
                });
            }
        }
    }

    // ---- Making rulers ----

    fn fresh_traits(&mut self, parent: Option<u32>) -> Traits {
        let kept = parent.map(|p| self.traits_of(p));
        let dice = &mut self.dice.dynasty;
        let skill = (dice.range(0.0, 1.0) + dice.range(0.0, 1.0)) / 2.0;
        let (boldness, mercy) = (dice.range(0.0, 1.0), dice.range(0.0, 1.0));
        match kept {
            Some(p) => Traits {
                skill: (skill + p.skill) / 2.0,
                boldness: (boldness + p.boldness) / 2.0,
                mercy: (mercy + p.mercy) / 2.0,
            },
            None => Traits {
                skill,
                boldness,
                mercy,
            },
        }
    }

    fn court_region(&self, civ: u16) -> u16 {
        match self.civ(civ).capital {
            0 => self.civ(civ).home,
            town => self.settlements[town as usize].region,
        }
    }

    fn dynastic_roll(&mut self, gov: u8) -> bool {
        hereditary(gov).unwrap_or_else(|| self.dice.dynasty.chance(0.4))
    }

    fn new_court(&mut self, id: u16, scan: &Scan) -> Court {
        let civ = self.civ(id);
        let (gov, flag) = (civ.government, civ.flag);
        let mut court = Court {
            flag,
            dynastic: self.dynastic_roll(gov),
            ..Court::default()
        };
        if hereditary(gov) == Some(false) {
            court.term_end = self.year + self.dice.dynasty.between(5, 12);
        }
        court.start_regions = scan.regions[id as usize];
        court
    }

    /// The first ruler of a realm, or the heir of a fallen one.
    fn found_court(&mut self, id: u16, scan: &Scan) -> Court {
        let mut court = self.new_court(id, scan);
        if let Some((person, house, since)) = self.dynasty.promised.remove(&id) {
            court.house = house;
            court.since = since;
            self.install(id, &mut court, person, scan, false);
            return court;
        }
        if court.dynastic
            && let Some((person, (house, since))) = self.take_from_fallen(id)
        {
            court.house = house;
            court.since = since;
            self.install(id, &mut court, person, scan, false);
            return court;
        }
        self.crown_stranger(id, &mut court, scan, false);
        court
    }

    /// The next court of `civ` will be ruled by this returning heir.
    pub(crate) fn promise_throne(&mut self, civ: u16, person: u32, house: &str, since: i32) {
        self.dynasty
            .promised
            .insert(civ, (person, house.to_owned(), since));
    }

    /// Kin of the nearest realm that fell lately, sometimes.
    fn take_from_fallen(&mut self, id: u16) -> Option<(u32, (String, i32))> {
        let home = self.civ(id).home;
        let year = self.year;
        let mut best: Option<(f64, usize)> = None;
        for (index, old) in self.dynasty.fallen.iter().enumerate() {
            let away = self.distance(home, self.civ(old.civ).home);
            if year - old.year <= 2
                && !old.kin.is_empty()
                && away <= 80.0
                && best.is_none_or(|(least, _)| away < least)
            {
                best = Some((away, index));
            }
        }
        let (_, index) = best?;
        if !self.dice.dynasty.chance(0.6) {
            return None;
        }
        let eldest = self.dynasty.fallen[index]
            .kin
            .iter()
            .copied()
            .min_by_key(|&k| (self.person(k).born_year, k))?;
        let old = &mut self.dynasty.fallen[index];
        old.kin.retain(|&k| k != eldest);
        let house = (old.house.clone(), old.since);
        let region = self.civ(id).home;
        let person = self.person_mut(eldest);
        person.civ = id;
        person.region = region;
        Some((eldest, house))
    }

    /// A ruler from nowhere, of a new house.
    fn crown_stranger(&mut self, id: u16, court: &mut Court, scan: &Scan, announce: bool) {
        let culture = self.civ(id).culture;
        let house = self.namer.house(culture);
        let elected = court.term_end != 0;
        let age = if elected {
            self.dice.dynasty.between(40, 62)
        } else {
            self.dice.dynasty.between(25, 48)
        };
        let person = self.add_person(person_kind::RULER, id, &house, age);
        let mut traits = self.fresh_traits(None);
        if matches!(
            self.civ(id).government,
            government::EMPIRE | government::DICTATORSHIP
        ) {
            traits.skill = traits.skill.max(0.7);
            traits.boldness = traits.boldness.max(0.6);
        }
        self.dynasty.traits.insert(person, traits);
        court.house = house;
        court.since = self.year;
        self.install(id, court, person, scan, announce);
    }

    /// Puts a person on the throne.
    fn install(&mut self, id: u16, court: &mut Court, person: u32, scan: &Scan, announce: bool) {
        self.give_regnal_number(id, court, person);
        court.ruler = person;
        court.crowned = self.year;
        court.byname.clear();
        court.start_regions = scan.regions[id as usize];
        court.peak = court.start_regions;
        court.peak_centre = scan.centre(id);
        let region = self.court_region(id);
        self.civ_mut(id).ruler = person;
        self.open_reign(id, person);
        self.person_mut(person).region = region;
        if self.year - self.person(person).born_year < CHILD {
            court.byname = "called the Boy".to_owned();
            self.person_mut(person).note = court.byname.clone();
            self.start_regency(id, court, scan, announce);
        }
        if announce && court.dynastic && self.traits_of(person).skill >= 0.85 {
            let (name, civ) = (self.full_name(person), self.civ(id).name.clone());
            let text = match self.dice.dynasty.below(3) {
                0 => {
                    format!("*{name}* was crowned in *{civ}*, and much was hoped of the new ruler.")
                }
                1 => format!("*{name}* took the crown of *{civ}* to wide praise."),
                _ => format!("*{civ}* crowned *{name}*, a ruler of great promise."),
            };
            let big = scan.regions[id as usize] >= 10;
            self.speak_why(
                &[id],
                region,
                false,
                if big { 0.5 } else { 0.0 },
                text,
                0,
                "the heir was known for great skill",
            );
        }
    }

    /// 0458: an heir of an old house is often named for a forebear who ruled before, and a ruler
    /// whose name was borne by earlier rulers of the realm carries a number, as in "Kesh III".
    /// The choice comes from the ids, not the dice, so no other roll moves.
    fn give_regnal_number(&mut self, id: u16, court: &Court, person: u32) {
        let (house, own) = {
            let p = self.person(person);
            (p.house.clone(), base_name(&p.name).to_owned())
        };
        let earlier = self.dynasty.crowned.get(&id).cloned().unwrap_or_default();
        let of_house: Vec<&String> = earlier
            .iter()
            .filter(|(h, _)| !house.is_empty() && *h == house)
            .map(|(_, name)| name)
            .collect();
        let named_for = (u64::from(person) * 2_654_435_761 + u64::from(id)) % 5;
        let base = if court.dynastic && !of_house.is_empty() && named_for < 2 {
            of_house[named_for as usize % of_house.len()].clone()
        } else {
            own
        };
        let before = earlier.iter().filter(|(_, name)| *name == base).count() as u32;
        let name = if before > 0 {
            format!("{base} {}", crate::names::roman(before + 1))
        } else {
            base.clone()
        };
        self.person_mut(person).name = name;
        self.dynasty
            .crowned
            .entry(id)
            .or_default()
            .push((house, base));
    }

    /// Names an adult kin, or a new court figure, to rule while the ruler is a child.
    fn start_regency(&mut self, id: u16, court: &mut Court, scan: &Scan, announce: bool) {
        if court.regent != 0 {
            return;
        }
        let kin = court
            .kin
            .iter()
            .copied()
            .filter(|&k| self.year - self.person(k).born_year >= CHILD)
            .min_by_key(|&k| (self.person(k).born_year, k));
        let regent = match kin {
            Some(person) => person,
            None => {
                let age = self.dice.dynasty.between(30, 55);
                let person = self.add_person(person_kind::RULER, id, "", age);
                let traits = self.fresh_traits(None);
                self.dynasty.traits.insert(person, traits);
                person
            }
        };
        court.regent = regent;
        if !announce {
            return;
        }
        let (heir, regent_name, civ) = (
            self.full_name(court.ruler),
            self.full_name(regent),
            self.civ(id).name.clone(),
        );
        let text = match self.dice.dynasty.below(3) {
            0 => format!(
                "*{regent_name}* took up the regency in *{civ}* for the child ruler *{heir}*."
            ),
            1 => format!("*{civ}* named *{regent_name}* regent while *{heir}* is still a child."),
            _ => format!("Until *{heir}* comes of age, *{regent_name}* will govern *{civ}*."),
        };
        let text = if text.chars().count() <= 120 {
            text
        } else {
            format!("*{civ}* named a regent for its child ruler.")
        };
        let region = self.civ(id).home;
        let cause = self.trace_of(trace::SUCCESSION, u32::from(id), 5);
        let big = scan.regions[id as usize] >= 6;
        let odds = if big { 0.6 } else { 0.35 };
        self.speak_why(
            &[id],
            region,
            false,
            odds,
            text,
            cause,
            "a regent governed for a child ruler",
        );
    }

    /// Ends the regency and forgets a court figure who was not kin.
    fn end_regency(&mut self, court: &mut Court) {
        let regent = std::mem::replace(&mut court.regent, 0);
        if regent != 0 && !court.kin.contains(&regent) {
            self.finish(regent);
        }
    }

    // ---- The yearly step of one realm ----

    /// Returns false when the realm no longer exists.
    fn step(&mut self, id: u16, court: &mut Court, scan: &Scan) -> bool {
        let civ = self.civ(id);
        let (gov, flag, stability, age_level) = (civ.government, civ.flag, civ.stability, civ.age);
        if flag != court.flag {
            court.flag = flag;
            self.overthrow(id, court, scan);
            return true;
        }
        let elected = hereditary(gov) == Some(false);
        if elected && court.term_end == 0 {
            court.dynastic = false;
            court.term_end = self.year + self.dice.dynasty.between(5, 12);
            self.end_regency(court);
            court.kin.drain(..).for_each(|kin| self.finish(kin));
            court.illegitimate.clear();
        } else if !elected && court.term_end != 0 {
            court.term_end = 0;
            court.dynastic = self.dynastic_roll(gov);
            court.since = self.year;
        }
        self.civ_mut(id).ruler = court.ruler;
        if court.council_until != 0 && self.year >= court.council_until {
            self.end_council(id, court);
        }

        let age = self.year - self.person(court.ruler).born_year;
        if age < CHILD && court.regent == 0 {
            self.start_regency(id, court, scan, false);
        } else if age >= CHILD && court.regent != 0 {
            self.end_regency(court);
        }
        let traits = self.traits_of(court.ruler);
        let ease = (1.0 - 0.09 * f64::from(age_level)).max(0.3);
        let i = id as usize;
        let dice = &mut self.dice.dynasty;
        let cause = if dice.chance(hazard(age, ease)) {
            Some(Cause::Age)
        } else if scan.at_war[i] && dice.chance(0.004 + 0.012 * traits.boldness) {
            Some(Cause::War)
        } else if scan.plague[i] * 6 > scan.regions[i] && dice.chance(0.01) {
            Some(Cause::Plague)
        } else if dice
            .chance(0.0012 + 0.005 * (0.5 - stability).max(0.0) + 0.0008 * (1.0 - traits.mercy))
        {
            Some(Cause::Murder)
        } else if court.term_end != 0 && self.year >= court.term_end {
            Some(Cause::Term)
        } else {
            None
        };
        if let Some(cause) = cause {
            return self.succeed(id, court, cause, scan);
        }
        if court.dynastic {
            self.grow_family(id, court, ease, age);
        }
        self.reign_checks(id, court, scan);
        true
    }

    /// 0545: the council crowns the ruler it chose.
    fn end_council(&mut self, id: u16, court: &mut Court) {
        let years = self.year - court.crowned;
        court.council_until = 0;
        court.crowned = self.year;
        if !std::mem::take(&mut court.council_told) {
            return;
        }
        let (name, civ) = (self.full_name(court.ruler), self.civ(id).name.clone());
        let region = self.court_region(id);
        let text = match self.dice.dynasty.below(3) {
            0 => format!("After {years} years without a crowned ruler, *{civ}* crowned *{name}*."),
            1 => format!("The council of *{civ}* chose *{name}*, and the empty throne was filled."),
            _ => format!("*{name}* was crowned at last in *{civ}*."),
        };
        let cause = self.trace_of(trace::SUCCESSION, u32::from(id), 10);
        // Told whenever its start was, past the cap on court news, so no council is left open.
        self.dynasty.spoken += 1;
        self.log_why(
            event::POLITICS,
            &[id],
            region,
            false,
            text,
            cause,
            "the great families agreed at last",
        );
    }

    fn grow_family(&mut self, id: u16, court: &mut Court, ease: f64, age: i32) {
        let year = self.year;
        for kin in court.kin.clone() {
            let kin_age = year - self.person(kin).born_year;
            if self.dice.dynasty.chance(hazard(kin_age, ease)) {
                self.finish(kin);
                court.kin.retain(|&k| k != kin);
                court.illegitimate.retain(|&k| k != kin);
                if court.regent == kin {
                    court.regent = 0;
                }
            }
        }
        let children = court
            .kin
            .iter()
            .filter(|&&k| self.person(k).parent == court.ruler)
            .count();
        let odds = [0.10, 0.03, 0.012].get(children).copied().unwrap_or(0.0);
        if (18..=48).contains(&age) && self.dice.dynasty.chance(odds) {
            let bastard = self.dice.dynasty.chance(0.12);
            let child = self.add_person(person_kind::RULER, id, &court.house, 0);
            self.person_mut(child).parent = court.ruler;
            let traits = self.fresh_traits(Some(court.ruler));
            self.dynasty.traits.insert(child, traits);
            court.kin.push(child);
            if bastard {
                court.illegitimate.push(child);
            }
        }
    }

    /// Every few years: track the realm's size, find a byname, mark jubilees.
    fn reign_checks(&mut self, id: u16, court: &mut Court, scan: &Scan) {
        let now = scan.regions[id as usize];
        if now > court.peak {
            court.peak = now;
            court.peak_centre = scan.centre(id);
        }
        let reign = self.year - court.crowned;
        if court.dynastic && reign == 50 {
            let (name, civ) = (self.full_name(court.ruler), self.civ(id).name.clone());
            let text = match self.dice.dynasty.below(3) {
                0 => format!("*{name}* of *{civ}* marked fifty years on the throne."),
                1 => format!("*{civ}* celebrated fifty years of *{name}*."),
                _ => format!("*{name}* has ruled *{civ}* for fifty years."),
            };
            let region = self.civ(id).home;
            self.speak_why(
                &[id],
                region,
                false,
                0.12,
                text,
                0,
                "a long life and a steady throne",
            );
        }
        if (self.year + i32::from(id)) % 5 != 0 {
            return;
        }
        let age = self.year - self.person(court.ruler).born_year;
        if court.byname == "called the Boy" && age >= 18 {
            court.byname.clear();
            self.person_mut(court.ruler).note.clear();
        }
        if court.byname.is_empty()
            && let Some(name) = self.find_byname(id, court, scan)
        {
            court.byname = name.clone();
            self.person_mut(court.ruler).note = name;
        }
    }

    /// A byname from what happened in the reign, if anything did.
    fn find_byname(&mut self, id: u16, court: &Court, scan: &Scan) -> Option<String> {
        let reign = self.year - court.crowned;
        if reign < 8 {
            return None;
        }
        let t = self.traits_of(court.ruler);
        let now = scan.regions[id as usize];
        let built = self
            .settlements
            .iter()
            .filter(|s| s.civ == id && s.ended.is_none() && s.founded >= court.crowned)
            .count();
        let called = |what: &str| Some(format!("called the {what}"));
        if court.peak >= 5 && now * 10 <= court.peak * 7 {
            if t.skill < 0.35 {
                return called("Unready");
            }
            let (now_at, then) = (scan.centre(id), court.peak_centre);
            let (dx, dy) = (then.0 - now_at.0, then.1 - now_at.1);
            let side = match (dx.abs() > dy.abs(), dx > 0.0, dy > 0.0) {
                (true, true, _) => "east",
                (true, false, _) => "west",
                (false, _, true) => "south",
                (false, _, false) => "north",
            };
            return Some(format!("who lost the {side}"));
        }
        if now >= court.start_regions * 3 / 2 && now >= court.start_regions + 4 {
            return called(if t.boldness >= 0.55 {
                "Conqueror"
            } else if t.skill >= 0.6 {
                "Great"
            } else {
                "Bold"
            });
        }
        if built >= 3 {
            return called("Builder");
        }
        if t.boldness >= 0.85 {
            called("Bold")
        } else if t.mercy >= 0.85 {
            called("Merciful")
        } else if t.mercy <= 0.12 {
            called("Cruel")
        } else if t.skill >= 0.88 {
            called("Wise")
        } else if t.skill <= 0.12 {
            called("Unready")
        } else if reign >= 40 {
            called("Old")
        } else {
            None
        }
    }

    // ---- Succession ----

    /// The ruler is gone. Returns false when the realm is gone too.
    fn succeed(&mut self, id: u16, court: &mut Court, cause: Cause, scan: &Scan) -> bool {
        let dead = court.ruler;
        let name = self.full_name(dead);
        if court.byname.is_empty() {
            let note = self.find_byname(id, court, scan);
            self.person_mut(dead).note = note.unwrap_or_default();
        }
        self.finish(dead);
        self.end_regency(court);
        self.mourn(id, &name, cause, scan);
        if !court.dynastic {
            self.crown_stranger(id, court, scan, false);
            court.kin.drain(..).for_each(|kin| self.finish(kin));
            court.illegitimate.clear();
            if court.term_end != 0 {
                court.term_end = self.year + self.dice.dynasty.between(5, 12);
            }
            return true;
        }
        if self.guards_choose(id, court, cause, scan) {
            return true;
        }
        match self.pick_heir(id, court, dead) {
            Some(heir) => {
                let bastard = court.illegitimate.contains(&heir);
                court.kin.retain(|&k| k != heir);
                court.illegitimate.retain(|&k| k != heir);
                self.install(id, court, heir, scan, true);
                if bastard {
                    self.crown_bastard(id, heir);
                }
                self.maybe_dispute(id, court, &name, dead, heir, scan, bastard);
                true
            }
            None => self.house_ends(id, court, scan),
        }
    }

    /// A child born out of wedlock takes the crown, and the court says so.
    fn crown_bastard(&mut self, id: u16, heir: u32) {
        let (civ, name) = (self.civ(id).name.clone(), self.full_name(heir));
        let text = match self.dice.dynasty.below(3) {
            0 => format!("*{name}*, born out of wedlock, took the throne of *{civ}*."),
            1 => format!("*{civ}* crowned *{name}*, a ruler's child born out of wedlock."),
            _ => format!("The crown of *{civ}* passed to *{name}*, born out of wedlock."),
        };
        let text = if text.chars().count() <= 120 {
            text
        } else {
            format!("*{civ}* crowned a ruler's child born out of wedlock.")
        };
        let region = self.civ(id).home;
        self.speak_why(
            &[id],
            region,
            false,
            0.5,
            text,
            0,
            "no child born in wedlock could rule",
        );
    }

    /// 45: where the palace guard is stronger than the law, it picks the next ruler, and the
    /// old house loses the crown.
    fn guards_choose(&mut self, id: u16, court: &mut Court, cause: Cause, scan: &Scan) -> bool {
        let civ = self.civ(id);
        let (gov, age_level) = (civ.government, civ.age);
        let odds = match gov {
            government::EMPIRE if age_level < 4 => 0.08,
            government::DICTATORSHIP => 0.1,
            _ => return false,
        };
        let odds = odds
            + if cause == Cause::Murder { 0.25 } else { 0.0 }
            + if scan.at_war[id as usize] { 0.06 } else { 0.0 };
        if scan.regions[id as usize] < 10 || !self.dice.dynasty.chance(odds) {
            return false;
        }
        court.kin.drain(..).for_each(|kin| self.finish(kin));
        court.illegitimate.clear();
        court.ties.clear();
        self.crown_stranger(id, court, scan, false);
        // The guard picks someone it can lead.
        if let Some(traits) = self.dynasty.traits.get_mut(&court.ruler) {
            traits.skill = traits.skill.min(0.55);
        }
        let paid = self.civ_mut(id);
        paid.treasury = (paid.treasury - 0.15).max(-3.0);
        let (name, civ) = (self.full_name(court.ruler), self.civ(id).name.clone());
        let text = match self.dice.dynasty.below(3) {
            0 => format!(
                "The palace guard of *{civ}* chose *{name}* as ruler and set the old house aside."
            ),
            1 => format!("*{name}* owed the throne of *{civ}* to the guards who raised them."),
            _ => format!(
                "The guards of *{civ}* named *{name}* ruler, and the old line lost the crown."
            ),
        };
        let region = self.civ(id).home;
        let mourned = self.trace_of(trace::SUCCESSION, u32::from(id), 1);
        let event = self.speak_why(
            &[id],
            region,
            true,
            0.7,
            text,
            mourned,
            "the palace guard held the real power",
        );
        if event != 0 {
            self.trace_set(trace::SUCCESSION, u32::from(id), event);
        }
        true
    }

    fn mourn(&mut self, id: u16, name: &str, cause: Cause, scan: &Scan) {
        let (civ, modern) = (self.civ(id).name.clone(), self.civ(id).age >= 4);
        let roll = self.dice.dynasty.below(3);
        let text = match (cause, modern) {
            (Cause::War, false) => match roll {
                0 => format!("*{name}* of *{civ}* fell in battle."),
                1 => format!("*{civ}* lost its ruler *{name}* in the fighting."),
                _ => format!("*{name}* died on campaign for *{civ}*."),
            },
            (Cause::War, true) => format!("*{name}* of *{civ}* was killed in the war."),
            (Cause::Plague, false) => match roll {
                0 => format!("*{name}* of *{civ}* died in the plague years."),
                1 => format!("Plague took *{name}*, ruler of *{civ}*."),
                _ => format!("*{civ}* buried *{name}*, a victim of the plague."),
            },
            (Cause::Plague, true) => format!("*{name}* of *{civ}* died of the epidemic."),
            (Cause::Murder, false) => match roll {
                0 => format!("*{name}* of *{civ}* was murdered."),
                1 => format!("Poison ended the reign of *{name}* in *{civ}*."),
                _ => format!("*{civ}* lost *{name}* to a knife in the dark."),
            },
            (Cause::Murder, true) => format!("*{name}* of *{civ}* was assassinated."),
            _ => return,
        };
        let big = scan.regions[id as usize] >= 6;
        let region = self.civ(id).home;
        let why = match cause {
            Cause::War => "the ruler rode with the army",
            Cause::Plague => "plague reached the court",
            _ => "a plot at court",
        };
        let odds = if big { 0.2 } else { 0.02 };
        let event = self.speak_why(&[id], region, false, odds, text, 0, why);
        if event != 0 {
            self.trace_set(trace::SUCCESSION, u32::from(id), event);
        }
    }

    /// Child first, then sibling, then any kin, then a distant cousin.
    fn pick_heir(&mut self, id: u16, court: &Court, dead: u32) -> Option<u32> {
        let parent = self.person(dead).parent;
        let eldest = |this: &Self, pick: &dyn Fn(u32) -> bool| {
            court
                .kin
                .iter()
                .copied()
                .filter(|&k| pick(k))
                .min_by_key(|&k| (this.person(k).born_year, k))
        };
        let wedlock = |k: u32| !court.illegitimate.contains(&k);
        let child = eldest(self, &|k| self.person(k).parent == dead && wedlock(k))
            .or_else(|| eldest(self, &|k| self.person(k).parent == dead));
        let sibling = || eldest(self, &|k| parent != 0 && self.person(k).parent == parent);
        let anyone = || eldest(self, &|_| true);
        if let Some(found) = child.or_else(sibling).or_else(anyone) {
            return Some(found);
        }
        if parent == 0 || !self.dice.dynasty.chance(0.5) {
            return None;
        }
        let earliest = self.person(parent).born_year + 16;
        let born = (self.person(dead).born_year + self.dice.dynasty.between(-6, 10)).max(earliest);
        let cousin = self.add_person(
            person_kind::RULER,
            id,
            &court.house,
            (self.year - born).max(0),
        );
        self.person_mut(cousin).parent = parent;
        let traits = self.fresh_traits(Some(dead));
        self.dynasty.traits.insert(cousin, traits);
        Some(cousin)
    }

    #[allow(clippy::too_many_arguments)]
    fn maybe_dispute(
        &mut self,
        id: u16,
        court: &mut Court,
        dead_name: &str,
        dead: u32,
        heir: u32,
        scan: &Scan,
        bastard: bool,
    ) {
        let direct = self.person(heir).parent == dead;
        let child = self.year - self.person(heir).born_year < CHILD;
        let odds = if bastard {
            0.35
        } else if direct && !child {
            0.06
        } else if court.regent != 0 {
            0.18
        } else {
            0.3
        };
        if !self.dice.dynasty.chance(odds) {
            return;
        }
        court.dispute = self.dice.dynasty.range(0.10, 0.22);
        court.dispute_from = self.year;
        court.dispute_until = self.year + self.dice.dynasty.between(6, 14);
        let mourned = self.trace_of(trace::SUCCESSION, u32::from(id), 1);
        if self.civil_war(id, court, dead_name, scan, mourned) {
            return;
        }
        let civ = self.civ(id).name.clone();
        let text = match self.dice.dynasty.below(3) {
            0 => format!("*{civ}* split over the crown after *{dead_name}* died."),
            1 => format!("A war of succession broke out in *{civ}* when *{dead_name}* died."),
            _ => format!("Rival heirs of *{dead_name}* tore *{civ}* apart."),
        };
        let odds = if scan.regions[id as usize] >= 8 {
            0.2
        } else {
            0.0
        };
        let region = self.civ(id).home;
        let why = if bastard {
            "the heir was born out of wedlock"
        } else if child {
            "the new ruler was a child"
        } else if direct {
            "rivals doubted the heir's claim"
        } else {
            "the heir was not the ruler's child"
        };
        let event = self.speak_why(&[id], region, true, odds, text, mourned, why);
        if event != 0 {
            self.trace_set(trace::SUCCESSION, u32::from(id), event);
        }
    }

    /// 42: a great realm splits in two over the crown, each half with its own capital.
    /// Returns false when the realm is too small or has no second seat.
    fn civil_war(
        &mut self,
        id: u16,
        court: &mut Court,
        dead_name: &str,
        scan: &Scan,
        cause: u32,
    ) -> bool {
        if scan.regions[id as usize] < 14
            || self.realms().len() >= self.most_civs() - 4
            || !self.dice.dynasty.chance(0.4)
        {
            return false;
        }
        let (capital, home) = (self.civ(id).capital, self.civ(id).home);
        let mut rival: Option<(f64, u16)> = None;
        for town in self.settlements_of(id) {
            let region = self.settlements[town as usize].region;
            if town == capital || self.distance(home, region) < 24.0 {
                continue;
            }
            let people = self.people[region as usize];
            if rival.is_none_or(|(most, _)| people > most) {
                rival = Some((people, town));
            }
        }
        let Some((_, town)) = rival else { return false };
        let seat = self.settlements[town as usize].region;
        let all = self.regions_of(id);
        let half: Vec<u16> = all
            .iter()
            .copied()
            .filter(|&r| self.distance(seat, r) < self.distance(home, r))
            .collect();
        if half.len() < 6 || all.len() - half.len() < 6 {
            return false;
        }
        let rebel = self.raise_realm(id, town, &half, 0.98);
        court.dispute_until = self.year;
        let (old, new) = (self.civ(id).name.clone(), self.civ(rebel).name.clone());
        let (first, second) = (
            self.settlements[capital as usize].name.clone(),
            self.settlements[town as usize].name.clone(),
        );
        let text = match self.dice.dynasty.below(3) {
            0 => format!(
                "Two heirs of *{dead_name}* were crowned: one at *{first}*, one at *{second}*."
            ),
            1 => format!(
                "After *{dead_name}* died, *{old}* split in two. *{new}* was crowned at *{second}*."
            ),
            _ => format!(
                "Civil war split *{old}* in two, with a capital at *{first}* and one at *{second}*."
            ),
        };
        let text = if text.chars().count() <= 120 {
            text
        } else {
            format!("Civil war split *{old}* in two, and *{new}* took the crown at *{second}*.")
        };
        self.dynasty.spoken += 1;
        let event = self.log_why(
            event::POLITICS,
            &[id, rebel],
            seat,
            true,
            text,
            cause,
            "two heirs, each with half the realm behind them",
        );
        self.mark_key(id, event);
        self.mark_key(rebel, event);
        self.trace_set(trace::SUCCESSION, u32::from(id), event);
        self.trace_set(trace::SUCCESSION, u32::from(rebel), event);
        true
    }

    /// No heir at all. A married foreign house may claim the realm.
    fn house_ends(&mut self, id: u16, court: &mut Court, scan: &Scan) -> bool {
        let year = self.year;
        let years = year - court.since;
        let (civ, house) = (self.civ(id).name.clone(), court.house.clone());
        let region = self.civ(id).home;
        let text = match self.dice.dynasty.below(3) {
            0 => format!(
                "The House of {house} died out after {years} years on the throne of *{civ}*."
            ),
            1 => format!("The line of {house} ended in *{civ}* after {years} years."),
            _ => format!("*{civ}* lost the last of the House of {house} after {years} years."),
        };
        let odds = match years {
            90.. => 0.25,
            30.. => 0.03,
            _ => 0.0,
        };
        let ended = self.speak_why(
            &[id],
            region,
            years >= 200,
            odds,
            text,
            0,
            "no child or sibling was left to rule",
        );
        if ended != 0 {
            self.trace_set(trace::SUCCESSION, u32::from(id), ended);
        }

        court.ties.retain(|&(_, since)| year - since <= 80);
        let claimant =
            court.ties.iter().map(|t| t.0).find(|&b| {
                self.is_alive(b) && self.dynasty.courts.get(&b).is_some_and(|k| k.dynastic)
            });
        if let Some(b) = claimant {
            let near = self.pacts.get(&pair(id, b)).is_some_and(|p| p.border > 0);
            let smaller = scan.regions[id as usize].min(scan.regions[b as usize]);
            if near && smaller < 60 && self.dynasty.unions < MOST_UNIONS {
                return self.unite(id, b, court, scan, ended);
            }
            if let Some(pact) = self.pacts.get_mut(&pair(id, b)) {
                pact.warmth = -0.8;
                let other = self.civs[b as usize].name.clone();
                let text = match self.dice.dynasty.below(3) {
                    0 => format!("*{other}* claimed the crown of *{civ}*, and was refused."),
                    1 => format!("*{other}* pressed an old marriage claim on *{civ}*."),
                    _ => format!("*{other}* denied that the new ruler of *{civ}* was rightful."),
                };
                self.speak_why(
                    &[id, b],
                    region,
                    true,
                    0.3,
                    text,
                    ended,
                    "an old royal marriage",
                );
            }
        }
        court.kin.clear();
        court.illegitimate.clear();
        court.ties.clear();
        // 0545: a kingdom with no heir may go years without a crowned ruler while the great
        // families argue. The one they settle on is chosen now and crowned when it ends.
        let council = self.civ(id).stage >= stage::KINGDOM && self.dice.dynasty.chance(0.35);
        if !council {
            self.crown_stranger(id, court, scan, true);
            return true;
        }
        let years = self.dice.dynasty.between(1, 5);
        self.crown_stranger(id, court, scan, false);
        court.council_until = year + years;
        let text = match self.dice.dynasty.below(3) {
            0 => format!(
                "With no heir, a council of great families ruled *{civ}* while they argued."
            ),
            1 => format!("The throne of *{civ}* stood empty, and its lords ruled together."),
            _ => format!(
                "A council of lords ruled *{civ}*, for no one had a clear right to the crown."
            ),
        };
        let council = self.speak_why(
            &[id],
            region,
            false,
            0.4,
            text,
            ended,
            "the old house left no heir",
        );
        court.council_told = council != 0;
        if council != 0 {
            self.trace_set(trace::SUCCESSION, u32::from(id), council);
        }
        true
    }

    /// The smaller of two realms joins the larger. Returns false if `id` is the one that went.
    fn unite(&mut self, id: u16, b: u16, court: &mut Court, scan: &Scan, ended: u32) -> bool {
        self.dynasty.unions += 1;
        let (small, large) = if scan.regions[id as usize] <= scan.regions[b as usize] {
            (id, b)
        } else {
            (b, id)
        };
        let house = court.house.clone();
        let (s, l) = (self.civ(small).name.clone(), self.civ(large).name.clone());
        let text = match self.dice.dynasty.below(3) {
            0 => format!("The House of {house} died out, and *{s}* was joined to *{l}*."),
            1 => format!("*{s}* passed to *{l}* by an old marriage claim."),
            _ => format!("*{s}* and *{l}* became one realm through an old marriage."),
        };
        let region = self.civ(small).home;
        self.dynasty.spoken += 1;
        let event = self.log_why(
            event::POLITICS,
            &[small, large],
            region,
            true,
            text,
            ended,
            "a royal marriage and a dead line",
        );
        self.end_wars_of(small);
        for land in self.regions_of(small) {
            self.give(land, large);
        }
        for town in self.settlements_of(small) {
            self.settlements[town as usize].civ = large;
        }
        self.mark_key(small, event);
        self.mark_key(large, event);
        self.end_regency(court);
        self.close_reign(small);
        if small == id {
            self.end_civ(id);
            court.kin.clear();
            court.illegitimate.clear();
            return false;
        }
        // The claimant's house now rules here.
        let theirs = self
            .dynasty
            .courts
            .remove(&b)
            .expect("claimant has a court");
        *court = theirs;
        court.ties.clear();
        let region = self.court_region(id);
        let regent = std::iter::once(court.regent).filter(|&p| p != 0);
        for person in std::iter::once(court.ruler)
            .chain(court.kin.clone())
            .chain(regent)
        {
            let person = self.person_mut(person);
            person.civ = id;
            person.region = region;
        }
        self.civ_mut(id).ruler = court.ruler;
        self.open_reign(id, court.ruler);
        self.end_civ(b);
        true
    }

    /// A revolution: the old ruler falls and a stranger takes over.
    fn overthrow(&mut self, id: u16, court: &mut Court, scan: &Scan) {
        let gov = self.civ(id).government;
        let old = court.ruler;
        if self.person(old).note.is_empty() {
            self.person_mut(old).note = "who was overthrown".to_owned();
        }
        self.end_regency(court);
        self.finish(old);
        court.kin.drain(..).for_each(|kin| self.finish(kin));
        court.illegitimate.clear();
        court.dynastic = self.dynastic_roll(gov);
        court.term_end = if hereditary(gov) == Some(false) {
            self.year + self.dice.dynasty.between(5, 12)
        } else {
            0
        };
        court.ties.clear();
        self.crown_stranger(id, court, scan, false);
    }

    // ---- Marriages ----

    /// Rulers of neighbors that get along sometimes marry, which warms relations.
    fn arrange_marriages(&mut self) {
        let year = self.year;
        let pairs: Vec<(u16, u16)> = self
            .pacts
            .iter()
            .filter(|(key, pact)| {
                matches!(pact.status, status::NEUTRAL | status::TRADE)
                    && pact.border > 0
                    && (year + i32::from(key.0) + i32::from(key.1)) % 10 == 0
            })
            .map(|(&key, _)| key)
            .collect();
        for (a, b) in pairs {
            if !self.dice.dynasty.chance(0.12) {
                continue;
            }
            let (Some(first), Some(second)) =
                (self.dynasty.courts.get(&a), self.dynasty.courts.get(&b))
            else {
                continue;
            };
            let (x, y) = (first.ruler, second.ruler);
            let free = |this: &Self, court: &Court, person: u32| {
                let p = this.person(person);
                court.dynastic && p.spouse == 0 && (16..=55).contains(&(year - p.born_year))
            };
            if !(free(self, first, x) && free(self, second, y)) {
                continue;
            }
            self.person_mut(x).spouse = y;
            self.person_mut(y).spouse = x;
            if let Some(pact) = self.pacts.get_mut(&(a, b)) {
                pact.warmth = (pact.warmth + 0.15).min(1.0);
            }
            for (here, there) in [(a, b), (b, a)] {
                let court = self.dynasty.courts.get_mut(&here).expect("court exists");
                court.ties.retain(|t| t.0 != there);
                court.ties.push((there, year));
                if court.ties.len() > 3 {
                    court.ties.remove(0);
                }
            }
            let (na, nb) = (self.civ(a).name.clone(), self.civ(b).name.clone());
            let text = match self.dice.dynasty.below(3) {
                0 => format!("*{na}* and *{nb}* sealed their peace with a royal wedding."),
                1 => format!("A royal marriage joined the houses of *{na}* and *{nb}*."),
                _ => format!("The rulers of *{na}* and *{nb}* were wed."),
            };
            let region = self.pacts[&(a, b)].focus;
            self.envoys_wed(a, b);
            self.speak_why(
                &[a, b],
                region,
                false,
                0.12,
                text,
                0,
                "a marriage to seal the peace",
            );
        }
    }
}

/// A name without its regnal number: "Kesh III" gives "Kesh".
fn base_name(name: &str) -> &str {
    match name.rsplit_once(' ') {
        Some((base, number))
            if !number.is_empty() && number.chars().all(|c| "IVXLC".contains(c)) =>
        {
            base
        }
        _ => name,
    }
}
