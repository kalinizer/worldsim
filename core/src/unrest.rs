//! Stability, breakaway provinces and collapse.

use crate::{
    contract::{event, size, stage},
    history::{Civ, History},
    realms::{governable, stage_name},
};

impl History {
    pub fn face_unrest(&mut self) {
        self.lose_loose_land();
        for id in self.realms() {
            if !self.is_alive(id) {
                continue;
            }
            self.update_stability(id);
            let stability = self.civ(id).stability;
            if stability < 0.17 && self.dice.unrest.chance(0.045) {
                self.collapse(id);
            } else if stability < 0.33 && self.dice.unrest.chance(0.016) {
                self.lose_province(id);
            }
        }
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
        let rebel = self.raise_realm(id, town, &land, 0.98);
        self.civ_mut(id).stability += 0.16;
        let (old, new) = (self.civ(id).name.clone(), self.civ(rebel).name.clone());
        let place = self.settlements[town as usize].name.clone();
        let text = match self.dice.unrest.below(3) {
            0 => format!("*{new}* broke away from *{old}*."),
            1 => format!("*{place}* rose against *{old}* and crowned a ruler of *{new}*."),
            _ => format!("Unpaid soldiers in *{place}* left *{old}* and founded *{new}*."),
        };
        let event = self.log(event::COLLAPSE, &[rebel, id], seat, true, text);
        self.mark_key(rebel, event);
    }

    /// Makes a new realm out of part of an old one.
    fn raise_realm(&mut self, parent: u16, town: u16, land: &[u16], kept: f64) -> u16 {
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
        self.end_wars_of(id);
        let land = self.regions_of(id);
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
        let wanted = (land.len() / 26)
            .clamp(0, 4)
            .min((self.most_civs() - 2).saturating_sub(others));
        let mut seats: Vec<u16> = Vec::new();
        for &(_, town) in &towns {
            let region = self.settlements[town as usize].region;
            let apart = seats
                .iter()
                .all(|&seat| self.distance(self.settlements[seat as usize].region, region) > 34.0);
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
        let names: Vec<String> = heirs
            .iter()
            .map(|&heir| self.civ(heir).name.clone())
            .collect();
        let text = match names.as_slice() {
            [] => format!("The {rank} of *{old}* collapsed, and its towns stood empty."),
            [one] => format!("The {rank} of *{old}* collapsed. *{one}* rose from its ruins."),
            [one, two] => format!("The {rank} of *{old}* broke in two: *{one}* and *{two}*."),
            [one, two, rest @ ..] => {
                let more = rest.len();
                format!("The {rank} of *{old}* shattered into *{one}*, *{two}* and {more} more.")
            }
        };
        let mut involved = vec![id];
        involved.extend(&heirs);
        let event = self.log(event::COLLAPSE, &involved, home, true, text);
        for &civ in &involved {
            self.mark_key(civ, event);
        }
        self.end_civ(id);
    }
}
