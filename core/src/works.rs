//! Wonders, temples, great walls, canals, aqueducts and dams.
//!
//! Every work is a project for some years, then a site that stays on the map.
//! Sites of dead realms pass to whoever holds the land, and old ones may fall
//! into ruin.

use std::collections::{BTreeMap, BTreeSet, VecDeque};

use crate::{
    contract::{
        HEIGHT, WIDTH, age, biome, event, faith_kind, land_state, site_kind, size, stage, status,
    },
    effects::Effect,
    faith::faith_ref,
    hash::StateHasher,
    history::History,
    plates::across,
    worldgen::FLAG_RIVER,
};

/// Longest step between two points of a wall, in cells. Under the 60 the page can bear.
pub const MAX_JUMP: f64 = 45.0;
const MOST_WALLS: u8 = 4;
const MOST_CANALS: u8 = 4;
const MOST_DAMS: u8 = 8;
const MOST_AQUEDUCTS: u8 = 6;
/// Bridges ever begun by one world. Each one is a lasting change to its roads.
const MOST_BRIDGES: u8 = 16;
const MOST_EMPIRE_TEMPLES: u8 = 6;
/// Wonders and wonders in the making that one realm may have.
const MOST_PER_REALM: usize = 3;
const WONDER_ODDS: f64 = 0.0006;

/// A work under way.
struct Project {
    kind: u8,
    civ: u16,
    region: u16,
    started: i32,
    years: i32,
    name: String,
    /// The faith a temple serves, or 0.
    faith: u16,
    /// The neighbor a wall faces, or 0.
    other: u16,
    points: Vec<u16>,
    /// 0269: the ruler a monument is named for, or 0 for works named after their place.
    ruler: u32,
}

#[derive(Default)]
pub struct WorkState {
    projects: Vec<Project>,
    /// Faiths whose holy place has a temple or one in the making.
    temple_faiths: Vec<u16>,
    empire_temples: Vec<u16>,
    /// Walls, canals, dams, aqueducts and bridges begun so far.
    made: [u8; 5],
    first_wonder: bool,
    /// Regions with a standing bridge, in id order. The road grid is cheaper there.
    bridges: Vec<u16>,
    first_bridge: bool,
    /// Regions already looked at for a canal.
    tried: BTreeSet<u16>,
    /// Walls by (builder, neighbor), begun or standing.
    walled: Vec<(u16, u16)>,
    /// What dams add to a region's food. Slot 0 unused.
    boost: Vec<f64>,
    // Counted again every year, by civ.
    wonders: Vec<u8>,
    has_wall: Vec<bool>,
    canals: Vec<u8>,
    aqueducts: Vec<u8>,
}

impl WorkState {
    /// Regions with a standing bridge, in id order. Roads cross the river cheaply there.
    pub(crate) fn bridged_regions(&self) -> &[u16] {
        &self.bridges
    }

    pub fn hash(&self, hasher: &mut StateHasher) {
        for p in &self.projects {
            hasher.bytes(&[p.kind]);
            hasher.u16(p.civ);
            hasher.u16(p.region);
            hasher.i32(p.started);
            hasher.i32(p.years);
            hasher.str(&p.name);
            hasher.u16(p.faith);
            hasher.u16(p.other);
            p.points.iter().for_each(|&v| hasher.u16(v));
            hasher.u32(p.ruler);
        }
        self.temple_faiths.iter().for_each(|&v| hasher.u16(v));
        self.empire_temples.iter().for_each(|&v| hasher.u16(v));
        hasher.bytes(&self.made);
        hasher.bytes(&[u8::from(self.first_wonder)]);
        self.bridges.iter().for_each(|&v| hasher.u16(v));
        hasher.bytes(&[u8::from(self.first_bridge)]);
        self.tried.iter().for_each(|&v| hasher.u16(v));
        for &(a, b) in &self.walled {
            hasher.u16(a);
            hasher.u16(b);
        }
        for (region, &boost) in self.boost.iter().enumerate() {
            if boost != 1.0 {
                hasher.u16(region as u16);
                hasher.f64(boost);
            }
        }
        hasher.bytes(&self.wonders);
        self.has_wall
            .iter()
            .for_each(|&v| hasher.bytes(&[u8::from(v)]));
        hasher.bytes(&self.canals);
        hasher.bytes(&self.aqueducts);
    }
}

/// Puts points into one chain along a border: from one end of their spread,
/// always to the nearest one ahead. Stops where the next step would be a jump
/// longer than `MAX_JUMP`, so what is left over is dropped.
pub fn chain(points: &[(i32, i32)]) -> Vec<(i32, i32)> {
    let mut left = points.to_vec();
    left.sort_unstable();
    left.dedup();
    if left.len() < 2 {
        return left;
    }
    let n = left.len() as f64;
    let mx = left.iter().map(|p| f64::from(p.0)).sum::<f64>() / n;
    let my = left.iter().map(|p| f64::from(p.1)).sum::<f64>() / n;
    let (mut sxx, mut syy, mut sxy) = (0.0, 0.0, 0.0);
    for p in &left {
        let (dx, dy) = (f64::from(p.0) - mx, f64::from(p.1) - my);
        sxx += dx * dx;
        syy += dy * dy;
        sxy += dx * dy;
    }
    // The direction in which the points are most spread out.
    let angle = 0.5 * libm::atan2(2.0 * sxy, sxx - syy);
    let (ax, ay) = (libm::cos(angle), libm::sin(angle));
    let along = |p: (i32, i32)| f64::from(p.0) * ax + f64::from(p.1) * ay;
    let mut start = 0;
    for (i, &p) in left.iter().enumerate() {
        if along(p) < along(left[start]) {
            start = i;
        }
    }
    let mut out = vec![left.remove(start)];
    loop {
        let here = out[out.len() - 1];
        let mut best: Option<(usize, f64)> = None;
        for (i, &p) in left.iter().enumerate() {
            let d = libm::hypot(f64::from(p.0 - here.0), f64::from(p.1 - here.1));
            if d > MAX_JUMP {
                continue;
            }
            // Going back along the border is what makes zigzags.
            let cost = d + 0.5 * (along(here) - along(p)).max(0.0);
            if best.is_none_or(|(_, c)| cost < c) {
                best = Some((i, cost));
            }
        }
        match best {
            Some((i, _)) => out.push(left.remove(i)),
            None => return out,
        }
    }
}

/// What a wonder needs of its place: 0 anything, 1 a coast, 2 dry open land.
struct Style {
    name: &'static str,
    from: u8,
    to: u8,
    need: u8,
}

const fn style(name: &'static str, from: u8, to: u8, need: u8) -> Style {
    Style {
        name,
        from,
        to,
        need,
    }
}

const WONDERS: &[Style] = &[
    style("The Great Pyramid of {}", 0, 1, 2),
    style("The Ziggurat of {}", 0, 1, 2),
    style("The Hanging Gardens of {}", 1, 3, 0),
    style("The Colossus of {}", 1, 3, 1),
    style("The Great Lighthouse of {}", 1, 5, 1),
    style("The Great Library of {}", 1, 5, 0),
    style("The Cathedral of {}", 2, 4, 0),
    style("The Great Observatory of {}", 3, 6, 0),
    style("The Palace of Mirrors at {}", 3, 5, 0),
    style("The Iron Tower of {}", 4, 5, 0),
    style("The Glass Spire of {}", 5, 7, 0),
];

const MONUMENTS: &[Style] = &[
    style("The Obelisk of {}", 0, 4, 0),
    style("The Great Statue of {}", 1, 6, 0),
    style("The Triumphal Arch of {}", 1, 5, 0),
    style("The Victory Column of {}", 2, 7, 0),
];

const TEMPLES: &[&str] = &[
    "The Great Temple of {}",
    "The Sanctuary of {}",
    "The Golden Temple of {}",
    "The Holy House of {}",
];

const WALLS: &[&str] = &[
    "The Great Wall of {}",
    "The Wall of {}",
    "The Long Wall of {}",
];

fn fill(template: &str, place: &str) -> String {
    template.replace("{}", place)
}

/// Whether something is a bridge. Bridges are monuments that carry cells.
fn is_bridge(kind: u8, points: &[u16]) -> bool {
    kind == site_kind::MONUMENT && !points.is_empty()
}

const W: i32 = WIDTH as i32;
const H: i32 = HEIGHT as i32;

impl History {
    /// Runs once, when the world is made.
    pub fn begin_works(&mut self) {
        self.works.boost = vec![1.0; self.world.regions.len()];
    }

    /// Runs every year.
    pub fn build_works(&mut self) {
        self.progress_projects();
        self.start_wonders();
        let year = self.year;
        match year.rem_euclid(30) {
            2 | 17 | 27 => self.start_walls(),
            _ => {}
        }
        if year.rem_euclid(4) == 1 {
            self.start_temples();
        }
        if year.rem_euclid(12) == 5 {
            self.start_canals();
        }
        if year.rem_euclid(10) == 7 {
            self.start_dams();
        }
        if year.rem_euclid(8) == 3 {
            self.start_aqueducts();
        }
        self.dams_may_burst();
        if year.rem_euclid(10) == 3 {
            self.keep_up_sites();
        }
        self.count_works();
    }

    pub fn works_effect(&self, civ: u16) -> Effect {
        let state = &self.works;
        let count = f64::from(state.wonders.get(civ as usize).copied().unwrap_or(0));
        // Each wonder adds less than the one before.
        let share = 1.0 - libm::pow(0.6, count);
        let canal = match state.canals.get(civ as usize).copied().unwrap_or(0) {
            0 => 1.0,
            1 => 1.05,
            _ => 1.10,
        };
        let walled = state.has_wall.get(civ as usize).copied().unwrap_or(false);
        let water = match state.aqueducts.get(civ as usize).copied().unwrap_or(0) {
            0 => (0.0, 1.0),
            1 => (0.02, 1.03),
            _ => (0.035, 1.05),
        };
        Effect {
            stability: 0.05 * share + water.0,
            wealth: (1.0 + 0.06 * share) * canal * water.1,
            arms: if walled { 1.10 } else { 1.0 },
            ..Effect::NONE
        }
    }

    /// Multiplies what a region gives. 1 is neutral.
    pub fn works_food(&self, region: u16) -> f64 {
        self.works
            .boost
            .get(region as usize)
            .copied()
            .unwrap_or(1.0)
    }

    fn count_works(&mut self) {
        let civs = self.civs.len();
        let mut wonders = vec![0u8; civs];
        let mut has_wall = vec![false; civs];
        let mut canals = vec![0u8; civs];
        let mut aqueducts = vec![0u8; civs];
        let mut bridges = Vec::new();
        for site in self.sites.iter().filter(|s| s.ended_year.is_none()) {
            let civ = site.civ as usize;
            match site.kind {
                site_kind::WONDER | site_kind::TEMPLE => {
                    wonders[civ] = wonders[civ].saturating_add(1)
                }
                site_kind::WALL => has_wall[civ] = true,
                site_kind::CANAL => canals[civ] = canals[civ].saturating_add(1),
                // Bridges are monuments with cells.
                site_kind::MONUMENT if !site.points.is_empty() => bridges.push(site.region),
                site_kind::MONUMENT if site.name.contains("Aqueduct") => {
                    aqueducts[civ] = aqueducts[civ].saturating_add(1)
                }
                _ => {}
            }
        }
        self.works.wonders = wonders;
        self.works.has_wall = has_wall;
        self.works.canals = canals;
        self.works.aqueducts = aqueducts;
        bridges.sort_unstable();
        bridges.dedup();
        if bridges != self.works.bridges {
            self.works.bridges = bridges;
            // Roads should use the new crossing from the next search on.
            self.bridges_changed();
        }
    }

    fn rebuild_boost(&mut self) {
        let mut boost = vec![1.0; self.world.regions.len()];
        for site in self
            .sites
            .iter()
            .filter(|s| s.kind == site_kind::DAM && s.ended_year.is_none())
        {
            let land = &self.world.regions[site.region as usize];
            boost[site.region as usize] = 1.15;
            for &n in &land.neighbors {
                if self.world.regions[n as usize].river {
                    boost[n as usize] = 1.15;
                }
            }
        }
        self.works.boost = boost;
    }

    /// Whether a wonder, monument or temple stands or is planned in the region.
    fn region_busy(&self, region: u16) -> bool {
        let big = |kind: u8| {
            matches!(
                kind,
                site_kind::WONDER | site_kind::TEMPLE | site_kind::MONUMENT
            )
        };
        self.sites
            .iter()
            .any(|s| s.region == region && s.ended_year.is_none() && big(s.kind))
            || self
                .works
                .projects
                .iter()
                .any(|p| p.region == region && big(p.kind))
    }

    fn name_of(&self, civ: u16) -> String {
        self.civ(civ).name.clone()
    }

    /// Writes an event from the lines given, one picked by chance. The shortest
    /// is used if the pick is too long.
    fn narrate(
        &mut self,
        kind: u8,
        civs: &[u16],
        region: u16,
        major: bool,
        lines: Vec<String>,
    ) -> u32 {
        let pick = self.dice.works.below(lines.len() as u32) as usize;
        let mut text = lines[pick].clone();
        if text.chars().count() > 120 {
            text = lines
                .iter()
                .min_by_key(|line| line.chars().count())
                .cloned()
                .unwrap_or(text);
        }
        self.log(kind, civs, region, major, text)
    }

    /// Works under construction, for the page (0006). Reporting only.
    pub fn projects_now(&self) -> Vec<crate::contract::BuildProject> {
        self.works
            .projects
            .iter()
            .map(|p| {
                let (x, y) = match p.points.as_slice() {
                    [x, y, ..] => (*x, *y),
                    _ => {
                        let region = &self.world.regions[p.region as usize];
                        (region.x, region.y)
                    }
                };
                crate::contract::BuildProject {
                    kind: p.kind,
                    civ: p.civ,
                    region: p.region,
                    name: p.name.clone(),
                    start_year: p.started,
                    finish_year: p.started + p.years,
                    x,
                    y,
                }
            })
            .collect()
    }

    fn progress_projects(&mut self) {
        if self.works.projects.is_empty() {
            return;
        }
        let projects = std::mem::take(&mut self.works.projects);
        for project in projects {
            let civ = project.civ;
            let fixed = !matches!(project.kind, site_kind::WALL | site_kind::CANAL);
            let broken = !self.is_alive(civ)
                || self.civ(civ).stability < 0.12
                || self.civ(civ).stage < stage::KINGDOM
                || (fixed && self.owner[project.region as usize] != civ);
            if broken {
                self.drop_project(project);
            } else if self.year - project.started >= project.years {
                self.complete(project);
            } else {
                self.works.projects.push(project);
            }
        }
    }

    fn drop_project(&mut self, project: Project) {
        self.works
            .temple_faiths
            .retain(|&f| f != project.faith || f == 0);
        self.works.walled.retain(|&(a, b)| {
            !(project.kind == site_kind::WALL && a == project.civ && b == project.other)
        });
        let half = (self.year - project.started) * 2 >= project.years;
        let big = matches!(project.kind, site_kind::WONDER | site_kind::TEMPLE);
        if big && half && self.dice.works.chance(0.5) {
            let (civ, name) = (self.name_of(project.civ), &project.name);
            let lines = vec![
                format!("*{civ}* gave up work on *{name}* unfinished."),
                format!("*{name}* was left unfinished when *{civ}* faltered."),
                format!("Work on *{name}* stopped for good, and *{civ}* never took it up again."),
            ];
            self.narrate(event::CULTURE, &[project.civ], project.region, false, lines);
            self.set_last_why(0, "the realm faltered before the work was done");
        }
    }

    fn complete(&mut self, mut project: Project) {
        if project.kind == site_kind::MONUMENT {
            self.claim_monument(&mut project);
        }
        let years = self.year - project.started;
        let id = self.add_site(
            project.kind,
            project.civ,
            project.region,
            project.name.clone(),
        );
        if !project.points.is_empty() {
            self.sites[id as usize].points = project.points.clone();
        }
        let c = self.name_of(project.civ);
        let n = &project.name;
        let aqueduct = project.kind == site_kind::MONUMENT && project.name.contains("Aqueduct");
        let bridge = is_bridge(project.kind, &project.points);
        // The first bridge is a world first, and one in a great city is great.
        let great = bridge && (project.name.contains("Great Bridge") || !self.works.first_bridge);
        let (kind, major, lines, civs) = if aqueduct {
            (
                event::ECONOMY,
                false,
                vec![
                    format!("*{c}* opened *{n}*, bringing clean water to its towns."),
                    format!("*{n}* brought fresh water to the towns of *{c}*."),
                    format!("After {years} years, *{c}* finished *{n}*."),
                ],
                vec![project.civ],
            )
        } else if bridge {
            let lines = if great {
                vec![
                    format!("*{c}* finished *{n}*, a great span over the river."),
                    format!("*{c}* joined the banks of the river with *{n}*."),
                    format!("After {years} years, *{c}* opened *{n}* across the water."),
                ]
            } else {
                vec![
                    format!("*{c}* built *{n}* where its road crossed the river."),
                    format!("*{n}* opened, carrying the road of *{c}* over the water."),
                    format!("After {years} years, *{c}* finished *{n}*."),
                ]
            };
            (event::ECONOMY, great, lines, vec![project.civ])
        } else {
            match project.kind {
                site_kind::WONDER => (
                    event::CULTURE,
                    true,
                    vec![
                        format!("*{c}* finished *{n}* after {years} years of work."),
                        format!("After {years} years, *{c}* raised *{n}*."),
                        format!("*{n}* stood complete at last, the pride of *{c}*."),
                    ],
                    vec![project.civ],
                ),
                site_kind::MONUMENT => (
                    event::CULTURE,
                    false,
                    vec![
                        format!("*{c}* unveiled *{n}*."),
                        format!("*{n}* was raised by *{c}* for all to see."),
                        format!("*{c}* set up *{n}* after {years} years."),
                    ],
                    vec![project.civ],
                ),
                site_kind::TEMPLE => {
                    let faith = self.faith.faiths.get(project.faith as usize).map(faith_ref);
                    let lines = match faith.filter(|_| project.faith != 0) {
                        Some(f) => vec![
                            format!("*{c}* consecrated *{n}*, holiest house of {f}."),
                            format!("*{n}* was consecrated by *{c}* after {years} years."),
                            format!("*{c}* finished *{n}* for {f}."),
                        ],
                        None => vec![
                            format!("*{c}* consecrated *{n}* after {years} years."),
                            format!("*{n}* was raised by *{c}* to honor its gods."),
                            format!("*{c}* finished *{n}*, a temple fit for an empire."),
                        ],
                    };
                    (event::CULTURE, false, lines, vec![project.civ])
                }
                site_kind::WALL => {
                    let o = self.name_of(project.other);
                    (
                        event::CULTURE,
                        true,
                        vec![
                            format!("*{c}* raised *{n}* along its border with *{o}*."),
                            format!("*{n}* now guards *{c}* against *{o}*."),
                            format!("*{c}* walled its frontier with *{o}* in *{n}*."),
                        ],
                        vec![project.civ, project.other],
                    )
                }
                site_kind::CANAL => (
                    event::ECONOMY,
                    false,
                    vec![
                        format!("*{c}* opened *{n}*, joining two waters."),
                        format!("*{n}* was dug at last by *{c}* after {years} years."),
                        format!("Ships passed through *{n}*, dug by *{c}*."),
                    ],
                    vec![project.civ],
                ),
                _ => (
                    event::ECONOMY,
                    false,
                    vec![
                        format!("*{c}* closed *{n}* across the river."),
                        format!("*{n}* rose in *{c}* and tamed the floods."),
                        format!("After {years} years, *{c}* finished *{n}*."),
                    ],
                    vec![project.civ],
                ),
            }
        };
        let event_id = self.narrate(kind, &civs, project.region, major, lines);
        let why = if aqueduct {
            "crowded towns needed clean water"
        } else if bridge {
            "roads needed to cross the river"
        } else {
            match project.kind {
                site_kind::WONDER => "rulers wanted a monument that outlived them",
                site_kind::DAM | site_kind::CANAL => "floods and thin harvests asked for it",
                site_kind::WALL => "raiders pressed on the border",
                _ => "a rich realm could pay for it",
            }
        };
        self.set_why(event_id, 0, why);
        if bridge {
            if great && !self.works.first_bridge {
                self.works.first_bridge = true;
                self.mark_epoch(event_id);
            }
        } else if project.kind == site_kind::WONDER && !self.works.first_wonder {
            self.works.first_wonder = true;
            self.mark_epoch(event_id);
        }
        if project.kind == site_kind::DAM {
            self.rebuild_boost();
        }
    }

    // ---- Wonders and monuments ----

    fn start_wonders(&mut self) {
        for civ in self.realms() {
            let c = self.civ(civ);
            if c.stage < stage::KINGDOM || c.regions < 3 || c.stability < 0.5 {
                continue;
            }
            let rich = c.wealth >= 1.5 * libm::pow(2.7, f64::from(c.age));
            let drive = if c.golden_until > self.year {
                3.0
            } else if rich {
                1.5
            } else if c.stability >= 0.65 {
                1.0
            } else {
                continue;
            };
            let odds = WONDER_ODDS * drive * (0.6 + 0.15 * f64::from(c.age));
            if self.dice.works.chance(odds) && self.wonders_of(civ) < MOST_PER_REALM {
                self.start_grand(civ, false);
            }
            if self.dice.works.chance(odds * 0.25) {
                self.start_grand(civ, true);
            }
        }
    }

    fn wonders_of(&self, civ: u16) -> usize {
        let standing = self
            .sites
            .iter()
            .filter(|s| s.civ == civ && s.kind == site_kind::WONDER && s.ended_year.is_none())
            .count();
        let planned = self
            .works
            .projects
            .iter()
            .filter(|p| p.civ == civ && p.kind == site_kind::WONDER)
            .count();
        standing + planned
    }

    /// A place in or next to one of the civ's settlements.
    fn place_for_work(&mut self, civ: u16) -> Option<u16> {
        let towns = self.settlements_of(civ);
        if towns.is_empty() {
            return None;
        }
        let town = *self.dice.works.pick(&towns);
        let home = self.settlements[town as usize].region;
        let mut places = vec![home];
        places.extend(
            self.world.regions[home as usize]
                .neighbors
                .iter()
                .copied()
                .filter(|&r| self.owner[r as usize] == civ),
        );
        places.retain(|&r| !self.region_busy(r));
        // The settlement itself is the likeliest place.
        if places.first() == Some(&home) && self.dice.works.chance(0.5) {
            return Some(home);
        }
        (!places.is_empty()).then(|| *self.dice.works.pick(&places))
    }

    fn start_grand(&mut self, civ: u16, monument: bool) {
        let Some(region) = self.place_for_work(civ) else {
            return;
        };
        let land = &self.world.regions[region as usize];
        let (coast, dry) = (
            land.coast,
            matches!(land.biome, biome::DESERT | biome::STEPPE | biome::GRASSLAND),
        );
        let level = self.civ(civ).age;
        let list = if monument { MONUMENTS } else { WONDERS };
        let fits: Vec<&Style> = list
            .iter()
            .filter(|s| level >= s.from && level <= s.to)
            .filter(|s| s.need == 0 || (s.need == 1 && coast) || (s.need == 2 && dry))
            .collect();
        if fits.is_empty() {
            return;
        }
        let template = self.dice.works.pick(&fits).name;
        // 0269: a monument bears the name of the ruler who began it.
        let ruler = if monument { self.civ(civ).ruler } else { 0 };
        let name = if ruler != 0 {
            fill(template, &self.person(ruler).name)
        } else {
            fill(template, &self.world.regions[region as usize].name)
        };
        let years = if monument {
            self.dice.works.between(4, 14)
        } else {
            self.dice.works.between(8, 40)
        };
        let kind = if monument {
            site_kind::MONUMENT
        } else {
            site_kind::WONDER
        };
        self.begin(kind, civ, region, years, name, 0, 0, Vec::new());
        if let Some(project) = self.works.projects.last_mut() {
            project.ruler = ruler;
        }
    }

    /// 0269: a ruler who finishes a monument begun under another may put their own name on it.
    fn claim_monument(&mut self, project: &mut Project) {
        let (old, now) = (project.ruler, self.civ(project.civ).ruler);
        if old == 0 || now == 0 || old == now || !self.dice.works.chance(0.5) {
            return;
        }
        let (old_name, new_name) = (self.person(old).name.clone(), self.person(now).name.clone());
        if old_name == new_name || !project.name.contains(&old_name) {
            return;
        }
        let before = project.name.clone();
        project.name = project.name.replacen(&old_name, &new_name, 1);
        project.ruler = now;
        let (c, n) = (self.name_of(project.civ), project.name.clone());
        let lines = vec![
            format!(
                "*{before}*, begun under {old_name}, was finished as *{n}* by {new_name} of *{c}*."
            ),
            format!("{new_name} of *{c}* finished what {old_name} began and named it *{n}*."),
        ];
        self.narrate(event::CULTURE, &[project.civ], project.region, false, lines);
        self.set_last_why(0, "a new ruler took the credit");
    }

    #[allow(clippy::too_many_arguments)]
    fn begin(
        &mut self,
        kind: u8,
        civ: u16,
        region: u16,
        years: i32,
        name: String,
        faith: u16,
        other: u16,
        points: Vec<u16>,
    ) {
        self.works.projects.push(Project {
            kind,
            civ,
            region,
            started: self.year,
            years,
            name,
            faith,
            other,
            points,
            ruler: 0,
        });
    }

    // ---- Temples ----

    fn start_temples(&mut self) {
        for index in 1..self.faith.faiths.len() {
            let faith = &self.faith.faiths[index];
            let (id, holy) = (faith.id, faith.holy_region);
            if holy == 0
                || faith.kind == faith_kind::IDEOLOGY
                || faith.ended_year.is_some()
                || self.works.temple_faiths.contains(&id)
            {
                continue;
            }
            let civ = self.owner[holy as usize];
            if civ == 0 || self.civ(civ).stage < stage::KINGDOM || self.region_busy(holy) {
                continue;
            }
            if self.dice.works.chance(0.15) {
                let template = *self.dice.works.pick(TEMPLES);
                let name = fill(template, &self.world.regions[holy as usize].name);
                let years = self.dice.works.between(8, 30);
                self.works.temple_faiths.push(id);
                self.begin(site_kind::TEMPLE, civ, holy, years, name, id, 0, Vec::new());
            }
        }
        if self.works.empire_temples.len() >= usize::from(MOST_EMPIRE_TEMPLES) {
            return;
        }
        for civ in self.realms() {
            let (c_stage, founded, capital) = {
                let c = self.civ(civ);
                (
                    c.stage,
                    c.founded,
                    self.settlements[c.capital as usize].region,
                )
            };
            if c_stage != stage::EMPIRE
                || self.year - founded < 200
                || self.works.empire_temples.contains(&civ)
                || !self.dice.works.chance(0.004)
            {
                continue;
            }
            if capital == 0 || self.region_busy(capital) {
                continue;
            }
            let template = *self.dice.works.pick(TEMPLES);
            let name = fill(template, &self.world.regions[capital as usize].name);
            let years = self.dice.works.between(10, 30);
            self.works.empire_temples.push(civ);
            self.begin(
                site_kind::TEMPLE,
                civ,
                capital,
                years,
                name,
                0,
                0,
                Vec::new(),
            );
            return;
        }
    }

    // ---- Walls ----

    fn start_walls(&mut self) {
        if self.works.made[0] >= MOST_WALLS {
            return;
        }
        for civ in self.realms() {
            let c = self.civ(civ);
            if c.stage < stage::KINGDOM || c.age < age::ANCIENT || c.age > age::MEDIEVAL {
                continue;
            }
            for other in self.contacts_of(civ) {
                if self.works.walled.contains(&(civ, other))
                    || self.civ(other).stage == stage::TRIBE
                {
                    continue;
                }
                if self.threatened_by(civ, other) && self.dice.works.chance(0.35) {
                    self.start_wall(civ, other);
                    if self.works.made[0] >= MOST_WALLS {
                        return;
                    }
                    break;
                }
            }
        }
    }

    fn threatened_by(&self, civ: u16, other: u16) -> bool {
        let (me, them) = (self.civ(civ), self.civ(other));
        let hostile = matches!(self.status_between(civ, other), status::RIVAL | status::WAR);
        hostile || them.temper >= 0.6 || them.population > 1.3 * me.population
    }

    fn start_wall(&mut self, civ: u16, other: u16) {
        // Regions of ours with a land neighbor of theirs.
        let border: Vec<u16> = self
            .regions_of(civ)
            .into_iter()
            .filter(|&r| {
                self.world.regions[r as usize]
                    .neighbors
                    .iter()
                    .any(|&n| self.owner[n as usize] == other)
            })
            .collect();
        if border.len() < 4 {
            return;
        }
        let first = f64::from(self.world.regions[border[0] as usize].x);
        let spots: Vec<(i32, i32)> = border
            .iter()
            .map(|&r| {
                let land = &self.world.regions[r as usize];
                let x = f64::from(land.x);
                ((first + across(first, x)) as i32, i32::from(land.y))
            })
            .collect();
        let mut line = chain(&spots);
        line.truncate(40);
        if line.len() < 3 {
            return;
        }
        let middle = line[line.len() / 2];
        let region = border[spots.iter().position(|&s| s == middle).unwrap_or(0)];
        let points = line
            .iter()
            .flat_map(|&(x, y)| [x.rem_euclid(W) as u16, y as u16])
            .collect();
        let template = *self.dice.works.pick(WALLS);
        let name = fill(template, &self.world.regions[region as usize].name);
        let years = self.dice.works.between(12, 30);
        self.works.made[0] += 1;
        self.works.walled.push((civ, other));
        self.begin(site_kind::WALL, civ, region, years, name, 0, other, points);
    }

    // ---- Canals ----

    fn start_canals(&mut self) {
        if self.works.made[1] >= MOST_CANALS {
            return;
        }
        for civ in self.realms() {
            let c = self.civ(civ);
            let late = c.age >= age::SAIL || (c.age == age::MEDIEVAL && c.knowledge >= 2.7);
            if !late
                || c.stage < stage::KINGDOM
                || c.stability < 0.4
                || !self.dice.works.chance(0.4)
            {
                continue;
            }
            let options: Vec<u16> = self
                .regions_of(civ)
                .into_iter()
                .filter(|r| !self.works.tried.contains(r))
                .filter(|&r| {
                    let land = &self.world.regions[r as usize];
                    land.coast || (land.river && self.settled[r as usize] != 0)
                })
                .collect();
            if options.is_empty() {
                continue;
            }
            let region = *self.dice.works.pick(&options);
            self.works.tried.insert(region);
            if let Some(line) = self.plan_canal(region) {
                let points = line
                    .iter()
                    .flat_map(|&(x, y)| [x.rem_euclid(W) as u16, y as u16])
                    .collect();
                let template = if self.dice.works.chance(0.5) {
                    "The Grand Canal of {}"
                } else {
                    "The {} Canal"
                };
                let name = fill(template, &self.world.regions[region as usize].name);
                let years = self.dice.works.between(10, 25);
                self.works.made[1] += 1;
                self.begin(site_kind::CANAL, civ, region, years, name, 0, 0, points);
                return;
            }
        }
    }

    fn water_at(&self, x: i32, y: i32) -> bool {
        (0..H).contains(&y)
            && self.world.biome[(y * W + x.rem_euclid(W)) as usize] <= biome::OCEAN_SHALLOW
    }

    /// The first water along one of 16 directions, as x, y and steps.
    fn probe(&self, from: (i32, i32), dir: i32, most: i32) -> Option<(i32, i32, i32)> {
        let angle = f64::from(dir) * core::f64::consts::PI / 8.0;
        let (dx, dy) = (libm::cos(angle), libm::sin(angle));
        for step in 1..=most {
            let x = from.0 + libm::round(dx * f64::from(step)) as i32;
            let y = from.1 + libm::round(dy * f64::from(step)) as i32;
            if !(0..H).contains(&y) {
                return None;
            }
            if self.water_at(x, y) {
                return Some((x, y, step));
            }
        }
        None
    }

    /// Cells from one point to another in a straight line.
    fn line(a: (i32, i32), b: (i32, i32)) -> Vec<(i32, i32)> {
        let steps = (b.0 - a.0).abs().max((b.1 - a.1).abs()).max(1);
        (0..=steps)
            .map(|i| {
                let t = f64::from(i) / f64::from(steps);
                (
                    a.0 + libm::round(f64::from(b.0 - a.0) * t) as i32,
                    a.1 + libm::round(f64::from(b.1 - a.1) * t) as i32,
                )
            })
            .collect()
    }

    /// Steps by water from one cell to another, or None if farther than the budget.
    fn water_distance(&self, from: (i32, i32), to: (i32, i32)) -> Option<i32> {
        let around = |spot: (i32, i32)| (spot.0.rem_euclid(W), spot.1);
        let (from, to) = (around(from), around(to));
        let mut seen = vec![false; (W * H) as usize];
        let mut queue = VecDeque::from([(from, 0)]);
        seen[(from.1 * W + from.0) as usize] = true;
        let mut pops = 0;
        while let Some((at, steps)) = queue.pop_front() {
            if at == to {
                return Some(steps);
            }
            pops += 1;
            if pops > 60_000 {
                return None;
            }
            for (dx, dy) in [(1, 0), (-1, 0), (0, 1), (0, -1)] {
                let next = around((at.0 + dx, at.1 + dy));
                if self.water_at(next.0, next.1) && !seen[(next.1 * W + next.0) as usize] {
                    seen[(next.1 * W + next.0) as usize] = true;
                    queue.push_back((next, steps + 1));
                }
            }
        }
        None
    }

    /// A cut through narrow land: either between two waters that are far apart
    /// by sea, or from a river town down to the sea.
    fn plan_canal(&self, region: u16) -> Option<Vec<(i32, i32)>> {
        let land = &self.world.regions[region as usize];
        let from = (i32::from(land.x), i32::from(land.y));
        let hits: Vec<Option<(i32, i32, i32)>> = (0..16).map(|d| self.probe(from, d, 40)).collect();
        if !land.coast {
            let near = hits
                .iter()
                .flatten()
                .filter(|h| h.2 >= 5)
                .min_by_key(|h| h.2)?;
            return Some(Self::line(from, (near.0, near.1)));
        }
        let mut pairs = Vec::new();
        for i in 0..16usize {
            for far in 6..=10 {
                let j = (i + far) % 16;
                let (Some(a), Some(b)) = (hits[i], hits[j]) else {
                    continue;
                };
                let gap = libm::hypot(f64::from(a.0 - b.0), f64::from(a.1 - b.1));
                if (12.0..=70.0).contains(&gap) && i < j {
                    pairs.push((gap as i32, (a.0, a.1), (b.0, b.1)));
                }
            }
        }
        pairs.sort_unstable();
        for (gap, a, b) in pairs.into_iter().take(2) {
            let cells = Self::line(a, b);
            let dry = cells.iter().filter(|c| !self.water_at(c.0, c.1)).count();
            if dry * 10 < cells.len() * 8 {
                continue;
            }
            let far = self
                .water_distance(a, b)
                .is_none_or(|steps| steps > 3 * gap + 40);
            if far {
                return Some(cells);
            }
        }
        None
    }

    // ---- Dams ----

    fn start_dams(&mut self) {
        if self.works.made[2] >= MOST_DAMS {
            return;
        }
        for civ in self.realms() {
            let c = self.civ(civ);
            if c.age < age::INDUSTRIAL || c.stage < stage::KINGDOM || !self.dice.works.chance(0.15)
            {
                continue;
            }
            let has_dam = |region: u16| {
                self.sites.iter().any(|s| {
                    s.kind == site_kind::DAM && s.ended_year.is_none() && s.region == region
                }) || self
                    .works
                    .projects
                    .iter()
                    .any(|p| p.kind == site_kind::DAM && p.region == region)
            };
            let mine = self
                .sites
                .iter()
                .filter(|s| s.kind == site_kind::DAM && s.civ == civ && s.ended_year.is_none())
                .count();
            let options: Vec<u16> = self
                .regions_of(civ)
                .into_iter()
                .filter(|&r| self.world.regions[r as usize].river && self.settled[r as usize] != 0)
                .filter(|&r| !has_dam(r))
                .collect();
            if mine >= 2 || options.is_empty() {
                continue;
            }
            let region = *self.dice.works.pick(&options);
            let template = if self.dice.works.chance(0.5) {
                "The Great Dam of {}"
            } else {
                "The {} Dam"
            };
            let name = fill(template, &self.world.regions[region as usize].name);
            let years = self.dice.works.between(6, 15);
            self.works.made[2] += 1;
            self.begin(site_kind::DAM, civ, region, years, name, 0, 0, Vec::new());
            return;
        }
    }

    fn dams_may_burst(&mut self) {
        for index in 1..self.sites.len() {
            let site = &self.sites[index];
            if site.kind != site_kind::DAM
                || site.ended_year.is_some()
                || self.year - site.built_year < 10
            {
                continue;
            }
            if !self.dice.works.chance(0.0004) {
                continue;
            }
            let (region, civ, name) = (site.region, site.civ, site.name.clone());
            let lost = self.people[region as usize] * 0.12;
            self.people[region as usize] -= lost;
            let dead = crate::memory::commas(((lost / 100.0).round() as i32).max(1) * 100);
            self.end_site(index as u16);
            self.set_state(region, land_state::FLOODED, true);
            self.rebuild_boost();
            let holder = self.name_of(civ);
            let lines = vec![
                format!("*{name}* burst, and floods killed about {dead} people in *{holder}*."),
                format!("The failure of *{name}* drowned about {dead} people of *{holder}*."),
                format!("*{name}* gave way. About {dead} people of *{holder}* died in the flood."),
            ];
            let event = self.narrate(event::DISASTER, &[civ], region, true, lines);
            self.set_why(event, 0, "the old works had not been kept up");
        }
    }

    // ---- Aqueducts ----

    fn start_aqueducts(&mut self) {
        if self.works.made[3] >= MOST_AQUEDUCTS {
            return;
        }
        for civ in self.realms() {
            let c = self.civ(civ);
            if c.age < age::ANCIENT
                || c.age > age::MEDIEVAL
                || c.stage < stage::KINGDOM
                || c.knowledge < 1.2
                || c.wealth < 2.0
                || c.stability < 0.4
                || !self.dice.works.chance(0.25)
            {
                continue;
            }
            let has_aqueduct = |region: u16| {
                self.sites.iter().any(|s| {
                    s.kind == site_kind::MONUMENT
                        && s.name.contains("Aqueduct")
                        && s.ended_year.is_none()
                        && s.region == region
                }) || self.works.projects.iter().any(|p| {
                    p.kind == site_kind::MONUMENT
                        && p.name.contains("Aqueduct")
                        && p.region == region
                })
            };
            let options: Vec<u16> = self
                .settlements_of(civ)
                .into_iter()
                .filter_map(|id| {
                    let town = &self.settlements[id as usize];
                    (town.size >= size::TOWN).then_some(town.region)
                })
                .filter(|&r| self.owner[r as usize] == civ && !has_aqueduct(r))
                .collect();
            if options.is_empty() {
                continue;
            }
            let region = *self.dice.works.pick(&options);
            let template = if self.dice.works.chance(0.5) {
                "The Great Aqueduct of {}"
            } else {
                "The {} Aqueduct"
            };
            let name = fill(template, &self.world.regions[region as usize].name);
            let years = self.dice.works.between(6, 16);
            self.works.made[3] += 1;
            self.begin(
                site_kind::MONUMENT,
                civ,
                region,
                years,
                name,
                0,
                0,
                Vec::new(),
            );
            return;
        }
    }

    // ---- Bridges ----

    /// Looks for a river crossed by a new road in the land of a town, and begins
    /// a bridge there. Called when a land route opens.
    pub(crate) fn note_bridge_crossings(&mut self, points: &[u16]) {
        if self.works.made[4] >= MOST_BRIDGES {
            return;
        }
        // River cells under the road, grouped by the region they lie in.
        let mut crossed: BTreeMap<u16, Vec<(i32, i32)>> = BTreeMap::new();
        for cell in 0..(points.len() / 2).saturating_sub(1) {
            let a = (i32::from(points[2 * cell]), i32::from(points[2 * cell + 1]));
            let b = (
                i32::from(points[2 * cell + 2]),
                i32::from(points[2 * cell + 3]),
            );
            // The map goes around, so the second point is laid next to the first.
            let bx = a.0 + across(a.0.into(), b.0.into()) as i32;
            let steps = (bx - a.0).abs().max((b.1 - a.1).abs()).max(1);
            for step in 0..=steps {
                let x = (a.0 + (bx - a.0) * step / steps).rem_euclid(W);
                let y = a.1 + (b.1 - a.1) * step / steps;
                if !(0..H).contains(&y) {
                    continue;
                }
                let at = (y * W + x) as usize;
                if self.world.flags[at] & FLAG_RIVER == 0 {
                    continue;
                }
                let region = self.world.cell_region[at];
                if region != 0 && self.settled[region as usize] != 0 {
                    crossed.entry(region).or_default().push((x, y));
                }
            }
        }
        for (region, mut cells) in crossed {
            let town = self.settled[region as usize];
            let (civ, town_size) = {
                let town = &self.settlements[town as usize];
                (town.civ, town.size)
            };
            if town_size < size::VILLAGE
                || !self.is_alive(civ)
                || self.owner[region as usize] != civ
                || self.civ(civ).stage < stage::CHIEFDOM
                || self.bridge_at(region)
            {
                continue;
            }
            cells.sort_unstable();
            cells.dedup();
            let span: Vec<u16> = cells
                .iter()
                .take(40)
                .flat_map(|&(x, y)| [x as u16, y as u16])
                .collect();
            let place = &self.world.regions[region as usize].name;
            let name = if town_size >= size::CITY {
                fill("The Great Bridge of {}", place)
            } else if self.dice.works.chance(0.5) {
                fill("The {} Bridge", place)
            } else {
                fill("The Bridge at {}", place)
            };
            let years = self.dice.works.between(4, 12);
            self.works.made[4] += 1;
            self.begin(site_kind::MONUMENT, civ, region, years, name, 0, 0, span);
            return;
        }
    }

    /// Whether a bridge stands or is planned in the region.
    fn bridge_at(&self, region: u16) -> bool {
        self.sites
            .iter()
            .any(|s| s.ended_year.is_none() && s.region == region && is_bridge(s.kind, &s.points))
            || self
                .works
                .projects
                .iter()
                .any(|p| p.region == region && is_bridge(p.kind, &p.points))
    }

    // ---- Decay ----

    fn keep_up_sites(&mut self) {
        let mine = [
            site_kind::WONDER,
            site_kind::TEMPLE,
            site_kind::WALL,
            site_kind::CANAL,
            site_kind::DAM,
            site_kind::MONUMENT,
        ];
        let mut changed_dam = false;
        for index in 1..self.sites.len() {
            let site = &self.sites[index];
            if site.ended_year.is_some() || !mine.contains(&site.kind) {
                continue;
            }
            let (region, civ, kind) = (site.region, site.civ, site.kind);
            let held = self.owner[region as usize];
            if held != 0 && held != civ {
                self.sites[index].civ = held;
            }
            let age = self.year - self.sites[index].built_year;
            let mut odds = if held == 0 || self.ruin[region as usize] > 0.6 {
                0.02
            } else {
                0.0
            };
            odds += match age {
                0..=399 => 0.0,
                400..=799 => 0.0015,
                _ => 0.005,
            };
            if odds > 0.0 && self.dice.works.chance(odds) {
                self.fall_into_ruin(index as u16);
                changed_dam |= kind == site_kind::DAM;
            }
        }
        if changed_dam {
            self.rebuild_boost();
        }
    }

    fn fall_into_ruin(&mut self, id: u16) {
        let site = &self.sites[id as usize];
        let (kind, civ, region, name) = (site.kind, site.civ, site.region, site.name.clone());
        self.end_site(id);
        if !matches!(kind, site_kind::WONDER | site_kind::TEMPLE) {
            return;
        }
        let c = self.name_of(civ);
        let lines = vec![
            format!("*{name}* fell into ruin, long past the days of *{c}*."),
            format!("Neglect and war brought down *{name}*, once a pride of *{c}*."),
            format!("*{name}* crumbled, and *{c}* did not rebuild it."),
        ];
        self.narrate(
            event::CULTURE,
            &[civ],
            region,
            kind == site_kind::WONDER,
            lines,
        );
        self.set_last_why(0, "neglect and war after its builders were gone");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chain_runs_along_a_line_without_going_back() {
        let points = [(50, 10), (10, 12), (30, 9), (20, 14), (40, 11), (60, 13)];
        let line = chain(&points);
        assert_eq!(line.len(), 6);
        assert!(line.windows(2).all(|w| w[0].0 < w[1].0));
    }

    #[test]
    fn chain_drops_far_points_and_follows_a_bend() {
        let mut points: Vec<(i32, i32)> = (0..5).map(|i| (i * 20, 0)).collect();
        points.extend((1..4).map(|i| (80, i * 20)));
        points.push((400, 400));
        let line = chain(&points);
        assert_eq!(line.len(), 8);
        for w in line.windows(2) {
            let jump = libm::hypot(f64::from(w[0].0 - w[1].0), f64::from(w[0].1 - w[1].1));
            assert!(jump <= MAX_JUMP);
        }
    }
}
