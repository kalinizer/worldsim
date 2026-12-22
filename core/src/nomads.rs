//! Herders of the steppe: peoples that follow their flocks, raid farmers in hard years, and now
//! and then unite under one strong khan and ride into farmland.
//!
//! A horde is an ordinary tribe that lives on grass and never builds a village. Its herd
//! grows in good years and dies in dry and cold ones. When the herd fails, the horde raids
//! the settled land nearby. Several hordes with full herds, next to farmland, may unite into a
//! confederation: one chiefdom that has a khan, a taste for war and a better army. When the
//! khan dies, the riders either take up the ways of the land they won, choose a new khan,
//! or fall apart into hordes again. Farmers and guns squeeze the free steppe until the
//! last hordes settle or are taxed. The wars themselves are fought by `war.rs`.

use std::collections::BTreeMap;

use crate::{
    contract::{biome, climate_era, event, person_kind, size, stage, status},
    effects::Effect,
    hash::StateHasher,
    history::History,
    worldgen::latitude,
};

/// Kinds of stories, each rationed so no horde is the whole story.
mod told {
    pub const RAID: u8 = 0;
    pub const HARD: u8 = 1;
    pub const UNITED: u8 = 2;
    pub const WAR: u8 = 3;
    pub const FELL: u8 = 4;
    pub const SETTLED: u8 = 5;
    pub const SQUEEZED: u8 = 6;
    pub const KHAN: u8 = 7;
}

/// Years that must pass between two stories of the same kind anywhere in the world.
const WORLD_GAP: [i32; 8] = [40, 200, 150, 60, 40, 40, 50, 40];
/// The most hordes the world starts with.
const FIRST_HORDES: usize = 9;
/// Horses are ridden from about here on.
const RIDING_YEAR: i32 = -1_800;
/// Muskets and the arms level they come with in `warfare.rs`.
const GUNS: u8 = 7;

/// A herding people. Its civ is a tribe.
struct Horde {
    /// Animals per unit of pasture, 0.05 to 1.5. Below 0.55 the horde goes hungry.
    herd: f64,
    /// The camp moves between two pastures, one each year.
    winter: u16,
    summer: u16,
    last_raid: i32,
}

/// Hordes united under one khan. The civ is a chiefdom or more.
struct Confederation {
    khan: u32,
    formed: i32,
    reign_ends: i32,
    /// The realm it fought last, or 0.
    victim: u16,
}

#[derive(Default)]
pub struct NomadState {
    hordes: BTreeMap<u16, Horde>,
    confederations: BTreeMap<u16, Confederation>,
    told: BTreeMap<(u8, u16), i32>,
    last_union: i32,
}

impl NomadState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        for (&civ, horde) in &self.hordes {
            hasher.u16(civ);
            hasher.f64(horde.herd);
            hasher.u16(horde.winter);
            hasher.u16(horde.summer);
            hasher.i32(horde.last_raid);
        }
        for (&civ, c) in &self.confederations {
            hasher.u16(civ);
            hasher.u32(c.khan);
            hasher.i32(c.formed);
            hasher.i32(c.reign_ends);
            hasher.u16(c.victim);
        }
        for (&(kind, civ), &year) in &self.told {
            hasher.bytes(&[kind]);
            hasher.u16(civ);
            hasher.i32(year);
        }
        hasher.i32(self.last_union);
    }
}

impl History {
    /// Runs once, when the world is made: the first hordes camp on the steppe.
    pub fn begin_nomads(&mut self) {
        let count = self.owner.len() as u32 - 1;
        let mut camps: Vec<u16> = Vec::new();
        for _ in 0..2_000 {
            let region = 1 + self.dice.nomads.below(count) as u16;
            let far = camps.iter().all(|&c| self.distance(c, region) > 36.0);
            if self.grazing_home(region) && self.settled[region as usize] == 0 && far {
                camps.push(region);
            }
            if camps.len() == FIRST_HORDES {
                break;
            }
        }
        for home in camps {
            self.add_tribe(home);
        }
    }

    /// Whether a tribe at the given region would live off its herds.
    fn grazing_home(&self, region: u16) -> bool {
        let land = &self.world.regions[region as usize];
        let steppe = land
            .neighbors
            .iter()
            .filter(|&&n| self.world.regions[n as usize].biome == biome::STEPPE)
            .count();
        land.biome == biome::STEPPE
            || (land.biome == biome::GRASSLAND && steppe * 2 >= land.neighbors.len().max(1))
    }

    /// How good a region is for flocks.
    fn pasture(&self, region: u16) -> f64 {
        match self.world.regions[region as usize].biome {
            biome::STEPPE => 1.0,
            biome::GRASSLAND => 0.6,
            _ => 0.0,
        }
    }

    pub fn is_herder(&self, civ: u16) -> bool {
        self.nomads.hordes.contains_key(&civ)
    }

    /// The regions a horde grazes: its two pastures and what lies around them.
    fn range_of(&self, horde: &Horde) -> Vec<u16> {
        let mut range = vec![horde.winter];
        for region in [horde.winter, horde.summer] {
            for &n in &self.world.regions[region as usize].neighbors {
                range.push(n);
            }
            range.push(region);
        }
        range.sort_unstable();
        range.dedup();
        range
    }

    // ---- Each year ----

    pub fn ride_the_steppe(&mut self) {
        self.adopt_hordes();
        let ids: Vec<u16> = self.nomads.hordes.keys().copied().collect();
        for id in ids {
            if !self.nomads.hordes.contains_key(&id) {
                continue;
            }
            self.graze(id);
            self.move_camp(id);
            self.raid_farms(id);
            self.feel_the_frontier(id);
        }
        self.unite_hordes();
        self.rule_confederations();
    }

    /// Tribes that camp on grass become hordes, and hordes that stopped being tribes are dropped.
    fn adopt_hordes(&mut self) {
        let gone: Vec<u16> = self
            .nomads
            .hordes
            .keys()
            .copied()
            .filter(|&id| {
                !self.is_alive(id)
                    || self.civ(id).stage != stage::TRIBE
                    || self.settlements[self.civ(id).capital as usize].size != size::CAMP
            })
            .collect();
        for id in gone {
            self.nomads.hordes.remove(&id);
        }
        for id in self.tribes() {
            let (home, camp) = (self.civ(id).home, self.civ(id).capital);
            let wandering = self.settlements[camp as usize].size == size::CAMP;
            if wandering && !self.is_herder(id) && self.grazing_home(home) {
                let summer = self.pick_summer(home);
                self.nomads.hordes.insert(
                    id,
                    Horde {
                        herd: 0.8,
                        winter: home,
                        summer,
                        last_raid: self.year - 10,
                    },
                );
            }
        }
    }

    /// The best free grass next to the winter camp, or the camp itself.
    fn pick_summer(&self, winter: u16) -> u16 {
        let mut best: Option<(f64, u16)> = None;
        for &n in &self.world.regions[winter as usize].neighbors {
            let free = self.owner[n as usize] == 0 && self.settled[n as usize] == 0;
            let score = self.pasture(n);
            if free && score > 0.0 && best.is_none_or(|(most, _)| score > most) {
                best = Some((score, n));
            }
        }
        best.map_or(winter, |(_, n)| n)
    }

    /// The herd grows on free grass and dies in drought and hard winters.
    fn graze(&mut self, id: u16) {
        let horde = &self.nomads.hordes[&id];
        let range = self.range_of(horde);
        let total: f64 = range.iter().map(|&r| self.pasture(r)).sum();
        let free: f64 = range
            .iter()
            .filter(|&&r| self.owner[r as usize] == 0)
            .map(|&r| self.pasture(r))
            .sum();
        let share = if total > 0.0 { free / total } else { 0.0 };
        let dry = range.iter().any(|&r| self.drought[r as usize] > 0);
        let cold = matches!(self.climate.era, climate_era::COLD | climate_era::ICE_AGE);
        let north = latitude(f64::from(self.world.regions[horde.winter as usize].y)) > 0.55;
        let hard = 0.03 + if cold { 0.10 } else { 0.0 } + if north { 0.05 } else { 0.0 };
        let (winter, herd) = (horde.winter, horde.herd);
        let blizzard = self.dice.nomads.chance(hard);
        let mut next = herd;
        if blizzard {
            next *= 0.5;
        } else if dry {
            next *= 0.85;
        } else {
            next += 0.12 * (1.4 * share - herd);
        }
        next = next.clamp(0.05, 1.5);
        self.nomads.hordes.get_mut(&id).expect("horde exists").herd = next;
        if next < 0.4 {
            self.people[winter as usize] *= 0.98;
        }
        if blizzard && herd > 0.6 && self.herd_said(told::HARD, id, 150) {
            let (name, place) = (
                self.civ(id).name.clone(),
                self.region_name(winter).to_owned(),
            );
            let texts = vec![
                format!("A winter of ice at {place} killed half the herds of the *{name}*."),
                format!("The *{name}* lost their sheep and horses to a freezing rain at {place}."),
                format!(
                    "Snow sealed the grass at {place}, and the *{name}* watched the herds die."
                ),
            ];
            self.nomad_story(
                event::DISASTER,
                &[id],
                winter,
                false,
                texts,
                "an icy winter on the open steppe",
            );
        }
    }

    /// The camp goes to the other pasture, and back the next year.
    fn move_camp(&mut self, id: u16) {
        let horde = &self.nomads.hordes[&id];
        let (winter, summer) = (horde.winter, horde.summer);
        if winter == summer {
            return;
        }
        let here = self.civ(id).home;
        let next = if here == winter { summer } else { winter };
        if self.owner[next as usize] != 0 {
            // Farmers took the pasture. Look for another.
            let summer = self.pick_summer(winter);
            self.nomads
                .hordes
                .get_mut(&id)
                .expect("horde exists")
                .summer = summer;
            return;
        }
        let camp = self.civ(id).capital;
        self.settled[here as usize] = 0;
        if self.settled[next as usize] != 0 || !self.has_room(next) {
            self.settled[here as usize] = camp;
            return;
        }
        self.settled[next as usize] = camp;
        self.settlements[camp as usize].region = next;
        let moving = self.people[here as usize] * 0.85;
        self.people[here as usize] -= moving;
        self.people[next as usize] += moving;
        let year = self.year;
        let civ = self.civ_mut(id);
        civ.home = next;
        civ.arrived = year;
    }

    /// A horde with a failed herd rides against the nearest farms.
    fn raid_farms(&mut self, id: u16) {
        let horde = &self.nomads.hordes[&id];
        if horde.herd >= 0.55 || self.year - horde.last_raid < 5 || !self.dice.nomads.chance(0.4) {
            return;
        }
        let mut reach = self.range_of(horde);
        for region in reach.clone() {
            reach.extend(
                self.world.regions[region as usize]
                    .neighbors
                    .iter()
                    .copied(),
            );
        }
        reach.sort_unstable();
        reach.dedup();
        let mut best: Option<(u32, u16)> = None;
        for region in reach {
            let victim = self.owner[region as usize];
            if victim == 0 || victim == id || self.civ(victim).stage == stage::TRIBE {
                continue;
            }
            let people = self.people[region as usize] as u32;
            if best.is_none_or(|(most, _)| people > most) {
                best = Some((people, region));
            }
        }
        let Some((_, target)) = best else { return };
        let victim = self.owner[target as usize];
        self.people[target as usize] *= 0.93;
        let ruin = &mut self.ruin[target as usize];
        *ruin = (*ruin + 0.15).min(0.8);
        let loot = &mut self.civ_mut(victim).treasury;
        *loot = (*loot - 0.15).max(-3.0);
        let year = self.year;
        let horde = self.nomads.hordes.get_mut(&id).expect("horde exists");
        horde.last_raid = year;
        horde.herd = (horde.herd + 0.3).min(1.5);
        if self.herd_said(told::RAID, victim, 80) {
            let (name, lost) = (self.civ(id).name.clone(), self.civ(victim).name.clone());
            let place = self.region_name(target).to_owned();
            let texts = vec![
                format!(
                    "After a hard winter the *{name}* rode into *{lost}* and took the grain at {place}."
                ),
                format!("*{name}* herders raided the farms around {place} in *{lost}*."),
                format!(
                    "Hungry riders of the *{name}* drove off the cattle of {place}, in *{lost}*."
                ),
                format!("*{lost}* lost the harvest of {place} to the *{name}* horsemen."),
            ];
            self.nomad_story(
                event::WAR,
                &[id, victim],
                target,
                false,
                texts,
                "the herds needed grain and the farms had it",
            );
        }
    }

    /// Farmers and guns take the grass. The horde settles, or its pastures are taken.
    fn feel_the_frontier(&mut self, id: u16) {
        let horde = &self.nomads.hordes[&id];
        let range = self.range_of(horde);
        let mut owners: BTreeMap<u16, u32> = BTreeMap::new();
        for &r in &range {
            let owner = self.owner[r as usize];
            if owner != 0 {
                *owners.entry(owner).or_default() += 1;
            }
        }
        let squeeze = owners.values().sum::<u32>() as f64 / range.len() as f64;
        if squeeze < 0.3 {
            return;
        }
        let lord = owners
            .iter()
            .max_by_key(|&(&civ, &n)| (n, std::cmp::Reverse(civ)))
            .map(|(&civ, _)| civ)
            .unwrap_or(0);
        let guns = self.arms_level(lord) >= GUNS;
        if guns && self.dice.nomads.chance(0.06) {
            self.fade_horde(id, lord);
        } else if squeeze >= 0.4 && self.dice.nomads.chance(0.02) {
            self.settle_horde(id);
        }
    }

    fn settle_horde(&mut self, id: u16) {
        let (home, camp) = (self.civ(id).home, self.civ(id).capital);
        let place = self.region_name(home).to_owned();
        let village = &mut self.settlements[camp as usize];
        village.size = size::VILLAGE;
        village.name = place.clone();
        self.knowledge[home as usize] = self.knowledge[home as usize].max(0.2);
        self.nomads.hordes.remove(&id);
        if self.herd_said(told::SQUEEZED, id, 100) {
            let name = self.civ(id).name.clone();
            let texts = vec![
                format!(
                    "With the grass fenced in, the *{name}* built huts at {place} and sowed barley."
                ),
                format!("The *{name}* sold their last mares and took up farming at {place}."),
                format!("Squeezed by the plowland, the *{name}* herders settled at {place}."),
            ];
            self.nomad_story(
                event::CULTURE,
                &[id],
                home,
                false,
                texts,
                "plowland crowded out the pastures",
            );
        }
    }

    /// The pastures go to a realm with firearms, and the horde becomes its subjects.
    fn fade_horde(&mut self, id: u16, lord: u16) {
        let (home, camp) = (self.civ(id).home, self.civ(id).capital);
        let (name, lord_name) = (self.civ(id).name.clone(), self.civ(lord).name.clone());
        let place = self.region_name(home).to_owned();
        self.end_settlement(camp);
        self.give(home, lord);
        self.end_civ(id);
        self.nomads.hordes.remove(&id);
        let texts = vec![
            format!(
                "Muskets ended the free riding of the *{name}*, and *{lord_name}* took {place}."
            ),
            format!(
                "*{lord_name}* fenced the steppe at {place}, and the *{name}* were counted and taxed."
            ),
            format!("The last free herders of the *{name}* gave up their horses to *{lord_name}*."),
        ];
        self.herd_said(told::SQUEEZED, lord, 0);
        self.nomad_story(
            event::COLLAPSE,
            &[id, lord],
            home,
            false,
            texts,
            "a stronger realm closed in on the herders",
        );
    }

    // ---- Confederations ----

    /// Full herds next to farmland, and a leader who can hold them together.
    fn unite_hordes(&mut self) {
        let confederations = self.nomads.confederations.len();
        if self.year < RIDING_YEAR
            || confederations >= 2
            || self.year - self.nomads.last_union < 150
        {
            return;
        }
        let ids: Vec<u16> = self.nomads.hordes.keys().copied().collect();
        for &lead in &ids {
            let horde = &self.nomads.hordes[&lead];
            if horde.herd < 0.85 || self.people[self.civ(lead).home as usize] < 250.0 {
                continue;
            }
            if !self.faces_farmland(horde) {
                continue;
            }
            let here = self.civ(lead).home;
            let mut kin: Vec<u16> = ids
                .iter()
                .copied()
                .filter(|&other| {
                    other != lead
                        && self.nomads.hordes[&other].herd >= 0.6
                        && self.world.regions[self.civ(other).home as usize].landmass
                            == self.world.regions[here as usize].landmass
                        && self.distance(here, self.civ(other).home) < 90.0
                })
                .collect();
            kin.truncate(3);
            if kin.is_empty() {
                continue;
            }
            // Raids in the last years mean the clans already ride together.
            let pressed = std::iter::once(&lead)
                .chain(&kin)
                .any(|id| self.year - self.nomads.hordes[id].last_raid < 25);
            let odds = 0.004 * (1 + kin.len()) as f64 * if pressed { 2.5 } else { 1.0 };
            if self.dice.nomads.chance(odds) {
                self.unite_clans(lead, kin);
                return;
            }
        }
    }

    /// A realm lies within three steps of the horde's pastures.
    fn faces_farmland(&self, horde: &Horde) -> bool {
        let mut near = self.range_of(horde);
        for _ in 0..2 {
            for region in near.clone() {
                near.extend(
                    self.world.regions[region as usize]
                        .neighbors
                        .iter()
                        .copied(),
                );
            }
            near.sort_unstable();
            near.dedup();
        }
        near.iter().any(|&r| {
            let owner = self.owner[r as usize];
            owner != 0 && self.civ(owner).stage > stage::TRIBE
        })
    }

    fn unite_clans(&mut self, lead: u16, kin: Vec<u16>) {
        let home = self.civ(lead).home;
        let name = self.civ(lead).name.clone();
        let place = self.region_name(home).to_owned();
        self.nomads.hordes.remove(&lead);
        let mut homes = Vec::new();
        for &other in &kin {
            homes.push(self.civ(other).home);
            let camp = self.civ(other).capital;
            self.end_settlement(camp);
            self.end_civ(other);
            self.nomads.hordes.remove(&other);
        }
        self.found_realm(lead);
        for region in homes {
            if self.owner[region as usize] == 0 {
                self.give(region, lead);
            }
        }
        let camp = self.civ(lead).capital;
        self.settlements[camp as usize].size = size::VILLAGE;
        let civ = self.civ_mut(lead);
        civ.vigor = civ.vigor.max(1.3);
        civ.temper = 0.9;
        civ.stability = 0.9;
        let khan = self.add_person(person_kind::CONQUEROR, lead, "", 28);
        self.person_mut(khan).note = "who united the clans of the steppe".to_owned();
        let reign = self.dice.nomads.between(20, 45);
        self.nomads.confederations.insert(
            lead,
            Confederation {
                khan,
                formed: self.year,
                reign_ends: self.year + reign,
                victim: 0,
            },
        );
        self.nomads.last_union = self.year;
        let khan_name = self.full_name(khan);
        let clans = kin.len() + 1;
        let texts = [
            format!("*{khan_name}* united {clans} clans of the *{name}* and rode out of {place}."),
            format!(
                "The clans of {place} gave their oath to *{khan_name}*, and the *{name}* rode as one."
            ),
            format!("Under *{khan_name}*, {clans} herding peoples became one host: the *{name}*."),
        ];
        self.herd_said(told::UNITED, lead, 0);
        let text = self
            .pick_text(&texts)
            .unwrap_or_else(|| format!("The clans rode as one: the *{name}*."));
        let mut named = vec![lead];
        named.extend(&kin);
        let event = self.log(event::POLITICS, &named, home, true, text);
        self.set_last_why(0, "a strong khan brought the clans together");
        self.mark_key(lead, event);
    }

    fn rule_confederations(&mut self) {
        let ids: Vec<u16> = self.nomads.confederations.keys().copied().collect();
        for id in ids {
            if !self.is_alive(id) {
                // Fell to a revolt or a rival.
                if let Some(c) = self.nomads.confederations.remove(&id) {
                    self.end_person(c.khan);
                }
                continue;
            }
            self.make_war(id);
            let c = &self.nomads.confederations[&id];
            if self.year >= c.reign_ends || self.person(c.khan).died_year.is_some() {
                self.khan_dies(id);
            }
        }
    }

    /// A confederation with nobody to fight picks the richest neighbor.
    fn make_war(&mut self, id: u16) {
        let c = &self.nomads.confederations[&id];
        if self.year - c.formed < 2 || !self.dice.nomads.chance(0.3) {
            return;
        }
        if self.wars_of(id).len() > 1 {
            return;
        }
        let mut best: Option<(f64, u16)> = None;
        for other in self.contacts_of(id) {
            let Some(pact) = self.pacts.get(&crate::diplomacy::pair(id, other)) else {
                continue;
            };
            if !self.is_alive(other)
                || self.civ(other).stage == stage::TRIBE
                || pact.status == status::ALLIED
                || pact.status == status::WAR
                || self.year < pact.truce
            {
                continue;
            }
            let wealth = self.civ(other).population;
            if best.is_none_or(|(most, _)| wealth > most) {
                best = Some((wealth, other));
            }
        }
        let Some((_, victim)) = best else { return };
        let (name, lost) = (self.civ(id).name.clone(), self.civ(victim).name.clone());
        let key = crate::diplomacy::pair(id, victim);
        let focus = self.pacts[&key].focus;
        let place = self.region_name(focus).to_owned();
        self.begin_war(id, victim, format!("{name} Conquest"));
        self.nomads
            .confederations
            .get_mut(&id)
            .expect("exists")
            .victim = victim;
        if self.herd_said(told::WAR, id, 30) {
            let major = self.civ(victim).stage >= stage::KINGDOM;
            let texts = vec![
                format!("The *{name}* host crossed the border and fell on *{lost}* at {place}."),
                format!("Riders of the *{name}* swept into the farmland of *{lost}*."),
                format!(
                    "*{name}* sent its horsemen against the walls of *{lost}*, starting at {place}."
                ),
            ];
            self.nomad_story(
                event::WAR,
                &[id, victim],
                focus,
                major,
                texts,
                "a united host looking for plunder",
            );
        }
    }

    /// The khan is dead. The riders settle in the land they won, choose another, or scatter.
    fn khan_dies(&mut self, id: u16) {
        let c = &self.nomads.confederations[&id];
        let (khan, victim) = (c.khan, c.victim);
        self.end_person(khan);
        let land = self.regions_of(id);
        let farm: Vec<u16> = land
            .iter()
            .copied()
            .filter(|&r| {
                !matches!(
                    self.world.regions[r as usize].biome,
                    biome::STEPPE | biome::DESERT | biome::TUNDRA | biome::SNOW
                )
            })
            .collect();
        let home = self.civ(id).home;
        let name = self.civ(id).name.clone();
        let khan_name = self.full_name(khan);
        if land.len() >= 8 && farm.len() * 2 >= land.len() && self.dice.nomads.chance(0.65) {
            self.nomads.confederations.remove(&id);
            self.settle_conquerors(id, &farm, victim);
        } else if self.dice.nomads.chance(0.35) {
            let heir = self.add_person(person_kind::CONQUEROR, id, "", 30);
            let reign = self.dice.nomads.between(12, 30);
            let c = self.nomads.confederations.get_mut(&id).expect("exists");
            c.khan = heir;
            c.reign_ends = self.year + reign;
            if self.herd_said(told::KHAN, id, 80) {
                let heir_name = self.full_name(heir);
                let texts = vec![
                    format!(
                        "*{khan_name}* died, and *{heir_name}* took the banner of the *{name}*."
                    ),
                    format!(
                        "The clans of the *{name}* chose *{heir_name}* after the death of *{khan_name}*."
                    ),
                    format!(
                        "*{heir_name}* won the horsetail standard of the *{name}* from his rivals."
                    ),
                ];
                self.nomad_story(
                    event::POLITICS,
                    &[id],
                    home,
                    false,
                    texts,
                    "the old khan died",
                );
            }
        } else {
            self.nomads.confederations.remove(&id);
            let major = land.len() >= 12;
            let texts = vec![
                format!("*{khan_name}* died, and the *{name}* split into feuding clans."),
                format!("With *{khan_name}* gone, the clans of the *{name}* rode home."),
                format!(
                    "The sons of *{khan_name}* fought over the *{name}*, and the host broke up."
                ),
            ];
            self.herd_said(told::FELL, id, 0);
            self.nomad_story(
                event::COLLAPSE,
                &[id],
                home,
                major,
                texts,
                "no one could hold the clans together",
            );
            self.collapse(id);
        }
    }

    /// The conquerors keep the farms and take up their customs.
    fn settle_conquerors(&mut self, id: u16, farm: &[u16], victim: u16) {
        let mut cultures: BTreeMap<u8, usize> = BTreeMap::new();
        for &r in farm {
            *cultures
                .entry(self.world.regions[r as usize].culture)
                .or_default() += 1;
        }
        let culture = cultures
            .iter()
            .max_by_key(|&(&c, &n)| (n, std::cmp::Reverse(c)))
            .map_or(self.civ(id).culture, |(&c, _)| c);
        let civ = self.civ_mut(id);
        civ.culture = culture;
        civ.temper *= 0.55;
        let (name, home) = (civ.name.clone(), civ.home);
        let farm_place = self.region_name(farm[0]).to_owned();
        let major = farm.len() >= 12;
        let texts = if victim != 0 && self.civ(victim).ended.is_none() {
            let lost = self.civ(victim).name.clone();
            vec![
                format!("The riders of *{name}* took up the plow and the customs of *{lost}*."),
                format!(
                    "The khans of *{name}* put on the robes of *{lost}* and ruled from a town."
                ),
                format!(
                    "A generation after the conquest, the *{name}* spoke the tongue of *{lost}*."
                ),
            ]
        } else {
            vec![
                format!("The *{name}* gave up the saddle and settled at {farm_place}."),
                format!("The horsemen of *{name}* became landlords at {farm_place}."),
                format!("The conquering *{name}* married into the farms of {farm_place}."),
            ]
        };
        self.herd_said(told::SETTLED, id, 0);
        self.nomad_story(
            event::CULTURE,
            &[id],
            home,
            major,
            texts,
            "conquerors settling among the farmers",
        );
    }

    // ---- Help ----

    /// Whether a story of this kind may be told now. A civ and the whole world are rationed.
    fn herd_said(&mut self, kind: u8, civ: u16, years: i32) -> bool {
        let year = self.year;
        let recent = |key: (u8, u16), gap: i32| {
            self.nomads
                .told
                .get(&key)
                .is_some_and(|&at| year - at < gap)
        };
        if recent((kind, civ), years) || recent((kind, 0), WORLD_GAP[usize::from(kind)]) {
            return false;
        }
        self.nomads.told.insert((kind, civ), year);
        self.nomads.told.insert((kind, 0), year);
        true
    }

    /// Picks one of the texts at random, trying the next if it is too long for an event.
    fn pick_text(&mut self, texts: &[String]) -> Option<String> {
        let first = self.dice.nomads.below(texts.len() as u32) as usize;
        (0..texts.len())
            .map(|i| &texts[(first + i) % texts.len()])
            .find(|text| text.chars().count() <= 120)
            .cloned()
    }

    /// Picks a text that fits in an event and logs it.
    fn nomad_story(
        &mut self,
        kind: u8,
        civs: &[u16],
        region: u16,
        major: bool,
        texts: Vec<String>,
        why: &str,
    ) {
        if let Some(text) = self.pick_text(&texts) {
            self.log(kind, civs, region, major, text);
            self.set_last_why(0, why);
        }
    }

    /// A confederation under a khan fights harder and holds more land.
    pub fn nomads_effect(&self, civ: u16) -> Effect {
        let Some(c) = self.nomads.confederations.get(&civ) else {
            return Effect::NONE;
        };
        // The first years of a khan are the sweep: a whole people on horseback. The job of
        // the military frontier is to be stronger than the farmers for a generation.
        let sweep = if self.year - c.formed < 25 { 2.0 } else { 1.4 };
        Effect {
            stability: 0.1,
            temper: 0.25,
            arms: sweep,
            governs: 1.5,
            ..Effect::NONE
        }
    }
}
