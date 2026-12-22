//! Peoples and their languages: they drift apart, migrate and rename places.

use std::collections::BTreeMap;

use crate::{
    contract::{Folk, age, biome, event, government, land_state, size, stage},
    effects::Effect,
    faith::faith_ref,
    hash::StateHasher,
    history::{History, pair_key, trace},
    records::hash_records,
};

/// Marks "never" in the year lists.
const NONE: i32 = i32::MIN;
const COLORS: usize = 12;
const MOST_ALIVE: usize = 28;
const MOST_EVER: usize = 58;
/// A world renames at most this many places.
const MOST_RENAMES: u16 = 48;
/// A folk keeps at most this many dishes in its cuisine.
const MOST_HABITS: usize = 5;
/// A world tells of at most this many borrowed dishes.
const MOST_CUISINE_TOLD: u16 = 80;
/// How often an empire looks through last year's captures for people to move.
const DEPORT_ODDS: f64 = 0.3;
/// Room a region needs before deported people are settled there.
const DEPORT_ROOM: f64 = 60.0;
/// Share of the moved who live through the march.
const DEPORT_SURVIVAL: f64 = 0.96;
/// Dishes a people can pick up from a neighbor or trade partner.
const DISHES: [&str; 16] = [
    "flatbread",
    "fish stew",
    "rice cakes",
    "millet porridge",
    "pickled greens",
    "smoked fish",
    "spiced oil",
    "bean paste",
    "honey bread",
    "salt pork",
    "herb tea",
    "fruit wine",
    "cheese curds",
    "root stew",
    "noodle soup",
    "roast fowl",
];

/// A dish in a people's cuisine, with where it came from.
#[derive(Clone)]
struct Habit {
    dish: u8,
    /// Folk it was learned from, or 0 for a native dish.
    from: u16,
    year: i32,
}

/// Sound changes: what to find, what it becomes, and where (0 anywhere, 1 at
/// the start, 2 at the end).
const RULES: [(&str, &str, u8); 30] = [
    ("k", "kh", 0),
    ("t", "th", 0),
    ("p", "f", 0),
    ("b", "v", 0),
    ("d", "dh", 0),
    ("s", "sh", 0),
    ("g", "h", 0),
    ("v", "w", 0),
    ("l", "r", 0),
    ("a", "e", 0),
    ("o", "u", 0),
    ("i", "e", 0),
    ("e", "i", 0),
    ("u", "o", 0),
    ("th", "t", 0),
    ("sh", "s", 0),
    ("kh", "k", 0),
    ("a", "", 2),
    ("e", "", 2),
    ("o", "", 2),
    ("ia", "a", 2),
    ("or", "ur", 0),
    ("an", "en", 0),
    ("ov", "ev", 0),
    ("st", "sh", 1),
    ("gr", "r", 1),
    ("kh", "h", 1),
    ("ar", "or", 0),
    ("in", "yn", 0),
    ("n", "m", 2),
];

pub struct FolkState {
    /// Indexed by id. Slot 0 is a placeholder.
    pub folks: Vec<Folk>,
    /// Indices into `RULES`, per folk.
    rules: Vec<Vec<u8>>,
    /// Per folk: dishes, oldest first.
    cuisines: Vec<Vec<Habit>>,
    cuisine_told: u16,
    /// Last realm that held a folk's land, and the last region it lost.
    last_civ: Vec<u16>,
    last_region: Vec<u16>,
    /// Year the folk was first found split over realms or seas, or `NONE`.
    divided_since: Vec<i32>,
    // Per civ.
    unity: Vec<f64>,
    nationalist_until: Vec<i32>,
    nationalist: Vec<u8>,
    stage_seen: Vec<u8>,
    // Per settlement.
    renamed: Vec<u8>,
    seen_folk: Vec<u16>,
    changed: Vec<i32>,
    alien_since: Vec<i32>,
    last_migration: i32,
    last_great: i32,
    great: u8,
    renames: u16,
}

impl Default for FolkState {
    fn default() -> Self {
        FolkState {
            folks: vec![Folk {
                id: 0,
                name: String::new(),
                language: String::new(),
                culture: 0,
                parent: 0,
                color: 0,
                founded_year: 0,
                ended_year: Some(0),
            }],
            rules: vec![Vec::new()],
            cuisines: vec![Vec::new()],
            cuisine_told: 0,
            last_civ: vec![0],
            last_region: vec![0],
            divided_since: vec![NONE],
            unity: Vec::new(),
            nationalist_until: Vec::new(),
            nationalist: Vec::new(),
            stage_seen: Vec::new(),
            renamed: Vec::new(),
            seen_folk: Vec::new(),
            changed: Vec::new(),
            alien_since: Vec::new(),
            last_migration: NONE,
            last_great: NONE,
            great: 0,
            renames: 0,
        }
    }
}

impl FolkState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        hash_records(&self.folks, hasher);
        for rules in &self.rules {
            hasher.u32(rules.len() as u32);
            hasher.bytes(rules);
        }
        for cuisine in &self.cuisines {
            hasher.u32(cuisine.len() as u32);
            for habit in cuisine {
                hasher.bytes(&[habit.dish]);
                hasher.u16(habit.from);
                hasher.i32(habit.year);
            }
        }
        hasher.u16(self.cuisine_told);
        for list in [&self.last_civ, &self.last_region, &self.seen_folk] {
            list.iter().for_each(|&x| hasher.u16(x));
        }
        for list in [
            &self.divided_since,
            &self.nationalist_until,
            &self.changed,
            &self.alien_since,
        ] {
            list.iter().for_each(|&x| hasher.i32(x));
        }
        self.unity.iter().for_each(|&x| hasher.f64(x));
        hasher.bytes(&self.nationalist);
        hasher.bytes(&self.stage_seen);
        hasher.bytes(&self.renamed);
        hasher.i32(self.last_migration);
        hasher.i32(self.last_great);
        hasher.bytes(&[self.great]);
        hasher.u16(self.renames);
    }
}

fn vowel(c: char) -> bool {
    "aeiouy".contains(c)
}

/// Whether a lowercase word can be said: 3 to 12 letters, a vowel, no long clusters.
fn sayable(word: &str) -> bool {
    let letters: Vec<char> = word.chars().collect();
    if !(3..=12).contains(&letters.len()) || !letters.iter().any(|&c| vowel(c)) {
        return false;
    }
    if word.contains("hh") || letters.windows(3).any(|w| w[0] == w[1] && w[1] == w[2]) {
        return false;
    }
    letters.windows(4).all(|w| w.iter().any(|&c| vowel(c)))
}

fn capital(word: &str) -> String {
    let mut chars = word.chars();
    chars
        .next()
        .map(|first| first.to_ascii_uppercase().to_string() + chars.as_str())
        .unwrap_or_default()
}

/// Runs a name through a list of sound changes. Steps that would make the
/// name unsayable are skipped, so the result is always a plain word.
pub fn sound_change(name: &str, rules: &[u8]) -> String {
    let mut word: String = name
        .chars()
        .filter(char::is_ascii_alphabetic)
        .map(|c| c.to_ascii_lowercase())
        .collect();
    for &rule in rules {
        let (from, to, place) = RULES[rule as usize];
        let next = match place {
            1 => word.strip_prefix(from).map(|rest| format!("{to}{rest}")),
            2 => word.strip_suffix(from).map(|rest| format!("{rest}{to}")),
            _ => word.contains(from).then(|| word.replace(from, to)),
        };
        if let Some(next) = next.filter(|next| sayable(next)) {
            word = next;
        }
    }
    capital(&word)
}

/// "Ostrani" speak "Ostranian"; names that end in a consonant get "ish".
/// How many peoples a landmass of one culture starts with.
fn parts_wanted(regions: usize) -> usize {
    match regions {
        0..=79 => 1,
        80..=199 => 2,
        _ => 3,
    }
}

fn language_name(folk: &str) -> String {
    match folk.chars().last() {
        Some('a') => format!("{folk}n"),
        Some(c) if vowel(c) => format!("{}ian", &folk[..folk.len() - 1]),
        _ => format!("{folk}ish"),
    }
}

fn stage_word(stage: u8) -> &'static str {
    if stage >= stage::EMPIRE {
        "an empire"
    } else {
        "a kingdom"
    }
}

fn add_habit_link(
    links: &mut BTreeMap<u16, Vec<(u16, bool, u16)>>,
    folk: u16,
    donor: u16,
    by_route: bool,
    region: u16,
) {
    let list = links.entry(folk).or_default();
    if !list.iter().any(|&(other, _, _)| other == donor) {
        list.push((donor, by_route, region));
    }
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_folk(&mut self) {
        self.grow_trackers();
        let mut groups: BTreeMap<(u8, u16), Vec<u16>> = BTreeMap::new();
        for region in 1..self.owner.len() as u16 {
            let land = &self.world.regions[region as usize];
            groups
                .entry((land.culture, land.landmass))
                .or_default()
                .push(region);
        }
        let groups = self.merge_small(groups);
        // Extra peoples beyond one per group, so the start stays near a dozen.
        let mut spare = 13usize.saturating_sub(groups.len());
        for (culture, regions) in groups {
            let parts = self.parts_of(&regions, 1 + spare);
            spare -= parts.len() - 1;
            for part in parts {
                let name = self.namer.people(culture);
                let rules = self.random_rules(3, 6);
                let id = self.add_folk(name, 0, culture, rules);
                for &region in &part {
                    self.folk_of[region as usize] = id;
                }
                self.folk.folks[id as usize].color = self.folk_color(id, &part);
                let land_biome = self.world.regions[part[0] as usize].biome;
                let dish = ((usize::from(culture) + usize::from(land_biome)) % DISHES.len()) as u8;
                self.folk.cuisines[id as usize].push(Habit {
                    dish,
                    from: 0,
                    year: self.year,
                });
            }
        }
        for id in self.alive.clone() {
            let home = self.civ(id).home;
            self.civ_mut(id).folk = self.folk_of[home as usize];
        }
    }

    /// Tiny islands share the folk of the nearest big group, so the world
    /// starts with a dozen peoples rather than one for every rock.
    fn merge_small(&self, groups: BTreeMap<(u8, u16), Vec<u16>>) -> Vec<(u8, Vec<u16>)> {
        let count = |regions: &Vec<u16>| parts_wanted(regions.len());
        let mut least = 0;
        for &limit in &[12, 20, 30, 45, 70, 100] {
            least = limit;
            let total: usize = groups
                .values()
                .filter(|g| g.len() >= limit)
                .map(count)
                .sum();
            if total <= 9 {
                break;
            }
        }
        let (big, small): (Vec<_>, Vec<_>) =
            groups.into_iter().partition(|(_, g)| g.len() >= least);
        let mut big: Vec<(u8, Vec<u16>)> = big.into_iter().map(|((c, _), g)| (c, g)).collect();
        for (_, regions) in small {
            let mut best = (f64::MAX, 0);
            for (index, (_, group)) in big.iter().enumerate() {
                let gap = group
                    .iter()
                    .map(|&other| self.distance(regions[0], other))
                    .fold(f64::MAX, f64::min);
                if gap < best.0 {
                    best = (gap, index);
                }
            }
            big[best.1].1.extend(regions);
        }
        big
    }

    /// Runs every year.
    pub fn drift_folks(&mut self) {
        self.grow_trackers();
        self.fix_civ_folks(false);
        let year = self.year;
        for region in 1..self.owner.len() as u16 {
            if (i32::from(region) + year).rem_euclid(10) == 0 {
                self.drift_region(region);
            }
        }
        if year.rem_euclid(5) == 0 {
            self.check_migration();
        }
        if year.rem_euclid(10) == 5 {
            self.check_splits();
        }
        self.reap_folks();
        self.fix_civ_folks(true);
        self.rename_towns();
        self.crown_capitals();
        if year.rem_euclid(5) == 0 {
            self.measure_unity();
        }
        if year.rem_euclid(10) == 0 {
            self.fuse_cuisines();
        }
        self.stir_nations();
    }

    /// A realm that shares one people holds together; a patchwork strains,
    /// far more once nations matter.
    pub fn folk_effect(&self, civ: u16) -> Effect {
        let realm = self.civ(civ);
        if realm.stage == stage::TRIBE {
            return Effect::NONE;
        }
        let unity = self.folk.unity.get(civ as usize).copied().unwrap_or(1.0);
        let weight = match realm.age {
            0..=3 => 1.0,
            age::INDUSTRIAL => 1.8,
            _ => 2.5,
        };
        let mut stability = (unity - 0.65) * 0.12 * weight;
        let until = self.folk.nationalist_until.get(civ as usize);
        if until.is_some_and(|&until| self.year < until) {
            stability -= 0.04;
        }
        Effect {
            stability: stability.clamp(-0.2, 0.1),
            ..Effect::NONE
        }
    }

    fn grow_trackers(&mut self) {
        let (civs, towns) = (self.civs.len(), self.settlements.len());
        let state = &mut self.folk;
        state.unity.resize(civs, 1.0);
        state.nationalist_until.resize(civs, NONE);
        state.nationalist.resize(civs, 0);
        state.stage_seen.resize(civs, 255);
        state.renamed.resize(towns, 0);
        state.seen_folk.resize(towns, 0);
        state.changed.resize(towns, NONE);
        state.alien_since.resize(towns, NONE);
    }

    // ---- Making folks ----

    fn random_rules(&mut self, least: u32, most: u32) -> Vec<u8> {
        let count = self.dice.folk.between(least as i32, most as i32) as usize;
        let mut rules: Vec<u8> = Vec::new();
        while rules.len() < count {
            let rule = self.dice.folk.below(RULES.len() as u32) as u8;
            if !rules.contains(&rule) {
                rules.push(rule);
            }
        }
        rules
    }

    fn add_folk(&mut self, name: String, parent: u16, culture: u8, rules: Vec<u8>) -> u16 {
        let id = self.folk.folks.len() as u16;
        let language = language_name(&name);
        let year = self.year;
        let state = &mut self.folk;
        state.folks.push(Folk {
            id,
            name,
            language,
            culture,
            parent,
            color: 0,
            founded_year: year,
            ended_year: None,
        });
        state.rules.push(rules);
        let inherited = if parent != 0 {
            state
                .cuisines
                .get(parent as usize)
                .cloned()
                .unwrap_or_default()
        } else {
            Vec::new()
        };
        state.cuisines.push(inherited);
        state.last_civ.push(0);
        state.last_region.push(0);
        state.divided_since.push(NONE);
        id
    }

    /// Cuts a landmass worth of regions into one to three areas around far-apart seeds.
    fn parts_of(&mut self, regions: &[u16], most: usize) -> Vec<Vec<u16>> {
        let count = parts_wanted(regions.len()).min(most);
        if count == 1 {
            return vec![regions.to_vec()];
        }
        let first = regions[self.dice.folk.below(regions.len() as u32) as usize];
        let mut seeds = vec![first];
        while seeds.len() < count {
            let gap = |region: u16| {
                seeds
                    .iter()
                    .map(|&seed| self.distance(region, seed))
                    .fold(f64::MAX, f64::min)
            };
            let mut far = regions[0];
            for &region in regions {
                if gap(region) > gap(far) {
                    far = region;
                }
            }
            seeds.push(far);
        }
        let mut parts = vec![Vec::new(); count];
        for &region in regions {
            let mut best = 0;
            for (index, &seed) in seeds.iter().enumerate() {
                if self.distance(region, seed) < self.distance(region, seeds[best]) {
                    best = index;
                }
            }
            parts[best].push(region);
        }
        parts
    }

    /// A color that its neighbors do not use, and few others do.
    fn folk_color(&mut self, id: u16, regions: &[u16]) -> u8 {
        let mut near = [0u32; COLORS];
        let mut all = [0u32; COLORS];
        let folks = &self.folk.folks;
        for other in folks.iter().skip(1) {
            if other.ended_year.is_none() && other.id != id && other.color != 0 {
                all[other.color as usize - 1] += 1;
            }
        }
        for &region in regions {
            for &n in &self.world.regions[region as usize].neighbors {
                let other = self.folk_of[n as usize];
                if other != 0 && other != id && folks[other as usize].color != 0 {
                    near[folks[other as usize].color as usize - 1] += 1;
                }
            }
        }
        let key = |color: usize| (near[color], all[color]);
        let best = (0..COLORS).map(key).min().expect("there are colors");
        let options: Vec<usize> = (0..COLORS).filter(|&c| key(c) == best).collect();
        *self.dice.folk.pick(&options) as u8 + 1
    }

    /// A name for a new folk, made from its parent's name by sound changes.
    /// Returns the name and the rules of the new language.
    fn derive(&mut self, parent: u16) -> Option<(String, Vec<u8>)> {
        let old = self.folk.folks[parent as usize].name.clone();
        let inherited = self.folk.rules[parent as usize].clone();
        let taken =
            |history: &History, name: &str| history.folk.folks.iter().any(|folk| folk.name == name);
        for _ in 0..16 {
            let new = self.random_rules(2, 2);
            let name = sound_change(&old, &new);
            if name != old && sayable(&name.to_ascii_lowercase()) && !taken(self, &name) {
                let mut rules: Vec<u8> = inherited
                    .iter()
                    .copied()
                    .filter(|r| !new.contains(r))
                    .collect();
                let keep = rules.len().min(4);
                let start = rules.len() - keep;
                rules.drain(..start);
                rules.extend(new);
                return Some((name, rules));
            }
        }
        None
    }

    // ---- Drift ----

    fn set_folk(&mut self, region: u16, folk: u16) {
        let old = self.folk_of[region as usize];
        if old == folk {
            return;
        }
        if old != 0 {
            self.folk.last_region[old as usize] = region;
            let owner = self.owner[region as usize];
            if owner != 0 {
                self.folk.last_civ[old as usize] = owner;
            }
        }
        self.folk_of[region as usize] = folk;
    }

    /// Axelrod style copying: a region takes up the speech of the neighbors
    /// that pull hardest, so peoples keep sharp edges.
    fn drift_region(&mut self, region: u16) {
        let slot = region as usize;
        let here = self.folk_of[slot];
        let owner = self.owner[slot];
        let lead = if owner != 0 { self.civ(owner).folk } else { 0 };
        let mut own = 1.0;
        let mut pulls: BTreeMap<u16, f64> = BTreeMap::new();
        let mut add = |folk: u16, weight: f64, own: &mut f64| {
            if folk == here {
                *own += weight;
            } else if folk != 0 {
                *pulls.entry(folk).or_insert(0.0) += weight;
            }
        };
        let crowd_here = self.people[slot].max(1.0);
        for &n in &self.world.regions[slot].neighbors {
            let other = n as usize;
            let mut weight = (self.people[other] / crowd_here).clamp(0.5, 2.0);
            weight *= if owner != 0 && self.owner[other] == owner {
                2.0
            } else if self.owner[other] != owner {
                0.4
            } else {
                1.0
            };
            if lead != 0 && self.folk_of[other] == lead {
                weight *= 2.0;
            }
            if self.settled[other] != 0 {
                weight *= 1.5;
            }
            add(self.folk_of[other], weight, &mut own);
        }
        for &n in &self.world.regions[slot].sea_links {
            add(self.folk_of[n as usize], 0.15, &mut own);
        }
        if lead != 0 {
            let town = if self.settled[slot] != 0 { 2.0 } else { 1.0 };
            add(lead, 0.6 * town, &mut own);
        }
        let mut best: Option<(u16, f64)> = None;
        for (&folk, &pull) in &pulls {
            if best.is_none_or(|(_, most)| pull > most) {
                best = Some((folk, pull));
            }
        }
        let Some((folk, pull)) = best else { return };
        let slow = if self.world.regions[slot].biome == biome::MOUNTAIN {
            0.4
        } else {
            1.0
        };
        let odds = (0.06 * pull / own).min(0.4) * slow;
        if self.dice.folk.chance(odds) {
            self.set_folk(region, folk);
        }
    }

    /// A civ that counts for an event about this place.
    fn civ_near(&self, region: u16, preferred: u16) -> Option<u16> {
        if preferred != 0 && self.is_alive(preferred) {
            return Some(preferred);
        }
        let owner = self.owner[region as usize];
        if owner != 0 {
            return Some(owner);
        }
        let mut best: Option<(f64, u16)> = None;
        for &id in &self.alive {
            let gap = self.distance(region, self.civ(id).home);
            if best.is_none_or(|(least, _)| gap < least) {
                best = Some((gap, id));
            }
        }
        best.map(|(_, id)| id)
    }

    /// Ends folks that hold no land.
    fn reap_folks(&mut self) {
        let mut counts = vec![0u32; self.folk.folks.len()];
        for region in 1..self.owner.len() {
            counts[self.folk_of[region] as usize] += 1;
        }
        for id in 1..self.folk.folks.len() {
            if counts[id] > 0 || self.folk.folks[id].ended_year.is_some() {
                continue;
            }
            self.folk.folks[id].ended_year = Some(self.year);
            self.folk.divided_since[id] = NONE;
            let place = self.folk.last_region[id];
            let name = self.folk.folks[id].name.clone();
            let civ = self.civ_near(place, self.folk.last_civ[id]);
            if let Some(civ) = civ {
                let text = format!(
                    "The last speakers of *{name}* died in *{}*.",
                    self.region_name(place)
                );
                self.log(event::CULTURE, &[civ], place, false, text);
                self.set_last_why(0, "a tongue no longer taught to children");
            }
        }
    }

    /// Gives every living civ a people that is still alive. Realms look again every decade.
    fn fix_civ_folks(&mut self, after_reap: bool) {
        for id in self.alive.clone() {
            let civ = self.civ(id);
            let folk = civ.folk;
            let lost = folk == 0 || self.folk.folks[folk as usize].ended_year.is_some();
            let decade = after_reap && (i32::from(id) + self.year).rem_euclid(10) == 0;
            let tribe = civ.stage == stage::TRIBE;
            if !(lost || tribe || decade) {
                continue;
            }
            let now = if tribe {
                self.folk_of[civ.home as usize]
            } else {
                self.leading_folk(id)
            };
            if now != 0 {
                self.civ_mut(id).folk = now;
                self.folk.last_civ[now as usize] = id;
            }
        }
    }

    /// The folk with the most people on a realm's land.
    fn leading_folk(&self, id: u16) -> u16 {
        let mut sums: BTreeMap<u16, f64> = BTreeMap::new();
        for region in 1..self.owner.len() {
            if self.owner[region] == id {
                *sums.entry(self.folk_of[region]).or_insert(0.0) += self.people[region].max(1.0);
            }
        }
        let mut best = (self.folk_of[self.civ(id).home as usize], 0.0);
        for (&folk, &sum) in &sums {
            if sum > best.1 {
                best = (folk, sum);
            }
        }
        best.0
    }

    // ---- Splits ----

    fn alive_folks(&self) -> usize {
        self.folk
            .folks
            .iter()
            .filter(|f| f.ended_year.is_none())
            .count()
    }

    /// Looks for peoples cut in two by realms or seas for a long time.
    fn check_splits(&mut self) {
        type Parts = BTreeMap<(u16, u16), Vec<u16>>;
        let mut by_folk: BTreeMap<u16, Parts> = BTreeMap::new();
        for region in 1..self.owner.len() as u16 {
            let land = self.world.regions[region as usize].landmass;
            by_folk
                .entry(self.folk_of[region as usize])
                .or_default()
                .entry((land, self.owner[region as usize]))
                .or_default()
                .push(region);
        }
        for (folk, parts) in by_folk {
            let weight = |regions: &Vec<u16>| -> f64 {
                regions.iter().map(|&r| self.people[r as usize]).sum()
            };
            let mut main: Option<(&(u16, u16), f64)> = None;
            for (key, regions) in &parts {
                if main.is_none_or(|(_, most)| weight(regions) > most) {
                    main = Some((key, weight(regions)));
                }
            }
            let Some((&(main_land, main_owner), _)) = main else {
                continue;
            };
            let mut apart: Option<(&Vec<u16>, f64)> = None;
            for (&(land, owner), regions) in &parts {
                let by_sea = land != main_land;
                let by_realm = owner != 0 && main_owner != 0 && owner != main_owner;
                if (by_sea || by_realm)
                    && regions.len() >= 3
                    && apart.is_none_or(|(_, most)| weight(regions) > most)
                {
                    apart = Some((regions, weight(regions)));
                }
            }
            let slot = folk as usize;
            let Some((regions, people)) = apart else {
                self.folk.divided_since[slot] = NONE;
                continue;
            };
            if self.folk.divided_since[slot] == NONE {
                self.folk.divided_since[slot] = self.year;
                continue;
            }
            let long = self.year - self.folk.divided_since[slot] >= 300;
            let room = self.alive_folks() < MOST_ALIVE && self.folk.folks.len() <= MOST_EVER;
            if long && room && people >= 150.0 && self.dice.folk.chance(0.08) {
                let regions = regions.clone();
                self.split_folk(folk, &regions);
            }
        }
    }

    fn split_folk(&mut self, parent: u16, regions: &[u16]) {
        let Some((name, rules)) = self.derive(parent) else {
            return;
        };
        let culture = self.folk.folks[parent as usize].culture;
        let child = self.add_folk(name.clone(), parent, culture, rules);
        self.folk.divided_since[parent as usize] = self.year;
        for &region in regions {
            self.set_folk(region, child);
        }
        self.folk.folks[child as usize].color = self.folk_color(child, regions);
        let first = regions[0];
        let owner = self.owner[first as usize];
        let Some(civ) = self.civ_near(first, owner) else {
            return;
        };
        let (old, place) = (
            self.folk.folks[parent as usize].name.clone(),
            self.region_name(first).to_owned(),
        );
        let text = match self.dice.folk.below(3) {
            0 => format!("The *{name}* of {place} parted from the *{old}* in speech."),
            1 => format!("Far from their kin, the *{old}* around {place} became the *{name}*."),
            _ => format!(
                "In {place}, the *{old}* spoke so differently that they were called *{name}*."
            ),
        };
        self.log(event::CULTURE, &[civ], first, false, text);
        self.set_last_why(0, "long separation from their kin");
    }

    // ---- Renaming ----

    fn rename_towns(&mut self) {
        for id in 1..self.settlements.len() as u16 {
            if (i32::from(id) + self.year).rem_euclid(10) != 0 {
                continue;
            }
            let town = &self.settlements[id as usize];
            if town.ended.is_some()
                || town.size == size::CAMP
                || self.folk.renames >= MOST_RENAMES
                || self.folk.renamed[id as usize] >= 2
            {
                continue;
            }
            let (region, owner) = (town.region, town.civ);
            let here = self.folk_of[region as usize];
            let slot = id as usize;
            if self.folk.seen_folk[slot] != here {
                if self.folk.seen_folk[slot] != 0 {
                    self.folk.changed[slot] = self.year;
                }
                self.folk.seen_folk[slot] = here;
            }
            let lead = self.civ(owner).folk;
            if lead != 0 && lead != here {
                if self.folk.alien_since[slot] == NONE {
                    self.folk.alien_since[slot] = self.year;
                }
            } else {
                self.folk.alien_since[slot] = NONE;
            }
            let new_speech = self.folk.changed[slot] != NONE
                && self.year - self.folk.changed[slot] >= 30
                && self.dice.folk.chance(0.03);
            if new_speech {
                self.folk.changed[slot] = NONE;
                self.rename_by(id, here);
                continue;
            }
            let ruled = self.folk.alien_since[slot] != NONE
                && self.year - self.folk.alien_since[slot] >= 100
                && self.dice.folk.chance(0.008);
            if ruled {
                self.folk.alien_since[slot] = self.year;
                self.rename_by(id, lead);
            }
        }
    }

    /// Whether a living town already has this name.
    fn name_in_use(&self, name: &str) -> bool {
        self.settlements
            .iter()
            .any(|town| town.ended.is_none() && town.name == name)
    }

    /// Renames a town in the speech of a folk: its old name through the
    /// folk's sound changes, or else a name made new.
    fn rename_by(&mut self, id: u16, folk: u16) {
        let old = self.settlements[id as usize].name.clone();
        let region = self.settlements[id as usize].region;
        let mut name = sound_change(&old, &self.folk.rules[folk as usize]);
        if name == old || self.name_in_use(&name) || self.dice.folk.chance(0.3) {
            let culture = self.world.regions[region as usize].culture;
            name = self.namer.place(culture);
        }
        self.apply_rename(id, name, Some(folk));
    }

    fn apply_rename(&mut self, id: u16, name: String, folk: Option<u16>) {
        let (old, region, owner, town_size) = {
            let town = &self.settlements[id as usize];
            (town.name.clone(), town.region, town.civ, town.size)
        };
        self.rename_settlement(id, name.clone());
        self.folk.renamed[id as usize] += 1;
        self.folk.renames += 1;
        let capital = self.civ(owner).capital == id;
        if town_size < size::TOWN && !capital {
            return;
        }
        let Some(civ) = self.civ_near(region, owner) else {
            return;
        };
        let text = match (folk, self.dice.folk.below(3)) {
            (Some(folk), 0) => format!(
                "*{old}* became *{name}* in the speech of the *{}*.",
                self.folk.folks[folk as usize].name
            ),
            (Some(folk), 1) => format!(
                "The *{}* called *{old}* by a new name, *{name}*.",
                self.folk.folks[folk as usize].name
            ),
            (_, 2) => format!("*{old}* was renamed *{name}*."),
            _ => format!("*{old}* was given the name *{name}*."),
        };
        self.log(event::CULTURE, &[civ], region, false, text);
        self.set_last_why(
            0,
            if folk.is_some() {
                "the speech of the town had changed"
            } else {
                "new masters chose a new name"
            },
        );
    }

    /// Some realms rename their capital when they rise in rank.
    fn crown_capitals(&mut self) {
        for id in self.alive.clone() {
            let rank = self.civ(id).stage;
            let seen = self.folk.stage_seen[id as usize];
            self.folk.stage_seen[id as usize] = rank;
            let capital = self.civ(id).capital;
            if seen == 255 || rank < stage::KINGDOM || rank <= seen || capital == 0 {
                continue;
            }
            if self.folk.renames >= MOST_RENAMES
                || self.folk.renamed[capital as usize] >= 2
                || !self.dice.folk.chance(0.35)
            {
                continue;
            }
            let (old, culture) = (
                self.settlements[capital as usize].name.clone(),
                self.civ(id).culture,
            );
            let name = self.namer.place(culture);
            self.rename_settlement(capital, name.clone());
            self.folk.renamed[capital as usize] += 1;
            self.folk.renames += 1;
            let realm = self.civ(id).name.clone();
            let region = self.settlements[capital as usize].region;
            let text = match self.dice.folk.below(3) {
                0 => format!(
                    "*{realm}* became {}, and *{old}* was renamed *{name}*.",
                    stage_word(rank)
                ),
                1 => format!(
                    "To mark its new rank, *{realm}* gave its capital *{old}* the name *{name}*."
                ),
                _ => format!("The capital of *{realm}* was renamed *{name}*, once called *{old}*."),
            };
            self.log(event::CULTURE, &[id], region, false, text);
            self.set_last_why(0, "to mark the realm's new rank");
        }
    }

    // ---- Migration ----

    /// After a hard year, a people may pick up and go.
    fn check_migration(&mut self) {
        let recent = self.folk.last_migration != NONE && self.year - self.folk.last_migration < 15;
        if recent || !self.dice.folk.chance(0.035) {
            return;
        }
        let cold = self.climate.temperature < -1.0;
        let mut troubles: Vec<(u16, &'static str)> = Vec::new();
        for region in 1..self.owner.len() as u16 {
            let slot = region as usize;
            if self.people[slot] < 300.0 {
                continue;
            }
            let cause = if self.has_state(region, land_state::PLAGUE) {
                "plague"
            } else if self.ruin[slot] > 0.35 {
                "war"
            } else if self.drought[slot] >= 4 {
                "drought"
            } else if cold && self.has_state(region, land_state::FROZEN) {
                "cold"
            } else {
                continue;
            };
            troubles.push((region, cause));
        }
        for id in self.tribes() {
            let home = self.civ(id).home;
            if self.people[home as usize] > 380.0 {
                troubles.push((home, "growth"));
            }
        }
        if troubles.is_empty() {
            return;
        }
        let (region, cause) = *self.dice.folk.pick(&troubles);
        self.migrate(region, cause);
    }

    /// Moves 20 to 50 percent of the people of a cluster of regions to a
    /// cluster with room, 60 to 220 cells away on the same landmass. A few
    /// die on the way. Returns what left and what arrived.
    pub fn migrate(&mut self, source: u16, cause: &str) -> Option<(f64, f64)> {
        let landmass = self.world.regions[source as usize].landmass;
        let folk = self.folk_of[source as usize];
        let mut from = vec![source];
        let mut near: Vec<u16> = self.world.regions[source as usize].neighbors.clone();
        near.sort_by(|&a, &b| self.people[b as usize].total_cmp(&self.people[a as usize]));
        from.extend(
            near.into_iter()
                .filter(|&n| self.world.regions[n as usize].landmass == landmass)
                .take(3),
        );

        let mut best: Option<(f64, u16)> = None;
        for target in 1..self.owner.len() as u16 {
            let slot = target as usize;
            let gap = self.distance(source, target);
            if self.world.regions[slot].landmass != landmass || !(60.0..=220.0).contains(&gap) {
                continue;
            }
            let room = self.capacity(target) - self.people[slot];
            if room < 150.0 || self.people[slot] > 0.5 * self.capacity(target) {
                continue;
            }
            let own = self.owner[slot] == 0 || self.owner[slot] == self.owner[source as usize];
            let score = room * self.dice.folk.range(0.7, 1.3) * if own { 1.0 } else { 0.4 };
            if best.is_none_or(|(most, _)| score > most) {
                best = Some((score, target));
            }
        }
        let (_, target) = best?;
        let mut to = vec![target];
        for &n in &self.world.regions[target as usize].neighbors {
            let room = self.capacity(n) - self.people[n as usize];
            if to.len() < 4 && room > 50.0 && self.world.regions[n as usize].landmass == landmass {
                to.push(n);
            }
        }
        let rooms: Vec<f64> = to
            .iter()
            .map(|&r| (self.capacity(r) - self.people[r as usize]).max(1.0))
            .collect();
        let room_total: f64 = rooms.iter().sum();
        let share = self.dice.folk.range(0.2, 0.5);
        let available: f64 = from.iter().map(|&r| self.people[r as usize] * share).sum();
        // Do not drown the new land: send only what it can hold, with some slack.
        let scale = (1.5 * room_total / (available * 0.97)).min(1.0);
        let mut left = 0.0;
        for &r in &from {
            let taken = self.people[r as usize] * share * scale;
            self.people[r as usize] -= taken;
            left += taken;
        }
        let arrived = left * 0.97;
        for (index, &r) in to.iter().enumerate() {
            let slot = r as usize;
            let gain = arrived * rooms[index] / room_total;
            if gain >= 0.5 * self.people[slot] {
                self.set_folk(r, folk);
            }
            self.people[slot] += gain;
        }
        self.folk.last_migration = self.year;
        self.tell_migration(source, target, folk, cause, arrived);
        Some((left, arrived))
    }

    fn tell_migration(&mut self, source: u16, target: u16, folk: u16, cause: &str, arrived: f64) {
        let grand = arrived >= 2_500.0
            && self.folk.great < 3
            && (self.folk.last_great == NONE || self.year - self.folk.last_great >= 300);
        if arrived < 600.0 && !grand {
            return;
        }
        let owner = self.owner[source as usize];
        let Some(civ) = self.civ_near(source, owner) else {
            return;
        };
        let name = self.folk.folks[folk as usize].name.clone();
        let (from, to) = (
            self.region_name(source).to_owned(),
            self.region_name(target).to_owned(),
        );
        let variant = self.dice.folk.below(3);
        let text = if grand {
            self.folk.great += 1;
            self.folk.last_great = self.year;
            match variant {
                0 => format!("The great migration of the *{name}* began, from {from} to {to}."),
                1 => format!("Tens of thousands of *{name}* left {from} and settled around {to}."),
                _ => format!("A whole people, the *{name}*, marched out of {from} for {to}."),
            }
        } else {
            match (cause, variant) {
                ("plague", 0) => format!("Plague drove the *{name}* from {from} to {to}."),
                ("plague", 1) => format!("Fleeing sickness, many *{name}* left {from} for {to}."),
                ("plague", _) => {
                    format!("The *{name}* of {from} abandoned their plague towns for {to}.")
                }
                ("war", 0) => format!("War ruined {from}, and the *{name}* moved on to {to}."),
                ("war", 1) => format!("Refugees of the *{name}* fled {from} for {to}."),
                ("war", _) => format!("Burned out of {from}, the *{name}* resettled in {to}."),
                ("drought", 0) => format!("Drought sent the *{name}* out of {from} towards {to}."),
                ("drought", 1) => format!("With the wells dry, the *{name}* left {from} for {to}."),
                ("drought", _) => {
                    format!("Hungry *{name}* herders drove their flocks from {from} to {to}.")
                }
                ("cold", 0) => format!("Cold winters drove the *{name}* from {from} to {to}."),
                ("cold", 1) => format!("The *{name}* left frozen {from} and settled in {to}."),
                ("cold", _) => {
                    format!("Snow buried the fields of {from}, and the *{name}* went to {to}.")
                }
                (_, 0) => format!("Crowded herds led part of the *{name}* from {from} to {to}."),
                (_, 1) => {
                    format!("Some of the *{name}* grew too many for {from} and left for {to}.")
                }
                _ => format!("Young *{name}* families set out from {from} to find {to}."),
            }
        };
        let id = u32::from(civ);
        let (cause, why) = match cause {
            _ if grand => (
                self.trace_of(trace::HUNGER, id, 30),
                "the old land could no longer hold them",
            ),
            "plague" => (0, "sickness in the old land"),
            "war" => (
                self.trace_of(trace::LOST_CAPITAL, id, 30)
                    .max(self.trace_of(trace::DEFEAT, id, 30)),
                "war ruined the old land",
            ),
            "drought" => (self.trace_of(trace::HUNGER, id, 20), "the wells ran dry"),
            "cold" => (0, "winters grew too hard"),
            _ => (0, "more people than the land could feed"),
        };
        self.log_why(event::CULTURE, &[civ], source, grand, text, cause, why);
    }

    // ---- Deportation ----

    /// Empires now and then move the people of a town they have just taken to
    /// their own heartland. Runs early in the year, when the settlement holders
    /// still show last year's captures.
    pub fn deport_captives(&mut self) {
        if !self.dice.folk.chance(DEPORT_ODDS) {
            return;
        }
        let taken = self.last_captures();
        if taken.is_empty() {
            return;
        }
        let (town, empire, loser) = taken[self.dice.folk.below(taken.len() as u32) as usize];
        let source = self.settlements[town as usize].region;
        let carried = self.folk_of[source as usize];
        // Moving a people that is already the empire's own would not break it.
        if carried == 0 || carried == self.civ(empire).folk {
            return;
        }
        self.deport(source, empire, loser);
    }

    /// Towns that changed hands last year, with the realm that took them and the
    /// one that held them before. Only empires, and only realms worth taking from.
    fn last_captures(&self) -> Vec<(u16, u16, u16)> {
        let last_year = self.year - 1;
        let mut taken = Vec::new();
        for town in 1..self.settlements.len() as u16 {
            let settlement = &self.settlements[town as usize];
            let held = settlement.holders.len();
            if held < 2 || settlement.ended.is_some() {
                continue;
            }
            let (now, before) = (settlement.holders[held - 1], settlement.holders[held - 2]);
            let empire = now.civ;
            if now.since_year != last_year
                || empire != settlement.civ
                || self.owner[settlement.region as usize] != empire
                || self.civ(empire).government != government::EMPIRE
                || self.civ(before.civ).stage == stage::TRIBE
            {
                continue;
            }
            taken.push((town, empire, before.civ));
        }
        taken
    }

    /// Takes people out of a captured region to an imperial core, and tells of it.
    /// The ones who stay keep their tongue; enough newcomers can change the one
    /// of the place they come to.
    fn deport(&mut self, source: u16, empire: u16, loser: u16) {
        let Some(target) = self.deport_target(source, empire) else {
            return;
        };
        let room = (self.capacity(target) - self.people[target as usize]).max(0.0);
        let share = self.dice.folk.range(0.25, 0.55);
        let leaving =
            (self.people[source as usize] * share).min(room + 0.3 * self.people[target as usize]);
        if leaving < 30.0 {
            return;
        }
        let arriving = leaving * DEPORT_SURVIVAL;
        let before = self.people[target as usize];
        self.people[source as usize] -= leaving;
        self.people[target as usize] += arriving;
        let carried = self.folk_of[source as usize];
        if carried != 0 && arriving >= 0.5 * before {
            self.set_folk(target, carried);
        }
        // Uprooted people are restless for a while, which `folk_effect` reads.
        self.grow_trackers();
        let until = &mut self.folk.nationalist_until[empire as usize];
        *until = (*until).max(self.year + 20);

        let realm = self.civ(empire).name.clone();
        let folk = self.folk.folks[carried as usize].name.clone();
        let place = self.region_name(source).to_owned();
        let there = self.region_name(target).to_owned();
        let faith = {
            let (from, to) = (
                self.faith_of[source as usize],
                self.faith_of[target as usize],
            );
            (from != 0 && from != to).then(|| faith_ref(&self.faith.faiths[from as usize]))
        };
        let mut texts = vec![
            format!("The *{realm}* deported the *{folk}* of {place} to {there}."),
            format!("*{realm}* uprooted the *{folk}* from {place} and settled them at {there}."),
            format!("Soldiers of *{realm}* drove the *{folk}* out of {place} to {there}."),
        ];
        if let Some(faith) = faith {
            texts.push(format!(
                "The *{realm}* moved the *{folk}* of {place} to {there}, and {faith} with them."
            ));
        }
        // Start at a random wording, then take the first that fits the line.
        let start = self.dice.folk.below(texts.len() as u32) as usize;
        let text = texts[start..]
            .iter()
            .chain(texts[..start].iter())
            .find(|text| text.chars().count() <= 120)
            .cloned()
            .unwrap_or_else(|| format!("*{realm}* deported a captured people from {place}."));
        let war = self.trace_of(trace::WAR, pair_key(empire, loser), 60);
        let defeat = self.trace_of(trace::DEFEAT, u32::from(loser), 60);
        let cause = if war != 0 { war } else { defeat };
        // A move worth noticing is a real share of the empire's people, in any age.
        let major = arriving >= 0.05 * self.civ(empire).population.max(1.0);
        self.log_why(
            event::CULTURE,
            &[empire, loser],
            source,
            major,
            text,
            cause,
            "to break a conquered people",
        );
    }

    /// Where deported people go: the capital when it has room, or else the
    /// roomiest land of the empire that shares its leading people.
    fn deport_target(&mut self, source: u16, empire: u16) -> Option<u16> {
        let lead = self.civ(empire).folk;
        let capital = self.civ(empire).capital;
        let core = if capital == 0 {
            0
        } else {
            self.settlements[capital as usize].region
        };
        let mut best: Option<(f64, u16)> = None;
        for region in 1..self.owner.len() as u16 {
            if region == source || self.owner[region as usize] != empire {
                continue;
            }
            let room = self.capacity(region) - self.people[region as usize];
            if room < DEPORT_ROOM {
                continue;
            }
            let mut score = room * self.dice.folk.range(0.7, 1.3);
            if region == core {
                score *= 1.8;
            }
            if lead != 0 && self.folk_of[region as usize] == lead {
                score *= 1.3;
            }
            if best.is_none_or(|(most, _)| score > most) {
                best = Some((score, region));
            }
        }
        best.map(|(_, region)| region)
    }

    // ---- Cuisine ----

    /// A people's cuisine picks up a dish from a neighbor or a trade partner.
    fn fuse_cuisines(&mut self) {
        let slots = self.folk.folks.len();
        if self.folk.cuisines.len() < slots {
            self.folk.cuisines.resize_with(slots, Vec::new);
        }
        let mut links: BTreeMap<u16, Vec<(u16, bool, u16)>> = BTreeMap::new();
        for route in self.routes.routes.iter().skip(1) {
            if route.closed_year.is_some() {
                continue;
            }
            let (Some(a), Some(b)) = (
                self.settlements.get(route.from as usize),
                self.settlements.get(route.to as usize),
            ) else {
                continue;
            };
            if a.ended.is_some() || b.ended.is_some() {
                continue;
            }
            let a_folk = self.folk_of[a.region as usize];
            let b_folk = self.folk_of[b.region as usize];
            if a_folk == 0 || b_folk == 0 || a_folk == b_folk {
                continue;
            }
            add_habit_link(&mut links, a_folk, b_folk, true, a.region);
            add_habit_link(&mut links, b_folk, a_folk, true, b.region);
        }
        for region in 1..self.owner.len() as u16 {
            let here = self.folk_of[region as usize];
            if here == 0 {
                continue;
            }
            for &neighbor in &self.world.regions[region as usize].neighbors {
                let other = self.folk_of[neighbor as usize];
                if other != 0 && other != here {
                    add_habit_link(&mut links, here, other, false, region);
                }
            }
        }
        let snapshot = self.folk.cuisines.clone();
        let mut adopted = Vec::new();
        for folk in 1..slots as u16 {
            if self.folk.folks[folk as usize].ended_year.is_some()
                || self.folk.cuisines[folk as usize].len() >= MOST_HABITS
            {
                continue;
            }
            let Some(choices) = links.get(&folk) else {
                continue;
            };
            let have: Vec<u8> = self.folk.cuisines[folk as usize]
                .iter()
                .map(|habit| habit.dish)
                .collect();
            let donors: Vec<(u16, bool, u16)> = choices
                .iter()
                .copied()
                .filter(|&(donor, _, _)| {
                    self.folk.folks[donor as usize].ended_year.is_none()
                        && snapshot[donor as usize]
                            .iter()
                            .any(|habit| !have.contains(&habit.dish))
                })
                .collect();
            if donors.is_empty() || !self.dice.folk.chance(0.03) {
                continue;
            }
            let &(donor, by_route, region) = self.dice.folk.pick(&donors);
            let dishes: Vec<u8> = snapshot[donor as usize]
                .iter()
                .map(|habit| habit.dish)
                .filter(|dish| !have.contains(dish))
                .collect();
            let dish = dishes[self.dice.folk.below(dishes.len() as u32) as usize];
            adopted.push((
                folk,
                donor,
                Habit {
                    dish,
                    from: donor,
                    year: self.year,
                },
                by_route,
                region,
            ));
        }
        for (folk, donor, habit, by_route, region) in adopted {
            let dish_index = habit.dish;
            self.folk.cuisines[folk as usize].push(habit);
            if self.folk.cuisine_told >= MOST_CUISINE_TOLD || !self.dice.folk.chance(0.4) {
                continue;
            }
            let owner = self.owner[region as usize];
            let Some(civ) = self.civ_near(region, owner) else {
                continue;
            };
            let name = self.folk.folks[folk as usize].name.clone();
            let other = self.folk.folks[donor as usize].name.clone();
            let dish = DISHES[dish_index as usize];
            let variant = self.dice.folk.below(3);
            let text = if by_route {
                match variant {
                    0 => format!(
                        "The *{name}* took up {dish} from the *{other}* along a trade route."
                    ),
                    1 => format!("Traders carried {dish} from the *{other}* to the *{name}*."),
                    _ => {
                        format!("The *{name}* learned to cook {dish} from the *{other}* by trade.")
                    }
                }
            } else {
                match variant {
                    0 => {
                        format!("The *{name}* took up {dish} from the *{other}*, their neighbor.")
                    }
                    1 => {
                        format!("A habit from the *{other}*, {dish}, took root among the *{name}*.")
                    }
                    _ => {
                        format!("The *{name}* learned to cook {dish} from the *{other}* next door.")
                    }
                }
            };
            self.folk.cuisine_told += 1;
            self.log(event::CULTURE, &[civ], region, false, text);
            self.set_last_why(
                0,
                if by_route {
                    "traders on the road brought it"
                } else {
                    "neighbors living side by side"
                },
            );
        }
    }

    // ---- Nations ----

    /// How much of each realm's people share its leading folk.
    fn measure_unity(&mut self) {
        let mut sums: BTreeMap<(u16, u16), f64> = BTreeMap::new();
        let mut totals: BTreeMap<u16, f64> = BTreeMap::new();
        for region in 1..self.owner.len() {
            let owner = self.owner[region];
            if owner != 0 {
                let people = self.people[region].max(1.0);
                *sums.entry((owner, self.folk_of[region])).or_insert(0.0) += people;
                *totals.entry(owner).or_insert(0.0) += people;
            }
        }
        self.folk.unity.iter_mut().for_each(|u| *u = 1.0);
        for (&id, &total) in &totals {
            let lead = self.civ(id).folk;
            let share = sums.get(&(id, lead)).copied().unwrap_or(0.0);
            self.folk.unity[id as usize] = share / total;
        }
    }

    /// In the age of nations, a patchwork realm may see a minority rise.
    fn stir_nations(&mut self) {
        for id in self.realms() {
            let slot = id as usize;
            if (i32::from(id) + self.year).rem_euclid(10) != 0
                || self.civ(id).age < age::INDUSTRIAL
                || self.folk.unity[slot] >= 0.75
                || self.folk.nationalist[slot] >= 2
                || !self.dice.folk.chance(0.1)
            {
                continue;
            }
            let lead = self.civ(id).folk;
            let mut sums: BTreeMap<u16, f64> = BTreeMap::new();
            let mut seat = 0;
            for region in 1..self.owner.len() {
                let other = self.folk_of[region];
                if self.owner[region] == id && other != lead {
                    *sums.entry(other).or_insert(0.0) += self.people[region];
                    seat = region as u16;
                }
            }
            let mut minor: Option<(u16, f64)> = None;
            for (&folk, &sum) in &sums {
                if minor.is_none_or(|(_, most)| sum > most) {
                    minor = Some((folk, sum));
                }
            }
            let Some((folk, _)) = minor else { continue };
            self.folk.nationalist[slot] += 1;
            self.folk.nationalist_until[slot] = self.year + 20;
            let (people, realm) = (
                self.folk.folks[folk as usize].name.clone(),
                self.civ(id).name.clone(),
            );
            let text = match self.dice.folk.below(3) {
                0 => format!(
                    "Nationalists among the *{people}* demanded a state of their own in *{realm}*."
                ),
                1 => {
                    format!("The *{people}* of *{realm}* rose in a movement for their own nation.")
                }
                _ => format!(
                    "Leaflets in the *{people}* tongue stirred the people against *{realm}*."
                ),
            };
            self.log(event::POLITICS, &[id], seat, false, text);
            self.set_last_why(0, "a people ruled by a realm not their own");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        contract::Holder,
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

    #[test]
    fn sound_changes_make_plain_names() {
        for rules in [[0u8, 9, 17], [5, 12, 18], [1, 2, 3]] {
            let name = sound_change("Ostrani", &rules);
            assert!((3..=12).contains(&name.len()), "{name}");
            assert!(name.chars().next().unwrap().is_ascii_uppercase());
            assert!(name.chars().skip(1).all(|c| c.is_ascii_lowercase()));
        }
        assert_eq!(sound_change("Karan", &[0]), "Kharan");
        assert_eq!(sound_change("Karan", &[17, 18, 19]), "Karan");
    }

    #[test]
    fn migration_keeps_the_people() {
        let mut history = history(7);
        for _ in 0..900 {
            history.tick();
        }
        let mut moved = 0;
        for region in 1..history.owner.len() as u16 {
            if history.people[region as usize] < 400.0 || moved == 3 {
                continue;
            }
            let before: f64 = history.people.iter().sum();
            if let Some((left, arrived)) = history.migrate(region, "drought") {
                let after: f64 = history.people.iter().sum();
                assert!((after / before - 1.0).abs() < 0.1);
                assert!(arrived < left && arrived > 0.9 * left);
                moved += 1;
            }
        }
        assert!(moved > 0);
    }

    /// A realm with land and a second realm to have lost it to.
    fn two_realms(history: &mut History) -> (u16, Vec<u16>, u16) {
        for _ in 0..1_500 {
            history.tick();
        }
        let empire = history
            .realms()
            .into_iter()
            .max_by_key(|&id| history.regions_of(id).len())
            .expect("a realm");
        let regions = history.regions_of(empire);
        assert!(regions.len() >= 3, "the realm is too small to move people");
        let other = history
            .realms()
            .into_iter()
            .find(|&id| id != empire)
            .expect("a second realm");
        (empire, regions, other)
    }

    #[test]
    fn only_an_empire_has_captives() {
        let mut history = history(7);
        let (empire, _, loser) = two_realms(&mut history);
        history.civ_mut(empire).government = government::EMPIRE;
        let town = history.settlements_of(empire)[0];
        let region = history.settlements[town as usize].region;
        assert_eq!(history.owner[region as usize], empire);
        let year = history.year;
        // As if the empire took this town from the other realm last year.
        let settlement = &mut history.settlements[town as usize];
        settlement.holders.clear();
        settlement.holders.push(Holder {
            civ: loser,
            since_year: year - 9,
        });
        settlement.holders.push(Holder {
            civ: empire,
            since_year: year - 1,
        });
        assert!(
            history
                .last_captures()
                .iter()
                .any(|&(t, e, l)| t == town && e == empire && l == loser)
        );
        history.civ_mut(empire).government = government::MONARCHY;
        assert!(!history.last_captures().iter().any(|&(t, _, _)| t == town));
    }

    #[test]
    fn deportation_moves_a_conquered_people_to_the_empire() {
        let mut history = history(7);
        let (empire, regions, loser) = two_realms(&mut history);
        history.civ_mut(empire).government = government::EMPIRE;
        let source = regions[0];
        let lead = history.civ(empire).folk;
        let stranger = (1..history.folk.folks.len() as u16)
            .find(|&folk| history.folk.folks[folk as usize].ended_year.is_none() && folk != lead)
            .expect("a second living people");
        // Crowd the captured land and empty the rest, so the newcomers dominate.
        history.folk_of[source as usize] = stranger;
        history.people[source as usize] = 3_000.0;
        for &region in &regions[1..] {
            history.people[region as usize] = 1.0;
        }
        let held: Vec<(u16, f64)> = regions
            .iter()
            .map(|&region| (region, history.people[region as usize]))
            .collect();
        let before: f64 = history.people.iter().sum();
        history.take_changes();
        history.deport(source, empire, loser);
        let after: f64 = history.people.iter().sum();
        assert!(after < before, "nobody died on the march");
        assert!(after > 0.9 * before, "too many died: {before} -> {after}");
        assert!(history.people[source as usize] < 3_000.0, "nobody left");
        let (dest, gained) = held
            .iter()
            .map(|&(region, was)| (region, history.people[region as usize] - was))
            .fold(
                (0, f64::MIN),
                |best, now| if now.1 > best.1 { now } else { best },
            );
        assert!(gained > 0.0, "nobody arrived");
        assert_eq!(
            history.folk_of[dest as usize], stranger,
            "the newcomers did not change the tongue of {dest}"
        );
        let events = history.take_changes().events;
        assert_eq!(events.len(), 1, "one story per deportation");
        assert!(events[0].text.chars().count() <= 120, "{}", events[0].text);
        assert!(events[0].text.ends_with('.'), "{}", events[0].text);
    }
}
