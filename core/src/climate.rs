//! Climate over the centuries, droughts, little ice ages and plagues.
//!
//! Temperature is a slow natural wave plus a small random walk, plus the warming
//! industry causes. A little ice age chills one latitude band for a few decades.

use crate::{
    contract::{HEIGHT, START_YEAR, age, biome, climate_era, event, land_state, stage},
    effects::Effect,
    hash::StateHasher,
    history::{History, trace},
    worldgen::{FLAG_COAST, current_warmth},
};

/// Which pollution events have been told, as bits.
mod told {
    pub const WARNED: u8 = 1;
    pub const HARVEST: u8 = 2;
    pub const TREATY: u8 = 8;
    pub const TURN: u8 = 16;
}

/// Local temperature below which cold eras freeze a region, and where it thaws.
const FREEZE: f64 = -0.55;
const THAW: f64 = -0.40;
/// How much a fully warm current lifts a coast's temperature and eases the cold.
const COAST_WARMTH: f64 = 0.3;
/// Weight of each age in the dirt it makes. The space age cleans up.
const DIRT: [f64; 8] = [0.0, 0.0, 0.0, 0.0, 0.6, 1.0, 0.9, 0.12];
/// Warming per year per unit of dirt, and the share the air gives back each year.
const WARMING_RATE: f64 = 0.000_000_000_32;
const AIR_CLEANS: f64 = 0.002_5;
/// A little ice age: how often one may begin, how long it lasts and how hard it bites.
const COLD_SPELL_CHANCE: f64 = 0.003;
const COLD_SPELL_YEARS: (i32, i32) = (20, 45);
const COLD_SPELL_DEPTH: (f64, f64) = (0.10, 0.18);
/// A volcanic winter: how long the cold years last and how far they chill the world.
const VOLCANIC_YEARS: (i32, i32) = (6, 12);
const VOLCANIC_DEPTH: (f64, f64) = (0.35, 0.65);
/// Share of a harvest the cold years take per degree of cooling, at their worst.
const VOLCANIC_FAMINE: f64 = 0.18;

/// What the climate remembers between years, next to `History::climate`.
#[derive(Default)]
pub struct Weather {
    told: u8,
    wave: Wave,
    /// The little ice age under way, if any.
    cold: Option<ColdSpell>,
    /// The volcanic winter under way, if any.
    volcanic: Option<VolcanicWinter>,
}

impl Weather {
    pub fn hash(&self, hasher: &mut StateHasher) {
        hasher.bytes(&[self.told]);
        match &self.cold {
            Some(cold) => {
                hasher.bytes(&[1, u8::from(cold.north)]);
                hasher.i32(cold.until);
                for value in [cold.low, cold.high, cold.depth] {
                    hasher.f64(value);
                }
            }
            None => hasher.bytes(&[0]),
        }
        match &self.volcanic {
            Some(winter) => {
                hasher.bytes(&[1]);
                hasher.i32(winter.start);
                hasher.i32(winter.until);
                hasher.f64(winter.depth);
            }
            None => hasher.bytes(&[0]),
        }
    }
}

/// A cold spell over a latitude band in one hemisphere.
#[derive(Clone, Copy, Default)]
struct ColdSpell {
    /// Last year the spell lasts.
    until: i32,
    /// Band of `latitude(region)` it grips.
    low: f64,
    high: f64,
    /// Share of the harvest it takes at its worst.
    depth: f64,
    north: bool,
}

/// Cold years worldwide after a great volcanic eruption.
#[derive(Clone, Copy, Default)]
struct VolcanicWinter {
    start: i32,
    until: i32,
    /// Degrees of cooling in its first year, fading to nothing by `until`.
    depth: f64,
}

impl VolcanicWinter {
    fn cooling(&self, year: i32) -> f64 {
        if year < self.start || year >= self.until {
            return 0.0;
        }
        let left = f64::from(self.until - year) / f64::from(self.until - self.start);
        self.depth * left
    }
}

/// The natural wave of this world: lengths in years and where each wave starts.
#[derive(Default)]
struct Wave {
    long: (f64, f64),
    longer: (f64, f64),
    /// Start and length of the ice age, if this world has one.
    ice: Option<(i32, i32)>,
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
        // Slides into the ice over a century, holds, and slides out again.
        let into = f64::from(year - start) / 100.0;
        let out = f64::from(start + length - year) / 100.0;
        let depth = into.min(out).clamp(0.0, 1.0);
        waves + (-2.3 - waves) * depth
    }
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_climate(&mut self) {
        let dice = &mut self.dice.climate;
        let tau = std::f64::consts::TAU;
        let ice = dice
            .chance(0.6)
            .then(|| (dice.between(-2_200, 1_300), dice.between(320, 600)));
        self.weather.wave = Wave {
            long: (dice.range(300.0, 700.0), dice.range(0.0, tau)),
            longer: (dice.range(700.0, 1_200.0), dice.range(0.0, tau)),
            ice,
        };
    }

    /// How the current off a coast warms or cools it, -0.6 to 0.6, or 0 inland.
    fn coast_current(&self, region: u16) -> f64 {
        let land = &self.world.regions[region as usize];
        if !land.coast {
            return 0.0;
        }
        current_warmth(f64::from(land.x), f64::from(land.y))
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
        (polar.clamp(0.0, 1.0).max(biome) - COAST_WARMTH * self.coast_current(region))
            .clamp(0.0, 1.0)
    }

    /// 0 at the equator to 1 at the poles.
    fn latitude(&self, region: u16) -> f64 {
        crate::worldgen::latitude(f64::from(self.world.regions[region as usize].y))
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

    /// How much a cold spell takes from a region's harvest, 0 outside its band.
    fn spell_grip(&self, cold: &ColdSpell, region: u16) -> f64 {
        let north = f64::from(self.world.regions[region as usize].y) < f64::from(HEIGHT) * 0.5;
        if north != cold.north {
            return 0.0;
        }
        let lat = self.latitude(region);
        if lat < cold.low || lat > cold.high {
            return 0.0;
        }
        cold.depth
    }

    /// The grip of the cold spell under way this year, or 0.
    fn cold_grip(&self, region: u16) -> f64 {
        match &self.weather.cold {
            Some(cold) if self.year < cold.until => self.spell_grip(cold, region),
            _ => 0.0,
        }
    }

    /// The people best placed to notice a cold spell: a realm in its band with the most
    /// people, then any living people in the band, then anyone alive.
    fn spell_witness(&self, cold: &ColdSpell) -> Option<(u16, u16)> {
        let mut best: Option<(f64, u16, u16)> = None;
        for region in 1..self.owner.len() as u16 {
            if self.spell_grip(cold, region) <= 0.0 {
                continue;
            }
            let civ = self.owner[region as usize];
            if civ == 0 || !self.is_alive(civ) {
                continue;
            }
            let people = self.people[region as usize];
            if best.is_none_or(|(most, _, _)| people > most) {
                best = Some((people, civ, region));
            }
        }
        if let Some((_, civ, region)) = best {
            return Some((civ, region));
        }
        if let Some(civ) = self
            .alive
            .iter()
            .copied()
            .find(|&id| self.spell_grip(cold, self.civ(id).home) > 0.0)
        {
            return Some((civ, self.civ(civ).home));
        }
        let civ = *self.alive.first()?;
        Some((civ, self.civ(civ).home))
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
        let cooling = self.volcanic_cooling_at(self.year);
        if cooling > 0.0 {
            food *= 1.0 - VOLCANIC_FAMINE * cooling;
        }
        let grip = self.cold_grip(region);
        if grip > 0.0 {
            food *= 1.0 - grip;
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
        for years in self.drought.iter_mut() {
            *years = years.saturating_sub(1);
        }
        self.shift_temperature();
        self.cold_spells();
        let extreme = (self.climate.temperature.abs() - 0.5).clamp(0.0, 2.0);
        if self.dice.climate.chance(0.028 + 0.012 * extreme) {
            self.start_drought();
        }
        for region in 1..self.owner.len() as u16 {
            let dry = self.drought[region as usize] > 0;
            self.set_state(region, land_state::DROUGHT, dry);
        }
        self.end_droughts();
        self.freeze_and_flood();
    }

    /// Cooling from a volcanic winter still under way in `year`.
    fn volcanic_cooling_at(&self, year: i32) -> f64 {
        self.weather
            .volcanic
            .map_or(0.0, |winter| winter.cooling(year))
    }

    /// Moves the natural temperature towards the wave, adds the warming, names the era.
    fn shift_temperature(&mut self) {
        let prior = self.volcanic_cooling_at(self.year - 1);
        let natural = self.climate.temperature - self.climate.warming + prior;
        let target = self.weather.wave.natural(self.year);
        let noise = self.dice.climate.range(-0.015, 0.015);
        let step = ((target - natural) * 0.1 + noise).clamp(-0.02, 0.02);
        let natural = (natural + step).clamp(-2.5, 1.5);
        let before = self.climate.warming;
        self.pollute();
        self.volcanic_winters();
        let cooling = self.volcanic_cooling_at(self.year);
        self.climate.temperature = natural + self.climate.warming - cooling;
        self.tell_pollution(before);
        self.name_era();
    }

    /// Starts a worldwide volcanic winter after a great eruption, and ends it when due.
    fn volcanic_winters(&mut self) {
        if let Some(winter) = self.weather.volcanic {
            if self.year < winter.until {
                return;
            }
            self.weather.volcanic = None;
            return;
        }
        // Great eruptions leave ash for 3 to 8 years; small ones for at most 2.
        let great = (1..self.owner.len() as u16).any(|r| self.ash_years_left(r) >= 3);
        if !great {
            return;
        }
        let (length, depth) = {
            let dice = &mut self.dice.climate;
            (
                dice.between(VOLCANIC_YEARS.0, VOLCANIC_YEARS.1),
                dice.range(VOLCANIC_DEPTH.0, VOLCANIC_DEPTH.1),
            )
        };
        let start = self.year;
        self.weather.volcanic = Some(VolcanicWinter {
            start,
            until: start + length,
            depth,
        });
        self.tell_volcanic_winter();
    }

    /// The living civ nearest the great eruption's ash, or the northernmost one.
    fn volcanic_witness(&self) -> Option<u16> {
        let mut best: Option<(f64, u16)> = None;
        for region in 1..self.owner.len() as u16 {
            if self.ash_years_left(region) < 3 {
                continue;
            }
            let civ = self.owner[region as usize];
            if civ == 0 || !self.is_alive(civ) {
                continue;
            }
            let people = self.people[region as usize];
            if best.is_none_or(|(most, id)| people > most || (people == most && civ < id)) {
                best = Some((people, civ));
            }
        }
        best.map(|(_, civ)| civ).or_else(|| self.northern_civ())
    }

    fn tell_volcanic_winter(&mut self) {
        let Some(civ) = self.volcanic_witness() else {
            return;
        };
        let name = self.civ(civ).name.clone();
        let home = self.civ(civ).home;
        let pick = self.dice.climate.below(3);
        let text = match pick {
            0 => format!(
                "Ash from a great eruption dimmed the sun, and cold years fell on *{name}*."
            ),
            1 => format!(
                "A great eruption darkened the sky, and *{name}* faced cold summers and failed harvests."
            ),
            _ => format!(
                "Dust from a great eruption cooled the world, and *{name}* suffered lean, cold years."
            ),
        };
        self.log_why(
            event::DISASTER,
            &[civ],
            home,
            true,
            text,
            0,
            "a great eruption chilled the world",
        );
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
        let treaty = if self.weather.told & told::TREATY != 0 {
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
        // Volcanic winters are transient, so they do not rename the age.
        let t = self.climate.temperature + self.volcanic_cooling_at(self.year);
        let old = self.climate.era;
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
        self.set_last_why(
            0,
            match new {
                climate_era::ICE_AGE => "the world's long cold cycle deepened",
                climate_era::COLD => {
                    if old == climate_era::ICE_AGE {
                        "the long cold cycle began to lift"
                    } else {
                        "the world's slow climate cycle turned cold"
                    }
                }
                climate_era::WARM => "the world's slow climate cycle turned warm",
                climate_era::OVERHEATED => "smoke from industry kept heating the air",
                _ => "the climate swung back to its middle",
            },
        );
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
        let flags = self.weather.told;
        let pick = self.dice.climate.below(3);
        if flags & told::WARNED == 0 && warming > 0.35 {
            self.weather.told |= told::WARNED;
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
            self.set_last_why(0, "the smoke of industry had begun to warm the air");
        } else if flags & told::HARVEST == 0 && warming > 1.0 {
            self.weather.told |= told::HARVEST;
            let text = match pick {
                0 => format!("Harvests failed in *{name}* after a summer of record heat."),
                1 => format!("Wheat withered in the fields of *{name}* in the heat."),
                _ => format!(
                    "Heat and drought ruined the grain of *{name}*, and bread rose in price."
                ),
            };
            self.log(event::DISASTER, &[first], home, false, text);
            self.set_last_why(0, "a world grown warmer by its factories");
        } else if flags & told::TREATY == 0 && warming > 1.3 {
            self.weather.told |= told::TREATY;
            let text = match civs.get(1) {
                Some(&other) => {
                    let other = self.civ(other).name.clone();
                    format!("*{name}* and *{other}* signed a treaty to cut the smoke.")
                }
                None => format!("*{name}* passed a law to cut the smoke of its industry."),
            };
            self.log(event::DISASTER, &[first], home, true, text);
            self.set_last_why(0, "harvests lost to a warming world");
        } else if flags & told::TREATY != 0
            && flags & told::TURN == 0
            && warming < before
            && warming > 0.8
        {
            self.weather.told |= told::TURN;
            let text = match pick {
                0 => format!("The world stopped warming as *{name}* cleaned its air."),
                1 => format!("Cleaner power in *{name}* turned the warming back at last."),
                _ => format!(
                    "Temperatures peaked and began to fall, thanks to *{name}* and its clean power."
                ),
            };
            let id = self.log(event::DISASTER, &[first], home, true, text);
            self.set_last_why(0, "cleaner power after the smoke treaty");
            self.mark_epoch(id);
        }
    }

    /// The local temperature of a region, before the era's freeze or thaw mark. Latitude and
    /// height chill it; the current off a coast warms or cools it.
    fn local_temperature(&self, region: u16) -> f64 {
        let mut local = 1.07 - 1.16 * self.latitude(region)
            + 0.45 * self.climate.temperature
            + COAST_WARMTH * self.coast_current(region);
        if matches!(
            self.world.regions[region as usize].biome,
            biome::MOUNTAIN | biome::SNOW
        ) {
            local -= 0.15;
        }
        local
    }

    /// FROZEN in cold eras for the coldest land; FLOODED for low coasts when it is hot.
    fn freeze_and_flood(&mut self) {
        let (t, era) = (self.climate.temperature, self.climate.era);
        let cold_era = matches!(era, climate_era::COLD | climate_era::ICE_AGE);
        for region in 1..self.owner.len() as u16 {
            let was = self.has_state(region, land_state::FROZEN);
            let local = self.local_temperature(region);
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
        self.set_last_why(0, "seas rising as the world warmed");
    }

    /// Starts, carries and ends little ice ages that chill one band of latitude.
    fn cold_spells(&mut self) {
        let ending = match &self.weather.cold {
            Some(cold) if self.year < cold.until => return,
            Some(_) => true,
            None => false,
        };
        if ending {
            if let Some(cold) = self.weather.cold.take() {
                self.tell_cold(&cold, false);
            }
            return;
        }
        if self.climate.era == climate_era::ICE_AGE || self.climate.temperature < -1.1 {
            return;
        }
        if !self.dice.climate.chance(COLD_SPELL_CHANCE) {
            return;
        }
        let length = self
            .dice
            .climate
            .between(COLD_SPELL_YEARS.0, COLD_SPELL_YEARS.1);
        let low = self.dice.climate.range(0.15, 0.55);
        let high = low + self.dice.climate.range(0.20, 0.35);
        let depth = self
            .dice
            .climate
            .range(COLD_SPELL_DEPTH.0, COLD_SPELL_DEPTH.1);
        let north = self.dice.climate.chance(0.6);
        let cold = ColdSpell {
            until: self.year + length,
            low,
            high,
            depth,
            north,
        };
        self.weather.cold = Some(cold);
        self.tell_cold(&cold, true);
    }

    fn tell_cold(&mut self, cold: &ColdSpell, starting: bool) {
        let Some((civ, region)) = self.spell_witness(cold) else {
            return;
        };
        let name = self.civ(civ).name.clone();
        let side = if cold.north { "north" } else { "south" };
        let pick = self.dice.climate.below(3);
        let (why, text) = if starting {
            let why = format!("a cold spell settled over the {side}");
            let text = match pick {
                0 => format!(
                    "A cold spell settled over the {side}, and harvests thinned in *{name}*."
                ),
                1 => format!("Summers grew cold in the {side}. *{name}* braced for lean years."),
                _ => {
                    format!("Frost came early across the {side}, and fields in *{name}* suffered.")
                }
            };
            (why, text)
        } else {
            let why = format!("the cold spell over the {side} ended");
            let text = match pick {
                0 => format!(
                    "The cold spell over the {side} eased, and *{name}* sowed its fields again."
                ),
                1 => format!(
                    "Warmth returned to the {side}, and *{name}* looked for a fuller harvest."
                ),
                _ => format!(
                    "The long cold over the {side} broke, and *{name}* hoped for better harvests."
                ),
            };
            (why, text)
        };
        self.log_why(event::DISASTER, &[civ], region, false, text, 0, &why);
    }

    /// 0090: a drought that was written down when it began is written down when it ends, if the
    /// land still belongs to someone.
    fn end_droughts(&mut self) {
        let year = self.year;
        let mut ended = Vec::new();
        self.droughts_logged.retain(|&(center, end, event)| {
            if end > year {
                return true;
            }
            ended.push((center, end, event));
            false
        });
        for (center, _, began) in ended {
            if self.drought[center as usize] > 0 {
                // A new drought took over the same land; it is told on its own.
                continue;
            }
            let owner = self.owner[center as usize];
            if owner == 0 {
                continue;
            }
            self.start_boom(owner, 10);
            let name = self.civ(owner).name.clone();
            let place = self.region_name(center).to_owned();
            let text = match self.dice.climate.below(2) {
                0 => {
                    format!("The rains came back to {place}, and *{name}* sowed its fields again.")
                }
                _ => format!(
                    "The long drought over {place} broke at last, and *{name}* gave thanks."
                ),
            };
            self.log_why(
                event::COLLAPSE,
                &[owner],
                center,
                false,
                text,
                began,
                "the rains returned",
            );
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
            let why = format!("rain failed for {length} years");
            let drought = self.log_why(event::COLLAPSE, &[owner], center, false, text, 0, &why);
            self.trace_set(trace::HUNGER, u32::from(owner), drought);
            self.droughts_logged
                .push((center, self.year + i32::from(length), drought));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        names::Namer,
        rng::{Rng, Stream},
        worldgen::World,
    };

    fn history(seed: u32) -> History {
        let mut namer = Namer::new(Rng::new(seed, Stream::Names));
        namer.world();
        let world = World::generate(&mut Rng::new(seed, Stream::Terrain), &mut namer);
        History::new(seed, world, namer)
    }

    /// Coasts reached by water from the equator are warmer than coasts reached from the pole.
    #[test]
    fn currents_warm_and_cool_coasts() {
        let (mut warm, mut cold, mut pairs) = (0, 0, 0);
        for seed in [3, 11, 42] {
            let history = history(seed);
            // Latitude, warmth, local temperature and biome of every coast.
            let mut coasts: Vec<(f64, f64, f64, u8)> = Vec::new();
            for region in 1..history.owner.len() as u16 {
                let here = &history.world.regions[region as usize];
                if !here.coast {
                    assert_eq!(history.coast_current(region), 0.0, "seed {seed}");
                    continue;
                }
                let warmth = history.coast_current(region);
                assert_eq!(
                    warmth,
                    current_warmth(f64::from(here.x), f64::from(here.y)),
                    "seed {seed}"
                );
                warm += usize::from(warmth > 0.05);
                cold += usize::from(warmth < -0.05);
                coasts.push((
                    history.latitude(region),
                    warmth,
                    history.local_temperature(region),
                    here.biome,
                ));
            }
            // Near the same latitude and on the same kind of ground, a coast fed from
            // the equator is warmer than one fed from the pole.
            for &(lat, warmth, temperature, biome) in &coasts {
                if warmth <= 0.05 {
                    continue;
                }
                let other = coasts
                    .iter()
                    .filter(|c| c.1 <= -0.05 && (c.0 - lat).abs() <= 0.05 && c.3 == biome)
                    .min_by(|a, b| a.1.total_cmp(&b.1));
                if let Some(&(_, cold_warmth, cold_temperature, _)) = other {
                    assert!(warmth > cold_warmth, "seed {seed}");
                    assert!(
                        temperature > cold_temperature,
                        "seed {seed}: warm {temperature:.3} vs cold {cold_temperature:.3} near {lat:.2}"
                    );
                    pairs += 1;
                }
            }
        }
        assert!(warm >= 20, "warm coasts: {warm}");
        assert!(cold >= 20, "cold coasts: {cold}");
        assert!(pairs >= 3, "matched pairs: {pairs}");
    }
}
