//! Tribes become realms, claim land, found towns and rise in rank.

use crate::minds::plan;
use crate::{
    contract::{age, event, size, stage},
    history::{CIV_COLORS, History, trace},
    names::roman,
    plates::across,
};

pub fn stage_name(stage: u8) -> &'static str {
    match stage {
        stage::TRIBE => "tribe",
        stage::CHIEFDOM => "chiefdom",
        stage::KINGDOM => "kingdom",
        _ => "empire",
    }
}

/// Regions a realm can govern before it starts to strain.
pub fn governable(knowledge: f64, vigor: f64) -> f64 {
    let base = if knowledge < 1.0 {
        9.0 + 30.0 * (knowledge - 0.3).max(0.0)
    } else if knowledge < 3.0 {
        30.0 + 130.0 * (knowledge - 1.0)
    } else {
        290.0 + 25.0 * (knowledge - 3.0)
    };
    base * vigor
}

impl History {
    pub fn grow_realms(&mut self) {
        self.name_successors();
        for id in self.tribes() {
            self.try_to_unite(id);
        }
        for id in self.realms() {
            if self.is_alive(id) {
                self.claim_land(id);
                self.build_towns(id);
                self.rise_in_rank(id);
            }
        }
    }

    /// A settled tribe with enough people around it becomes a chiefdom.
    fn try_to_unite(&mut self, id: u16) {
        let home = self.civ(id).home;
        let settled = self.settlements[self.civ(id).capital as usize].size > size::CAMP;
        let known = self.knowledge[home as usize];
        if !settled || known < 0.34 || self.owner[home as usize] != 0 {
            return;
        }
        let realms = self.realms().len();
        // Far from every realm, a people has time to form its own, however late.
        let remote = self
            .realms()
            .iter()
            .all(|&other| self.distance(home, self.civ(other).home) > 105.0);
        if realms >= self.most_civs() - if remote { 1 } else { 5 } {
            return;
        }
        let mut around = self.people[home as usize];
        let mut free = 0;
        for &n in &self.world.regions[home as usize].neighbors {
            if self.owner[n as usize] == 0 {
                around += self.people[n as usize];
                free += 1;
            }
        }
        // Each new realm makes the next one less likely, so they arrive over centuries.
        let crowding = 1.0 - realms as f64 / (self.most_civs() - 4) as f64;
        let odds = if remote {
            0.0026
        } else {
            0.0060 * crowding * crowding
        };
        if around < 1_500.0 || free < 3 || !self.dice.realms.chance(odds) {
            return;
        }
        self.found_realm(id);
        let name = self.civ(id).name.clone();
        let place = self.region_name(home).to_owned();
        let text = match self.dice.realms.below(3) {
            0 => format!("*{name}* tribes united under one chief."),
            1 => format!("The clans around *{place}* swore loyalty to the chief of *{name}*."),
            _ => format!("A single chief now rules all the *{name}* from *{place}*."),
        };
        let event = self.log_why(
            event::FOUNDING,
            &[id],
            home,
            true,
            text,
            0,
            "farmland that fed many clans",
        );
        self.mark_key(id, event);
    }

    /// Turns a tribe into a chiefdom that owns its home and the free land around it.
    pub fn found_realm(&mut self, id: u16) {
        let home = self.civ(id).home;
        let color = self.choose_color(home);
        let civ = self.civ_mut(id);
        civ.stage = stage::CHIEFDOM;
        civ.color = color;
        civ.stability = 0.75;
        self.give(home, id);
        for n in self.world.regions[home as usize].neighbors.clone() {
            if self.owner[n as usize] == 0 && self.settled[n as usize] == 0 {
                self.give(n, id);
            }
        }
    }

    /// A color no nearby realm uses, or else the one used least and furthest away.
    pub fn choose_color(&mut self, home: u16) -> u8 {
        let mut closeness = [0.0f64; CIV_COLORS as usize];
        for id in self.realms() {
            let civ = self.civ(id);
            if civ.color != 0 {
                let gap = self.distance(home, civ.home).max(1.0);
                closeness[civ.color as usize - 1] += 1.0 + 400.0 / gap;
            }
        }
        let least = closeness.iter().copied().fold(f64::MAX, f64::min);
        let options: Vec<u8> = (1..=CIV_COLORS)
            .filter(|&color| closeness[color as usize - 1] <= least)
            .collect();
        *self.dice.realms.pick(&options)
    }

    /// Realms raised from a fallen empire's towns take a directional name from it, such as
    /// Eastern Vael. Collapses happen at the end of a year, so their heirs are named next spring.
    fn name_successors(&mut self) {
        let Some(fallen_year) = self.year.checked_sub(1) else {
            return;
        };
        let mut fallen: Vec<(u16, u32)> = Vec::new();
        for old in 1..self.civs.len() {
            let old_id = old as u16;
            if self.civ(old_id).ended != Some(fallen_year) {
                continue;
            }
            let event = self.trace_of(trace::FALL, u32::from(old_id), 1);
            if event != 0 {
                fallen.push((old_id, event));
            }
        }
        if fallen.is_empty() {
            return;
        }
        let children: Vec<u16> = self
            .alive
            .iter()
            .copied()
            .filter(|&id| {
                let civ = self.civ(id);
                civ.founded == fallen_year
                    && civ.stage > stage::TRIBE
                    && fallen
                        .iter()
                        .any(|&(_, event)| civ.notable.iter().any(|&(_, noted)| noted == event))
            })
            .collect();
        for child in children {
            let Some(&(old, fall_event)) = fallen.iter().find(|&&(_, event)| {
                self.civ(child)
                    .notable
                    .iter()
                    .any(|&(_, noted)| noted == event)
            }) else {
                continue;
            };
            let old_name = self.civ(old).name.clone();
            let old_home = self.civ(old).home;
            let seat = self.civ(child).home;
            let place = self.region_name(seat).to_owned();
            let prefix = self.direction_prefix(old_home, seat);
            // Heirs of heirs take the old root name, so names never pile up as "New New Western X".
            let new_name = self.free_name(format!("{prefix} {}", root_name(&old_name)));
            self.civ_mut(child).name = new_name.clone();
            let text = match self.dice.realms.below(3) {
                0 => format!(
                    "The heirs of *{old_name}* around *{place}* named their realm *{new_name}*."
                ),
                1 => format!(
                    "*{new_name}* rose from the ruins of *{old_name}*, ruled from *{place}*."
                ),
                _ => format!(
                    "The rulers at *{place}* named their realm *{new_name}*, after *{old_name}*."
                ),
            };
            let text = if text.chars().count() <= 120 {
                text
            } else {
                format!("*{new_name}* took its name from *{old_name}*.")
            };
            let event = self.log_why(
                event::FOUNDING,
                &[child, old],
                seat,
                false,
                text,
                fall_event,
                "it claimed the old empire's legacy",
            );
            self.mark_key(child, event);
        }
    }

    /// Which side of the fallen capital a successor's own seat lies on.
    fn direction_prefix(&self, old_home: u16, seat: u16) -> &'static str {
        if old_home == 0 || seat == 0 {
            return "New";
        }
        let from = &self.world.regions[old_home as usize];
        let to = &self.world.regions[seat as usize];
        let dx = across(f64::from(from.x), f64::from(to.x));
        let dy = f64::from(i32::from(to.y) - i32::from(from.y));
        if dx == 0.0 && dy == 0.0 {
            "New"
        } else if dy.abs() >= dx.abs() {
            if dy < 0.0 { "Northern" } else { "Southern" }
        } else if dx < 0.0 {
            "Western"
        } else {
            "Eastern"
        }
    }

    /// Keeps derived successor names unique without drawing new names.
    fn free_name(&self, base: String) -> String {
        if self.civs.iter().all(|civ| civ.name != base) {
            return base;
        }
        (2u32..)
            .map(|number| format!("{base} {}", roman(number)))
            .find(|name| self.civs.iter().all(|civ| &civ.name != name))
            .expect("there is always a higher number")
    }

    fn claim_land(&mut self, id: u16) {
        let civ = self.civ(id);
        let size = f64::from(civ.regions.max(1));
        let room =
            1.0 - size / (governable(civ.knowledge, civ.vigor) * self.effect(id).governs * 1.25);
        if room <= 0.0 || civ.stability < 0.35 {
            return;
        }
        let drive = if self.mind(id).plan == plan::SETTLE {
            1.25
        } else {
            0.95
        };
        let pace = drive * (0.05 + 0.012 * size.sqrt() * (1.0 + civ.knowledge));
        self.civ_mut(id).reach += pace * room * self.dice.realms.range(0.4, 1.6);
        while self.civ(id).reach >= 1.0 {
            self.civ_mut(id).reach -= 1.0;
            if !self.claim_next(id) {
                break;
            }
        }
    }

    fn claim_next(&mut self, id: u16) -> bool {
        let civ = self.civ(id);
        let home = civ.home;
        let furthest = 42.0 + 75.0 * civ.knowledge;
        let sails = civ.knowledge >= 0.9;
        let mut best: Option<(f64, u16, bool)> = None;
        for region in self.regions_of(id) {
            let here = &self.world.regions[region as usize];
            let by_land = here.neighbors.iter().map(|&n| (n, false));
            let by_sea = here.sea_links.iter().filter(|_| sails).map(|&n| (n, true));
            for (n, sea) in by_land.chain(by_sea) {
                if self.owner[n as usize] != 0 {
                    continue;
                }
                let distance = self.distance(home, n);
                if distance > furthest {
                    continue;
                }
                let land = &self.world.regions[n as usize];
                let mut score = (land.fertility + 1.0) * (1.0 - 0.75 * distance / furthest);
                if sea {
                    score *= if self.civ(id).knowledge < 1.6 {
                        0.15
                    } else {
                        0.4
                    };
                }
                // Filling gaps keeps borders tidy.
                let own = land
                    .neighbors
                    .iter()
                    .filter(|&&m| self.owner[m as usize] == id)
                    .count();
                score *= (0.5 + own as f64 * 0.35) * self.land_taste(id, n);
                if best.is_none_or(|(most, _, _)| score > most) {
                    best = Some((score, n, sea));
                }
            }
        }
        let Some((score, region, sea)) = best else {
            return false;
        };
        // Barren land is not worth ruling until a realm is advanced enough to use it.
        let worth_it = (4.2 - 1.6 * self.civ(id).knowledge).max(0.6);
        if score < worth_it {
            return false;
        }
        self.absorb_tribe(id, region);
        self.give(region, id);
        if sea && self.has_room(region) && self.people[region as usize] > 60.0 {
            let place = self.region_name(region).to_owned();
            self.found_settlement(id, region, size::VILLAGE, place.clone());
            let name = self.civ(id).name.clone();
            let text = match self.dice.realms.below(2) {
                0 => format!("*{name}* founded the port of *{place}* across the water."),
                _ => format!("Ships from *{name}* landed at *{place}* and stayed."),
            };
            self.log(event::FOUNDING, &[id], region, false, text);
            self.set_last_why(0, "settlers crossed the sea for new land");
        }
        true
    }

    /// If a tribe lives here, it joins the realm that just claimed the land.
    fn absorb_tribe(&mut self, id: u16, region: u16) {
        let settlement = self.settled[region as usize];
        if settlement == 0 {
            return;
        }
        let tribe = self.settlements[settlement as usize].civ;
        if tribe == 0 || self.civ(tribe).stage != stage::TRIBE {
            return;
        }
        let (name, lost) = (self.civ(id).name.clone(), self.civ(tribe).name.clone());
        let place = self.region_name(region).to_owned();
        let text = match self.dice.realms.below(8) {
            0 => format!("The *{lost}* bent the knee to *{name}*."),
            1 => format!("*{name}* took in the *{lost}* and their land."),
            2 => format!("The *{lost}* joined *{name}* in return for protection."),
            3 => format!("The elders of the *{lost}* swore loyalty to *{name}*."),
            4 => format!("Hunger drove the *{lost}* of {place} into the arms of *{name}*."),
            5 => format!("*{name}* won over the *{lost}* with gifts of grain and cloth."),
            6 => format!("A marriage brought the *{lost}* of {place} under *{name}*."),
            _ => format!("*{name}* claimed {place}, and the *{lost}* became its subjects."),
        };
        self.log_why(
            event::DIPLOMACY,
            &[id, tribe],
            region,
            false,
            text,
            0,
            "a stronger neighbour closed in",
        );
        let town = &mut self.settlements[settlement as usize];
        if town.size == size::CAMP {
            town.size = size::VILLAGE;
            town.name = place;
        }
        self.end_civ(tribe);
    }

    fn build_towns(&mut self, id: u16) {
        if self.dice.realms.chance(0.05) {
            self.found_town(id);
        }
        for town in self.settlements_of(id) {
            let region = self.settlements[town as usize].region;
            let people = self.people[region as usize];
            let now = self.settlements[town as usize].size;
            if people < 70.0 && self.civ(id).capital != town {
                self.end_settlement(town);
                let place = self.settlements[town as usize].name.clone();
                let name = self.civ(id).name.clone();
                let text = format!("The last families left *{place}* in *{name}*.");
                self.log_why(
                    event::COLLAPSE,
                    &[id],
                    region,
                    false,
                    text,
                    0,
                    "too few people to hold the town",
                );
                continue;
            }
            let wanted = self.fitting_size(id, town, people);
            if wanted > now && self.dice.realms.chance(0.03) {
                self.settlements[town as usize].size = now + 1;
                self.note_new_walls(id, town, now + 1);
            }
        }
    }

    fn fitting_size(&self, id: u16, town: u16, people: f64) -> u8 {
        let civ = self.civ(id);
        let people = if civ.capital == town {
            people * 2.0
        } else {
            people
        };
        if civ.age >= age::MODERN && people > 260_000.0 {
            size::METROPOLIS
        } else if civ.age >= age::INDUSTRIAL && people > 85_000.0 {
            size::FACTORY_CITY
        } else if civ.age >= age::SAIL && people > 32_000.0 {
            size::CITY
        } else if civ.age >= age::MEDIEVAL && people > 21_000.0 {
            size::CASTLE
        } else if civ.knowledge >= 1.15 && people > 5_200.0 {
            size::WALLED_TOWN
        } else if civ.age >= age::ANCIENT && people > 1_900.0 {
            size::TOWN
        } else {
            size::VILLAGE
        }
    }

    /// Only the first walls and the first castle of a realm make the log.
    fn note_new_walls(&mut self, id: u16, town: u16, size: u8) {
        if !matches!(size, size::WALLED_TOWN | size::CASTLE) {
            return;
        }
        let earlier = self
            .settlements_of(id)
            .iter()
            .any(|&other| other != town && self.settlements[other as usize].size >= size);
        if earlier {
            return;
        }
        let region = self.settlements[town as usize].region;
        let place = self.settlements[town as usize].name.clone();
        let name = self.civ(id).name.clone();
        let text = if size == size::WALLED_TOWN {
            format!("*{name}* raised the first walls around *{place}*.")
        } else {
            format!("Masons finished a great stone castle at *{place}* in *{name}*.")
        };
        self.log(event::FOUNDING, &[id], region, false, text);
        self.set_last_why(
            0,
            if size == size::WALLED_TOWN {
                "a growing town worth defending"
            } else {
                "a rich realm could pay its masons"
            },
        );
    }

    fn found_town(&mut self, id: u16) {
        let towns = self.settlements_of(id).len();
        if towns > 1 + self.civ(id).regions as usize / 10 {
            return;
        }
        let mut sites: Vec<(u32, u16)> = self
            .regions_of(id)
            .into_iter()
            .filter(|&region| self.people[region as usize] > 220.0)
            .map(|region| (self.people[region as usize] as u32, region))
            .collect();
        sites.sort_unstable_by_key(|&(people, region)| (std::cmp::Reverse(people), region));
        let Some((_, region)) = sites.into_iter().find(|&(_, region)| self.has_room(region)) else {
            return;
        };
        let place = self.region_name(region).to_owned();
        self.found_settlement(id, region, size::VILLAGE, place.clone());
        let name = self.civ(id).name.clone();
        let land = &self.world.regions[region as usize];
        let text = match (land.coast, self.dice.realms.below(3)) {
            (true, 0 | 1) => format!("*{name}* founded the port of *{place}*."),
            (_, 0) => format!("*{name}* founded *{place}*."),
            (_, 1) => format!("Settlers from *{name}* built a new town at *{place}*."),
            _ => format!("A market grew into the town of *{place}* in *{name}*."),
        };
        self.log(event::FOUNDING, &[id], region, false, text);
        self.set_last_why(0, "a crowded countryside needed a market");
    }

    fn rise_in_rank(&mut self, id: u16) {
        let civ = self.civ(id);
        let next = match civ.stage {
            stage::CHIEFDOM => civ.regions >= 16 && civ.knowledge >= 0.85,
            stage::KINGDOM => civ.regions >= 95 && civ.knowledge >= 1.2 && civ.stability > 0.5,
            _ => false,
        };
        let (home, name, rank) = (civ.home, civ.name.clone(), civ.stage + 1);
        if !next || !self.dice.realms.chance(0.03) {
            return;
        }
        self.civ_mut(id).stage = rank;
        let capital = self.settlements[self.civ(id).capital as usize].name.clone();
        let text = if rank == stage::KINGDOM {
            match self.dice.realms.below(2) {
                0 => format!("The chief of *{name}* was crowned king at *{capital}*."),
                _ => format!("*{name}* became a kingdom, ruled from *{capital}*."),
            }
        } else {
            match self.dice.realms.below(2) {
                0 => format!("The ruler of *{name}* took the title of emperor."),
                _ => format!("*{name}* declared itself an empire."),
            }
        };
        let regions = self.civ(id).regions;
        let why = format!("it now held {regions} regions");
        let event = self.log_why(event::FOUNDING, &[id], home, true, text, 0, &why);
        self.mark_key(id, event);
    }
}

/// A successor's name without the words earlier successors put in front and the number behind:
/// "New Western Hesker II" gives "Hesker".
pub(crate) fn root_name(name: &str) -> &str {
    const PREFIXES: [&str; 5] = ["New ", "Northern ", "Southern ", "Eastern ", "Western "];
    let mut rest = name;
    while let Some(next) = PREFIXES.iter().find_map(|p| rest.strip_prefix(p)) {
        if next.is_empty() {
            break;
        }
        rest = next;
    }
    match rest.rsplit_once(' ') {
        Some((head, tail))
            if !head.is_empty()
                && !tail.is_empty()
                && tail.chars().all(|c| matches!(c, 'I' | 'V' | 'X' | 'L')) =>
        {
            head
        }
        _ => rest,
    }
}

#[cfg(test)]
mod root_name_tests {
    use super::root_name;

    #[test]
    fn successor_prefixes_and_numbers_come_off() {
        assert_eq!(root_name("New New Western Hesker"), "Hesker");
        assert_eq!(root_name("Northern Ash II"), "Ash");
        assert_eq!(root_name("Hesker"), "Hesker");
        assert_eq!(root_name("New"), "New");
        assert_eq!(root_name("Sea of Vix"), "Sea of Vix");
    }
}
