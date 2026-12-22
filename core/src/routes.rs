//! Trade routes between settlements, by caravan, ship, rail, road and air.
//!
//! Nothing here rolls dice: routes follow from sizes, ages, pacts and the map.
//! Paths are found once, on a coarse grid of 8 by 8 cell nodes, and never again.

use std::{
    cmp::Reverse,
    collections::{BTreeMap, BTreeSet, BinaryHeap},
};

use crate::{
    START_YEAR,
    contract::{HEIGHT, Route, WIDTH, age, biome, event, route_kind, size, stage, status},
    diplomacy::pair,
    effects::Effect,
    hash::StateHasher,
    history::History,
    plates::across,
    records::hash_records,
    worldgen::{FLAG_RIVER, World},
};

const NODE: usize = 8;
const GRID_W: usize = WIDTH as usize / NODE;
const GRID_H: usize = (HEIGHT as usize).div_ceil(NODE);
const NODES: usize = GRID_W * GRID_H;
const MOST_OPEN: usize = 120;
const MOST_AIR: usize = 12;
const MOST_POINTS: usize = 40;
const SEARCHES_PER_TICK: u8 = 2;
/// Each realm is looked at once in this many years.
const CHECK_EVERY: i32 = 4;
/// A closed route does not come back for this long.
const COOLING: i32 = 10;
const TRAFFIC_EVERY: i32 = 20;
/// Toll steps a frontier post may charge.
const TOLL_STEPS: u8 = 3;
/// Base years between changes to one post's toll.
const TOLL_QUIET: i32 = 120;
/// A land road needs this much traffic before a toll post is worth keeping.
const TOLL_TRAFFIC: u8 = 2;
/// Most stories told about posts: toll raises, border closures, reopenings.
const POST_STORIES: [u8; 3] = [48, 20, 14];
const DIRECTIONS: [(i32, i32); 8] = [
    (0, -1),
    (1, 0),
    (0, 1),
    (-1, 0),
    (1, -1),
    (1, 1),
    (-1, 1),
    (-1, -1),
];

const FIRST_RAIL: u8 = 1;
const FIRST_OCEAN: u8 = 2;
const FIRST_HIGHWAY: u8 = 4;
const FIRST_AIR: u8 = 8;

/// Where the ground is passable and what it costs. Follows from the world.
struct Grid {
    /// 0 is blocked.
    land: Vec<u8>,
    sea: Vec<u8>,
    /// The surface current at each node, as (east, north).
    flow: Vec<(f64, f64)>,
}

fn cell_cost(world: &World, i: usize) -> u32 {
    let ground = world.biome[i];
    if ground <= biome::OCEAN_SHALLOW {
        return 12;
    }
    if world.flags[i] & FLAG_RIVER != 0 {
        return 6;
    }
    let base = match ground {
        biome::GRASSLAND | biome::STEPPE => 10,
        biome::FOREST => 14,
        biome::TUNDRA => 16,
        biome::JUNGLE | biome::DESERT => 20,
        biome::SNOW => 24,
        _ => 44,
    };
    base + u32::from(world.elevation[i].saturating_sub(180)) / 6
}

/// 0 flat or river, 1 rough, 2 mountain.
fn class(cost: u8) -> u8 {
    u8::from(cost >= 17) + u8::from(cost >= 31)
}

fn center(node: usize) -> (i32, i32) {
    let x = (node % GRID_W * NODE + NODE / 2).min(WIDTH as usize - 1);
    let y = (node / GRID_W * NODE + NODE / 2).min(HEIGHT as usize - 1);
    (x as i32, y as i32)
}

fn length(a: (i32, i32), b: (i32, i32)) -> u32 {
    let (dx, dy) = (across(a.0.into(), b.0.into()), f64::from(a.1 - b.1));
    (dx * dx + dy * dy).sqrt() as u32
}

/// The column of the grid, as the world is round.
fn around(x: i32) -> usize {
    x.rem_euclid(GRID_W as i32) as usize
}

/// The same spot of the map, written so that it lies next to `last`.
fn beside(last: (i32, i32), p: (i32, i32)) -> (i32, i32) {
    (last.0 + across(last.0.into(), p.0.into()) as i32, p.1)
}

fn polyline(points: &[(i32, i32)]) -> u32 {
    points.windows(2).map(|w| length(w[0], w[1])).sum()
}

impl Grid {
    fn build(world: &World, bridged: &[u16]) -> Grid {
        let (w, h) = (WIDTH as usize, HEIGHT as usize);
        let mut land = vec![0u8; NODES];
        let mut sea = vec![0u8; NODES];
        for node in 0..NODES {
            let (x0, y0) = (node % GRID_W * NODE, node / GRID_W * NODE);
            let (mut cells, mut dry, mut shallow, mut sum) = (0u32, 0u32, 0u32, 0u32);
            let mut bridged_river = false;
            for y in y0..(y0 + NODE).min(h) {
                for x in x0..(x0 + NODE).min(w) {
                    let i = y * w + x;
                    cells += 1;
                    sum += cell_cost(world, i);
                    if world.flags[i] & FLAG_RIVER != 0
                        && bridged.binary_search(&world.cell_region[i]).is_ok()
                    {
                        bridged_river = true;
                    }
                    dry += u32::from(world.biome[i] > biome::OCEAN_SHALLOW);
                    shallow += u32::from(world.biome[i] == biome::OCEAN_SHALLOW);
                }
            }
            if dry >= 20 {
                let mut cost = (sum / cells).clamp(6, 63) as u8;
                // A bridge carries the road over the water, so the crossing costs little.
                if bridged_river {
                    cost = cost.saturating_sub(4).max(4);
                }
                land[node] = cost;
            }
            if dry == 0 {
                sea[node] = if shallow == cells { 8 } else { 10 };
            }
        }
        let flow = (0..NODES)
            .map(|node| {
                let (x, y) = center(node);
                crate::worldgen::current(f64::from(x), f64::from(y))
            })
            .collect();
        Grid { land, sea, flow }
    }

    /// How much a sea step of this direction fights the current at `node`: 0 with it, 1 against.
    fn against(&self, node: usize, dx: i32, dy: i32, diagonal: bool) -> f64 {
        let (east, north) = self.flow[node];
        let (dx, dy) = (f64::from(dx), f64::from(dy));
        let span = if diagonal {
            std::f64::consts::SQRT_2
        } else {
            1.0
        };
        // Map rows run south, so a step north is a negative dy.
        let along = (dx * east - dy * north) / span;
        (-along).clamp(0.0, 1.0)
    }

    fn costs(&self, sea: bool) -> &[u8] {
        if sea { &self.sea } else { &self.land }
    }

    /// The passable node closest to a cell, looking a few nodes around.
    fn nearest(&self, sea: bool, at: (u16, u16)) -> Option<usize> {
        let cost = self.costs(sea);
        let (cx, cy) = (
            (at.0 as usize / NODE).min(GRID_W - 1) as i32,
            (at.1 as usize / NODE).min(GRID_H - 1) as i32,
        );
        for ring in 0..=6 {
            let mut best: Option<(i32, usize)> = None;
            for dy in -ring..=ring {
                for dx in -ring..=ring {
                    let (nx, ny) = ((cx + dx).rem_euclid(GRID_W as i32), cy + dy);
                    if dx.abs().max(dy.abs()) != ring || ny < 0 || ny >= GRID_H as i32 {
                        continue;
                    }
                    let node = ny as usize * GRID_W + nx as usize;
                    if cost[node] == 0 {
                        continue;
                    }
                    let (px, py) = center(node);
                    let d = (across(px.into(), at.0.into()) as i32).pow(2)
                        + (py - i32::from(at.1)).pow(2);
                    if best.is_none_or(|b| (d, node) < b) {
                        best = Some((d, node));
                    }
                }
            }
            if let Some((_, node)) = best {
                return Some(node);
            }
        }
        None
    }

    /// A*, with ties broken by node index. Costs are doubled integers.
    fn search(&self, sea: bool, from: usize, to: usize, limit: usize) -> Option<Vec<usize>> {
        let cost = self.costs(sea);
        let (gx, gy) = (to % GRID_W, to / GRID_W);
        let guess = |n: usize| {
            let dx = (n % GRID_W).abs_diff(gx);
            let dx = dx.min(GRID_W - dx) as u32;
            let dy = (n / GRID_W).abs_diff(gy) as u32;
            12 * (8 * dx.abs_diff(dy) + 11 * dx.min(dy))
        };
        let open = |x: i32, y: i32| {
            y >= 0 && y < GRID_H as i32 && cost[y as usize * GRID_W + around(x)] != 0
        };
        let mut g = vec![u32::MAX; NODES];
        let mut parent = vec![usize::MAX; NODES];
        let mut closed = vec![false; NODES];
        let mut heap = BinaryHeap::new();
        g[from] = 0;
        heap.push(Reverse((guess(from), from)));
        let mut spent = 0;
        while let Some(Reverse((_, n))) = heap.pop() {
            if closed[n] {
                continue;
            }
            closed[n] = true;
            if n == to {
                let mut path = vec![n];
                while parent[*path.last()?] != usize::MAX {
                    path.push(parent[*path.last()?]);
                }
                path.reverse();
                return Some(path);
            }
            spent += 1;
            if spent > limit {
                return None;
            }
            let (x, y) = ((n % GRID_W) as i32, (n / GRID_W) as i32);
            for (dx, dy) in DIRECTIONS {
                let (mx, my) = (x + dx, y + dy);
                let diagonal = dx != 0 && dy != 0;
                if !open(mx, my) || (diagonal && !(open(x + dx, y) && open(x, y + dy))) {
                    continue;
                }
                let m = my as usize * GRID_W + around(mx);
                let base =
                    if diagonal { 11 } else { 8 } * (u32::from(cost[n]) + u32::from(cost[m]));
                // Water running with the current is cheaper to sail than against it.
                let step = if sea {
                    base + (f64::from(base) * 0.5 * self.against(n, dx, dy, diagonal)) as u32
                } else {
                    base
                };
                if g[n] + step < g[m] {
                    g[m] = g[n] + step;
                    parent[m] = n;
                    heap.push(Reverse((g[m] + guess(m), m)));
                }
            }
        }
        None
    }

    /// Whether a straight line stays on passable nodes, with a margin of two cells.
    fn line_ok(&self, sea: bool, a: (i32, i32), b: (i32, i32), worst: u8) -> bool {
        let cost = self.costs(sea);
        let steps = ((b.0 - a.0).abs().max((b.1 - a.1).abs()) / 2).max(1);
        for s in 0..=steps {
            let (x, y) = (a.0 + (b.0 - a.0) * s / steps, a.1 + (b.1 - a.1) * s / steps);
            for (ox, oy) in [(-2, -2), (2, 2), (-2, 2), (2, -2)] {
                let cx = (x + ox).rem_euclid(WIDTH as i32) as usize / NODE;
                let cy = (y + oy).clamp(0, HEIGHT as i32 - 1) as usize / NODE;
                let c = cost[cy * GRID_W + cx];
                if c == 0 || (!sea && class(c) > worst) {
                    return false;
                }
            }
        }
        true
    }

    /// Cuts corners where the straight line stays on the same kind of ground.
    fn pull(&self, sea: bool, from: (i32, i32), nodes: &[usize], window: usize) -> Vec<(i32, i32)> {
        let cost = self.costs(sea);
        // The way may go over the edge of the map, so it is laid out without one.
        let mut last = from;
        let centers: Vec<(i32, i32)> = nodes
            .iter()
            .map(|&n| {
                last = beside(last, center(n));
                last
            })
            .collect();
        let classes: Vec<u8> = nodes.iter().map(|&n| class(cost[n])).collect();
        let mut out = vec![centers[0]];
        let mut i = 0;
        while i + 1 < centers.len() {
            let mut j = (i + window).min(centers.len() - 1);
            while j > i + 1 {
                let worst = classes[i..=j].iter().copied().max().unwrap_or(0);
                if self.line_ok(sea, centers[i], centers[j], worst) {
                    break;
                }
                j -= 1;
            }
            out.push(centers[j]);
            i = j;
        }
        out
    }

    /// Points from one cell to another, or None if there is no fitting path.
    fn route(&self, sea: bool, from: (u16, u16), to: (u16, u16), most: u32) -> Option<Vec<u16>> {
        let (s, e) = (self.nearest(sea, from)?, self.nearest(sea, to)?);
        let nodes = self.search(sea, s, e, if sea { NODES } else { 4_000 })?;
        let from = (from.0.into(), from.1.into());
        let mut points = Vec::new();
        // No stretch may be as long as half the world, or its direction would be unclear.
        for window in [20, 45] {
            let middle = self.pull(sea, from, &nodes, window);
            let end = beside(*middle.last()?, (to.0.into(), to.1.into()));
            points = assemble((from, end), middle);
            if points.len() <= MOST_POINTS {
                break;
            }
        }
        while points.len() < 4 {
            let range = if sea {
                1..points.len().saturating_sub(2)
            } else {
                0..points.len() - 1
            };
            let at = range.max_by_key(|&i| (length(points[i], points[i + 1]), Reverse(i)))?;
            let (a, b) = (points[at], points[at + 1]);
            points.insert(at + 1, ((a.0 + b.0) / 2, (a.1 + b.1) / 2));
        }
        if points.len() > MOST_POINTS || polyline(&points) > most {
            return None;
        }
        Some(flat(&points))
    }
}

fn flat(points: &[(i32, i32)]) -> Vec<u16> {
    points
        .iter()
        .flat_map(|p| [p.0.rem_euclid(WIDTH as i32) as u16, p.1 as u16])
        .collect()
}

/// Start, middle and end, without repeats or points on a straight stretch.
fn assemble(ends: ((i32, i32), (i32, i32)), middle: Vec<(i32, i32)>) -> Vec<(i32, i32)> {
    let mut points = vec![ends.0];
    for p in middle.into_iter().chain([ends.1]) {
        if points.last() == Some(&p) {
            continue;
        }
        while points.len() >= 2 {
            let (a, b) = (points[points.len() - 2], points[points.len() - 1]);
            let cross = (b.0 - a.0) * (p.1 - b.1) - (b.1 - a.1) * (p.0 - b.0);
            let dot = (b.0 - a.0) * (p.0 - b.0) + (b.1 - a.1) * (p.1 - b.1);
            if cross == 0 && dot > 0 {
                points.pop();
            } else {
                break;
            }
        }
        points.push(p);
    }
    points
}

/// Start, one or two bends to the side, end.
fn arc(a: (u16, u16), b: (u16, u16), side: f64) -> Vec<u16> {
    let (ax, ay, bx, by) = (
        f64::from(a.0),
        f64::from(a.1),
        f64::from(b.0),
        f64::from(b.1),
    );
    let (dx, dy) = (across(ax, bx), by - ay);
    let len = (dx * dx + dy * dy).sqrt().max(1.0);
    let (nx, ny) = (-dy / len * len / 6.0 * side, dx / len * len / 6.0 * side);
    let bend = |t: f64| {
        let x = (ax + dx * t + nx).rem_euclid(f64::from(WIDTH));
        let y = (ay + dy * t + ny).clamp(0.0, f64::from(HEIGHT) - 1.0);
        [(x as u16).min(WIDTH as u16 - 1), y as u16]
    };
    [[a.0, a.1], bend(1.0 / 3.0), bend(2.0 / 3.0), [b.0, b.1]].concat()
}

#[derive(Clone, Default)]
struct Meta {
    traffic_year: i32,
    length: u32,
}

#[derive(Clone, Default)]
struct CivRoutes {
    open: u8,
    foreign: u8,
    container: u8,
    peak: u8,
    peak_year: i32,
    shock_until: i32,
}

/// A toll station and border post on the roads between two realms.
#[derive(Clone, Default)]
struct Post {
    /// The realm that keeps the post and takes the toll.
    keeper: u16,
    /// Toll in steps, 0 to `TOLL_STEPS`.
    toll: u8,
    /// Year the toll last changed.
    since: i32,
    /// Year the border last closed, for the slow return of trade after war.
    closed: i32,
    /// Whether the border is shut right now.
    shut: bool,
    /// Whether its closure was told, so the reopening can be told too.
    told_closed: bool,
}

#[derive(Clone, Copy, PartialEq)]
enum Why {
    Gone,
    Trade,
    War,
}

struct Want {
    worth: u32,
    kind: u8,
    a: u16,
    b: u16,
    most: u32,
}

pub struct RouteState {
    /// Indexed by id. Slot 0 is a placeholder.
    pub routes: Vec<Route>,
    meta: Vec<Meta>,
    civs: Vec<CivRoutes>,
    /// Ids of open routes, in id order. Follows from `routes`.
    live: Vec<u16>,
    /// When a route of this pair and kind last closed.
    closed: BTreeMap<(u16, u16, u8), i32>,
    /// When a search for this pair and kind last found nothing.
    failed: BTreeMap<(u16, u16, u8), i32>,
    /// When a war last cut a route between two civs was told about.
    cut_told: BTreeMap<(u16, u16), i32>,
    linked: BTreeSet<(u16, u16)>,
    rail_told: BTreeSet<u16>,
    /// Civs already told that their sea lanes carry containers.
    container_told: BTreeSet<u16>,
    /// Toll posts by frontier, lower civ id first.
    posts: BTreeMap<(u16, u16), Post>,
    /// Stories told about posts: toll raises, border closures, reopenings.
    post_stories: [u8; 3],
    firsts: u8,
    longest: u32,
    /// Events told: links, colonies, rails, cuts, long roads.
    told: [u8; 5],
    searches: u8,
    grid: Option<Grid>,
}

impl Default for RouteState {
    fn default() -> Self {
        RouteState {
            routes: vec![Route {
                id: 0,
                kind: 0,
                from: 0,
                to: 0,
                points: Vec::new(),
                traffic: 0,
                opened_year: 0,
                closed_year: Some(0),
            }],
            meta: vec![Meta::default()],
            civs: Vec::new(),
            live: Vec::new(),
            closed: BTreeMap::new(),
            failed: BTreeMap::new(),
            cut_told: BTreeMap::new(),
            linked: BTreeSet::new(),
            rail_told: BTreeSet::new(),
            container_told: BTreeSet::new(),
            posts: BTreeMap::new(),
            post_stories: [0; 3],
            firsts: 0,
            longest: 120,
            told: [0; 5],
            searches: 0,
            grid: None,
        }
    }
}

impl RouteState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        hash_records(&self.routes, hasher);
        for m in &self.meta {
            hasher.i32(m.traffic_year);
            hasher.u32(m.length);
        }
        for c in &self.civs {
            for v in [c.open, c.foreign, c.container, c.peak] {
                hasher.u16(v.into());
            }
            hasher.i32(c.peak_year);
            hasher.i32(c.shock_until);
        }
        for map in [&self.closed, &self.failed] {
            for (&(a, b, k), &year) in map {
                hasher.u16(a);
                hasher.u16(b);
                hasher.u16(k.into());
                hasher.i32(year);
            }
        }
        for (&(a, b), &year) in &self.cut_told {
            hasher.u16(a);
            hasher.u16(b);
            hasher.i32(year);
        }
        for &(a, b) in &self.linked {
            hasher.u16(a);
            hasher.u16(b);
        }
        for &civ in &self.rail_told {
            hasher.u16(civ);
        }
        for &civ in &self.container_told {
            hasher.u16(civ);
        }
        for (&(a, b), post) in &self.posts {
            hasher.u16(a);
            hasher.u16(b);
            hasher.u16(post.keeper);
            hasher.bytes(&[post.toll, u8::from(post.shut), u8::from(post.told_closed)]);
            hasher.i32(post.since);
            hasher.i32(post.closed);
        }
        for told in self.post_stories {
            hasher.u16(told.into());
        }
        hasher.u16(self.firsts.into());
        hasher.u32(self.longest);
        for t in self.told {
            hasher.u16(t.into());
        }
    }

    /// How many open routes this realm has to other realms.
    pub fn foreign_routes(&self, civ: u16) -> u8 {
        self.civs.get(civ as usize).map_or(0, |c| c.foreign)
    }
}

/// The first variant that fits in an event, starting from `pick`.
fn fit(variants: &[String], pick: usize) -> String {
    if let Some(text) = (0..variants.len())
        .map(|i| &variants[(pick + i) % variants.len()])
        .find(|text| text.chars().count() <= 120)
    {
        return text.clone();
    }
    let last = variants
        .last()
        .map_or(String::new(), |text| text.replace('*', ""));
    if last.chars().count() <= 120 {
        return last;
    }
    let mut short: String = last.chars().take(119).collect();
    if !short.ends_with('.') {
        short.push('.');
    }
    short
}

fn allowed(kind: u8, status_now: u8) -> bool {
    match kind {
        route_kind::AIR => status_now != status::WAR && status_now != status::RIVAL,
        _ => status_now == status::TRADE || status_now == status::ALLIED,
    }
}

fn noun(kind: u8) -> &'static str {
    match kind {
        route_kind::CARAVAN => "caravan road",
        route_kind::SEA => "sea lane",
        route_kind::RAIL => "railway",
        route_kind::HIGHWAY => "highway",
        _ => "air route",
    }
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_routes(&mut self) {
        self.routes.grid = Some(Grid::build(&self.world, &[]));
    }

    /// Rebuilds the road grid after a bridge opens or falls, so its crossing is cheap.
    pub(crate) fn bridges_changed(&mut self) {
        let bridged = self.works.bridged_regions().to_vec();
        self.routes.grid = Some(Grid::build(&self.world, &bridged));
    }

    /// Runs every year.
    pub fn keep_routes(&mut self) {
        self.routes.searches = 0;
        self.close_routes();
        self.keep_tolls();
        if self.furthest >= age::ANCIENT {
            for civ in self.realms() {
                if self.civ(civ).age >= age::ANCIENT
                    && (self.year + i32::from(civ)) % CHECK_EVERY == 0
                {
                    self.check_civ(civ);
                }
            }
            if self.year % 5 == 0 && self.furthest >= age::MODERN {
                self.open_air();
            }
        }
        if self.year % 100 == 0 {
            let year = self.year;
            self.routes.failed.retain(|_, &mut at| year - at < 120);
            self.routes.closed.retain(|_, &mut at| year - at < 120);
        }
        self.count_routes();
    }

    pub fn routes_effect(&self, civ: u16) -> Effect {
        let Some(mine) = self.routes.civs.get(civ as usize) else {
            return Effect::NONE;
        };
        let links = f64::from(mine.foreign);
        let containers = f64::from(mine.container);
        // Tolls pay the realm that keeps the post and cost the one whose traders pass.
        let (mut kept, mut paid) = (0.0, 0.0);
        for (&(a, b), post) in &self.routes.posts {
            if post.toll == 0 || post.shut {
                continue;
            }
            if post.keeper == civ {
                kept += f64::from(post.toll);
            } else if a == civ || b == civ {
                paid += f64::from(post.toll);
            }
        }
        let net = (0.01 * kept - 0.01 * paid).clamp(-0.03, 0.03);
        Effect {
            stability: if self.year < mine.shock_until {
                -0.08
            } else {
                0.0
            } - 0.004 * paid,
            wealth: (1.0 + (0.04 * links).min(0.2) + (0.02 * containers).min(0.06)) * (1.0 + net),
            learning: 1.0 + (0.016 * links).min(0.08),
            ..Effect::NONE
        }
    }

    // ---- Closing and keeping ----

    fn spot(&self, settlement: u16) -> (u16, u16) {
        let land = &self.world.regions[self.settlements[settlement as usize].region as usize];
        (land.x, land.y)
    }

    fn landmass(&self, settlement: u16) -> u16 {
        self.world.regions[self.settlements[settlement as usize].region as usize].landmass
    }

    fn verdict(&self, route: &Route) -> Option<Why> {
        let (a, b) = (
            &self.settlements[route.from as usize],
            &self.settlements[route.to as usize],
        );
        if a.ended.is_some() || b.ended.is_some() {
            return Some(Why::Gone);
        }
        let dead = |c: u16| !self.is_alive(c) || self.civ(c).stage == stage::TRIBE;
        if dead(a.civ) || dead(b.civ) {
            return Some(Why::Gone);
        }
        let kin = a.civ == b.civ
            || self.civ(a.civ).overlord == b.civ
            || self.civ(b.civ).overlord == a.civ;
        match self.status_between(a.civ, b.civ) {
            _ if kin => None,
            status::WAR => Some(Why::War),
            now if !allowed(route.kind, now) => Some(Why::Trade),
            _ => None,
        }
    }

    /// Closes a route for good reasons of the land, such as a failed well.
    pub fn shut_route(&mut self, id: u16) {
        self.close_route(id);
    }

    fn close_route(&mut self, id: u16) {
        let year = self.year;
        let route = &mut self.routes.routes[id as usize];
        route.closed_year = Some(year);
        let (a, b) = pair(route.from, route.to);
        let key = (a, b, route.kind);
        self.routes.live.retain(|&other| other != id);
        self.routes.closed.insert(key, year);
    }

    fn close_routes(&mut self) {
        let mut cut = Vec::new();
        for id in self.routes.live.clone() {
            let route = self.routes.routes[id as usize].clone();
            match self.verdict(&route) {
                Some(why) => {
                    self.close_route(id);
                    if why == Why::War {
                        cut.push(id);
                    }
                }
                None => {
                    self.adjust_traffic(id);
                    self.tell_container(&route, id);
                }
            }
        }
        for id in cut {
            self.tell_cut(id);
        }
    }

    /// Moves traffic one step towards what the towns deserve, rarely.
    fn adjust_traffic(&mut self, id: u16) {
        let route = &self.routes.routes[id as usize];
        if self.year - self.routes.meta[id as usize].traffic_year < TRAFFIC_EVERY {
            return;
        }
        let aim = self.traffic_of(route.kind, route.from, route.to);
        let now = route.traffic;
        if aim != now {
            let next = if aim > now { now + 1 } else { now - 1 };
            self.routes.routes[id as usize].traffic = next;
            self.routes.meta[id as usize].traffic_year = self.year;
        }
    }

    // ---- Tolls and borders ----

    /// Posts tolls on the great roads, and shuts borders when war comes.
    fn keep_tolls(&mut self) {
        let year = self.year;
        let dead: Vec<(u16, u16)> = self
            .routes
            .posts
            .keys()
            .copied()
            .filter(|&(a, b)| !self.is_alive(a) || !self.is_alive(b))
            .collect();
        for key in dead {
            self.routes.posts.remove(&key);
        }
        // The busiest land road over each frontier.
        let mut busy: BTreeMap<(u16, u16), u8> = BTreeMap::new();
        for &id in &self.routes.live {
            let route = &self.routes.routes[id as usize];
            if !matches!(
                route.kind,
                route_kind::CARAVAN | route_kind::RAIL | route_kind::HIGHWAY
            ) {
                continue;
            }
            let (a, b) = (
                self.settlements[route.from as usize].civ,
                self.settlements[route.to as usize].civ,
            );
            if a == 0 || b == 0 || a == b {
                continue;
            }
            let best = busy.entry(pair(a, b)).or_insert(0);
            *best = (*best).max(route.traffic);
        }
        // A realm worth taxing for keeps a post on a busy frontier.
        for (&key, &traffic) in &busy {
            if traffic < TOLL_TRAFFIC
                || self.routes.posts.contains_key(&key)
                || self.civ(key.0).age < age::MEDIEVAL
                || self.civ(key.1).age < age::MEDIEVAL
            {
                continue;
            }
            let keeper = self.toll_keeper(key.0, key.1);
            if keeper == 0 {
                continue;
            }
            self.routes.posts.insert(
                key,
                Post {
                    keeper,
                    since: year,
                    ..Post::default()
                },
            );
        }
        let keys: Vec<(u16, u16)> = self.routes.posts.keys().copied().collect();
        let mut told = 0;
        for key in keys {
            let (a, b) = key;
            let mut post = self.routes.posts[&key].clone();
            let at_war = self.status_between(a, b) == status::WAR;
            let mut changed = false;
            if at_war && !post.shut {
                post.shut = true;
                post.closed = year;
                changed = true;
                if told < 2 && self.routes.post_stories[1] < POST_STORIES[1] {
                    self.routes.post_stories[1] += 1;
                    told += 1;
                    post.told_closed = true;
                    self.tell_border(a, b, false);
                }
            } else if !at_war && post.shut {
                post.shut = false;
                changed = true;
                if post.told_closed && told < 2 && self.routes.post_stories[2] < POST_STORIES[2] {
                    self.routes.post_stories[2] += 1;
                    told += 1;
                    post.told_closed = false;
                    self.tell_border(a, b, true);
                }
            }
            // Each post waits its turn, spread by id, and only busy roads are worth more.
            let quiet = TOLL_QUIET + 20 * i32::from(post.toll) + i32::from((a * 7 + b * 3) % 40);
            if !at_war
                && post.toll < TOLL_STEPS
                && busy.get(&key).is_some_and(|&t| t >= TOLL_TRAFFIC)
                && self.civ(post.keeper).age >= age::MEDIEVAL
                && year - post.since >= quiet
                && told < 2
                && self.routes.post_stories[0] < POST_STORIES[0]
            {
                post.toll += 1;
                post.since = year;
                self.routes.post_stories[0] += 1;
                told += 1;
                self.tell_toll(a, b, post.keeper, post.toll);
                changed = true;
            }
            if changed {
                self.routes.posts.insert(key, post);
            }
        }
    }

    /// Which realm keeps a frontier post: the stronger one, or the lower id on a tie.
    fn toll_keeper(&self, a: u16, b: u16) -> u16 {
        let realm = |id: u16| self.is_alive(id) && self.civ(id).stage > stage::TRIBE;
        if !realm(a) || !realm(b) {
            return 0;
        }
        let rank = |id: u16| {
            let civ = self.civ(id);
            (civ.stage, civ.knowledge, civ.wealth)
        };
        if rank(b) > rank(a) { b } else { a }
    }

    /// Where a realm's post stands: its capital if it still has one, else its home.
    fn toll_region(&self, civ: u16) -> u16 {
        let capital = self.civ(civ).capital;
        if capital != 0 && self.settlements[capital as usize].ended.is_none() {
            self.settlements[capital as usize].region
        } else {
            self.civ(civ).home
        }
    }

    /// A sea lane whose ports both belong to modern or later realms.
    fn container_route(&self, kind: u8, a: u16, b: u16) -> bool {
        kind == route_kind::SEA
            && [a, b]
                .iter()
                .all(|&s| self.civ(self.settlements[s as usize].civ).age >= age::MODERN)
    }

    fn traffic_of(&self, kind: u8, a: u16, b: u16) -> u8 {
        let (sa, sb) = (&self.settlements[a as usize], &self.settlements[b as usize]);
        let wealth = (self.civ(sa.civ).wealth + self.civ(sb.civ).wealth) / 2.0;
        let band = u8::from(wealth >= 30.0) + u8::from(wealth >= 300.0);
        let containers = u8::from(self.container_route(kind, a, b));
        let mut traffic = (1 + (sa.size + sb.size) / 5 + band + containers).clamp(1, 5);
        // A dear toll sends some traders around the post, or keeps them home.
        if sa.civ != sb.civ
            && self
                .routes
                .posts
                .get(&pair(sa.civ, sb.civ))
                .is_some_and(|post| post.toll >= 2 && !post.shut)
        {
            traffic = traffic.saturating_sub(1).max(1);
        }
        traffic
    }

    fn worth(&self, a: u16, b: u16) -> u32 {
        let (sa, sb) = (&self.settlements[a as usize], &self.settlements[b as usize]);
        10 * u32::from(sa.size + sb.size)
    }

    fn count_routes(&mut self) {
        let year = self.year;
        let mut stats = std::mem::take(&mut self.routes.civs);
        stats.resize(self.civs.len(), CivRoutes::default());
        for s in &mut stats {
            s.open = 0;
            s.foreign = 0;
            s.container = 0;
        }
        for &id in &self.routes.live {
            let route = &self.routes.routes[id as usize];
            let (a, b) = (
                self.settlements[route.from as usize].civ as usize,
                self.settlements[route.to as usize].civ as usize,
            );
            let container = self.container_route(route.kind, route.from, route.to);
            stats[a].open = stats[a].open.saturating_add(1);
            if a != b {
                stats[b].open = stats[b].open.saturating_add(1);
                stats[a].foreign = stats[a].foreign.saturating_add(1);
                stats[b].foreign = stats[b].foreign.saturating_add(1);
            }
            if container {
                stats[a].container = stats[a].container.saturating_add(1);
                if a != b {
                    stats[b].container = stats[b].container.saturating_add(1);
                }
            }
        }
        for &civ in &self.alive {
            let s = &mut stats[civ as usize];
            if s.open >= s.peak || year - s.peak_year > 10 {
                (s.peak, s.peak_year) = (s.open, year);
            } else if s.peak >= 4 && s.open * 2 <= s.peak && year >= s.shock_until {
                s.shock_until = year + 6;
                (s.peak, s.peak_year) = (s.open, year);
            }
        }
        self.routes.civs = stats;
    }

    // ---- Opening ----

    fn open_between(&self, a: u16, b: u16, kinds: &[u8]) -> bool {
        let key = pair(a, b);
        self.routes.live.iter().any(|&id| {
            let r = &self.routes.routes[id as usize];
            pair(r.from, r.to) == key && kinds.contains(&r.kind)
        })
    }

    fn blocked(&self, kind: u8, a: u16, b: u16) -> bool {
        let (lo, hi) = pair(a, b);
        if self
            .routes
            .closed
            .get(&(lo, hi, kind))
            .is_some_and(|&at| self.year - at < COOLING)
        {
            return true;
        }
        // A border post shut by war keeps the road quiet a while longer.
        if let Some(post) = self.routes.posts.get(&(lo, hi))
            && post.closed != 0
            && self.year - post.closed < COOLING + 6
        {
            return true;
        }
        let kinds: &[u8] = match kind {
            route_kind::CARAVAN | route_kind::SEA => &[
                route_kind::CARAVAN,
                route_kind::SEA,
                route_kind::RAIL,
                route_kind::HIGHWAY,
            ],
            route_kind::RAIL => &[route_kind::RAIL, route_kind::HIGHWAY],
            other => &[other],
        };
        self.open_between(a, b, kinds)
    }

    fn failed_lately(&self, kind: u8, a: u16, b: u16) -> bool {
        let (lo, hi) = pair(a, b);
        self.routes
            .failed
            .get(&(lo, hi, kind))
            .is_some_and(|&at| self.year - at < 60)
    }

    /// Ranked settlements of a civ: capital first, then by size and people.
    fn ranked_towns(&self, civ: u16) -> Vec<u16> {
        let capital = self.civ(civ).capital;
        let mut towns = self.settlements_of(civ);
        towns.sort_by_key(|&id| {
            let s = &self.settlements[id as usize];
            (
                id != capital,
                Reverse(s.size),
                Reverse(self.people_rounded[s.region as usize]),
                id,
            )
        });
        towns
    }

    fn near_coast(&self, settlement: u16) -> bool {
        let land = &self.world.regions[self.settlements[settlement as usize].region as usize];
        land.coast
            || land
                .neighbors
                .iter()
                .any(|&n| self.world.regions[n as usize].coast)
    }

    /// Land if a road is short enough, else sea if both are by the coast.
    fn pick_kind(&self, a: u16, b: u16, land_kind: u8, colony: bool) -> Option<(u8, u32)> {
        let d = length(
            (i32::from(self.spot(a).0), i32::from(self.spot(a).1)),
            (i32::from(self.spot(b).0), i32::from(self.spot(b).1)),
        );
        let reach = if land_kind == route_kind::RAIL {
            340
        } else {
            260
        };
        let crossable =
            land_kind != route_kind::CARAVAN || self.desert_crossing_ok(self.spot(a), self.spot(b));
        if self.landmass(a) == self.landmass(b)
            && d < reach
            && crossable
            && !self.failed_lately(land_kind, a, b)
        {
            return Some((land_kind, reach));
        }
        let sails = [a, b]
            .iter()
            .any(|&s| self.civ(self.settlements[s as usize].civ).age >= age::SAIL);
        let coastal = colony || (self.near_coast(a) && self.near_coast(b));
        if coastal && (colony || sails || d <= 200) && !self.failed_lately(route_kind::SEA, a, b) {
            let most = if colony || sails { u32::MAX } else { 230 };
            return Some((route_kind::SEA, most));
        }
        None
    }

    fn wants(&self, civ: u16) -> Vec<Want> {
        let towns = self.ranked_towns(civ);
        let Some(&hub) = towns.first() else {
            return Vec::new();
        };
        let mut wants = Vec::new();
        let mut add = |this: &History, a: u16, b: u16, land_kind: u8, colony: bool| {
            if let Some((kind, most)) = this.pick_kind(a, b, land_kind, colony) {
                let boost = if colony { 40 } else { 0 };
                wants.push(Want {
                    worth: this.worth(a, b) + boost,
                    kind,
                    a,
                    b,
                    most,
                });
            }
        };
        let industrial = self.civ(civ).age >= age::INDUSTRIAL;
        let others = towns.len() - 1;
        let count = if industrial {
            towns.len().clamp(3, 6) - 1
        } else {
            1 + usize::from(others >= 4) + usize::from(others >= 7)
        };
        let land_kind = if industrial {
            route_kind::RAIL
        } else {
            route_kind::CARAVAN
        };
        for &t in towns.iter().skip(1).take(count.min(others)) {
            if self.settlements[t as usize].size >= size::VILLAGE {
                add(self, hub, t, land_kind, false);
            }
        }
        for &t in towns.iter().skip(1).take(8) {
            if self.landmass(t) != self.landmass(hub) {
                add(self, hub, t, route_kind::CARAVAN, true);
            }
        }
        for other in self.realms() {
            let ally = matches!(
                self.status_between(civ, other),
                status::TRADE | status::ALLIED
            );
            let theirs = self.civ(other).capital;
            if other != civ
                && ally
                && self.civ(other).age >= age::ANCIENT
                && theirs != 0
                && self.settlements[theirs as usize].ended.is_none()
            {
                add(self, hub, theirs, route_kind::CARAVAN, false);
            }
        }
        wants.sort_by_key(|w| (Reverse(w.worth), w.a, w.b, w.kind));
        wants
    }

    fn check_civ(&mut self, civ: u16) {
        self.add_highways(civ);
        for want in self.wants(civ) {
            if self.routes.searches >= SEARCHES_PER_TICK {
                break;
            }
            self.try_open(&want);
        }
        self.retire_caravans(civ);
    }

    /// Room for a route of this worth: Some(None) if free, Some(Some(id)) if
    /// an old, poor route should go, None if there is no room.
    fn room(&self, worth: u32) -> Option<Option<u16>> {
        if self.routes.live.len() < MOST_OPEN {
            return Some(None);
        }
        let poor = self
            .routes
            .live
            .iter()
            .copied()
            .filter(|&id| self.year - self.routes.routes[id as usize].opened_year >= 30)
            .min_by_key(|&id| {
                let r = &self.routes.routes[id as usize];
                (self.worth(r.from, r.to), Reverse(id))
            })?;
        let r = &self.routes.routes[poor as usize];
        (self.worth(r.from, r.to) * 3 / 2 < worth).then_some(Some(poor))
    }

    fn try_open(&mut self, want: &Want) {
        if self.blocked(want.kind, want.a, want.b) {
            return;
        }
        let Some(free) = self.room(want.worth) else {
            return;
        };
        let (from, to) = (self.spot(want.a), self.spot(want.b));
        self.routes.searches += 1;
        let sea = want.kind == route_kind::SEA;
        let found = self
            .routes
            .grid
            .as_ref()
            .and_then(|grid| grid.route(sea, from, to, want.most));
        match found {
            Some(points) => {
                if let Some(old) = free {
                    self.close_route(old);
                }
                self.add_route(want.kind, want.a, want.b, points);
            }
            None => {
                let (lo, hi) = pair(want.a, want.b);
                self.routes.failed.insert((lo, hi, want.kind), self.year);
            }
        }
    }

    fn add_route(&mut self, kind: u8, a: u16, b: u16, points: Vec<u16>) {
        if matches!(
            kind,
            route_kind::CARAVAN | route_kind::RAIL | route_kind::HIGHWAY
        ) {
            self.note_bridge_crossings(&points);
        }
        let id = u16::try_from(self.routes.routes.len()).expect("ran out of route ids");
        let as_points: Vec<(i32, i32)> = points
            .chunks(2)
            .map(|p| (i32::from(p[0]), i32::from(p[1])))
            .collect();
        self.routes.routes.push(Route {
            id,
            kind,
            from: a,
            to: b,
            points,
            traffic: self.traffic_of(kind, a, b),
            opened_year: self.year,
            closed_year: None,
        });
        self.routes.meta.push(Meta {
            traffic_year: self.year,
            length: polyline(&as_points),
        });
        self.routes.live.push(id);
        if kind == route_kind::RAIL {
            self.replace_caravan(a, b);
        }
        self.tell_opening(id);
    }

    fn replace_caravan(&mut self, a: u16, b: u16) {
        let key = pair(a, b);
        let old: Vec<u16> = self
            .routes
            .live
            .iter()
            .copied()
            .filter(|&id| {
                let r = &self.routes.routes[id as usize];
                r.kind == route_kind::CARAVAN && pair(r.from, r.to) == key
            })
            .collect();
        for id in old {
            self.close_route(id);
        }
    }

    /// Inside a realm that has rail at both ends, caravans are done.
    fn retire_caravans(&mut self, civ: u16) {
        if self.civ(civ).age < age::INDUSTRIAL {
            return;
        }
        let railed: BTreeSet<u16> = self
            .routes
            .live
            .iter()
            .map(|&id| &self.routes.routes[id as usize])
            .filter(|r| r.kind == route_kind::RAIL)
            .flat_map(|r| [r.from, r.to])
            .collect();
        let old: Vec<u16> = self
            .routes
            .live
            .iter()
            .copied()
            .filter(|&id| {
                let r = &self.routes.routes[id as usize];
                r.kind == route_kind::CARAVAN
                    && self.settlements[r.from as usize].civ == civ
                    && self.settlements[r.to as usize].civ == civ
                    && railed.contains(&r.from)
                    && railed.contains(&r.to)
            })
            .collect();
        for id in old {
            self.close_route(id);
        }
    }

    /// Highways run next to some rail, and take the place of a few.
    fn add_highways(&mut self, civ: u16) {
        if self.civ(civ).age < age::MODERN {
            return;
        }
        let rails: Vec<Route> = self
            .routes
            .live
            .iter()
            .map(|&id| self.routes.routes[id as usize].clone())
            .filter(|r| {
                r.kind == route_kind::RAIL
                    && (r.from + r.to) % 2 == 0
                    && self.settlements[r.from as usize].civ == civ
                    && self.settlements[r.to as usize].civ == civ
            })
            .collect();
        for rail in rails {
            let worth = self.worth(rail.from, rail.to);
            if self.blocked(route_kind::HIGHWAY, rail.from, rail.to)
                || self.room(worth) != Some(None)
            {
                continue;
            }
            let mut points = rail.points.clone();
            let last = points.len() - 2;
            for p in points[2..last].chunks_mut(2) {
                p[1] = (p[1] + 1).min(HEIGHT as u16 - 1);
            }
            self.add_route(route_kind::HIGHWAY, rail.from, rail.to, points);
            if (rail.from + rail.to) % 4 == 0 {
                self.close_route(rail.id);
            }
        }
    }

    /// Air lines between the capitals of the largest realms.
    fn open_air(&mut self) {
        let open = |this: &History| {
            this.routes
                .live
                .iter()
                .filter(|&&id| this.routes.routes[id as usize].kind == route_kind::AIR)
                .count()
        };
        let mut big: Vec<(Reverse<u32>, u16, u16)> = self
            .realms()
            .into_iter()
            .filter(|&c| self.civ(c).age >= age::MODERN)
            .filter_map(|c| {
                let cap = self.civ(c).capital;
                let alive = cap != 0 && self.settlements[cap as usize].ended.is_none();
                alive.then(|| (Reverse(self.civ(c).population as u32), c, cap))
            })
            .collect();
        big.sort();
        big.truncate(8);
        let mut pairs = Vec::new();
        for (i, x) in big.iter().enumerate() {
            for y in &big[i + 1..] {
                pairs.push((Reverse(x.0.0 + y.0.0), x.2, y.2, x.1, y.1));
            }
        }
        pairs.sort();
        let mut opened = 0;
        for (_, a, b, ca, cb) in pairs {
            let (pa, pb) = (self.spot(a), self.spot(b));
            let far = length((pa.0.into(), pa.1.into()), (pb.0.into(), pb.1.into())) >= 70;
            let worth = self.worth(a, b);
            if opened >= 2
                || open(self) >= MOST_AIR
                || !far
                || !allowed(route_kind::AIR, self.status_between(ca, cb))
                || self.blocked(route_kind::AIR, a, b)
                || self.room(worth) != Some(None)
            {
                continue;
            }
            let side = if (a + b) % 2 == 0 { 1.0 } else { -1.0 };
            self.add_route(route_kind::AIR, a, b, arc(pa, pb, side));
            opened += 1;
        }
    }

    // ---- The story ----

    /// Tells once when a sea lane starts carrying containers between modern ports.
    fn tell_container(&mut self, route: &Route, id: u16) {
        if self.routes.container_told.len() >= 8 {
            return;
        }
        if !self.container_route(route.kind, route.from, route.to) {
            return;
        }
        let sa = &self.settlements[route.from as usize];
        let sb = &self.settlements[route.to as usize];
        let (ca, cb) = (sa.civ, sb.civ);
        let fresh = self.routes.container_told.insert(ca);
        let fresh_b = cb != ca && self.routes.container_told.insert(cb);
        if !fresh && !fresh_b {
            return;
        }
        let (ta, tb) = (format!("*{}*", sa.name), format!("*{}*", sb.name));
        let (na, nb) = (
            format!("*{}*", self.civ(ca).name),
            format!("*{}*", self.civ(cb).name),
        );
        let region = sa.region;
        let civs = if ca == cb { vec![ca] } else { vec![ca, cb] };
        let variants = if ca == cb {
            vec![
                format!("{na} began container shipping from {ta} to {tb}."),
                format!("Containers crossed the sea from {ta} to {tb} for {na}."),
                format!("Stacked boxes moved by sea from {ta} to {tb} for {na}."),
            ]
        } else {
            vec![
                format!("{na} and {nb} began container shipping between {ta} and {tb}."),
                format!("Containers crossed the sea from {ta} to {tb} for {na} and {nb}."),
                format!("{ta} and {tb} began container shipping for {na} and {nb}."),
            ]
        };
        let pick = id as usize + (self.year - START_YEAR) as usize;
        let text = fit(&variants, pick);
        self.log(event::ECONOMY, &civs, region, false, text);
        self.set_last_why(0, "steel boxes made sea freight cheap");
    }

    fn tell_opening(&mut self, id: u16) {
        let route = self.routes.routes[id as usize].clone();
        let length = self.routes.meta[id as usize].length;
        let (sa, sb) = (
            &self.settlements[route.from as usize],
            &self.settlements[route.to as usize],
        );
        let (ca, cb) = (sa.civ, sb.civ);
        let (ta, tb) = (format!("*{}*", sa.name), format!("*{}*", sb.name));
        let region = sa.region;
        let (na, nb) = (
            format!("*{}*", self.civ(ca).name),
            format!("*{}*", self.civ(cb).name),
        );
        let civs = if ca == cb { vec![ca] } else { vec![ca, cb] };
        let pick = id as usize + (self.year - START_YEAR) as usize;
        let straight = {
            let (p, q) = (self.spot(route.from), self.spot(route.to));
            length_of(p, q)
        };
        let firsts = self.routes.firsts;
        let (kind, mut major, mut epoch) = (route.kind, false, false);
        let variants: Vec<String> = if kind == route_kind::RAIL && firsts & FIRST_RAIL == 0 {
            self.routes.firsts |= FIRST_RAIL;
            (major, epoch) = (true, true);
            vec![
                format!("The world's first railway opened in {na}, from {ta} to {tb}."),
                format!("{na} laid the first railway anywhere, joining {ta} and {tb}."),
                format!("Iron rails joined {ta} and {tb}, the first railway in the world."),
            ]
        } else if kind == route_kind::SEA && firsts & FIRST_OCEAN == 0 && straight >= 70 {
            self.routes.firsts |= FIRST_OCEAN;
            (major, epoch) = (true, true);
            vec![
                format!("{na} opened the first ocean route, from {ta} to {tb}."),
                format!("Ships crossed the open water between {ta} and {tb}, a first for {na}."),
                format!("The first ocean route was sailed between {ta} and {tb}."),
            ]
        } else if kind == route_kind::HIGHWAY && firsts & FIRST_HIGHWAY == 0 {
            self.routes.firsts |= FIRST_HIGHWAY;
            major = true;
            vec![
                format!("{na} built the first highway, from {ta} to {tb}."),
                format!("The first paved highway ran from {ta} to {tb}, built by {na}."),
                format!("Cars took over the road between {ta} and {tb} in {na}."),
            ]
        } else if kind == route_kind::AIR && firsts & FIRST_AIR == 0 {
            self.routes.firsts |= FIRST_AIR;
            (major, epoch) = (true, true);
            vec![
                format!("The first air route in the world linked {ta} and {tb}."),
                format!("{na} and {nb} began the first regular flights, from {ta} to {tb}."),
                format!("Planes linked {ta} and {tb}, the first air route in the world."),
            ]
        } else if kind == route_kind::CARAVAN
            && length >= 140
            && length * 4 >= self.routes.longest * 5
            && self.routes.told[4] < 5
        {
            self.routes.longest = length;
            self.routes.told[4] += 1;
            major = length >= 200;
            vec![
                format!("{ta} and {tb} were joined by a famously long road."),
                format!("A great road now ran from {ta} to {tb}, longer than any before."),
                format!("{na} finished the longest road yet known, from {ta} to {tb}."),
            ]
        } else if kind == route_kind::RAIL
            && self.routes.rail_told.insert(ca)
            && self.routes.told[2] < 8
        {
            self.routes.told[2] += 1;
            vec![
                format!("{na} opened its first railway, from {ta} to {tb}."),
                format!("The first trains of {na} ran between {ta} and {tb}."),
                format!("Rails reached {tb} from {ta}, the first for {na}."),
            ]
        } else if ca != cb && self.routes.linked.insert(pair(ca, cb)) && self.routes.told[0] < 14 {
            self.routes.told[0] += 1;
            let way = if kind == route_kind::AIR {
                "an air route".to_owned()
            } else {
                format!("a {}", noun(kind))
            };
            vec![
                format!("{na} and {nb} opened {way} between {ta} and {tb}."),
                format!("Traders of {na} and {nb} opened {way} from {ta} to {tb}."),
                format!("With {way}, {na} linked {ta} to {tb} of {nb}."),
            ]
        } else if ca == cb && kind == route_kind::SEA && self.routes.told[1] < 8 {
            self.routes.told[1] += 1;
            vec![
                format!("{na} tied its colony {tb} to {ta} by sea."),
                format!("Ships of {na} began to run between {ta} and the colony of {tb}."),
                format!("{na} opened a sea lane to the far colony of {tb}."),
            ]
        } else {
            return;
        };
        let text = fit(&variants, pick);
        let event = self.log(event::ECONOMY, &civs, region, major, text);
        self.set_last_why(
            0,
            match kind {
                route_kind::AIR => "planes made far towns close",
                route_kind::RAIL => "steam engines and iron rails",
                route_kind::CARAVAN => "caravans could cross the land",
                route_kind::SEA => "ships could cross the sea",
                _ => "trade between the towns grew",
            },
        );
        if epoch {
            self.mark_epoch(event);
        }
    }

    fn tell_cut(&mut self, id: u16) {
        let route = self.routes.routes[id as usize].clone();
        let (sa, sb) = (
            &self.settlements[route.from as usize],
            &self.settlements[route.to as usize],
        );
        let (ca, cb) = (sa.civ, sb.civ);
        let key = pair(ca, cb);
        let fresh = self
            .routes
            .cut_told
            .get(&key)
            .is_none_or(|&at| self.year - at >= 25);
        // Wars cut roads all the time; only now and then is it worth a line.
        let lately = self.routes.cut_told.values().max();
        let quiet = lately.is_some_and(|&at| self.year - at < 180);
        if !fresh || quiet || self.routes.told[3] >= 20 {
            return;
        }
        self.routes.told[3] += 1;
        self.routes.cut_told.insert(key, self.year);
        let (ta, tb, region) = (
            format!("*{}*", sa.name),
            format!("*{}*", sb.name),
            sa.region,
        );
        let (na, nb) = (
            format!("*{}*", self.civ(ca).name),
            format!("*{}*", self.civ(cb).name),
        );
        let way = noun(route.kind);
        let variants = [
            format!("War between {na} and {nb} cut the {way} from {ta} to {tb}."),
            format!("The {way} between {ta} and {tb} was cut when {na} and {nb} went to war."),
            format!("{ta} and {tb} lost their {way} to the war of {na} and {nb}."),
            format!("The war cut the {way} from {ta} to {tb}."),
        ];
        let text = fit(&variants, id as usize);
        self.log(event::ECONOMY, &[ca, cb], region, false, text);
        self.set_last_why(0, "war between the two realms");
    }

    /// Tells of a toll set or raised on a frontier.
    fn tell_toll(&mut self, a: u16, b: u16, keeper: u16, toll: u8) {
        let payer = if keeper == a { b } else { a };
        let (na, nb) = (
            format!("*{}*", self.civ(keeper).name),
            format!("*{}*", self.civ(payer).name),
        );
        let region = self.toll_region(keeper);
        let variants: Vec<String> = if toll == 1 {
            vec![
                format!("{na} set a toll on the road to {nb}, and every cart paid."),
                format!("Border posts of {na} began to charge the traders of {nb}."),
                format!("{na} taxed the caravans bound for {nb} at its frontier."),
                format!("A toll station rose on the road between {na} and {nb}."),
            ]
        } else {
            vec![
                format!("{na} raised the toll on {nb} again, and merchants grumbled."),
                format!("The border post of {na} grew dearer for the traders of {nb}."),
                format!("Caravans to {nb} paid more at the border of {na}."),
                format!("{na} raised its frontier toll, and goods from {nb} cost more."),
            ]
        };
        let pick = (self.year.rem_euclid(variants.len() as i32) as usize + usize::from(keeper))
            % variants.len();
        let text = variants[pick].clone();
        self.log(
            event::ECONOMY,
            &[keeper, payer],
            region,
            toll == TOLL_STEPS,
            text,
        );
    }

    /// Tells of a border shutting for war, or opening again.
    fn tell_border(&mut self, a: u16, b: u16, open: bool) {
        let (na, nb) = (
            format!("*{}*", self.civ(a).name),
            format!("*{}*", self.civ(b).name),
        );
        let region = self.toll_region(a);
        let variants: Vec<String> = if open {
            vec![
                format!("{na} and {nb} reopened their border, and the tolls resumed."),
                format!("The frontier between {na} and {nb} opened again after the war."),
                format!("Traders crossed again between {na} and {nb} as the border reopened."),
                format!("Peace reopened the road between {na} and {nb}."),
            ]
        } else {
            vec![
                format!("{na} closed the border with {nb} when war came."),
                format!("The border posts between {na} and {nb} shut, and the roads emptied."),
                format!("War shut the road between {na} and {nb} at the frontier posts."),
                format!("{na} barred the frontier to {nb}, and no caravan passed."),
            ]
        };
        let pick = (self.year.rem_euclid(variants.len() as i32) as usize + usize::from(a))
            % variants.len();
        let text = variants[pick].clone();
        self.log(event::DIPLOMACY, &[a, b], region, false, text);
    }
}

fn length_of(a: (u16, u16), b: (u16, u16)) -> u32 {
    length((a.0.into(), a.1.into()), (b.0.into(), b.1.into()))
}

#[cfg(test)]
mod tests {
    use crate::{
        Sim,
        contract::{route_kind, stage},
        diplomacy::pair,
    };

    /// A bridge makes the nodes where its river runs cheaper, and nowhere else.
    #[test]
    fn bridges_lower_the_crossing_cost() {
        let sim = Sim::new(42);
        let h = &sim.history;
        let regions = &h.world.regions;
        let mut wet = vec![false; regions.len()];
        for i in 0..h.world.flags.len() {
            if h.world.flags[i] & super::FLAG_RIVER != 0 {
                wet[h.world.cell_region[i] as usize] = true;
            }
        }
        let river = (1..regions.len()).find(|&r| wet[r]).unwrap() as u16;
        let dry = (1..regions.len()).find(|&r| !wet[r]).unwrap() as u16;
        let plain = super::Grid::build(&h.world, &[]);
        let bridged = super::Grid::build(&h.world, &[river]);
        let lower = plain
            .land
            .iter()
            .zip(&bridged.land)
            .filter(|(a, b)| b < a)
            .count();
        let higher = plain
            .land
            .iter()
            .zip(&bridged.land)
            .filter(|(a, b)| b > a)
            .count();
        assert!(lower > 0, "no crossing got cheaper");
        assert_eq!(higher, 0, "a bridge made a way dearer");
        assert_eq!(plain.sea, bridged.sea, "a bridge changed the sea");
        let elsewhere = super::Grid::build(&h.world, &[dry]);
        assert_eq!(plain.land, elsewhere.land, "a dry region changed a way");
    }

    #[test]
    fn a_sea_step_against_the_current_costs_more() {
        let grid = super::Grid {
            land: vec![0; super::NODES],
            sea: vec![8; super::NODES],
            flow: vec![(1.0, 0.0); super::NODES],
        };
        assert_eq!(grid.against(0, 1, 0, false), 0.0);
        assert_eq!(grid.against(0, -1, 0, false), 1.0);
        assert_eq!(grid.against(0, 0, 1, false), 0.0);
        assert_eq!(grid.against(0, 0, -1, false), 0.0);
        let north = super::Grid {
            flow: vec![(0.0, 1.0); super::NODES],
            ..grid
        };
        // North is up the map, so a step north goes with a northward current.
        assert_eq!(north.against(0, 0, -1, false), 0.0);
        assert_eq!(north.against(0, 0, 1, false), 1.0);
    }

    /// Sea routes stay on water between their first and last point.
    #[test]
    fn sea_routes_stay_on_water() {
        let mut seen = 0;
        for seed in [3, 42, 77] {
            let mut sim = Sim::new(seed);
            for _ in 0..4_800 {
                sim.tick();
            }
            let h = &sim.history;
            for r in h.routes.routes.iter().filter(|r| r.kind == route_kind::SEA) {
                seen += 1;
                let p: Vec<i32> = r.points.iter().map(|&v| i32::from(v)).collect();
                let n = p.len() / 2;
                let wet = |x: i32, y: i32| h.world.biome[(y * 960 + x) as usize] <= 1;
                for i in 1..n - 1 {
                    assert!(wet(p[2 * i], p[2 * i + 1]), "seed {seed}: bend on land");
                }
                for i in 1..n.saturating_sub(2) {
                    let (ax, ay, by) = (p[2 * i], p[2 * i + 1], p[2 * i + 3]);
                    let bx = ax + super::across(ax.into(), p[2 * i + 2].into()) as i32;
                    for s in 0..=16 {
                        let x = (ax + (bx - ax) * s / 16).rem_euclid(960);
                        let y = ay + (by - ay) * s / 16;
                        assert!(wet(x, y), "seed {seed}: sea route over land at {x},{y}");
                    }
                }
            }
        }
        assert!(seen > 0, "no sea routes at all");
    }

    /// Posts stand between two living realms, and a toll pays its keeper,
    /// costs the other realm and leaves the road quieter.
    #[test]
    fn tolls_stand_on_frontiers_and_shift_wealth() {
        let mut sim = Sim::new(42);
        let (mut richer, mut poorer, mut quieter) = (0, 0, 0);
        for _ in 0..5_500 {
            sim.tick();
            let keys: Vec<(u16, u16)> = {
                let h = &sim.history;
                for (&(a, b), post) in &h.routes.posts {
                    assert!(a < b, "post key out of order");
                    // A realm that died later in this year is pruned next year.
                    let gone = |id: u16| !h.is_alive(id) && h.civ(id).ended != Some(h.year);
                    assert!(!gone(a) && !gone(b), "post of the dead");
                    assert!(
                        h.civ(a).stage > stage::TRIBE && h.civ(b).stage > stage::TRIBE,
                        "post in the land of a tribe"
                    );
                    assert!(
                        post.keeper == a || post.keeper == b,
                        "post kept by a stranger"
                    );
                    assert!(post.toll <= super::TOLL_STEPS);
                }
                h.routes
                    .posts
                    .iter()
                    .filter(|(_, post)| post.toll >= 2 && !post.shut)
                    .map(|(&key, _)| key)
                    .collect()
            };
            for key in keys {
                let h = &sim.history;
                let (toll, keeper) = (h.routes.posts[&key].toll, h.routes.posts[&key].keeper);
                let payer = if keeper == key.0 { key.1 } else { key.0 };
                let Some((kind, from, to)) = h.routes.live.iter().find_map(|&id| {
                    let route = &h.routes.routes[id as usize];
                    (matches!(
                        route.kind,
                        route_kind::CARAVAN | route_kind::RAIL | route_kind::HIGHWAY
                    ) && pair(
                        h.settlements[route.from as usize].civ,
                        h.settlements[route.to as usize].civ,
                    ) == key)
                        .then_some((route.kind, route.from, route.to))
                }) else {
                    continue;
                };
                sim.history.routes.posts.get_mut(&key).unwrap().toll = 0;
                let (kept_before, paid_before, busy_before) = (
                    sim.history.routes_effect(keeper).wealth,
                    sim.history.routes_effect(payer).wealth,
                    sim.history.traffic_of(kind, from, to),
                );
                sim.history.routes.posts.get_mut(&key).unwrap().toll = toll;
                let (kept, paid, busy) = (
                    sim.history.routes_effect(keeper).wealth,
                    sim.history.routes_effect(payer).wealth,
                    sim.history.traffic_of(kind, from, to),
                );
                assert!(kept >= kept_before, "the keeper lost by tolling");
                assert!(paid <= paid_before, "the trader gained by paying");
                assert!(busy <= busy_before, "the tolled road was busier");
                richer += usize::from(kept > kept_before);
                poorer += usize::from(paid < paid_before);
                quieter += usize::from(busy < busy_before);
            }
        }
        assert!(richer > 0, "no toll ever paid its keeper");
        assert!(poorer > 0, "no toll ever cost the other realm");
        assert!(quieter > 0, "no toll ever emptied a road");
    }
}

impl History {
    /// 0360: counts the open routes that end at each settlement, so market towns where several
    /// routes meet can feed more people.
    pub(crate) fn count_route_hubs(&mut self) {
        let mut hubs = vec![0u8; self.settlements.len()];
        for &id in &self.routes.live {
            let route = &self.routes.routes[id as usize];
            for end in [route.from, route.to] {
                if let Some(count) = hubs.get_mut(end as usize) {
                    *count = count.saturating_add(1);
                }
            }
        }
        self.route_hubs = hubs;
    }
}

#[cfg(test)]
mod hub_tests {
    use crate::{
        history::History,
        names::Namer,
        rng::{Rng, Stream},
        worldgen::World,
    };

    /// 0360: once routes meet at a town, its region feeds more people than the same town without them.
    #[test]
    fn market_towns_feed_more() {
        let mut namer = Namer::new(Rng::new(42, Stream::Names));
        namer.world();
        let world = World::generate(&mut Rng::new(42, Stream::Terrain), &mut namer);
        let mut h = History::new(42, world, namer);
        for _ in 0..2_500 {
            h.tick();
        }
        h.count_route_hubs();
        let hub = (1..h.settlements.len())
            .find(|&s| h.route_hubs[s] >= 3 && h.settlements[s].ended.is_none());
        let Some(hub) = hub else {
            panic!("no town where three routes meet after 2,500 years");
        };
        let region = h.settlements[hub].region;
        let with = h.capacity(region);
        h.route_hubs[hub] = 0;
        let without = h.capacity(region);
        assert!(
            (with / without - 1.15).abs() < 1e-9,
            "{with} against {without}"
        );
    }
}
