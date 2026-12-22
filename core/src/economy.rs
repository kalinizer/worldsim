//! Resources, wealth, money, industry and crashes.

use std::collections::BTreeMap;

use crate::{
    contract::{START_YEAR, age, biome, event, land_state, size, stage, status},
    effects::Effect,
    hash::StateHasher,
    history::History,
};

/// A resource a region may hold.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Good {
    Grain,
    Horses,
    Timber,
    Spices,
    Salt,
    Fish,
    Furs,
    Copper,
    Iron,
    Gold,
    Gems,
    Coal,
    Oil,
    RareEarths,
}

impl Good {
    const ALL: [Good; 14] = [
        Good::Grain,
        Good::Horses,
        Good::Timber,
        Good::Spices,
        Good::Salt,
        Good::Fish,
        Good::Furs,
        Good::Copper,
        Good::Iron,
        Good::Gold,
        Good::Gems,
        Good::Coal,
        Good::Oil,
        Good::RareEarths,
    ];

    fn name(self) -> &'static str {
        [
            "Grain",
            "Horses",
            "Timber",
            "Spices",
            "Salt",
            "Fish",
            "Furs",
            "Copper",
            "Iron",
            "Gold",
            "Gems",
            "Coal",
            "Oil",
            "Rare earths",
        ][self as usize]
    }

    /// How much the good adds to wealth, and how it ranks in a list.
    fn worth(self) -> f64 {
        [
            0.7, 1.0, 0.7, 2.5, 1.2, 0.7, 1.0, 1.0, 1.5, 3.0, 2.5, 2.0, 3.0, 3.0,
        ][self as usize]
    }

    /// Knowledge some civ must reach before the good is known to exist.
    fn unlock(self) -> f64 {
        match self {
            Good::Coal => 3.0,
            Good::Oil => 4.0,
            Good::RareEarths => 5.5,
            _ => 0.0,
        }
    }
}

const COINS: u8 = 1;
const BANK: u8 = 2;
const PAPER: u8 = 4;
const STOCKS: u8 = 8;
/// Bit, knowledge needed.
const MONEY: [(u8, f64); 4] = [(COINS, 1.6), (BANK, 2.4), (PAPER, 2.9), (STOCKS, 3.5)];

const GUILD: u8 = 1;
const MARKET: u8 = 2;
const SHIPPING: u8 = 4;
const FACTORY: u8 = 8;

/// Marks on a region: a find was already told.
const FOUND: u8 = 1;

/// No year yet, for records that start empty.
const NONE: i32 = i32::MIN;
/// Years before the same realm dares to debase its coin again.
const DEBASE_GAP: i32 = 120;
/// Share of the debasement that wears off each year as good coin returns.
const COIN_RECOVERS: f64 = 0.994;
/// Years between one telling of rising prices or lost trust and the next.
const COIN_TROUBLE_GAP: i32 = 80;

// ---- Economic golden ages ----

/// Years of peace, strong trade and wealth a realm needs before a golden age.
const BOOM_YEARS: u32 = 25;
/// Years between two economic golden ages of one realm, start to start.
const GOLDEN_GAP: i32 = 160;
/// Most economic golden ages one world has.
const MOST_GOLDEN: u32 = 20;
/// One more golden age may begin per this many years of history.
const GOLDEN_PACE: i32 = 250;
/// Chance per ready realm and year.
const GOLDEN_RATE: f64 = 0.015;
/// Foreign trade routes, or trade partners, that count as strong trade.
const STRONG_TRADE: u8 = 2;
/// How much a golden age multiplies the wealth a realm aims for. The design
/// allows 1.1 to 1.3.
const GOLDEN_LIFT: f64 = 1.2;
/// Shortest and longest an economic golden age lasts.
const GOLDEN_YEARS: (i32, i32) = (30, 80);

/// Why a realm's boom began, and why it ended, as the event log tells it.
const GOLDEN_START_WHY: &str = "long peace and strong trade";
const GOLDEN_END_WHY: &str = "the boom ran its course";
const GOLDEN_WAR_WHY: &str = "war scattered its trade";
const GOLDEN_FALL_WHY: &str = "the realm fell";

const GOLDEN_START: [&str; 4] = [
    "*{c}* entered an economic golden age. Its markets and trade roads flourished.",
    "Long peace and busy trade began an economic golden age in *{c}*.",
    "Wealth poured into *{c}*, and an economic golden age began in *{t}*.",
    "Merchants of *{c}* prospered, and the realm entered a golden age of trade.",
];
const GOLDEN_END: [&str; 3] = [
    "The economic golden age of *{c}* ended, and its markets grew quiet.",
    "The boom in *{c}* passed, and prices settled.",
    "Traders of *{c}* saw the golden years end, and the roads grew thin.",
];
const GOLDEN_WAR: [&str; 3] = [
    "War with *{e}* ended the economic golden age of *{c}*.",
    "The war with *{e}* scattered the trade and wealth of *{c}*.",
    "Fighting *{e}* drained the markets of *{c}*, and the boom ended.",
];
const GOLDEN_FALL: [&str; 3] = [
    "With the fall of *{c}*, its economic golden age ended.",
    "The markets of *{c}* did not outlive the realm.",
    "The wealth of *{c}* was lost with the realm.",
];

#[derive(Clone)]
struct Books {
    /// Multiplies the wealth a civ aims for. Below 1 after a crash, above in a boom.
    dip: f64,
    shame_until: i32,
    strike_until: i32,
    money: u8,
    deeds: u8,
    partners: u8,
    wars: u8,
    seen: bool,
    /// Wealth against what is usual for its knowledge.
    rel: f64,
    /// True while the realm insures its ships and cargo.
    insured: bool,
    /// Year of the last logged insurance claim, or 0 for none.
    claim_year: i32,
    /// 0362: year of the last fair in one of its market towns, and the last one told.
    fair_year: i32,
    fair_told: i32,
    /// Share of base metal in the coin, 0 for sound money. Prices are read from it too:
    /// they rise with it and fall again as it wears off.
    debase: f64,
    /// Year of the last debasement, or NONE.
    debased_year: i32,
    /// The event of the last debasement, so later troubles can name their cause.
    coin_event: u32,
    /// Year prices were last told to be rising, or NONE.
    prices_told: i32,
    /// Year merchants were last told to have lost trust in the coin, or NONE.
    trust_told: i32,
    /// Years in a row of peace, strong trade and wealth.
    boom: u32,
    /// Year its economic golden age began, or 0 for none.
    golden_since: i32,
    /// Year its economic golden age ends.
    golden_until: i32,
    /// Year of its last economic golden age, so two stay far apart.
    last_golden: i32,
    /// A golden age was chosen last year and waits for this year's war count.
    golden_ready: bool,
}

impl Default for Books {
    fn default() -> Books {
        Books {
            dip: 1.0,
            shame_until: 0,
            strike_until: 0,
            money: 0,
            deeds: 0,
            partners: 0,
            wars: 0,
            seen: false,
            rel: 1.0,
            insured: false,
            claim_year: 0,
            fair_year: 0,
            fair_told: 0,
            debase: 0.0,
            debased_year: NONE,
            coin_event: 0,
            prices_told: NONE,
            trust_told: NONE,
            boom: 0,
            golden_since: 0,
            golden_until: 0,
            last_golden: 0,
            golden_ready: false,
        }
    }
}

#[derive(Default)]
pub struct EconomyState {
    /// Up to two goods per region, as index + 1, best first. 0 is none.
    goods: Vec<[u8; 2]>,
    near_coal: Vec<bool>,
    marks: Vec<u8>,
    /// Highest knowledge any civ has had.
    seen: f64,
    books: Vec<Books>,
    next_crash: i32,
    bubble: u16,
    /// Bits of `MONEY` and the first factory, oil and so on that someone already did.
    firsts: u8,
    /// How many insurance notes have been logged so far.
    insurance_told: u8,
    /// How many economic golden ages have begun, keeping them rare.
    golden_total: u32,
}

impl EconomyState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        for (goods, near) in self.goods.iter().zip(&self.near_coal) {
            hasher.bytes(&[goods[0], goods[1], u8::from(*near)]);
        }
        hasher.bytes(&self.marks);
        hasher.f64(self.seen);
        hasher.u32(self.books.len() as u32);
        for b in &self.books {
            hasher.f64(b.dip);
            hasher.i32(b.shame_until);
            hasher.i32(b.strike_until);
            hasher.f64(b.rel);
            hasher.bytes(&[b.money, b.deeds, b.partners, b.wars, u8::from(b.seen)]);
            hasher.bytes(&[u8::from(b.insured)]);
            hasher.i32(b.claim_year);
            hasher.i32(b.fair_year);
            hasher.i32(b.fair_told);
            hasher.f64(b.debase);
            hasher.i32(b.debased_year);
            hasher.u32(b.coin_event);
            hasher.i32(b.prices_told);
            hasher.i32(b.trust_told);
            hasher.u32(b.boom);
            hasher.i32(b.golden_since);
            hasher.i32(b.golden_until);
            hasher.i32(b.last_golden);
            hasher.bytes(&[u8::from(b.golden_ready)]);
        }
        hasher.i32(self.next_crash);
        hasher.u16(self.bubble);
        hasher.bytes(&[self.firsts, self.insurance_told]);
        hasher.u32(self.golden_total);
    }
}

/// Wealth per head that is usual at a knowledge level.
fn typical(knowledge: f64) -> f64 {
    const POINTS: [(f64, f64); 10] = [
        (0.0, 1.0),
        (0.5, 1.2),
        (1.0, 2.4),
        (2.0, 5.0),
        (3.0, 10.0),
        (4.0, 40.0),
        (5.0, 130.0),
        (6.0, 420.0),
        (7.0, 750.0),
        (8.0, 1_000.0),
    ];
    let k = knowledge.clamp(0.0, 8.0);
    for pair in POINTS.windows(2) {
        let ((k0, w0), (k1, w1)) = (pair[0], pair[1]);
        if k <= k1 {
            let t = (k - k0) / (k1 - k0);
            return libm::exp(libm::log(w0) + t * (libm::log(w1) - libm::log(w0)));
        }
    }
    1_000.0
}

/// The development a region of this knowledge can reach at most.
fn ceiling(knowledge: f64) -> f64 {
    const POINTS: [(f64, f64); 10] = [
        (0.0, 2.0),
        (0.5, 8.0),
        (1.0, 16.0),
        (2.0, 42.0),
        (3.0, 75.0),
        (4.0, 115.0),
        (5.0, 170.0),
        (6.0, 220.0),
        (7.0, 245.0),
        (8.0, 255.0),
    ];
    let k = knowledge.clamp(0.0, 8.0);
    for pair in POINTS.windows(2) {
        let ((k0, d0), (k1, d1)) = (pair[0], pair[1]);
        if k <= k1 {
            return d0 + (d1 - d0) * (k - k0) / (k1 - k0);
        }
    }
    255.0
}

/// How well a region suits a good. 0 means never.
fn suits(good: Good, biome_of: u8, coast: bool, river: bool, hilly: bool) -> f64 {
    let hill = |v: f64| if hilly { v } else { 0.0 };
    let high = biome_of == biome::MOUNTAIN;
    match good {
        Good::Grain => match biome_of {
            biome::GRASSLAND => 3.0 + if river { 2.0 } else { 0.0 },
            biome::STEPPE => 1.0,
            _ => 0.0,
        },
        Good::Horses => match biome_of {
            biome::STEPPE => 3.0,
            biome::GRASSLAND => 1.5,
            _ => 0.0,
        },
        Good::Timber => match biome_of {
            biome::FOREST => 3.0,
            biome::JUNGLE => 2.0,
            _ => 0.0,
        },
        Good::Spices => match biome_of {
            biome::JUNGLE => 3.0,
            biome::GRASSLAND if coast => 0.8,
            _ => 0.0,
        },
        Good::Salt => match biome_of {
            biome::DESERT => 2.5,
            _ if coast => 1.5,
            biome::STEPPE => 0.8,
            _ => 0.0,
        },
        Good::Fish => {
            if coast {
                3.0
            } else {
                0.0
            }
        }
        Good::Furs => match biome_of {
            biome::TUNDRA => 3.0,
            biome::FOREST => 1.5,
            biome::SNOW => 1.0,
            _ => 0.0,
        },
        Good::Copper | Good::Iron => (if high { 3.0 } else { 0.0 }) + hill(2.0),
        Good::Gold => {
            (if high { 2.0 } else { 0.0 }) + hill(1.0) + (biome_of == biome::DESERT) as u8 as f64
        }
        Good::Gems => {
            (if high { 2.5 } else { 0.0 }) + hill(1.0) + (biome_of == biome::JUNGLE) as u8 as f64
        }
        Good::Coal => match biome_of {
            biome::FOREST => 1.5 + hill(2.0),
            biome::SNOW | biome::OCEAN_DEEP | biome::OCEAN_SHALLOW => 0.0,
            _ => 0.3 + hill(2.5),
        },
        Good::Oil => match biome_of {
            biome::DESERT => 3.0,
            biome::TUNDRA => 2.5,
            _ if coast => 2.0,
            _ => 0.1,
        },
        Good::RareEarths => (if high { 3.0 } else { 0.0 }) + hill(1.0),
    }
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_economy(&mut self) {
        let slots = self.owner.len();
        let hilly = self.hilly_regions();
        let land = (1..slots).count() as f64;
        let mut goods = vec![[0u8; 2]; slots];
        let counts: [(Good, usize); 14] = [
            (Good::Grain, (land * 0.10) as usize),
            (Good::Horses, (land * 0.05) as usize),
            (Good::Timber, (land * 0.07) as usize),
            (Good::Spices, (land * 0.04) as usize),
            (Good::Salt, (land * 0.04) as usize),
            (Good::Fish, (land * 0.06) as usize),
            (Good::Furs, (land * 0.04) as usize),
            (Good::Copper, (land * 0.04) as usize),
            (Good::Iron, (land * 0.05) as usize),
            (Good::Gold, (land * 0.025) as usize + 1),
            (Good::Gems, (land * 0.025) as usize + 1),
            (Good::Coal, self.dice.resources.between(4, 8) as usize),
            (Good::Oil, self.dice.resources.between(3, 6) as usize),
            (Good::RareEarths, self.dice.resources.between(3, 5) as usize),
        ];
        for (good, count) in counts {
            let weights: Vec<f64> = (0..slots)
                .map(|r| {
                    if r == 0 {
                        return 0.0;
                    }
                    let land = &self.world.regions[r];
                    suits(good, land.biome, land.coast, land.river, hilly[r])
                })
                .collect();
            self.place(&mut goods, good, count, &weights);
        }
        for slot in goods.iter_mut() {
            // Best first.
            if slot[1] != 0
                && Good::ALL[slot[1] as usize - 1].worth() > Good::ALL[slot[0] as usize - 1].worth()
            {
                slot.swap(0, 1);
            }
        }
        self.economy.near_coal = self.near_coal(&goods);
        self.economy.goods = goods;
        self.economy.marks = vec![0; slots];
    }

    /// Regions in the highest third of land by average height.
    pub fn hilly_regions(&self) -> Vec<bool> {
        let slots = self.owner.len();
        let (mut sum, mut cells) = (vec![0.0f64; slots], vec![0u32; slots]);
        for (cell, &region) in self.world.cell_region.iter().enumerate() {
            sum[region as usize] += f64::from(self.world.elevation[cell]);
            cells[region as usize] += 1;
        }
        let mean: Vec<f64> = (0..slots)
            .map(|r| sum[r] / f64::from(cells[r].max(1)))
            .collect();
        let mut sorted: Vec<f64> = mean[1..].to_vec();
        sorted.sort_by(f64::total_cmp);
        let line = sorted.get(sorted.len() * 2 / 3).copied().unwrap_or(0.0);
        mean.iter().map(|&m| m >= line).collect()
    }

    /// Puts a good in clusters of one to three neighboring regions.
    fn place(&mut self, goods: &mut [[u8; 2]], good: Good, count: usize, weights: &[f64]) {
        let code = good as u8 + 1;
        let mut placed = 0;
        let mut tries = 0;
        while placed < count && tries < 300 {
            tries += 1;
            let open = |goods: &[[u8; 2]], r: usize| goods[r][1] == 0 && !goods[r].contains(&code);
            let total: f64 = (1..weights.len())
                .filter(|&r| open(goods, r))
                .map(|r| weights[r])
                .sum();
            if total <= 0.0 {
                return;
            }
            let mut roll = self.dice.resources.fraction() * total;
            let mut seed = 0;
            for (r, weight) in weights.iter().enumerate().skip(1) {
                if open(goods, r) {
                    roll -= weight;
                    if roll <= 0.0 {
                        seed = r;
                        break;
                    }
                }
            }
            if seed == 0 {
                continue;
            }
            let mut members = vec![seed];
            for n in self.world.regions[seed].neighbors.clone() {
                if members.len() < 3 && weights[n as usize] > 0.0 && self.dice.resources.chance(0.5)
                {
                    members.push(n as usize);
                }
            }
            for r in members {
                if placed < count && open(goods, r) {
                    let slot = &mut goods[r];
                    slot[usize::from(slot[0] != 0)] = code;
                    placed += 1;
                }
            }
        }
    }

    /// Regions within two steps of a coal field.
    fn near_coal(&self, goods: &[[u8; 2]]) -> Vec<bool> {
        let coal = Good::Coal as u8 + 1;
        let mut near = vec![false; goods.len()];
        let mut edge: Vec<usize> = (1..goods.len())
            .filter(|&r| goods[r].contains(&coal))
            .collect();
        for &r in &edge {
            near[r] = true;
        }
        for _ in 0..2 {
            let mut next = Vec::new();
            for &r in &edge {
                for &n in &self.world.regions[r].neighbors {
                    if !near[n as usize] {
                        near[n as usize] = true;
                        next.push(n as usize);
                    }
                }
            }
            edge = next;
        }
        near
    }

    fn visible(&self, good: Good) -> bool {
        self.economy.seen >= good.unlock()
    }

    /// Whether a region holds a good that people already know about.
    pub fn has_good(&self, region: u16, good: Good) -> bool {
        let code = good as u8 + 1;
        self.visible(good)
            && self
                .economy
                .goods
                .get(region as usize)
                .is_some_and(|slot| slot.contains(&code))
    }

    /// Whether a region holds a good, known to anyone yet or not.
    pub fn holds(&self, region: u16, good: Good) -> bool {
        let code = good as u8 + 1;
        self.economy
            .goods
            .get(region as usize)
            .is_some_and(|slot| slot.contains(&code))
    }

    /// One bit per good a region holds that people already know about, indexed by
    /// `Good` as a number. Cheaper than `goods_of` when only the presence matters.
    pub fn known_goods(&self, region: u16) -> u32 {
        let Some(slot) = self.economy.goods.get(region as usize) else {
            return 0;
        };
        slot.iter()
            .filter(|&&code| code != 0 && self.visible(Good::ALL[code as usize - 1]))
            .fold(0, |bits, &code| bits | 1 << (code - 1))
    }

    /// What a region is known for, best first, such as "Iron".
    pub fn goods_of(&self, region: u16) -> Vec<String> {
        let Some(slot) = self.economy.goods.get(region as usize) else {
            return Vec::new();
        };
        slot.iter()
            .filter(|&&code| code != 0)
            .map(|&code| Good::ALL[code as usize - 1])
            .filter(|&good| self.visible(good))
            .map(|good| good.name().to_owned())
            .collect()
    }

    /// 0346: the goods a realm's lands yield, most common first, at most 5. For the panel.
    pub fn exports_of(&self, civ: u16) -> Vec<String> {
        let mut count: BTreeMap<String, u32> = BTreeMap::new();
        for region in self.regions_of(civ) {
            for good in self.goods_of(region) {
                *count.entry(good).or_default() += 1;
            }
        }
        let mut list: Vec<(String, u32)> = count.into_iter().collect();
        list.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
        list.into_iter().take(5).map(|(good, _)| good).collect()
    }

    /// 0346: goods that realms it trades with or is allied to yield and it does not, most
    /// common first, at most 5. For the panel.
    pub fn imports_of(&self, civ: u16) -> Vec<String> {
        let own: Vec<String> = self.exports_of(civ);
        let mut have: std::collections::BTreeSet<String> = std::collections::BTreeSet::new();
        for region in self.regions_of(civ) {
            have.extend(self.goods_of(region));
        }
        let mut count: BTreeMap<String, u32> = BTreeMap::new();
        for (&(a, b), pact) in &self.pacts {
            if pact.status != status::TRADE && pact.status != status::ALLIED {
                continue;
            }
            let other = if a == civ {
                b
            } else if b == civ {
                a
            } else {
                continue;
            };
            for good in self.exports_of(other) {
                if !have.contains(&good) && !own.contains(&good) {
                    *count.entry(good).or_default() += 1;
                }
            }
        }
        let mut list: Vec<(String, u32)> = count.into_iter().collect();
        list.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
        list.into_iter().take(5).map(|(good, _)| good).collect()
    }

    /// Runs every year.
    pub fn work_and_trade(&mut self) {
        let best = self
            .alive
            .iter()
            .map(|&id| self.civs[id as usize].knowledge)
            .fold(self.economy.seen, f64::max);
        self.economy.seen = best;
        self.economy.books.resize(self.civs.len(), Books::default());
        self.count_ties();
        self.hold_fairs();
        self.settle_accounts();
        self.insure_cargo();
        self.invent_money();
        self.debase_coins();
        self.run_bubbles();
        self.do_deeds();
        self.develop_regions();
        self.watch_economic_golden_ages();
    }

    /// 0362: a realm at peace holds a fair now and then in a market town where three routes meet,
    /// and its trade does better that year. Fairs belong to the ages between the first towns and
    /// the railways.
    fn hold_fairs(&mut self) {
        let year = self.year;
        for id in self.alive.clone() {
            let civ = &self.civs[id as usize];
            if civ.stage == stage::TRIBE
                || !(age::ANCIENT..=age::SAIL).contains(&civ.age)
                || self.economy.books[id as usize].wars > 0
            {
                continue;
            }
            let towns: Vec<usize> = (0..self.settlements.len())
                .filter(|&s| {
                    self.settlements[s].civ == id
                        && self.settlements[s].ended.is_none()
                        && self.route_hubs.get(s).is_some_and(|&n| n >= 3)
                })
                .collect();
            if towns.is_empty() || !self.dice.economy.chance(0.08) {
                continue;
            }
            let town = towns[self.dice.economy.below(towns.len() as u32) as usize];
            let b = &mut self.economy.books[id as usize];
            b.fair_year = year;
            if b.fair_told != 0 && year - b.fair_told < 600 {
                continue;
            }
            b.fair_told = year;
            let (place, region) = (
                self.settlements[town].name.clone(),
                self.settlements[town].region,
            );
            let name = self.civs[id as usize].name.clone();
            let text = match self.dice.economy.below(3) {
                0 => format!(
                    "Merchants from three roads came to the great fair at {place} in *{name}*."
                ),
                1 => {
                    format!("*{name}* held a great fair at {place}, and the stalls ran for a mile.")
                }
                _ => format!("The fair at {place} drew traders from every road into *{name}*."),
            };
            self.log(event::ECONOMY, &[id], region, false, text);
            self.set_last_why(0, "three trade roads met in one market town");
        }
    }

    fn count_ties(&mut self) {
        for &id in &self.alive {
            let b = &mut self.economy.books[id as usize];
            b.partners = 0;
            b.wars = 0;
        }
        for (&(a, c), pact) in &self.pacts {
            if !(self.civs[a as usize].ended.is_none() && self.civs[c as usize].ended.is_none()) {
                continue;
            }
            for id in [a, c] {
                let b = &mut self.economy.books[id as usize];
                match pact.status {
                    status::TRADE | status::ALLIED => b.partners = b.partners.saturating_add(1),
                    status::WAR => b.wars = b.wars.saturating_add(1),
                    _ => {}
                }
            }
        }
    }

    fn settle_accounts(&mut self) {
        let mut goods = vec![0.0f64; self.civs.len()];
        for r in 1..self.owner.len() {
            let owner = self.owner[r] as usize;
            if owner == 0 {
                continue;
            }
            let k = self.civs[owner].knowledge;
            for &code in &self.economy.goods[r] {
                if code != 0 && k >= Good::ALL[code as usize - 1].unlock() {
                    goods[owner] += Good::ALL[code as usize - 1].worth();
                }
            }
        }
        let leader = typical(self.economy.seen.min(self.furthest as f64 + 0.99));
        for id in self.alive.clone() {
            let civ = &self.civs[id as usize];
            let (k, vigor, regions) = (civ.knowledge, civ.vigor, f64::from(civ.regions.max(1)));
            let (stability, weariness, tribe) =
                (civ.stability, civ.weariness, civ.stage == stage::TRIBE);
            let usual = typical(k);
            let books = &self.economy.books[id as usize];
            let insured = books.insured;
            let debase = books.debase;
            // Merchants turn away from a coin nobody trusts, losing one partner's worth.
            let partners = if debase >= 0.3 {
                books.partners.saturating_sub(1)
            } else {
                books.partners
            };
            let mut target = usual * libm::pow(vigor, 1.2);
            if !tribe {
                let average = goods[id as usize] / regions;
                target *= (1.0 + 0.05 * f64::from(partners.min(5)))
                    * (1.0 + 0.4 * average.min(1.5))
                    * (0.7 + 0.5 * stability)
                    * (1.0 + 0.05 * f64::from(books.money.count_ones()))
                    * (1.0 + 0.04 * libm::log(regions))
                    / (1.0 + 0.4 * weariness);
            }
            if partners > 0 {
                // Trade with richer lands lifts laggards.
                target = target.max(0.06 * leader);
            }
            if books.fair_year == self.year {
                target *= 1.08;
            }
            // Debasement raises prices, so the same coin buys less: real wealth falls.
            target *= self.effect(id).wealth * books.dip / (1.0 + 0.5 * debase);
            let fresh = !books.seen;
            let civ = &mut self.civs[id as usize];
            if fresh {
                civ.wealth = target * 0.7;
            }
            let ratio = (target / civ.wealth.max(0.1)).clamp(0.2, 5.0);
            civ.wealth = (civ.wealth * libm::exp(0.04 * libm::log(ratio))).clamp(0.6, 1_400.0);
            let wealth = civ.wealth;
            if !tribe {
                let rel = wealth / usual;
                let mut change = if books.wars == 0 {
                    0.05 + 0.02 * (rel - 1.0).clamp(-1.0, 1.0)
                } else {
                    0.0
                };
                change -= 0.02 * f64::from(books.wars.min(2))
                    + 0.0006 * (regions - 10.0).max(0.0)
                    + 0.015 * weariness.min(2.0)
                    + 0.08 * civ.treasury.min(0.0)
                    + if insured { 0.002 } else { 0.0 };
                civ.treasury = (civ.treasury + change).clamp(-3.0, 6.0);
            }
            let b = &mut self.economy.books[id as usize];
            b.seen = true;
            b.rel = wealth / usual;
            b.dip += (1.0 - b.dip) * 0.05;
            if !tribe {
                self.maybe_default(id);
            }
        }
    }

    /// How many trade partners a realm has, as the economy counts them.
    pub fn trade_partners(&self, id: u16) -> u8 {
        self.economy
            .books
            .get(id as usize)
            .map_or(0, |b| b.partners)
    }

    /// 0322: how much a realm's coin has lost to debasement, 0 for honest money. Since the merge
    /// with main this reads main's debasement share.
    pub fn inflation_of(&self, id: u16) -> f64 {
        self.debasement(id)
    }

    fn maybe_default(&mut self, id: u16) {
        if self.civs[id as usize].treasury > -1.5
            || self.year < self.economy.books[id as usize].shame_until
            || !self.dice.economy.chance(0.05)
        {
            return;
        }
        self.civs[id as usize].treasury = -0.3;
        let year = self.year;
        let b = &mut self.economy.books[id as usize];
        b.dip = b.dip.min(0.85);
        b.shame_until = year + 8;
        let (name, home) = (
            self.civs[id as usize].name.clone(),
            self.civs[id as usize].home,
        );
        let text = match self.dice.economy.below(3) {
            0 => format!("*{name}* could not pay its debts and defaulted."),
            1 => format!("The treasury of *{name}* ran dry. Its creditors were never repaid."),
            _ => format!("*{name}* defaulted, and lenders in every town lost their savings."),
        };
        self.log(event::ECONOMY, &[id], home, false, text);
        self.set_last_why(0, "debts larger than the treasury could carry");
    }

    fn invent_money(&mut self) {
        for id in self.realms() {
            let civ = &self.civs[id as usize];
            let (k, name, home) = (civ.knowledge, civ.name.clone(), civ.home);
            for (bit, level) in MONEY {
                let books = &self.economy.books[id as usize];
                if books.money & bit != 0 || k < level || !self.dice.economy.chance(0.02) {
                    continue;
                }
                self.economy.books[id as usize].money |= bit;
                let first = self.economy.firsts & bit == 0;
                self.economy.firsts |= bit;
                // Old news is no news: a late realm takes it over quietly.
                if !first && (k > level + 0.8 || !self.dice.economy.chance(0.08)) {
                    continue;
                }
                let text = Self::money_text(bit, &name, first, self.dice.economy.below(2));
                let why = "trade had outgrown the old ways";
                let event = self.log_why(event::ECONOMY, &[id], home, first, text, 0, why);
                if first {
                    self.mark_epoch(event);
                    self.mark_key(id, event);
                }
            }
        }
    }

    fn money_text(bit: u8, name: &str, first: bool, variant: u32) -> String {
        let (one, two) = match bit {
            COINS => (
                format!("*{name}* stamped the first coins, and its merchants stopped bartering."),
                format!("*{name}* struck the first coins, and trade grew easier."),
            ),
            BANK => (
                format!("The first bank opened in *{name}*, lending against grain and land."),
                format!("Money changers in *{name}* founded the first bank."),
            ),
            PAPER => (
                format!("*{name}* began to print paper money."),
                format!("Paper notes replaced coin in the markets of *{name}*."),
            ),
            _ => (
                format!("Brokers in *{name}* opened the first stock market."),
                format!("Shares in trading ventures were first sold in *{name}*."),
            ),
        };
        let text = if variant == 0 { one } else { two };
        if first {
            text
        } else {
            text.replace("the first coins", "its own coins")
                .replace("the first", "a")
                .replace("The first", "A")
        }
    }

    /// How debased a realm's coin is, 0 for sound money. Read by unrest and customs.
    pub fn debasement(&self, civ: u16) -> f64 {
        self.economy
            .books
            .get(civ as usize)
            .map_or(0.0, |b| b.debase)
    }

    /// Broke rulers put base metal in the coin. It fills the treasury for a while, then
    /// prices rise and real wealth falls. Good money returns slowly, or at once by reform.
    fn debase_coins(&mut self) {
        for id in self.realms() {
            self.wear_coin(id);
            self.maybe_debase(id);
            self.tell_coin_troubles(id);
        }
    }

    /// Bad coin wears out of use over generations. A treasury in surplus may call it in sooner.
    fn wear_coin(&mut self, id: u16) {
        let year = self.year;
        let treasury = self.civs[id as usize].treasury;
        let now = self.economy.books[id as usize].debase;
        if now <= 0.0 {
            return;
        }
        let left = if now < 0.01 { 0.0 } else { now * COIN_RECOVERS };
        self.economy.books[id as usize].debase = left;
        let debased = self.economy.books[id as usize].debased_year;
        let ready = left > 0.15 && treasury > 0.1 && (debased == NONE || year >= debased + 15);
        if !ready || !self.dice.economy.chance(0.025) {
            return;
        }
        self.economy.books[id as usize].debase = 0.0;
        let (name, home) = (
            self.civs[id as usize].name.clone(),
            self.civs[id as usize].home,
        );
        let text = match self.dice.economy.below(3) {
            0 => format!("The rulers of *{name}* called in the bad coin and struck it true again."),
            1 => format!("*{name}* recoined its money, and merchants took it at its weight."),
            _ => format!("Good silver returned to the mints of *{name}*, and prices fell."),
        };
        self.log(event::ECONOMY, &[id], home, false, text);
    }

    /// A ruler deep in debt may stretch the coin rather than default.
    fn maybe_debase(&mut self, id: u16) {
        let year = self.year;
        let (treasury, home) = {
            let civ = &self.civs[id as usize];
            (civ.treasury, civ.home)
        };
        let b = &self.economy.books[id as usize];
        let ready = treasury < -0.35
            && b.money & COINS != 0
            && b.debase < 0.7
            && (b.debased_year == NONE || year >= b.debased_year + DEBASE_GAP);
        if !ready || !self.dice.economy.chance(0.02) {
            return;
        }
        let step = self.dice.economy.range(0.12, 0.28);
        let text = {
            let name = self.civs[id as usize].name.clone();
            match self.dice.economy.below(3) {
                0 => {
                    format!(
                        "*{name}*'s ruler debased the coin, mixing base metal into every stamp."
                    )
                }
                1 => {
                    format!("Short of money, the rulers of *{name}* put less silver in each coin.")
                }
                _ => {
                    format!("The mint of *{name}* struck thin coins, and the treasury was filled.")
                }
            }
        };
        {
            let b = &mut self.economy.books[id as usize];
            b.debase = (b.debase + step).min(1.0);
            b.debased_year = year;
        }
        self.civs[id as usize].treasury = (treasury + 0.9).clamp(-3.0, 6.0);
        let event = self.log_why(
            event::ECONOMY,
            &[id],
            home,
            false,
            text,
            0,
            "a treasury that could not pay",
        );
        self.economy.books[id as usize].coin_event = event;
    }

    /// Rising prices and merchants' mistrust follow a debasement, some years later.
    fn tell_coin_troubles(&mut self, id: u16) {
        let year = self.year;
        let (home, name) = {
            let civ = &self.civs[id as usize];
            (civ.home, civ.name.clone())
        };
        let b = &self.economy.books[id as usize];
        let (debase, coin_event, debased, prices, trust) = (
            b.debase,
            b.coin_event,
            b.debased_year,
            b.prices_told,
            b.trust_told,
        );
        if debase < 0.2 || coin_event == 0 {
            return;
        }
        let quiet = |told: i32| told == NONE || year - told >= COIN_TROUBLE_GAP;
        if debased != NONE && year >= debased + 8 && quiet(prices) && self.dice.economy.chance(0.05)
        {
            self.economy.books[id as usize].prices_told = year;
            let text = match self.dice.economy.below(3) {
                0 => {
                    format!("Prices rose across *{name}* as debased coin passed from hand to hand.")
                }
                1 => format!("In *{name}*, bread and cloth grew dear, and the coin bought less."),
                _ => {
                    format!("Merchants in *{name}* raised their prices, blaming the thin new coin.")
                }
            };
            self.log_why(
                event::ECONOMY,
                &[id],
                home,
                false,
                text,
                coin_event,
                "debased coin bought less",
            );
            return;
        }
        if debase >= 0.3
            && debased != NONE
            && year >= debased + 8
            && quiet(trust)
            && self.dice.economy.chance(0.05)
        {
            self.economy.books[id as usize].trust_told = year;
            let town = self.capital_of(id).0;
            let text = match self.dice.economy.below(3) {
                0 => format!(
                    "Merchants of *{town}* would not take the coin of *{name}*, and trade fell off."
                ),
                1 => {
                    format!("Few traders would take the coin of *{name}*, and its markets quieted.")
                }
                _ => format!(
                    "The coin of *{name}* was refused in *{town}*, and goods were sold for grain."
                ),
            };
            self.log_why(
                event::ECONOMY,
                &[id],
                home,
                false,
                text,
                coin_event,
                "merchants would not take the coin",
            );
        }
    }

    /// Picks the richest realm of the Sail age or later, with some luck.
    fn pick_rich(&mut self) -> Option<u16> {
        let mut best = (0.0, 0);
        for id in self.realms() {
            let civ = &self.civs[id as usize];
            if civ.age < age::SAIL {
                continue;
            }
            let score = civ.wealth * self.dice.economy.range(0.6, 1.4);
            if score > best.0 {
                best = (score, id);
            }
        }
        (best.1 != 0).then_some(best.1)
    }

    fn run_bubbles(&mut self) {
        if self.furthest < age::SAIL {
            return;
        }
        if self.economy.next_crash == 0 {
            self.economy.next_crash = self.year + self.dice.economy.between(30, 80);
        }
        let burst = self.economy.next_crash;
        if self.economy.bubble == 0
            && self.year >= burst - 14
            && self.year < burst
            && let Some(id) = self.pick_rich()
        {
            self.economy.bubble = id;
            let (name, home) = (
                self.civs[id as usize].name.clone(),
                self.civs[id as usize].home,
            );
            let text = match self.dice.economy.below(3) {
                0 => format!("Speculation gripped *{name}*, and prices climbed every year."),
                1 => format!("A boom swept *{name}*. Everyone bought, and nobody asked why."),
                _ => format!("Fortunes were made overnight in *{name}*."),
            };
            if self.dice.economy.chance(0.5) {
                self.log(event::ECONOMY, &[id], home, false, text);
                self.set_last_why(0, "easy money and rising prices");
            }
        }
        let bubble = self.economy.bubble;
        if bubble != 0 && self.civs[bubble as usize].ended.is_none() {
            let grown = 1.0 + 0.012 * f64::from((self.year - (burst - 14)).max(0));
            let b = &mut self.economy.books[bubble as usize];
            b.dip = b.dip.max(grown);
        }
        if self.year >= burst {
            let origin = if bubble != 0 && self.civs[bubble as usize].ended.is_none() {
                Some(bubble)
            } else {
                self.pick_rich()
            };
            match origin {
                Some(id) => self.crash(id),
                None => {
                    self.economy.next_crash += 5;
                    return;
                }
            }
            self.economy.bubble = 0;
            self.economy.next_crash = self.year + self.dice.economy.between(30, 80);
        }
    }

    fn hit(&mut self, id: u16, severity: f64) {
        let civ = &mut self.civs[id as usize];
        civ.wealth = (civ.wealth * (1.0 - severity)).max(0.6);
        civ.treasury = (civ.treasury - 0.5 * severity * 3.0).max(-3.0);
        let b = &mut self.economy.books[id as usize];
        b.dip = b.dip.min(1.0 - severity);
    }

    /// A bubble bursts. Trade partners suffer less, and in the modern age the whole world can.
    fn crash(&mut self, origin: u16) {
        let origin_age = self.civs[origin as usize].age;
        let severity = (self.dice.economy.range(0.15, 0.30)
            + 0.03 * f64::from(origin_age.saturating_sub(3)))
        .min(0.4);
        let world = origin_age >= age::MODERN && self.dice.economy.chance(0.5);
        let mut hurt = vec![origin];
        for id in self.realms() {
            let partner = matches!(
                self.status_between(origin, id),
                status::TRADE | status::ALLIED
            );
            if id != origin && (partner || (world && self.civs[id as usize].age >= age::SAIL)) {
                hurt.push(id);
            }
        }
        for &id in &hurt {
            let share = if id == origin {
                severity
            } else if world {
                severity * 0.55
            } else {
                severity * 0.6
            };
            self.hit(id, share);
        }
        let name = self.civs[origin as usize].name.clone();
        let home = self.civs[origin as usize].home;
        let text = if world {
            match self.dice.economy.below(3) {
                0 => format!("A crash in *{name}* shook every market in the world."),
                1 => format!(
                    "Banks failed from *{name}* to the farthest port. The world crash had begun."
                ),
                _ => format!(
                    "The bubble in *{name}* burst, and the crash spread to all trading lands."
                ),
            }
        } else {
            match self.dice.economy.below(3) {
                0 => format!("The bubble burst in *{name}*. Its markets crashed and banks closed."),
                1 => format!("A financial crash ruined merchants across *{name}*."),
                _ => format!("Prices crashed in *{name}*, and the boom ended in debt."),
            }
        };
        let others: Vec<u16> = hurt.iter().copied().skip(1).take(3).collect();
        let mut named = vec![origin];
        named.extend(others);
        if world || named.len() > 1 || self.dice.economy.chance(0.5) {
            self.log(event::ECONOMY, &named, home, world, text);
            self.set_last_why(
                0,
                if world {
                    "a bubble burst where all trade met"
                } else {
                    "prices had climbed far past their worth"
                },
            );
        }
    }

    // ---- Economic golden ages ----

    /// Notices realms with years of peace, strong trade and wealth, and begins or
    /// ends their economic golden ages.
    fn watch_economic_golden_ages(&mut self) {
        let year = self.year;
        let realms = self.realms();
        let average =
            realms.iter().map(|&id| self.civ(id).wealth).sum::<f64>() / realms.len().max(1) as f64;
        for &id in &realms {
            if self.economy.books[id as usize].golden_until > year {
                continue;
            }
            let (wealth, stability) = {
                let civ = self.civ(id);
                (civ.wealth, civ.stability)
            };
            let (wars, partners) = {
                let books = &self.economy.books[id as usize];
                (books.wars, books.partners)
            };
            let foreign = self.routes.foreign_routes(id);
            let busy = foreign >= STRONG_TRADE || partners >= STRONG_TRADE;
            let booming = wealth >= 1.15 * average && stability > 0.55 && busy;
            let (boom, spaced) = {
                let books = &mut self.economy.books[id as usize];
                books.boom = if wars > 0 {
                    0
                } else if booming {
                    books.boom.saturating_add(1)
                } else {
                    books.boom.saturating_sub(2)
                };
                (
                    books.boom,
                    books.last_golden == 0 || year - books.last_golden >= GOLDEN_GAP,
                )
            };
            let allowed = self.economy.golden_total < MOST_GOLDEN
                && i32::try_from(self.economy.golden_total).unwrap_or(i32::MAX)
                    <= (year - START_YEAR) / GOLDEN_PACE;
            if boom < BOOM_YEARS || !spaced || !allowed {
                self.economy.books[id as usize].golden_ready = false;
                continue;
            }
            // Chosen one year, begun the next, so a war declared later in the
            // chosen year still keeps the boom from starting.
            if self.economy.books[id as usize].golden_ready {
                self.economy.books[id as usize].golden_ready = false;
                if wars == 0 {
                    self.begin_economic_golden(id);
                }
            } else if self.dice.economy.chance(GOLDEN_RATE) {
                self.economy.books[id as usize].golden_ready = true;
            }
        }
        self.end_economic_golden_ages();
    }

    fn begin_economic_golden(&mut self, id: u16) {
        let year = self.year;
        let length = self.dice.economy.between(GOLDEN_YEARS.0, GOLDEN_YEARS.1);
        let (name, town, region) = {
            let civ = self.civ(id);
            let (town, region) = if civ.capital != 0 {
                let seat = &self.settlements[civ.capital as usize];
                (seat.name.clone(), seat.region)
            } else {
                (self.region_name(civ.home).to_owned(), civ.home)
            };
            (civ.name.clone(), town, region)
        };
        let pick = self.dice.economy.below(GOLDEN_START.len() as u32) as usize;
        let text = fill(GOLDEN_START[pick], &name, &town, "");
        let event = self.log_why(
            event::ECONOMY,
            &[id],
            region,
            true,
            text,
            0,
            GOLDEN_START_WHY,
        );
        self.mark_key(id, event);
        let books = &mut self.economy.books[id as usize];
        books.boom = 0;
        books.golden_since = year;
        books.golden_until = year + length;
        books.last_golden = year;
        self.economy.golden_total += 1;
    }

    /// Ends golden ages that ran their course, met a war or lost their realm.
    fn end_economic_golden_ages(&mut self) {
        let year = self.year;
        let ending: Vec<u16> = self
            .economy
            .books
            .iter()
            .enumerate()
            .filter(|(index, books)| {
                books.golden_until != 0
                    && (self.civs[*index].ended.is_some()
                        || books.golden_until <= year
                        || books.wars > 0)
            })
            .map(|(index, _)| index as u16)
            .collect();
        for id in ending {
            self.close_economic_golden(id);
        }
    }

    fn close_economic_golden(&mut self, id: u16) {
        let alive = self.is_alive(id);
        let enemy = if alive && self.economy.books[id as usize].wars > 0 {
            self.war_enemy(id)
        } else {
            0
        };
        let (name, town, region) = if alive {
            let name = self.civ(id).name.clone();
            let (town, region, _) = self.capital_of(id);
            (name, town, region)
        } else {
            let civ = self.civ(id);
            (
                civ.name.clone(),
                self.region_name(civ.home).to_owned(),
                civ.home,
            )
        };
        let enemy_name = if enemy != 0 {
            self.civ(enemy).name.clone()
        } else {
            String::new()
        };
        let (set, why): (&[&str], &str) = if !alive {
            (&GOLDEN_FALL, GOLDEN_FALL_WHY)
        } else if enemy != 0 {
            (&GOLDEN_WAR, GOLDEN_WAR_WHY)
        } else {
            (&GOLDEN_END, GOLDEN_END_WHY)
        };
        let pick = self.dice.economy.below(set.len() as u32) as usize;
        let text = fill(set[pick], &name, &town, &enemy_name);
        self.log_why(event::ECONOMY, &[id], region, false, text, 0, why);
        let books = &mut self.economy.books[id as usize];
        books.golden_since = 0;
        books.golden_until = 0;
    }

    /// The civ this one is at war with, lowest pair key first, or 0.
    fn war_enemy(&self, id: u16) -> u16 {
        self.pacts
            .iter()
            .find_map(|(&(a, b), pact)| {
                (pact.status == status::WAR && (a == id || b == id)).then_some(if a == id {
                    b
                } else {
                    a
                })
            })
            .unwrap_or(0)
    }

    /// Logs a small event, but only now and then: most such deeds happen unremarked.
    fn say(&mut self, id: u16, region: u16, text: String, why: &str) {
        if self.dice.economy.chance(0.3) {
            self.log(event::ECONOMY, &[id], region, false, text);
            self.set_last_why(0, why);
        }
    }

    fn capital_of(&self, id: u16) -> (String, u16, u8) {
        let s = &self.settlements[self.civs[id as usize].capital as usize];
        (s.name.clone(), s.region, s.size)
    }

    /// Guilds, markets, shipping, factories and strikes.
    fn do_deeds(&mut self) {
        for id in self.realms() {
            let civ = &self.civs[id as usize];
            let (k, name, stability) = (civ.knowledge, civ.name.clone(), civ.stability);
            let (town, region, scale) = self.capital_of(id);
            if self.settlements[civ.capital as usize].ended.is_some() {
                continue;
            }
            let deeds = self.economy.books[id as usize].deeds;
            let chance = |s: &mut Self, p: f64| s.dice.economy.chance(p);
            let mut done = 0;
            if deeds & GUILD == 0 && (2.2..3.8).contains(&k) && chance(self, 0.008) {
                done = GUILD;
                let text = match self.dice.economy.below(3) {
                    0 => format!(
                        "Craftsmen in *{town}* formed guilds and fixed the price of their work."
                    ),
                    1 => format!("Guilds of *{name}* took charge of trades in *{town}*."),
                    _ => format!("The weavers and smiths of *{town}* banded into guilds."),
                };
                self.say(id, region, text, "masters wanted to guard their trades");
            } else if deeds & MARKET == 0 && k >= 2.0 && scale >= size::TOWN && chance(self, 0.006)
            {
                done = MARKET;
                let text = match self.dice.economy.below(3) {
                    0 => format!("The market of *{town}* grew famous across *{name}*."),
                    1 => format!("Traders from far lands came to the great market of *{town}*."),
                    _ => format!("Buyers filled the market of *{town}*, the best in *{name}*."),
                };
                self.say(id, region, text, "a busy town on the roads of trade");
            } else if deeds & SHIPPING == 0
                && k >= 3.2
                && self.world.regions[region as usize].coast
                && chance(self, 0.02)
            {
                done = SHIPPING;
                let text = match self.dice.economy.below(3) {
                    0 => format!("A shipping company was chartered in *{town}*, in *{name}*."),
                    1 => format!(
                        "Merchants of *{town}* pooled their money in a great shipping company."
                    ),
                    _ => format!(
                        "The shipping company of *{town}* sent fleets across the seas for *{name}*."
                    ),
                };
                self.say(id, region, text, "a coast and money to send ships far");
            } else if deeds & FACTORY == 0 && k >= 4.0 && chance(self, 0.05) {
                done = FACTORY;
                let first = self.economy.firsts & 16 == 0;
                self.economy.firsts |= 16;
                let text = match (first, self.dice.economy.below(2)) {
                    (true, 0) => format!(
                        "The first factory opened in *{town}*, and *{name}* began to change."
                    ),
                    (true, _) => format!(
                        "Machines and wage labor arrived: *{town}* built the first factory."
                    ),
                    (false, 0) => format!("Factories rose around *{town}* in *{name}*."),
                    (false, _) => format!("*{name}* opened its first factory, in *{town}*."),
                };
                if first || self.dice.economy.chance(0.3) {
                    let event = self.log(event::ECONOMY, &[id], region, first, text);
                    self.set_last_why(0, "machines and coal made mills pay");
                    if first {
                        self.mark_epoch(event);
                    }
                }
            }
            if done != 0 {
                self.economy.books[id as usize].deeds |= done;
            }
            let b = &self.economy.books[id as usize];
            if k >= 4.2
                && stability < 0.65
                && self.year >= b.strike_until + 15
                && chance(self, 0.004)
            {
                self.economy.books[id as usize].strike_until = self.year + 3;
                let text = match self.dice.economy.below(3) {
                    0 => format!(
                        "Workers in *{town}* walked out, and strikes spread through *{name}*."
                    ),
                    1 => format!("A general strike halted the mills of *{name}*."),
                    _ => format!("Dockers and weavers of *{town}* struck for better pay."),
                };
                self.log(event::ECONOMY, &[id], region, false, text);
                self.set_last_why(0, "low pay and unrest in the mills");
            }
        }
    }

    /// Late coastal and trading realms insure their ships and cargo. Policies pay out
    /// when trade routes close or storms hit, softened by the claims they cover.
    fn insure_cargo(&mut self) {
        if self.furthest < age::INDUSTRIAL {
            return;
        }
        for id in 1..self.civs.len() {
            if self.civs[id].ended.is_some() {
                let b = &mut self.economy.books[id];
                b.insured = false;
                b.claim_year = 0;
            }
        }
        let alive = self.alive.clone();
        self.pay_closed_routes(&alive);
        self.sell_insurance(&alive);
        self.strike_storms(&alive);
    }

    /// Whether a realm is late and either coastal or tied into trade.
    fn may_insure(&self, id: u16) -> bool {
        let civ = &self.civs[id as usize];
        if civ.stage == stage::TRIBE || civ.age < age::INDUSTRIAL {
            return false;
        }
        let coastal = self
            .world
            .regions
            .get(civ.home as usize)
            .is_some_and(|r| r.coast)
            || self
                .regions_of(id)
                .iter()
                .any(|&r| self.world.regions[r as usize].coast);
        coastal
            || self.economy.books[id as usize].partners > 0
            || self.routes.routes.iter().any(|r| {
                r.id != 0
                    && r.closed_year.is_none()
                    && (self.settlements[r.from as usize].civ == id
                        || self.settlements[r.to as usize].civ == id)
            })
    }

    /// Losses when routes closed last year. Uninsured realms bear them fully;
    /// insured realms lose less and now and then tell of the claim.
    fn pay_closed_routes(&mut self, alive: &[u16]) {
        let last = self.year - 1;
        let mut exposed: Vec<(u16, u32)> = Vec::new();
        for route in &self.routes.routes {
            if route.id == 0 || route.closed_year != Some(last) {
                continue;
            }
            // An upgraded route closing its old road or caravan is no loss.
            let replaced = self.routes.routes.iter().any(|other| {
                other.id != route.id
                    && other.closed_year.is_none()
                    && ((other.from == route.from && other.to == route.to)
                        || (other.from == route.to && other.to == route.from))
            });
            if replaced {
                continue;
            }
            let (a, b) = (
                self.settlements
                    .get(route.from as usize)
                    .map_or(0, |s| s.civ),
                self.settlements.get(route.to as usize).map_or(0, |s| s.civ),
            );
            for civ in [a, b] {
                if civ == 0 || !alive.contains(&civ) {
                    continue;
                }
                if let Some(entry) = exposed.iter_mut().find(|e| e.0 == civ) {
                    entry.1 += 1;
                } else {
                    exposed.push((civ, 1));
                }
            }
        }
        for (id, count) in exposed {
            let severity = (0.015 * f64::from(count)).min(0.05);
            let insured = self.economy.books[id as usize].insured;
            self.hit(id, if insured { severity * 0.4 } else { severity });
            if insured {
                self.tell_claim(id);
            }
        }
    }

    /// Sells new policies to realms that qualify, now and then.
    fn sell_insurance(&mut self, alive: &[u16]) {
        for &id in alive {
            if self.economy.books[id as usize].insured || !self.may_insure(id) {
                continue;
            }
            if !self.dice.economy.chance(0.03) {
                continue;
            }
            self.economy.books[id as usize].insured = true;
            if self.economy.insurance_told >= 8 {
                continue;
            }
            self.economy.insurance_told += 1;
            let (name, home) = (
                self.civs[id as usize].name.clone(),
                self.civs[id as usize].home,
            );
            let town = self.capital_of(id).0;
            let text = match self.dice.economy.below(3) {
                0 => format!("Merchants of *{name}* began to insure ships and cargo."),
                1 => format!("An insurance house in *{town}* insured the trade of *{name}*."),
                _ => {
                    format!("*{name}* began to insure its ships and cargo against storm and loss.")
                }
            };
            self.log(event::ECONOMY, &[id], home, false, text);
            self.set_last_why(0, "too many cargoes lost at sea");
        }
    }

    /// Now and then a storm hits a coastal or trading realm. Covered cargo hurts less.
    fn strike_storms(&mut self, alive: &[u16]) {
        for &id in alive {
            if !self.may_insure(id) {
                continue;
            }
            if !self.dice.economy.chance(0.0015) {
                continue;
            }
            let severity = self.dice.economy.range(0.03, 0.08);
            let insured = self.economy.books[id as usize].insured;
            self.hit(id, if insured { severity * 0.35 } else { severity });
            let (name, home) = (
                self.civs[id as usize].name.clone(),
                self.civs[id as usize].home,
            );
            let town = self.capital_of(id).0;
            let text = if insured {
                match self.dice.economy.below(3) {
                    0 => format!(
                        "A storm wrecked ships of *{name}*; its insurers paid for the cargo."
                    ),
                    1 => format!(
                        "Storms scattered the fleets of *{name}*, and its insurers covered the loss."
                    ),
                    _ => format!(
                        "*{name}* lost ships and cargo to a storm, but insurers paid most of it."
                    ),
                }
            } else {
                match self.dice.economy.below(3) {
                    0 => format!(
                        "A storm wrecked ships of *{name}* off *{town}*, and cargo was lost."
                    ),
                    1 => format!(
                        "Storms scattered the merchant fleets of *{name}*, drowning their cargo."
                    ),
                    _ => format!("*{name}* lost ships and cargo to a storm off *{town}*."),
                }
            };
            self.log(event::DISASTER, &[id], home, false, text);
            self.set_last_why(0, "a storm at sea");
            break;
        }
    }

    /// Logs a claim occasionally, so covered losses do not flood the story.
    fn tell_claim(&mut self, id: u16) {
        let b = &self.economy.books[id as usize];
        let (first, last) = (b.claim_year == 0, b.claim_year);
        if !first && (self.year - last < 100 || !self.dice.economy.chance(0.08)) {
            return;
        }
        if self.economy.insurance_told >= 12 {
            return;
        }
        self.economy.insurance_told += 1;
        self.economy.books[id as usize].claim_year = self.year;
        let (name, home) = (
            self.civs[id as usize].name.clone(),
            self.civs[id as usize].home,
        );
        let text = match self.dice.economy.below(3) {
            0 => {
                format!("Insurers paid the merchants of *{name}* for cargo lost as routes closed.")
            }
            1 => format!("When trade routes closed, the insurers of *{name}* covered the cargo."),
            _ => format!("Covered cargo softened the loss when routes closed for *{name}*."),
        };
        self.log(event::ECONOMY, &[id], home, false, text);
        self.set_last_why(0, "trade routes closed with goods on the way");
    }

    /// Development and smog for a tenth of the regions each year, plus finds of ore and gold.
    fn develop_regions(&mut self) {
        let turn = self.year.rem_euclid(10) as usize;
        for region in (1..self.owner.len()).filter(|r| r % 10 == turn) {
            self.find_riches(region as u16);
            self.grow_region(region);
        }
    }

    fn grow_region(&mut self, region: usize) {
        let k = self.knowledge[region];
        let owner = self.owner[region] as usize;
        let area = f64::from(self.world.regions[region].area.max(1));
        let density = self.people[region] / area;
        let town: f64 = match self.settled[region] {
            0 => 0.1,
            s => [0.2, 0.35, 0.55, 0.65, 0.65, 0.9, 1.0]
                [self.settlements[s as usize].size.min(6) as usize],
        };
        let urban = town.max(0.8 * (density / (3.0 + 6.0 * k)).min(1.0));
        let mut target = ceiling(k) * (0.3 + 0.7 * urban) * (1.0 - 0.7 * self.ruin[region]);
        if owner != 0 {
            target *= 0.85
                + 0.15
                    * self
                        .economy
                        .books
                        .get(owner)
                        .map_or(1.0, |b| b.rel)
                        .clamp(0.6, 1.4);
        } else if self.people[region] < 1.0 {
            target = 0.0;
        }
        let now = f64::from(self.development[region]);
        let rate = if target < now { 0.5 } else { 0.35 };
        let step = (target - now) * rate;
        let step = if step.abs() < 1.0 {
            step.signum() * f64::from(u8::from((target - now).abs() >= 1.0))
        } else {
            step.round()
        };
        self.development[region] = (now + step).clamp(0.0, 255.0) as u8;
        self.clear_or_spread_smog(region, owner);
    }

    fn clear_or_spread_smog(&mut self, region: usize, owner: usize) {
        let owner_age = if owner != 0 { self.civs[owner].age } else { 0 };
        let dirty = self.economy.near_coal[region]
            && (age::INDUSTRIAL..=age::MODERN).contains(&owner_age)
            && self.development[region] >= 100;
        let smoggy = self.has_state(region as u16, land_state::SMOG);
        if dirty && !smoggy {
            self.set_state(region as u16, land_state::SMOG, true);
        } else if smoggy && !dirty && self.dice.economy.chance(0.4) {
            self.set_state(region as u16, land_state::SMOG, false);
        }
    }

    /// Gold rushes and the opening of coal, oil and rare earth fields.
    fn find_riches(&mut self, region: u16) {
        let owner = self.owner[region as usize];
        if owner == 0 || self.economy.marks[region as usize] & FOUND != 0 {
            return;
        }
        let k = self.civs[owner as usize].knowledge;
        let slot = self.economy.goods[region as usize];
        for code in slot.into_iter().filter(|&c| c != 0) {
            let good = Good::ALL[code as usize - 1];
            let ready = match good {
                Good::Gold => k >= 1.5,
                Good::Coal | Good::Oil | Good::RareEarths => k >= good.unlock(),
                _ => false,
            };
            if !ready || !self.dice.economy.chance(0.08) {
                continue;
            }
            self.economy.marks[region as usize] |= FOUND;
            let b = &mut self.economy.books[owner as usize];
            b.dip = b.dip.max(1.1);
            let name = self.civs[owner as usize].name.clone();
            let place = self.region_name(region).to_owned();
            let variant = self.dice.economy.below(2);
            let text = match (good, variant) {
                (Good::Gold, 0) => {
                    format!("Gold was struck in {place}, and prospectors flooded into *{name}*.")
                }
                (Good::Gold, _) => {
                    format!("A gold rush emptied the towns of *{name}* and filled {place}.")
                }
                (Good::Coal, 0) => format!("Miners in *{name}* opened the coal seams of {place}."),
                (Good::Coal, _) => {
                    format!("Black coal was found in {place}, and *{name}* dug deep.")
                }
                (Good::Oil, 0) => {
                    format!("Oil was found in {place}, and *{name}* drilled at once.")
                }
                (Good::Oil, _) => format!("A well in {place} struck oil for *{name}*."),
                (_, 0) => format!("Prospectors in {place} found rare earths for *{name}*."),
                (_, _) => format!("Strange metals in {place} gave *{name}* a new industry."),
            };
            let bit = 32 << (good == Good::Oil) as u8;
            let first =
                matches!(good, Good::Oil | Good::RareEarths) && self.economy.firsts & bit == 0;
            if first {
                self.economy.firsts |= bit;
            }
            if !first && !self.dice.economy.chance(0.25) {
                return;
            }
            let event = self.log(event::ECONOMY, &[owner], region, first, text);
            self.set_last_why(0, "prospectors searching new ground");
            if first {
                self.mark_epoch(event);
            }
            return;
        }
    }

    pub fn economy_effect(&self, civ: u16) -> Effect {
        let Some(b) = self.economy.books.get(civ as usize) else {
            return Effect::NONE;
        };
        let c = self.civ(civ);
        if c.stage == stage::TRIBE {
            return Effect::NONE;
        }
        let rich = (b.rel - 1.0).clamp(-1.0, 1.0);
        let mut stability = 0.04 * rich + 0.015 * c.treasury.clamp(-1.0, 3.0);
        stability -= 0.05 * (-c.treasury - 1.0).clamp(0.0, 2.0);
        if self.year < b.shame_until {
            stability -= 0.05;
        }
        if self.year < b.strike_until {
            stability -= 0.04;
        }
        let arms = if c.treasury < 0.0 { 0.9 } else { 1.0 } * (1.0 + 0.1 * rich);
        let golden = b.golden_until > self.year;
        Effect {
            stability: stability.clamp(-0.2, 0.08),
            arms: arms.clamp(0.8, 1.15),
            wealth: if golden { GOLDEN_LIFT } else { 1.0 },
            ..Effect::NONE
        }
    }

    /// Multiplies what a region gives. 1 is neutral.
    pub fn economy_food(&self, region: u16) -> f64 {
        let mut food = 1.0;
        if self.has_state(region, land_state::SMOG) {
            food *= 0.94;
        }
        let owner = self.owner[region as usize] as usize;
        if let Some(b) = self
            .economy
            .books
            .get(owner)
            .filter(|b| owner != 0 && b.partners > 0)
        {
            let grain = if self.economy.goods[region as usize].contains(&(Good::Grain as u8 + 1)) {
                1.5
            } else {
                1.0
            };
            food *= 1.0 + 0.04 * grain * (b.rel - 0.8).clamp(0.0, 1.0);
        }
        food
    }
}

/// Fills a realm, town and enemy into an event text. Templates keep the asterisks.
fn fill(text: &str, civ: &str, town: &str, enemy: &str) -> String {
    text.replace("{c}", civ)
        .replace("{t}", town)
        .replace("{e}", enemy)
}
