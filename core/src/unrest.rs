//! Stability, breakaway provinces and collapse.

use std::collections::BTreeMap;

use crate::{
    contract::{age, event, path, size, stage, status},
    history::{Civ, History, trace},
    realms::{governable, stage_name},
};

/// A neighbouring realm that might take in a rebel province.
#[derive(Clone, Copy)]
struct Suitor {
    realm: u16,
    /// The province's people share its culture, folk or faith.
    kindred: bool,
    /// It is at war with, or a rival of, the overlord.
    hostile: bool,
}

/// What brought a realm down, which decides how it breaks.
#[derive(Clone, Copy, PartialEq)]
enum Shape {
    /// An empty treasury: many small states.
    Debt,
    /// A lost war: the winner takes the border lands.
    Conquest(u16),
    /// A fight over the crown: two halves.
    Succession,
    /// Hunger: the people scatter and the towns empty.
    Famine,
    Unrest,
}

impl History {
    pub fn face_unrest(&mut self) {
        self.keep_seats();
        self.lose_loose_land();
        for id in self.realms() {
            if !self.is_alive(id) {
                continue;
            }
            self.update_stability(id);
            self.guilds_resist(id);
            let stability = self.civ(id).stability;
            if stability < 0.17 && self.dice.unrest.chance(0.045) {
                self.collapse(id);
            } else if stability < 0.33 && self.dice.unrest.chance(0.016) {
                self.lose_province(id);
            }
        }
    }

    /// A realm whose seat has passed to another realm crowns a new capital. Land can change
    /// hands under a court by lease or conquest, and a realm must not rule from foreign soil.
    fn keep_seats(&mut self) {
        for id in self.realms() {
            let capital = self.civ(id).capital;
            let holds = self
                .settlements
                .get(capital as usize)
                .is_some_and(|town| town.ended.is_none() && town.civ == id);
            if !holds {
                self.move_capital(id);
            }
        }
    }

    /// Guilds in a craft realm push back against the first machines, costing a little
    /// stability on the year it enters the Industrial Age.
    fn guilds_resist(&mut self, id: u16) {
        let civ = self.civ(id);
        if civ.path != path::CRAFTS || civ.age != age::INDUSTRIAL {
            return;
        }
        let key = u32::from(id) << 8 | u32::from(age::INDUSTRIAL);
        let age_event = self.trace_of(trace::AGE, key, 0);
        if age_event == 0 {
            return;
        }
        let stability = (self.civ(id).stability - 0.12).clamp(0.0, 1.0);
        self.civ_mut(id).stability = stability;
        let (name, town, region) = {
            let civ = self.civ(id);
            let seat = &self.settlements[civ.capital as usize];
            (civ.name.clone(), seat.name.clone(), seat.region)
        };
        let text = match self.dice.unrest.below(3) {
            0 => format!(
                "The guilds of *{name}* resisted the new machines, and their workshops fell quiet."
            ),
            1 => format!(
                "Guilds in *{town}* refused the new machines, and anger spread through *{name}*."
            ),
            _ => format!(
                "The guilds of *{name}* opposed the new machines, and work in their shops slowed."
            ),
        };
        self.log_why(
            event::ECONOMY,
            &[id],
            region,
            false,
            text,
            age_event,
            "guilds feared for their old trades",
        );
    }

    fn update_stability(&mut self, id: u16) {
        let swing = self.dice.unrest.range(-0.06, 0.06);
        let mut dry = 0.0;
        let mut foreign = 0.0;
        let mut total: f64 = 1.0;
        let culture = self.civ(id).culture;
        for region in 1..self.owner.len() {
            if self.owner[region] == id {
                total += 1.0;
                dry += f64::from(u8::from(self.drought[region] > 0));
                foreign += f64::from(u8::from(self.world.regions[region].culture != culture));
            }
        }
        let year = self.year;
        let effect = self.effect(id);
        // A coin nobody trusts is its own kind of trouble.
        let debased = self.debasement(id);
        let civ = self.civ_mut(id);
        civ.fortune = (civ.fortune * 0.985 + swing).clamp(-0.6, 0.6);
        let room = governable(civ.knowledge, civ.vigor) * effect.governs;
        let strain = (f64::from(civ.regions) / room - 1.0).max(0.0);
        let old_age = f64::from((year - civ.founded - 250).max(0)) / 2_600.0;
        let aim = 0.74 + 0.9 * civ.fortune
            - 0.42 * strain
            - 0.26 * civ.weariness
            - 0.30 * dry / total
            - 0.14 * foreign / total
            - old_age.min(0.28)
            - 0.12 * debased
            + effect.stability;
        civ.stability = (civ.stability + 0.07 * (aim - civ.stability)).clamp(0.0, 1.0);
    }

    /// The town furthest from the capital leaves, along with the land around it.
    fn lose_province(&mut self, id: u16) {
        let home = self.civ(id).home;
        let culture = self.civ(id).culture;
        let mut best: Option<(f64, u16)> = None;
        for town in self.settlements_of(id) {
            let region = self.settlements[town as usize].region;
            let mut pull = self.distance(home, region);
            if self.world.regions[region as usize].culture != culture {
                pull += 45.0;
            }
            if town != self.civ(id).capital
                && pull > 30.0
                && best.is_none_or(|(most, _)| pull > most)
            {
                best = Some((pull, town));
            }
        }
        let Some((_, town)) = best else { return };
        let seat = self.settlements[town as usize].region;
        let radius = 26.0 + self.dice.unrest.range(0.0, 45.0);
        let land: Vec<u16> = self
            .regions_of(id)
            .into_iter()
            .filter(|&region| {
                let away = self.distance(seat, region);
                away < radius && away < self.distance(home, region)
            })
            .collect();
        if land.len() < 5 || self.realms().len() >= self.most_civs() - 4 {
            return;
        }
        if let Some(suitor) = self.rebel_suitor(id, seat, &land) {
            let odds = 0.25
                + if suitor.kindred { 0.2 } else { 0.0 }
                + if suitor.hostile { 0.2 } else { 0.0 };
            if self.dice.unrest.chance(odds) {
                self.join_rebel(id, town, &land, suitor);
                return;
            }
        }
        let rebel = self.raise_realm(id, town, &land, 0.98);
        self.civ_mut(id).stability += 0.16;
        let (old, new) = (self.civ(id).name.clone(), self.civ(rebel).name.clone());
        let place = self.settlements[town as usize].name.clone();
        let text = match self.dice.unrest.below(3) {
            0 => format!("*{new}* broke away from *{old}*."),
            1 => format!("*{place}* rose against *{old}* and crowned a ruler of *{new}*."),
            _ => format!("Unpaid soldiers in *{place}* left *{old}* and founded *{new}*."),
        };
        let hunger = self.trace_of(trace::HUNGER, u32::from(id), 15);
        let (cause, why) = if hunger != 0 {
            (hunger, "hunger and anger at the capital")
        } else {
            (0, "a province too far from its rulers")
        };
        let event = self.log_why(event::COLLAPSE, &[rebel, id], seat, true, text, cause, why);
        self.mark_key(rebel, event);
        self.trace_set(trace::UPHEAVAL, u32::from(id), event);
    }

    /// The neighbouring realm with the best claim on a rebel province: one that shares the
    /// province's people or is an enemy of the overlord. The longest border wins, then the
    /// lowest id.
    fn rebel_suitor(&self, overlord: u16, seat: u16, land: &[u16]) -> Option<Suitor> {
        let mut borders: BTreeMap<u16, u32> = BTreeMap::new();
        for &region in land {
            for &next in &self.world.regions[region as usize].neighbors {
                let other = self.owner[next as usize];
                if other != 0 && other != overlord {
                    *borders.entry(other).or_insert(0) += 1;
                }
            }
        }
        let mut best: Option<(u32, Suitor)> = None;
        for (&realm, &border) in &borders {
            if !self.is_alive(realm) || self.civ(realm).stage == stage::TRIBE {
                continue;
            }
            let kindred = self.kindred(realm, seat);
            let hostile = matches!(
                self.status_between(overlord, realm),
                status::WAR | status::RIVAL
            );
            if !kindred && !hostile {
                continue;
            }
            let pull = border + 40 * u32::from(hostile) + 20 * u32::from(kindred);
            if best.as_ref().is_none_or(|(most, _)| pull > *most) {
                best = Some((
                    pull,
                    Suitor {
                        realm,
                        kindred,
                        hostile,
                    },
                ));
            }
        }
        best.map(|(_, suitor)| suitor)
    }

    /// Whether a realm's people are close to those of a region: the same culture, folk or
    /// faith.
    fn kindred(&self, realm: u16, region: u16) -> bool {
        let civ = self.civ(realm);
        if civ.culture == self.world.regions[region as usize].culture {
            return true;
        }
        let folk = self.folk_of[region as usize];
        if folk != 0 && civ.folk == folk {
            return true;
        }
        let faith = self.faith_of[region as usize];
        faith != 0 && civ.faith == faith
    }

    /// A rebel province joins a neighbouring realm instead of crowning a ruler of its own.
    fn join_rebel(&mut self, overlord: u16, town: u16, land: &[u16], suitor: Suitor) {
        let seat = self.settlements[town as usize].region;
        let place = self.settlements[town as usize].name.clone();
        let old = self.civ(overlord).name.clone();
        let new = self.civ(suitor.realm).name.clone();
        for &region in land {
            self.give(region, suitor.realm);
        }
        self.civ_mut(overlord).stability += 0.16;
        let text = match self.dice.unrest.below(4) {
            0 => format!("*{place}* rose against *{old}* and joined *{new}*."),
            1 => format!("The rebels of *{place}* swore loyalty to *{new}* instead of *{old}*."),
            2 => format!("*{new}* took in the rebel province of *{place}* from *{old}*."),
            _ => format!("Unpaid soldiers in *{place}* left *{old}* and went over to *{new}*."),
        };
        let why = if suitor.hostile && suitor.kindred {
            "a kindred neighbour and an old enemy"
        } else if suitor.hostile {
            "a neighbour at war with its ruler"
        } else {
            "a neighbour of the same people"
        };
        let cause = self.trace_of(trace::HUNGER, u32::from(overlord), 15);
        let event = self.log_why(
            event::COLLAPSE,
            &[suitor.realm, overlord],
            seat,
            true,
            text,
            cause,
            why,
        );
        self.mark_key(suitor.realm, event);
        self.mark_key(overlord, event);
        self.trace_set(trace::UPHEAVAL, u32::from(overlord), event);
    }

    /// What brought a realm down: its shape, the earlier event behind it and a few words why.
    fn why_collapse(&self, id: u16) -> (Shape, u32, String) {
        let civ = self.civ(id);
        let id32 = u32::from(id);
        let fight = self.trace_of(trace::SUCCESSION, id32, 25);
        let hunger = self.trace_of(trace::HUNGER, id32, 20);
        let lost = self.trace_of(trace::LOST_CAPITAL, id32, 40);
        let winner = self
            .conqueror_of(id)
            .filter(|&w| self.is_alive(w) && self.civ(w).stage > stage::TRIBE);
        match winner {
            Some(w) if lost != 0 || civ.weariness > 0.4 => {
                let why = crate::war::fit("a lost war with ", &self.civ(w).name);
                (Shape::Conquest(w), lost, why)
            }
            _ if civ.treasury < -0.5 => (Shape::Debt, 0, "an empty treasury".to_owned()),
            _ if fight != 0 || self.crown_in_dispute(id) => (
                Shape::Succession,
                fight,
                "a fight over the crown".to_owned(),
            ),
            _ if hunger != 0 => (Shape::Famine, hunger, "famine and hungry people".to_owned()),
            _ => {
                let room = governable(civ.knowledge, civ.vigor) * self.effect(id).governs;
                let why = if f64::from(civ.regions) > 1.3 * room {
                    "a realm too big for its rulers to govern"
                } else if civ.weariness > 0.3 {
                    "years of war and weariness"
                } else if self.year - civ.founded > 900 {
                    "an old realm whose rulers had lost their grip"
                } else {
                    "years of unrest"
                };
                (Shape::Unrest, 0, why.to_owned())
            }
        }
    }

    /// The winner of a war takes every border land it can reach. Returns how many.
    fn carve_up(&mut self, land: &mut Vec<u16>, winner: u16) -> usize {
        let mut taken = 0;
        // Two passes, so the winner's new land can pull in the next ring.
        for _ in 0..2 {
            let reach: Vec<u16> = land
                .iter()
                .copied()
                .filter(|&r| {
                    self.world.regions[r as usize]
                        .neighbors
                        .iter()
                        .any(|&n| self.owner[n as usize] == winner)
                })
                .collect();
            for region in reach {
                self.give(region, winner);
                land.retain(|&r| r != region);
                taken += 1;
            }
        }
        taken
    }

    /// Makes a new realm out of part of an old one.
    pub(crate) fn raise_realm(&mut self, parent: u16, town: u16, land: &[u16], kept: f64) -> u16 {
        let seat = self.settlements[town as usize].region;
        let culture = self.world.regions[seat as usize].culture;
        let name = self.namer.people(culture);
        let mut civ = Civ::new_tribe(name, culture, seat, self.year, &mut self.dice.unrest);
        civ.knowledge = self.civ(parent).knowledge * kept;
        civ.stage = if land.len() >= 16 && civ.knowledge > 0.85 {
            stage::KINGDOM
        } else {
            stage::CHIEFDOM
        };
        let old = self.civ(parent);
        civ.folk = old.folk;
        civ.faith = old.faith;
        civ.path = old.path;
        civ.wealth = old.wealth;
        civ.capital = town;
        civ.stability = 0.7;
        civ.color = self.choose_color(seat);
        let id = self.add_civ(civ);
        self.skip_known_discoveries(id);
        for &region in land {
            self.give(region, id);
        }
        id
    }

    /// The heirs of a fallen realm lose its far lands one by one, over a lifetime or two.
    fn lose_loose_land(&mut self) {
        let due: Vec<(u16, u16)> = self
            .loose
            .iter()
            .filter(|&(_, &(_, year))| year <= self.year)
            .map(|(&region, &(heir, _))| (region, heir))
            .collect();
        for (region, heir) in due {
            self.loose.remove(&region);
            let town = self.settled[region as usize];
            let lost = self.owner[region as usize] == heir
                && !(town != 0 && self.civ(heir).capital == town);
            // An heir that has found its feet keeps what it has.
            if !lost || self.dice.unrest.chance(0.6 * self.civ(heir).stability) {
                continue;
            }
            self.owner[region as usize] = 0;
            if town != 0 {
                let knowledge = self.civ(heir).knowledge;
                self.let_go(town, knowledge);
            }
        }
    }

    /// A town left without a ruler becomes a free tribe again, or is abandoned.
    fn let_go(&mut self, town: u16, knowledge: f64) {
        if !self.dice.unrest.chance(0.5) {
            self.end_settlement(town);
            return;
        }
        let region = self.settlements[town as usize].region;
        let culture = self.world.regions[region as usize].culture;
        let name = self.namer.people(culture);
        let mut tribe = Civ::new_tribe(name, culture, region, self.year, &mut self.dice.unrest);
        tribe.knowledge = (knowledge * 0.6).min(0.5);
        tribe.capital = town;
        let tribe = self.add_civ(tribe);
        self.settlements[town as usize].civ = tribe;
        self.settlements[town as usize].size = size::VILLAGE;
    }

    /// The realm ends. Its larger towns may each carry on alone. They take all of its land, but
    /// what lies far from them slips away again over the next decades.
    pub fn collapse(&mut self, id: u16) {
        let (shape, cause, why) = self.why_collapse(id);
        self.end_wars_of(id);
        let mut land = self.regions_of(id);
        let mut taken = 0;
        if let Shape::Conquest(winner) = shape {
            taken = self.carve_up(&mut land, winner);
        }
        let mut towns: Vec<(u32, u16)> = self
            .settlements_of(id)
            .into_iter()
            .map(|town| {
                let region = self.settlements[town as usize].region;
                (self.people[region as usize] as u32, town)
            })
            .collect();
        towns.sort_unstable_by_key(|&(people, town)| (std::cmp::Reverse(people), town));

        let others = self.realms().len() - 1;
        let wanted = match shape {
            Shape::Debt => (land.len() / 12).clamp(2, 6),
            Shape::Conquest(_) => (land.len() / 26).clamp(0, 2),
            Shape::Succession => 2,
            Shape::Famine => 0,
            Shape::Unrest => (land.len() / 26).clamp(0, 4),
        }
        .min((self.most_civs() - 2).saturating_sub(others));
        let gap = if shape == Shape::Debt { 22.0 } else { 34.0 };
        let mut seats: Vec<u16> = Vec::new();
        for &(_, town) in &towns {
            let region = self.settlements[town as usize].region;
            let apart = seats
                .iter()
                .all(|&seat| self.distance(self.settlements[seat as usize].region, region) > gap);
            if seats.len() < wanted && apart {
                seats.push(town);
            }
        }

        let mut shares: Vec<Vec<u16>> = vec![Vec::new(); seats.len()];
        let mut far: Vec<(f64, u16, usize)> = Vec::new();
        for &region in &land {
            let mut nearest: Option<(f64, usize)> = None;
            for (index, &seat) in seats.iter().enumerate() {
                let away = self.distance(self.settlements[seat as usize].region, region);
                if nearest.is_none_or(|(least, _)| away < least) {
                    nearest = Some((away, index));
                }
            }
            match nearest {
                Some((away, index)) if away < 52.0 => shares[index].push(region),
                Some((away, index)) => far.push((away, region, index)),
                None => self.owner[region as usize] = 0,
            }
            self.people[region as usize] *= 0.90;
            self.ruin[region as usize] = (self.ruin[region as usize] + 0.2).min(0.8);
        }
        let mut heirs = Vec::new();
        for (index, share) in shares.iter().enumerate() {
            let kept = self.dice.unrest.range(0.88, 0.98);
            heirs.push(self.raise_realm(id, seats[index], share, kept));
        }
        for (away, region, index) in far {
            self.give(region, heirs[index]);
            // The furthest land goes first.
            let holds = (70.0 - 0.35 * (away - 52.0)).max(12.0) * self.dice.unrest.range(0.1, 1.3);
            self.loose
                .insert(region, (heirs[index], self.year + 1 + holds as i32));
        }

        // Towns left without a ruler become free tribes again, or are abandoned.
        for &(_, town) in &towns {
            let region = self.settlements[town as usize].region;
            if self.owner[region as usize] != 0 {
                continue;
            }
            let knowledge = self.civ(id).knowledge;
            self.let_go(town, knowledge);
        }

        let (old, home) = (self.civ(id).name.clone(), self.civ(id).home);
        let rank = stage_name(self.civ(id).stage);
        let years = self.year - self.civ(id).founded;
        let names: Vec<String> = heirs
            .iter()
            .map(|&heir| self.civ(heir).name.clone())
            .collect();
        let winner = match shape {
            Shape::Conquest(w) => self.civ(w).name.clone(),
            _ => String::new(),
        };
        let head = format!("The {rank} of *{old}* collapsed");
        let tail = match names.as_slice() {
            [] if shape == Shape::Famine => ", and famine scattered its people.".to_owned(),
            [] if taken > 0 => format!(", and *{winner}* took its land."),
            [] => ", and its towns stood empty.".to_owned(),
            [one] if taken > 0 => {
                format!(". *{winner}* took the border, and *{one}* held the rest.")
            }
            [one] => format!(". *{one}* rose from its ruins."),
            [one, two] if shape == Shape::Succession => {
                format!(" in a war between two heirs: *{one}* and *{two}*.")
            }
            [one, two] => format!(" and broke in two: *{one}* and *{two}*."),
            [one, two, rest @ ..] => {
                format!(
                    " and shattered into *{one}*, *{two}* and {} more.",
                    rest.len()
                )
            }
        };
        let plain = format!("{head}{tail}");
        let aged = format!(
            "After {years} years, the {}",
            plain.trim_start_matches("The ")
        );
        let text = if aged.chars().count() <= 120 {
            aged
        } else {
            plain
        };
        let mut involved = vec![id];
        involved.extend(&heirs);
        let event = self.log_why(event::COLLAPSE, &involved, home, true, text, cause, &why);
        for &civ in &involved {
            self.mark_key(civ, event);
        }
        self.trace_set(trace::FALL, u32::from(id), event);
        self.end_civ(id);
    }
}
