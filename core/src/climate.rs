//! Climate over the centuries, droughts and plagues.
//!
//! Temperature is a slow natural wave plus a small random walk, plus the warming
//! industry causes. Everything that must be remembered between years lives in
//! `climate` and in slot 0 of `drought`, which no region uses (see `NOTES`).

use crate::{
    contract::{HEIGHT, START_YEAR, age, biome, climate_era, event, land_state, stage},
    effects::Effect,
    history::History,
    worldgen::FLAG_COAST,
};

/// Bits kept in `drought[0]`: which pollution events have been told.
mod told {
    pub const WARNED: u8 = 1;
    pub const HARVEST: u8 = 2;
    pub const TREATY: u8 = 8;
    pub const TURN: u8 = 16;
}

/// Local temperature below which cold eras freeze a region, and where it thaws.
const FREEZE: f64 = -0.55;
const THAW: f64 = -0.40;
/// Weight of each age in the dirt it makes. The space age cleans up.
const DIRT: [f64; 8] = [0.0, 0.0, 0.0, 0.0, 0.6, 1.0, 0.9, 0.12];
/// Warming per year per unit of dirt, and the share the air gives back each year.
const WARMING_RATE: f64 = 0.000_000_000_32;
const AIR_CLEANS: f64 = 0.002_5;

/// The natural wave of this world, read from its shape so no extra state is needed.
struct Wave {
    long: (f64, f64),
    longer: (f64, f64),
    /// Start and length of the ice age, if this world has one.
    ice: Option<(i32, i32)>,
}

fn mix(mut x: u64) -> u64 {
    x = (x ^ (x >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
    x = (x ^ (x >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
    x ^ (x >> 31)
}

fn unit(x: u64) -> f64 {
    (x >> 11) as f64 / (1u64 << 53) as f64
}

impl Wave {
    fn natural(&self, year: i32) -> f64 {
        let t = f64::from(year - START_YEAR);
        let tau = std::f64::consts::TAU;
        let waves = 0.5 * libm::sin(tau * t / self.long.0 + self.long.1)
            + 0.4 * libm::sin(tau * t / self.longer.0 + self.longer.1);
        let Some((start, length)) = self.ice else {
            return waves;
        };
        // Slides into the ice over 30 years, holds, and slides out again.
        let into = f64::from(year - start) / 30.0;
        let out = f64::from(start + length - year) / 30.0;
        let depth = into.min(out).clamp(0.0, 1.0);
        waves + (-2.3 - waves) * depth
    }
}

impl History {
    fn wave(&self) -> Wave {
        let mut h = mix(self.world.regions.len() as u64);
        for region in self.world.regions.iter().skip(1).take(48) {
            h = mix(h ^ (u64::from(region.x) << 16 | u64::from(region.y)) ^ u64::from(region.area));
        }
        let (a, b, c, d, e) = (mix(h ^ 1), mix(h ^ 2), mix(h ^ 3), mix(h ^ 4), mix(h ^ 5));
        let ice = (unit(a) < 0.6).then(|| {
            (
                -2_200 + (unit(d) * 3_000.0) as i32,
                100 + (unit(e) * 300.0) as i32,
            )
        });
        Wave {
            long: (300.0 + 400.0 * unit(b), std::f64::consts::TAU * unit(c)),
            longer: (
                700.0 + 500.0 * unit(d ^ e),
                std::f64::consts::TAU * unit(a ^ c),
            ),
            ice,
        }
    }

    /// 0 for warm lowlands to 1 for the poles: how much cold hurts a region.
    fn chill(&self, region: u16) -> f64 {
        let land = &self.world.regions[region as usize];
        let polar = (self.latitude(region) - 0.35) / 0.5;
        let biome = match land.biome {
            biome::SNOW => 1.0,
            biome::TUNDRA => 0.8,
            biome::MOUNTAIN => 0.6,
            biome::DESERT => 0.0,
            _ => 0.12,
        };
        polar.clamp(0.0, 1.0).max(biome)
    }

    /// 0 at the equator to 1 at the north edge. The south edge is only 0.25.
    fn latitude(&self, region: u16) -> f64 {
        let y = f64::from(self.world.regions[region as usize].y);
        (y / f64::from(HEIGHT) - 0.80).abs() / 0.80
    }

    /// How dry a region's land is, so how much warmth hurts.
    fn dryness(&self, region: u16) -> f64 {
        match self.world.regions[region as usize].biome {
            biome::DESERT => 1.0,
            biome::STEPPE => 0.7,
            biome::GRASSLAND => 0.2,
            _ => 0.0,
        }
    }

    pub fn climate_effect(&self, civ: u16) -> Effect {
        let t = self.climate.temperature;
        let mut stability = 0.0;
        if t > 1.8 {
            // The poor have no air conditioning, sea walls or imported grain.
            let wealth = self.civ(civ).wealth;
            let poor = 0.4 + 0.6 / (1.0 + wealth / 100.0);
            stability -= (t - 1.8).min(2.5) * 0.06 * poor;
        }
        if self.climate.era == climate_era::ICE_AGE {
            stability -= 0.03 * self.chill(self.civ(civ).home);
        }
        Effect {
            stability,
            ..Effect::NONE
        }
    }

    pub fn climate_food(&self, region: u16) -> f64 {
        let t = self.climate.temperature;
        let (cold, dry) = (self.chill(region), self.dryness(region));
        let mut food = 1.0;
        if t < 0.0 {
            food *= 1.0 + 0.16 * cold * t + 0.03 * dry * -t;
            if self.climate.era == climate_era::ICE_AGE {
                food *= 1.0 - 0.4 * cold * cold;
            }
        } else {
            let polar = (self.latitude(region) - 0.35).clamp(0.0, 1.0);
            food *= 1.0 + 0.06 * polar * t - 0.07 * dry * t;
            food *= 1.0 - 0.05 * (t - 1.5).max(0.0);
            food *= 1.0 - 0.08 * (t - 2.2).max(0.0) * (0.6 + dry);
        }
        if self.has_state(region, land_state::FROZEN) {
            food *= 0.5;
        }
        if self.has_state(region, land_state::FLOODED) {
            food *= 0.3;
        }
        food
    }

    pub fn change_climate(&mut self) {
        for years in self.drought.iter_mut().skip(1) {
            *years = years.saturating_sub(1);
        }
        self.shift_temperature();
        let extreme = (self.climate.temperature.abs() - 0.5).clamp(0.0, 2.0);
        if self.dice.climate.chance(0.028 + 0.012 * extreme) {
            self.start_drought();
        }
        if self.dice.climate.chance(0.003) {
            self.spread_plague();
        }
        for region in 1..self.owner.len() as u16 {
            let dry = self.drought[region as usize] > 0;
            self.set_state(region, land_state::DROUGHT, dry);
        }
        self.freeze_and_flood();
    }

    /// Moves the natural temperature towards the wave, adds the warming, names the era.
    fn shift_temperature(&mut self) {
        let natural = self.climate.temperature - self.climate.warming;
        let target = self.wave().natural(self.year);
        let noise = self.dice.climate.range(-0.015, 0.015);
        let step = ((target - natural) * 0.1 + noise).clamp(-0.02, 0.02);
        let natural = (natural + step).clamp(-2.5, 1.5);
        let before = self.climate.warming;
        self.pollute();
        self.climate.temperature = natural + self.climate.warming;
        self.tell_pollution(before);
        self.name_era();
    }

    /// Industry adds warming; the air slowly takes it back.
    fn pollute(&mut self) {
        let mut dirt = 0.0;
        for &id in &self.alive {
            let civ = self.civ(id);
            let weight = DIRT[usize::from(civ.age.min(age::SPACE))];
            if weight > 0.0 {
                dirt += civ.population * weight * (civ.wealth / (civ.wealth + 300.0)).sqrt();
            }
        }
        let treaty = if self.drought[0] & told::TREATY != 0 {
            0.6
        } else {
            1.0
        };
        let warming = self.climate.warming;
        self.climate.warming =
            (warming + dirt * WARMING_RATE * treaty - warming * AIR_CLEANS).clamp(0.0, 4.5);
    }

    /// The living civ furthest north, preferring realms, to tell the weather through.
    fn northern_civ(&self) -> Option<u16> {
        let north = |realm: bool| {
            self.alive
                .iter()
                .copied()
                .filter(|&id| !realm || self.civ(id).stage > stage::TRIBE)
                .min_by_key(|&id| (self.world.regions[self.civ(id).home as usize].y, id))
        };
        north(true).or_else(|| north(false))
    }

    fn name_era(&mut self) {
        let (t, old) = (self.climate.temperature, self.climate.era);
        let new = match old {
            climate_era::OVERHEATED if t > 1.9 => old,
            _ if t > 2.2 => climate_era::OVERHEATED,
            climate_era::ICE_AGE if t < -1.2 => old,
            _ if t < -1.6 => climate_era::ICE_AGE,
            climate_era::COLD | climate_era::ICE_AGE if t < -0.4 => climate_era::COLD,
            climate_era::WARM | climate_era::OVERHEATED if t > 0.2 => climate_era::WARM,
            _ if t < -0.7 => climate_era::COLD,
            _ if t > 0.6 => climate_era::WARM,
            _ => climate_era::MILD,
        };
        if new == old {
            return;
        }
        self.climate.era = new;
        let Some(civ) = self.northern_civ() else {
            return;
        };
        let name = self.civ(civ).name.clone();
        let home = self.civ(civ).home;
        let pick = self.dice.climate.below(3);
        let season = if old >= climate_era::WARM
            && old != climate_era::COLD
            && old != climate_era::ICE_AGE
        {
            "summers"
        } else {
            "winters"
        };
        let text = match (old, new, pick) {
            (_, climate_era::WARM, 0) => {
                format!("Vines grew in the north of *{name}* as the world warmed.")
            }
            (_, climate_era::WARM, 1) => {
                format!("Harvests came early in *{name}*, and the northern snows shrank.")
            }
            (_, climate_era::WARM, _) => {
                format!("A warm age began, and *{name}* sowed fields once too cold.")
            }
            (climate_era::ICE_AGE, climate_era::COLD, 0) => {
                format!("The ice drew back from the north of *{name}*.")
            }
            (climate_era::ICE_AGE, climate_era::COLD, 1) => {
                format!("The great ice melted, and *{name}* looked north again.")
            }
            (climate_era::ICE_AGE, climate_era::COLD, _) => {
                format!("Meltwater ran down the valleys of *{name}*, and the ice age ended.")
            }
            (_, climate_era::COLD, 0) => {
                format!("Frost came early to the north of *{name}*, and harvests thinned.")
            }
            (_, climate_era::COLD, 1) => {
                format!("Rivers froze in winter across *{name}* as the world cooled.")
            }
            (_, climate_era::COLD, _) => format!("Cold summers shortened the harvest in *{name}*."),
            (_, climate_era::ICE_AGE, 0) => {
                format!("The ice crept south, and the north of *{name}* emptied.")
            }
            (_, climate_era::ICE_AGE, 1) => {
                format!("Glaciers drove the people of *{name}* from the northern hills.")
            }
            (_, climate_era::ICE_AGE, _) => {
                format!("An ice age settled on the world, and *{name}* felt it first.")
            }
            (_, climate_era::OVERHEATED, 0) => {
                format!("Summers grew deadly across *{name}*, and fields baked.")
            }
            (_, climate_era::OVERHEATED, 1) => {
                format!("Heat waves killed the crops of *{name}* year after year.")
            }
            (_, climate_era::OVERHEATED, _) => {
                format!("The world overheated, and *{name}* rationed water.")
            }
            (_, _, 0) => format!("The weather settled, and the seasons turned kind to *{name}*."),
            (_, _, 1) => format!("The climate eased, and *{name}* saw ordinary {season} again."),
            (_, _, _) => format!("Rain and sun came back to their old rhythm in *{name}*."),
        };
        let major = matches!(new, climate_era::ICE_AGE | climate_era::OVERHEATED);
        let id = self.log(event::DISASTER, &[civ], home, major, text);
        if new == climate_era::ICE_AGE {
            self.mark_epoch(id);
        }
    }

    /// The living civs that have industry, biggest first.
    fn industrial_civs(&self) -> Vec<u16> {
        let mut civs: Vec<u16> = self
            .alive
            .iter()
            .copied()
            .filter(|&id| self.civ(id).age >= age::INDUSTRIAL)
            .collect();
        civs.sort_by(|&a, &b| {
            self.civ(b)
                .population
                .total_cmp(&self.civ(a).population)
                .then(a.cmp(&b))
        });
        civs
    }

    /// One line each when warming passes a mark, a treaty is signed and the turn comes.
    fn tell_pollution(&mut self, before: f64) {
        let warming = self.climate.warming;
        if warming < 0.2 {
            return;
        }
        let civs = self.industrial_civs();
        let Some(&first) = civs.first() else {
            return;
        };
        let name = self.civ(first).name.clone();
        let home = self.civ(first).home;
        let flags = self.drought[0];
        let pick = self.dice.climate.below(3);
        if flags & told::WARNED == 0 && warming > 0.35 {
            self.drought[0] |= told::WARNED;
            let text = match pick {
                0 => format!("Scientists in *{name}* warned that the smoke was warming the world."),
                1 => {
                    format!("Learned men of *{name}* said the burning of coal would heat the air.")
                }
                _ => format!(
                    "A study in *{name}* showed the world growing warmer with its factories."
                ),
            };
            self.log(event::DISASTER, &[first], home, true, text);
        } else if flags & told::HARVEST == 0 && warming > 1.0 {
            self.drought[0] |= told::HARVEST;
            let text = match pick {
                0 => format!("Harvests failed in *{name}* after a summer of record heat."),
                1 => format!("Wheat withered in the fields of *{name}* in the heat."),
                _ => format!(
                    "Heat and drought ruined the grain of *{name}*, and bread rose in price."
                ),
            };
            self.log(event::DISASTER, &[first], home, false, text);
        } else if flags & told::TREATY == 0 && warming > 1.3 {
            self.drought[0] |= told::TREATY;
            let text = match civs.get(1) {
                Some(&other) => {
                    let other = self.civ(other).name.clone();
                    format!("*{name}* and *{other}* signed a treaty to cut the smoke.")
                }
                None => format!("*{name}* passed a law to cut the smoke of its industry."),
            };
            self.log(event::DISASTER, &[first], home, true, text);
        } else if flags & told::TREATY != 0
            && flags & told::TURN == 0
            && warming < before
            && warming > 0.8
        {
            self.drought[0] |= told::TURN;
            let text = match pick {
                0 => format!("The world stopped warming as *{name}* cleaned its air."),
                1 => format!("Cleaner power in *{name}* turned the warming back at last."),
                _ => format!(
                    "Temperatures peaked and began to fall, thanks to *{name}* and its clean power."
                ),
            };
            let id = self.log(event::DISASTER, &[first], home, true, text);
            self.mark_epoch(id);
        }
    }

    /// FROZEN in cold eras for the coldest land; FLOODED for low coasts when it is hot.
    fn freeze_and_flood(&mut self) {
        let (t, era) = (self.climate.temperature, self.climate.era);
        let cold_era = matches!(era, climate_era::COLD | climate_era::ICE_AGE);
        for region in 1..self.owner.len() as u16 {
            let was = self.has_state(region, land_state::FROZEN);
            let mut local = 1.06 - 1.05 * self.latitude(region) + 0.45 * t;
            if matches!(
                self.world.regions[region as usize].biome,
                biome::MOUNTAIN | biome::SNOW
            ) {
                local -= 0.15;
            }
            let frozen = cold_era && local < if was { THAW + FREEZE + 0.55 } else { FREEZE };
            if frozen != was {
                self.set_state(region, land_state::FROZEN, frozen);
            }
        }
        let flooded =
            |h: &History| (1..h.owner.len() as u16).any(|r| h.has_state(r, land_state::FLOODED));
        let was = flooded(self);
        let hot = self.furthest >= age::INDUSTRIAL && (t > 2.0 || (was && t > 1.8));
        if !hot {
            if was {
                for region in 1..self.owner.len() as u16 {
                    self.set_state(region, land_state::FLOODED, false);
                }
            }
            return;
        }
        if self.year % 4 != 0 {
            return;
        }
        let low = self.low_coasts();
        for region in 1..self.owner.len() as u16 {
            self.set_state(region, land_state::FLOODED, low[region as usize]);
        }
        if self.year % 12 == 0 && self.dice.climate.chance(0.3) {
            self.tell_flood();
        }
    }

    /// Regions with a good share of low coast cells. Follows from the world alone.
    fn low_coasts(&self) -> Vec<bool> {
        let mut low = vec![0u32; self.owner.len()];
        for (cell, &region) in self.world.cell_region.iter().enumerate() {
            let coast = self.world.flags[cell] & FLAG_COAST != 0;
            if region != 0 && coast && self.world.elevation[cell] < 108 {
                low[region as usize] += 1;
            }
        }
        (0..self.owner.len())
            .map(|r| r != 0 && f64::from(low[r]) >= 0.12 * f64::from(self.world.regions[r].area))
            .collect()
    }

    fn tell_flood(&mut self) {
        let towns: Vec<u16> = (1..self.owner.len() as u16)
            .filter(|&r| {
                self.has_state(r, land_state::FLOODED)
                    && self.owner[r as usize] != 0
                    && self.settled[r as usize] != 0
            })
            .collect();
        if towns.is_empty() {
            return;
        }
        let region = *self.dice.climate.pick(&towns);
        let civ = self.owner[region as usize];
        let name = self.civ(civ).name.clone();
        let town = self.settlements[self.settled[region as usize] as usize]
            .name
            .clone();
        let rich = self.civ(civ).wealth > 120.0;
        let pick = self.dice.climate.below(3);
        let text = match (rich, pick) {
            (true, 0) => {
                format!("*{name}* raised sea walls around *{town}* against the rising water.")
            }
            (true, 1) => {
                format!("Dikes went up at *{town}* in *{name}*, and the sea still gained.")
            }
            (true, _) => format!("*{name}* walled the harbor of *{town}* at great cost."),
            (false, 0) => format!("*{name}* gave up the flooded quarter of *{town}*."),
            (false, 1) => format!("The sea took the lower streets of *{town}* in *{name}*."),
            (false, _) => format!("Families fled the drowned shore of *{town}* in *{name}*."),
        };
        self.log(event::DISASTER, &[civ], region, false, text);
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
