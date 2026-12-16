//! Droughts and plagues.

use crate::{
    contract::{event, stage},
    effects::Effect,
    history::History,
};

impl History {
    pub fn climate_effect(&self, _civ: u16) -> Effect {
        Effect::NONE
    }

    pub fn climate_food(&self, _region: u16) -> f64 {
        1.0
    }

    pub fn change_climate(&mut self) {
        for years in &mut self.drought {
            *years = years.saturating_sub(1);
        }
        if self.dice.climate.chance(0.035) {
            self.start_drought();
        }
        if self.dice.climate.chance(0.003) {
            self.spread_plague();
        }
    }

    fn start_drought(&mut self) {
        let count = self.owner.len() as u32 - 1;
        let center = 1 + self.dice.climate.below(count) as u16;
        let radius = self.dice.climate.range(30.0, 85.0);
        let length = 3 + self.dice.climate.below(7) as u8;
        let mut struck = 0.0;
        for region in 1..self.owner.len() as u16 {
            if self.distance(center, region) <= radius {
                let slot = region as usize;
                self.drought[slot] = self.drought[slot].max(length);
                struck += self.people[slot];
            }
        }
        // Only worth a line in the log if a realm suffers from it.
        let owner = self.owner[center as usize];
        if owner != 0 && length >= 6 && struck > 8_000.0 {
            let name = self.civ(owner).name.clone();
            let place = self.region_name(center).to_owned();
            let text = match self.dice.climate.below(3) {
                0 => format!("The rains failed around {place}, and *{name}* went hungry."),
                1 => format!("A {length}-year drought settled over {place} in *{name}*."),
                _ => format!("Wells ran dry in {place}, and famine spread through *{name}*."),
            };
            self.log(event::COLLAPSE, &[owner], center, false, text);
        }
    }

    /// Starts in a crowded realm and travels along trade and borders.
    fn spread_plague(&mut self) {
        let realms: Vec<u16> = self
            .realms()
            .into_iter()
            .filter(|&id| self.civ(id).population > 60_000.0)
            .collect();
        if realms.is_empty() {
            return;
        }
        let first = *self.dice.climate.pick(&realms);
        let mut sick = vec![first];
        for other in self.contacts_of(first) {
            if self.civ(other).stage > stage::TRIBE
                && sick.len() < 4
                && self.dice.climate.chance(0.55)
            {
                sick.push(other);
            }
        }
        let deaths = self.dice.climate.range(0.14, 0.36);
        for region in 1..self.owner.len() {
            if sick.contains(&self.owner[region]) {
                self.people[region] *= 1.0 - deaths;
            }
        }
        for &id in &sick {
            let civ = self.civ_mut(id);
            civ.stability = (civ.stability - 0.12).max(0.0);
        }
        let name = self.civ(first).name.clone();
        let home = self.civ(first).home;
        let text = match sick.as_slice() {
            [_, second] => {
                let second = self.civ(*second).name.clone();
                format!("A plague carried by traders struck *{name}* and *{second}*.")
            }
            [_, _, _, ..] => {
                let others = sick.len() - 1;
                format!("A great plague spread from *{name}* to {others} neighboring realms.")
            }
            _ => format!("A plague emptied the streets of *{name}*."),
        };
        self.log(event::COLLAPSE, &sick, home, true, text);
    }
}
