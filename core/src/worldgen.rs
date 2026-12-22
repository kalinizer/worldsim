//! Builds the land: continents, climate, rivers, biomes, regions and map labels.

use std::{
    cmp::Reverse,
    collections::{BTreeSet, BinaryHeap},
};

use serde::Serialize;

use crate::{
    contract::{CELLS, HEIGHT, LabelKind, MapLabel, WIDTH, WorldSettings, biome},
    names::{CULTURES, HOMELANDS, Namer, PER_WORLD},
    noise::{Noise, mix, smooth_step},
    plates::{Crust, Plate, Plates, across},
    rng::Rng,
};

const W: usize = WIDTH as usize;
const H: usize = HEIGHT as usize;
/// Average spacing of region centers, in cells.
const REGION_SPACING: usize = 11;
/// Land smaller than this many cells sinks back into the sea.
const SMALLEST_ISLAND: usize = 12;
/// Sets how many people the world holds without changing where they live.
const PEOPLE_SCALE: f64 = 5.0;
pub const FLAG_RIVER: u8 = 1;
pub const FLAG_COAST: u8 = 2;
/// Where a river ends: the sea is no cell at all.
const SEA: u32 = u32::MAX;

/// Everything about a region that never changes.
#[derive(Clone, Debug)]
pub struct Region {
    pub name: String,
    pub x: u16,
    pub y: u16,
    pub area: u32,
    pub biome: u8,
    /// People one cell can feed with the simplest tools.
    pub fertility: f64,
    pub river: bool,
    /// The river's name, in the words of the people at its source.
    pub river_name: String,
    /// The region where that river rises, or 0. Its people chose the name.
    pub river_source: u16,
    pub coast: bool,
    pub culture: u8,
    /// How fit the ground is for volcanoes, and how often it shakes, 0 to 1.
    pub fire: f64,
    pub strain: f64,
    pub landmass: u16,
    /// Land neighbors in id order.
    pub neighbors: Vec<u16>,
    /// Coasts within reach of simple boats, in id order.
    pub sea_links: Vec<u16>,
}

pub struct World {
    pub biome: Vec<u8>,
    pub elevation: Vec<u8>,
    pub flags: Vec<u8>,
    pub cell_region: Vec<u16>,
    /// Plate id of every cell.
    pub cell_plate: Vec<u8>,
    pub plates: Vec<Plate>,
    /// Slot 0 is a placeholder for "no region".
    pub regions: Vec<Region>,
    pub labels: Vec<MapLabel>,
    /// The settings the world was made with, every field filled in.
    pub settings: WorldSettings,
}

impl World {
    /// A world with the default settings and no checks, for tests.
    #[cfg(test)]
    pub fn generate(rng: &mut Rng, namer: &mut Namer) -> World {
        World::generate_with(rng, namer, &WorldSettings::default())
    }

    /// One try at a world. `settings` must be clamped. Use `problem` to see if it is fit to play.
    pub fn generate_with(rng: &mut Rng, namer: &mut Namer, settings: &WorldSettings) -> World {
        // Nearly every first try passes. The rest are redrawn from the same stream.
        let mut shape = Shape::draw(rng, settings);
        // A chosen land share or count may make two big pieces rare, so it gets fewer tries.
        let tries = if settings.land.is_none() && settings.continents.is_none() {
            30
        } else {
            5
        };
        for _ in 0..tries {
            if shape.has_big_pieces(settings) {
                break;
            }
            shape = Shape::draw(rng, settings);
        }
        shape.finish(rng, namer)
    }

    /// Why the world is not fit to play, if it is not: too little ground to live on, one landmass
    /// holding nearly all the land when more were asked for, or no rivers.
    pub fn problem(&self) -> Option<&'static str> {
        if self.livable() < LIVABLE_SHARE * CELLS as f64 {
            return Some("too little livable land");
        }
        let land: u32 = self.regions.iter().map(|r| r.area).sum();
        let mut pieces =
            vec![0u32; self.regions.iter().map(|r| r.landmass).max().unwrap_or(0) as usize + 1];
        for region in &self.regions {
            pieces[usize::from(region.landmass)] += region.area;
        }
        let biggest = pieces.iter().skip(1).copied().max().unwrap_or(0);
        // A world that is mostly land cannot help being one piece.
        let mostly_land = self.settings.land.unwrap_or(0.0) >= 0.5;
        if self.settings.continents != Some(1)
            && !mostly_land
            && f64::from(biggest) > MOST_IN_ONE * f64::from(land)
        {
            return Some("one landmass holds most of the land");
        }
        let wet = self.regions.iter().filter(|r| r.river).count();
        let river_cells = self.flags.iter().filter(|&&f| f & FLAG_RIVER != 0).count();
        if river_cells < MIN_RIVER_CELLS || wet < MIN_RIVER_REGIONS {
            return Some("no rivers");
        }
        None
    }

    /// 0061: a one-line score of the map after generation: land share, rivers, how many land
    /// biomes appear and the livable share. For tools and the console, not for the sim.
    pub fn quality_line(&self) -> String {
        let land = self
            .biome
            .iter()
            .filter(|&&b| b > biome::OCEAN_SHALLOW)
            .count();
        let river_cells = self.flags.iter().filter(|&&f| f & FLAG_RIVER != 0).count();
        let river_regions = self.regions.iter().skip(1).filter(|r| r.river).count();
        let mut seen = [false; biome::COUNT as usize];
        for &b in &self.biome {
            if let Some(slot) = seen.get_mut(usize::from(b)) {
                *slot = true;
            }
        }
        let kinds = seen.iter().skip(2).filter(|&&s| s).count();
        let share = |n: f64| libm::round(100.0 * n / CELLS as f64);
        format!(
            "land {}%, livable {}%, {} regions, rivers {} cells in {} regions, {} of {} land biomes",
            share(land as f64),
            share(self.livable()),
            self.regions.len() - 1,
            river_cells,
            river_regions,
            kinds,
            biome::COUNT - 2
        )
    }

    /// Cells of the regions that grass, forest or jungle cover, which people can farm or herd.
    pub fn livable(&self) -> f64 {
        self.regions
            .iter()
            .skip(1)
            .filter(|r| {
                matches!(
                    r.biome,
                    biome::GRASSLAND | biome::FOREST | biome::STEPPE | biome::JUNGLE
                )
            })
            .map(|r| f64::from(r.area))
            .sum()
    }

    /// A read-only score of the finished map: land share, rivers, biome spread, livable
    /// land, landmasses and regions, with an overall 0 to 100 score for the checks.
    pub fn quality(&self) -> WorldQuality {
        let mut land = 0usize;
        let mut river_cells = 0usize;
        let mut kinds = [0usize; biome::COUNT as usize];
        for i in 0..CELLS {
            let kind = self.biome[i];
            if kind <= biome::OCEAN_SHALLOW {
                continue;
            }
            land += 1;
            kinds[usize::from(kind)] += 1;
            if self.flags[i] & FLAG_RIVER != 0 {
                river_cells += 1;
            }
        }
        let land_share = land as f64 / CELLS as f64;
        let biome_kinds = kinds.iter().filter(|&&n| n > 0).count() as u8;
        let biggest_biome = kinds.iter().copied().max().unwrap_or(0);
        // Higher means the land is spread more evenly across its biomes.
        let biome_spread = if land == 0 {
            0.0
        } else {
            1.0 - biggest_biome as f64 / land as f64
        };
        let river_regions = self.regions.iter().skip(1).filter(|r| r.river).count();
        let livable_share = self.livable() / CELLS as f64;
        let regions = self.regions.len() - 1;
        let pieces = self.regions.iter().map(|r| r.landmass).max().unwrap_or(0);
        let mut piece_area = vec![0u32; usize::from(pieces) + 1];
        for region in self.regions.iter().skip(1) {
            piece_area[usize::from(region.landmass)] += region.area;
        }
        let landmasses = piece_area.iter().skip(1).filter(|&&a| a > 0).count();
        let land_area: u32 = piece_area.iter().sum();
        let largest_landmass_share = if land_area == 0 {
            0.0
        } else {
            f64::from(piece_area.iter().copied().max().unwrap_or(0)) / f64::from(land_area)
        };

        // Each part is capped where a healthy map needs no more of it, so one excess
        // cannot hide another shortage. The parts add up to one.
        let land_score = (land_share / 0.30).min(1.0);
        let river_score = (river_cells as f64 / 500.0).min(1.0);
        let livable_score = (livable_share / 0.20).min(1.0);
        let biome_score =
            0.5 * (f64::from(biome_kinds) / 7.0).min(1.0) + 0.5 * (biome_spread / 0.65).min(1.0);
        let region_score = (regions as f64 / 1200.0).min(1.0);
        let score = 100.0
            * (0.15 * land_score
                + 0.15 * river_score
                + 0.25 * livable_score
                + 0.25 * biome_score
                + 0.20 * region_score);
        let round = |value: f64, scale: f64| (value * scale + 0.5).floor() / scale;

        WorldQuality {
            land_share: round(land_share, 1000.0),
            river_cells,
            river_regions,
            biome_kinds,
            biome_spread: round(biome_spread, 1000.0),
            livable_share: round(livable_share, 1000.0),
            landmasses,
            largest_landmass_share: round(largest_landmass_share, 1000.0),
            regions,
            score: round(score, 10.0),
        }
    }
}

/// A read-only snapshot of how fit a generated map is to play on.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct WorldQuality {
    /// Share of all cells that are land.
    pub land_share: f64,
    /// Cells crossed by a river.
    pub river_cells: usize,
    /// Regions that hold a river.
    pub river_regions: usize,
    /// How many of the eight land biomes appear.
    pub biome_kinds: u8,
    /// One minus the share of land in its most common biome; higher is more varied.
    pub biome_spread: f64,
    /// Share of all cells in regions whose main biome is livable.
    pub livable_share: f64,
    /// Connected pieces of land that kept their regions.
    pub landmasses: usize,
    /// Share of all land on the largest landmass.
    pub largest_landmass_share: f64,
    /// Number of regions on the map.
    pub regions: usize,
    /// Overall score from 0 to 100, from the measures above.
    pub score: f64,
}

/// The smallest share of the map that must be livable land.
const LIVABLE_SHARE: f64 = 0.06;
/// The most land one landmass may hold when the settings did not ask for a single one.
const MOST_IN_ONE: f64 = 0.90;
const MIN_RIVER_CELLS: usize = 300;
const MIN_RIVER_REGIONS: usize = 12;

struct Shape {
    plates: Plates,
    crust: Vec<Crust>,
    /// 0 for water, otherwise height above the sea from just over 0 to 1.
    height: Vec<f64>,
    /// 0 for water, otherwise a number per connected piece of land.
    landmass: Vec<u16>,
    landmass_cells: Vec<usize>,
    /// The settings with the seed's own choices filled in.
    settings: WorldSettings,
}

impl Shape {
    fn draw(rng: &mut Rng, asked: &WorldSettings) -> Shape {
        let mut plates = Plates::draw(rng);
        let mut crust: Vec<Crust> = (0..CELLS)
            .map(|i| plates.at((i % W) as f64, (i / W) as f64))
            .collect();
        let (coast, warp, hills, ridges, ranges) = (
            Noise::new(rng),
            Noise::new(rng),
            Noise::new(rng),
            Noise::new(rng),
            Noise::new(rng),
        );
        let continents = draw_continents(rng, asked.continents);
        let drawn_share = 0.30 + 0.10 * rng.fraction();
        let land_share = asked.land.unwrap_or(drawn_share);
        // Old land is worn low, young land stands sharp. Exactly 1 at the default age.
        let sharp = 1.0 + 0.6 * (0.5 - asked.age.unwrap_or(0.5));

        let mut raw = vec![0.0f64; CELLS];
        for y in 0..H {
            for x in 0..W {
                let (fx, fy) = (x as f64, y as f64);
                let wx = fx + 46.0 * warp.rolled(fx, fy, 130.0, (0.0, 0.0), 3);
                let wy = fy + 46.0 * warp.rolled(fx, fy, 130.0, (91.0, 17.0), 3);
                let mut base = -0.6f64;
                for c in &continents {
                    let (dx, dy) = (across(c.x, wx) / c.rx, (wy - c.y) / c.ry);
                    base = base.max(1.0 - (dx * dx + dy * dy).sqrt());
                }
                // The sea closes in on the poles unevenly, so coasts never run along the map edge.
                let edge = fy.min(H as f64 - 1.0 - fy);
                let edge = edge + 55.0 * warp.rolled(fx, fy, 70.0, (5.0, 63.0), 4);
                let sink = 1.8 * (1.0 - smooth_step(12.0, 85.0, edge));
                let here = crust[y * W + x];
                // Arcs of islands come in groups with open sea between them.
                let group = smooth_step(-0.1, 0.3, ranges.rolled(fx, fy, 34.0, (0.0, 0.0), 2));
                raw[y * W + x] = base
                    + 0.75 * coast.rolled(fx, fy, 105.0, (0.0, 0.0), 6)
                    + here.lift()
                    + 0.85 * here.arc() * group
                    + 1.15 * plates.cone(fx, fy)
                    - sink;
            }
        }

        let mut sorted = raw.clone();
        let cut = ((1.0 - land_share) * CELLS as f64) as usize;
        let (_, sea_level, _) = sorted.select_nth_unstable_by(cut, f64::total_cmp);
        let sea_level = *sea_level;

        // Turn the world until the edge of the map crosses as little land as it can.
        let seam = quietest_column(&raw, sea_level);
        for row in raw.chunks_mut(W) {
            row.rotate_left(seam);
        }
        for row in crust.chunks_mut(W) {
            row.rotate_left(seam);
        }
        plates.turn(seam as f64);

        let mut height = vec![0.0f64; CELLS];
        for y in 0..H {
            for x in 0..W {
                let above = raw[y * W + x] - sea_level;
                if above <= 0.0 {
                    continue;
                }
                let (fx, fy) = (x as f64, y as f64);
                let inland = smooth_step(0.0, 0.32, above);
                // Ridged noise gives long thin lines. A second, wider layer picks where they rise.
                let line = 1.0 - ridges.rolled(fx, fy, 150.0, (0.0, 0.0), 4).abs() * 2.6;
                let place = smooth_step(-0.05, 0.35, ranges.rolled(fx, fy, 210.0, (0.0, 0.0), 2));
                let old = smooth_step(0.62, 0.99, line) * place * inland;
                // Young ranges stand where plates meet. Land on both sides makes the highest ones.
                let here = crust[y * W + x];
                let beyond = |d: f64| {
                    let bx = (fx + here.nx * (here.gap + d)).rem_euclid(W as f64);
                    let by = (fy + here.ny * (here.gap + d)).clamp(0.0, H as f64 - 1.0);
                    raw[by as usize * W + (bx as usize).min(W - 1)] > sea_level
                };
                let rough = 0.62 + 0.38 * smooth_step(0.1, 0.8, line);
                let near = smooth_step(0.0, 0.14, above);
                let young = here.fold(beyond(14.0) && beyond(30.0)) * rough * near;
                let cone = smooth_step(0.15, 0.8, plates.cone(fx, fy));
                let mountain = (0.72 * old).max(young).max(0.9 * cone) * sharp;
                let hill = 0.5 + 0.5 * hills.rolled(fx, fy, 48.0, (0.0, 0.0), 4);
                let h = (0.02 + 0.22 * inland * hill + 0.12 * inland) * (1.0 - 0.6 * here.rift())
                    + 0.66 * mountain;
                height[y * W + x] = h.clamp(0.01, 1.0);
            }
        }

        let (landmass, landmass_cells) = split_landmasses(&mut height);
        Shape {
            plates,
            crust,
            height,
            landmass,
            landmass_cells,
            settings: WorldSettings {
                land: Some(land_share),
                continents: Some(continents.len() as u8),
                temperature: Some(asked.temperature.unwrap_or(0.0)),
                rain: Some(asked.rain.unwrap_or(0.0)),
                age: Some(asked.age.unwrap_or(0.5)),
                history: asked.history,
                disasters: asked.disasters,
                plagues: asked.plagues,
                discovery: asked.discovery,
                tribes: asked.tribes,
            },
        }
    }

    /// Two pieces of land with room for well over 100 regions each, or one if only one was
    /// asked for. Small seas and many continents ask for less room.
    fn has_big_pieces(&self, asked: &WorldSettings) -> bool {
        let mut needed = 115 * REGION_SPACING * REGION_SPACING;
        if asked.land.is_some() || asked.continents.is_some() {
            let land = self.settings.land.unwrap_or(0.35) * CELLS as f64;
            let count = usize::from(self.settings.continents.unwrap_or(4)).max(2);
            needed = needed.min((0.35 * land) as usize / count);
        }
        let wanted = if asked.continents == Some(1) || self.settings.land >= Some(0.5) {
            1
        } else {
            2
        };
        self.landmass_cells.iter().filter(|&&n| n >= needed).count() >= wanted
    }

    fn finish(self, rng: &mut Rng, namer: &mut Namer) -> World {
        let Shape {
            plates,
            crust,
            height,
            landmass,
            settings,
            ..
        } = self;
        let is_land = |i: usize| landmass[i] != 0;
        let to_land = distance_from(&(0..CELLS).map(is_land).collect::<Vec<_>>());
        let to_water = distance_from(&(0..CELLS).map(|i| !is_land(i)).collect::<Vec<_>>());

        // Climate.
        let (heat, rain, shelf, speckle) = (
            Noise::new(rng),
            Noise::new(rng),
            Noise::new(rng),
            Noise::new(rng),
        );
        let mut temperature = vec![0.0f64; CELLS];
        let mut moisture = vec![0.0f64; CELLS];
        let shade = rain_shadows(&height);
        let warmth = 0.30 * settings.temperature.unwrap_or(0.0);
        let wetness = 0.25 * settings.rain.unwrap_or(0.0);
        for y in 0..H {
            let latitude = latitude(y as f64);
            let shade = &shade[y * W..(y + 1) * W];
            let dry_belt = 1.0 - ((latitude - 0.36) / 0.17).powi(2);
            let wet_belt = 1.0 - (latitude / 0.20).powi(2);
            for (x, shade) in shade.iter().enumerate() {
                let i = y * W + x;
                let (fx, fy) = (x as f64, y as f64);
                temperature[i] =
                    warmth + 1.07 - 1.16 * latitude - 0.45 * (height[i] - 0.2).max(0.0)
                        + 0.13 * heat.rolled(fx, fy, 120.0, (0.0, 0.0), 3)
                        + 0.035 * speckle.rolled(fx, fy, 7.0, (0.0, 0.0), 2);
                let near_sea = 1.0 - smooth_step(0.0, 70.0, to_water[i]);
                moisture[i] = wetness
                    + 0.40
                    + 0.18 * near_sea
                    + 0.62 * rain.rolled(fx, fy, 125.0, (0.0, 0.0), 4)
                    + 0.26 * wet_belt.max(0.0)
                    - 0.34 * dry_belt.max(0.0)
                    + shade
                    + 0.05 * speckle.rolled(fx, fy, 7.0, (50.0, 50.0), 2);
            }
        }

        // Small bumps make rivers wind. They only steer the water and do not show on the map.
        let bumpy: Vec<f64> = (0..CELLS)
            .map(|i| {
                let (fx, fy) = ((i % W) as f64, (i / W) as f64);
                let bump = 0.5 + 0.5 * speckle.rolled(fx, fy, 13.0, (9.0, 9.0), 3);
                if is_land(i) {
                    height[i] + 0.10 * bump.max(0.0)
                } else {
                    0.0
                }
            })
            .collect();
        let rivers = carve_rivers(&bumpy, &moisture);

        let mut biomes = vec![biome::OCEAN_DEEP; CELLS];
        let mut elevation = vec![0u8; CELLS];
        let mut flags = vec![0u8; CELLS];
        for i in 0..CELLS {
            if !is_land(i) {
                let (fx, fy) = ((i % W) as f64, (i / W) as f64);
                let reach = 11.0 + 9.0 * shelf.rolled(fx, fy, 60.0, (0.0, 0.0), 3);
                if to_land[i] < reach {
                    biomes[i] = biome::OCEAN_SHALLOW;
                }
                elevation[i] = (90.0 - to_land[i]).clamp(0.0, 89.0) as u8;
                continue;
            }
            elevation[i] = (100.0 + 155.0 * height[i]) as u8;
            let wet = moisture[i] + if rivers.wet[i] { 0.15 } else { 0.0 };
            biomes[i] = pick_biome(height[i], temperature[i], wet);
            if rivers.wet[i] {
                flags[i] |= FLAG_RIVER;
            }
            if neighbors4(i).any(|n| !is_land(n)) {
                flags[i] |= FLAG_COAST;
            }
        }

        let cell_region = grow_regions(rng, &height, &landmass, &rivers.wet);
        let mut regions = describe_regions(&cell_region, &biomes, &flags, &landmass);
        link_coasts(&mut regions, &landmass);
        assign_cultures(rng, &mut regions);
        for region in regions.iter_mut().skip(1) {
            let here = crust[region.y as usize * W + region.x as usize];
            let hot = plates.cone(f64::from(region.x), f64::from(region.y));
            region.strain = here.strain();
            region.fire = here.arc().max(hot).max(0.6 * here.rift()).max(
                smooth_step(0.2, 0.8, here.closing)
                    * (1.0 - smooth_step(12.0, 40.0, here.gap))
                    * 0.7,
            );
        }
        for region in regions.iter_mut().skip(1) {
            region.name = namer.place(region.culture);
        }
        name_rivers(&mut regions, &cell_region, &rivers, namer);
        let labels = place_labels(&regions, &to_land, &to_water, &landmass, namer);

        World {
            biome: biomes,
            elevation,
            flags,
            cell_region,
            cell_plate: crust.iter().map(|c| c.plate).collect(),
            plates: plates.list,
            regions,
            labels,
            settings,
        }
    }
}

/// The column of the map with the least land around it.
fn quietest_column(raw: &[f64], sea_level: f64) -> usize {
    const AROUND: usize = 12;
    let land: Vec<usize> = (0..W)
        .map(|x| (0..H).filter(|y| raw[y * W + x] > sea_level).count())
        .collect();
    (0..W)
        .min_by_key(|&x| {
            // Columns further away count a little, so the sea is as wide as possible there.
            let near: usize = (0..2 * AROUND)
                .map(|d| land[(x + W + d - AROUND) % W])
                .sum();
            let wide: usize = (0..120).map(|d| land[(x + W + d - 60) % W]).sum();
            (4 * near + wide, x)
        })
        .unwrap_or(0)
}

/// 0 at the equator, in the middle of the map, to 1 at both poles.
pub fn latitude(y: f64) -> f64 {
    (y / H as f64 - 0.5).abs() * 2.0
}

/// How much the wind comes from the west at this latitude: 0 from the east, 1 from the west.
/// It blows from the east by the equator and the poles, and from the west in between.
fn from_west(latitude: f64) -> f64 {
    smooth_step(0.25, 0.41, latitude) * (1.0 - smooth_step(0.59, 0.75, latitude))
}

/// The surface current at a spot of the map, as the way the water flows: (east, north),
/// each -1 to 1.
///
/// Water follows the prevailing wind, so it runs west by the equator and the poles and
/// east in between. It also turns towards the pole on one side of each ocean and towards
/// the equator on the other, which is what makes some coasts warm and some cold. Plain
/// arithmetic only, so every machine gets the same current.
pub fn current(x: f64, y: f64) -> (f64, f64) {
    let latitude = latitude(y);
    let east = 2.0 * from_west(latitude) - 1.0;
    // One slow gyre per ocean basin, turning clockwise in the north and the other way
    // in the south.
    let turn = if y < H as f64 * 0.5 { 1.0 } else { -1.0 };
    let gyre = libm::sin(std::f64::consts::TAU * x / W as f64);
    let north = turn * 0.55 * gyre * (1.0 - latitude);
    (east, north)
}

/// How warm the water off a coast is: positive where the current comes from the equator,
/// negative where it comes from the pole, and near zero where it runs along the coast.
/// -1 to 1.
pub fn current_warmth(x: f64, y: f64) -> f64 {
    let (_, north) = current(x, y);
    // South of the equator, flowing south is flowing towards the pole.
    if y < H as f64 * 0.5 { north } else { -north }
}

/// What the wind does to the rain everywhere. It spreads a little to the north and south, or the
/// dry land behind a mountain would end in a straight line.
fn rain_shadows(height: &[f64]) -> Vec<f64> {
    const SPREAD: usize = 14;
    let rows: Vec<Vec<f64>> = (0..H)
        .map(|y| rain_shadow(&height[y * W..(y + 1) * W], latitude(y as f64)))
        .collect();
    let mut out = vec![0.0; CELLS];
    for y in 0..H {
        let near = y.saturating_sub(SPREAD)..(y + SPREAD + 1).min(H);
        let weight = |other: usize| (SPREAD + 1 - other.abs_diff(y)) as f64;
        let total: f64 = near.clone().map(weight).sum();
        for other in near {
            let part = weight(other) / total;
            for (sum, rain) in out[y * W..(y + 1) * W].iter_mut().zip(&rows[other]) {
                *sum += rain * part;
            }
        }
    }
    out
}

/// How much wetter or drier mountains make each cell of a row. Wind from the sea drops its
/// rain on the near side, and the far side stays dry. It blows from the east near the
/// equator and the poles, and from the west between them, and turns slowly from one to the other.
fn rain_shadow(heights: &[f64], latitude: f64) -> Vec<f64> {
    let west = from_west(latitude);
    let blow = |from_west| one_wind(heights, from_west);
    match west {
        w if w <= 0.0 => blow(false),
        w if w >= 1.0 => blow(true),
        w => blow(true)
            .iter()
            .zip(blow(false))
            .map(|(a, b)| a * w + b * (1.0 - w))
            .collect(),
    }
}

fn one_wind(heights: &[f64], from_west: bool) -> Vec<f64> {
    let mut rain = vec![0.0; W];
    let mut dry: f64 = 0.0;
    // The wind goes around the world twice, so what it brings over the edge counts too.
    for step in 0..2 * W {
        let step = step % W;
        let x = if from_west { step } else { W - 1 - step };
        let ahead = (x + if from_west { 9 } else { W - 9 }) % W;
        let height = heights[x];
        dry = if height <= 0.0 {
            dry * 0.93
        } else {
            dry * 0.985
        }
        .max((height - 0.42) * 1.6);
        let climb = (heights[ahead] - height - 0.12).max(0.0);
        rain[x] = 0.28 * climb.min(0.4) - 0.26 * dry.clamp(0.0, 1.0);
    }
    rain
}

struct Continent {
    x: f64,
    y: f64,
    rx: f64,
    ry: f64,
}

/// Three to five blobs, or as many as asked for, each placed far from the ones before it.
/// Fewer asked for means bigger ones.
fn draw_continents(rng: &mut Rng, asked: Option<u8>) -> Vec<Continent> {
    let drawn = 3 + rng.below(3);
    let count = asked.map_or(drawn, u32::from);
    let scale = match count {
        3..=5 => 1.0,
        1 => 1.5,
        2 => 1.25,
        n => 1.0 - 0.08 * f64::from(n - 5),
    };
    let mut list: Vec<Continent> = Vec::new();
    for _ in 0..count {
        let mut best: Option<(f64, f64, f64)> = None;
        for _ in 0..12 {
            let x = W as f64 * rng.fraction();
            let y = 110.0 + 320.0 * rng.fraction();
            let gap = list
                .iter()
                .map(|c| across(c.x, x).powi(2) + (c.y - y).powi(2))
                .fold(f64::MAX, f64::min);
            if best.is_none_or(|(old, _, _)| gap > old) {
                best = Some((gap, x, y));
            }
        }
        let (_, x, y) = best.expect("twelve tries were made");
        let size = scale * (125.0 + 75.0 * rng.fraction());
        let stretch = 0.8 + 0.5 * rng.fraction();
        list.push(Continent {
            x,
            y,
            rx: size * stretch,
            ry: size / stretch,
        });
    }
    list
}

/// The cell one step west. The world is round, so the first column follows the last.
fn west(i: usize) -> usize {
    if i.is_multiple_of(W) {
        i + W - 1
    } else {
        i - 1
    }
}

fn east(i: usize) -> usize {
    if i % W == W - 1 { i + 1 - W } else { i + 1 }
}

pub fn neighbors4(i: usize) -> impl Iterator<Item = usize> {
    let y = i / W;
    [
        (y > 0).then(|| i - W),
        Some(west(i)),
        Some(east(i)),
        (y + 1 < H).then(|| i + W),
    ]
    .into_iter()
    .flatten()
}

fn neighbors8(i: usize) -> impl Iterator<Item = usize> {
    let (x, y) = ((i % W) as i32, (i / W) as i32);
    const STEPS: [(i32, i32); 8] = [
        (0, -1),
        (-1, 0),
        (1, 0),
        (0, 1),
        (-1, -1),
        (1, -1),
        (-1, 1),
        (1, 1),
    ];
    STEPS.into_iter().filter_map(move |(dx, dy)| {
        let (nx, ny) = ((x + dx).rem_euclid(W as i32), y + dy);
        (ny >= 0 && ny < H as i32).then(|| ny as usize * W + nx as usize)
    })
}

/// Numbers each connected piece of land and sinks the tiny ones.
fn split_landmasses(height: &mut [f64]) -> (Vec<u16>, Vec<usize>) {
    let mut landmass = vec![0u16; CELLS];
    let mut sizes = vec![0usize];
    let mut seen = vec![false; CELLS];
    let mut piece = Vec::new();
    for start in 0..CELLS {
        if height[start] <= 0.0 || seen[start] {
            continue;
        }
        piece.clear();
        piece.push(start);
        seen[start] = true;
        let mut next = 0;
        while next < piece.len() {
            for n in neighbors4(piece[next]) {
                if height[n] > 0.0 && !seen[n] {
                    seen[n] = true;
                    piece.push(n);
                }
            }
            next += 1;
        }
        if piece.len() < SMALLEST_ISLAND {
            for &i in &piece {
                height[i] = 0.0;
            }
        } else {
            let id = sizes.len() as u16;
            sizes.push(piece.len());
            for &i in &piece {
                landmass[i] = id;
            }
        }
    }
    (landmass, sizes)
}

/// Approximate distance in cells to the nearest marked cell.
fn distance_from(marked: &[bool]) -> Vec<f64> {
    const SIDE: f64 = 1.0;
    const CORNER: f64 = 1.4;
    let mut distance: Vec<f64> = marked.iter().map(|&m| if m { 0.0 } else { 1e6 }).collect();
    // Two rounds, so that distances across the edge of the map settle.
    for _ in 0..2 {
        for i in 0..CELLS {
            let mut best = distance[i].min(distance[west(i)] + SIDE);
            if i >= W {
                let up = i - W;
                best = best
                    .min(distance[up] + SIDE)
                    .min(distance[west(up)] + CORNER)
                    .min(distance[east(up)] + CORNER);
            }
            distance[i] = best;
        }
        for i in (0..CELLS).rev() {
            let mut best = distance[i].min(distance[east(i)] + SIDE);
            if i + W < CELLS {
                let down = i + W;
                best = best
                    .min(distance[down] + SIDE)
                    .min(distance[east(down)] + CORNER)
                    .min(distance[west(down)] + CORNER);
            }
            distance[i] = best;
        }
    }
    distance
}

/// The water a world is born with.
struct Rivers {
    /// Cells that carry a river.
    wet: Vec<bool>,
    /// The cell each one drains to, or `SEA` for a mouth.
    downhill: Vec<u32>,
}

/// Finds a downhill path to the sea for every cell, then marks the ones that collect enough rain.
fn carve_rivers(height: &[f64], moisture: &[f64]) -> Rivers {
    let level = |i: usize| (height[i] * 1_000_000.0) as u32;
    let mut downhill = vec![SEA; CELLS];
    let mut seen = vec![false; CELLS];
    let mut heap = BinaryHeap::new();
    for i in 0..CELLS {
        if height[i] > 0.0 && neighbors4(i).any(|n| height[n] <= 0.0) {
            seen[i] = true;
            heap.push(Reverse((level(i), i as u32)));
        }
    }
    let mut order = Vec::new();
    while let Some(Reverse((reached, i))) = heap.pop() {
        order.push(i);
        for n in neighbors8(i as usize) {
            if height[n] > 0.0 && !seen[n] {
                seen[n] = true;
                downhill[n] = i;
                heap.push(Reverse((level(n).max(reached + 1), n as u32)));
            }
        }
    }
    let mut water: Vec<f64> = moisture.iter().map(|m| m.clamp(0.04, 1.0)).collect();
    let mut river = vec![false; CELLS];
    for &i in order.iter().rev() {
        let i = i as usize;
        if water[i] > 330.0 {
            river[i] = true;
        }
        if downhill[i] != SEA {
            water[downhill[i] as usize] += water[i];
        }
    }
    Rivers {
        wet: river,
        downhill,
    }
}

/// Names every river in the words of the people who first settled its source.
/// A culture chooses one river name and keeps it, so all its rivers share it.
fn name_rivers(regions: &mut [Region], cell_region: &[u16], rivers: &Rivers, namer: &mut Namer) {
    // A source is a river cell that no other river cell drains into.
    let mut fed = vec![false; CELLS];
    for (cell, &wet) in rivers.wet.iter().enumerate() {
        let down = rivers.downhill[cell];
        if wet && down != SEA {
            fed[down as usize] = true;
        }
    }
    // Walk each river down from its source. Sources go in cell order, so where
    // two rivers meet the lower one names the joined water.
    let mut source = vec![SEA; CELLS];
    let mut region_source = vec![SEA; regions.len()];
    for start in (0..CELLS).filter(|&cell| rivers.wet[cell] && !fed[cell]) {
        let mut cell = start as u32;
        while cell != SEA && rivers.wet[cell as usize] && source[cell as usize] == SEA {
            source[cell as usize] = start as u32;
            let region = cell_region[cell as usize] as usize;
            if region != 0 && region_source[region] == SEA {
                region_source[region] = start as u32;
            }
            cell = rivers.downhill[cell as usize];
        }
    }
    // A people chooses its river name at its first settlement, and keeps it.
    let mut chosen = [false; CULTURES as usize];
    for region in regions.iter().skip(1) {
        let culture = region.culture as usize;
        if !chosen[culture] {
            chosen[culture] = true;
            namer.river(region.culture);
        }
    }
    for region in 1..regions.len() {
        let start = region_source[region];
        if start == SEA {
            continue;
        }
        let at = cell_region[start as usize];
        let culture = regions[at as usize].culture;
        regions[region].river_name = namer.river(culture);
        regions[region].river_source = at;
    }
}

fn pick_biome(height: f64, temperature: f64, moisture: f64) -> u8 {
    if height > 0.56 {
        return if temperature < 0.22 {
            biome::SNOW
        } else {
            biome::MOUNTAIN
        };
    }
    if temperature < 0.10 {
        biome::SNOW
    } else if temperature < 0.26 {
        biome::TUNDRA
    } else if moisture < 0.22 && temperature > 0.5 {
        biome::DESERT
    } else if moisture < 0.36 {
        biome::STEPPE
    } else if temperature > 0.80 && moisture > 0.60 {
        biome::JUNGLE
    } else if moisture > 0.57 {
        biome::FOREST
    } else {
        biome::GRASSLAND
    }
}

/// Spreads regions out from scattered seeds. Rivers and slopes slow them down,
/// so borders tend to follow the land.
fn grow_regions(rng: &mut Rng, height: &[f64], landmass: &[u16], river: &[bool]) -> Vec<u16> {
    let mut seeds = Vec::new();
    let mut has_seed = vec![false; usize::from(*landmass.iter().max().unwrap_or(&0)) + 1];
    for gy in 0..H.div_ceil(REGION_SPACING) {
        for gx in 0..W.div_ceil(REGION_SPACING) {
            let x = gx * REGION_SPACING + 2 + rng.below(REGION_SPACING as u32 - 4) as usize;
            let y = gy * REGION_SPACING + 2 + rng.below(REGION_SPACING as u32 - 4) as usize;
            if x < W && y < H && landmass[y * W + x] != 0 {
                seeds.push(y * W + x);
                has_seed[landmass[y * W + x] as usize] = true;
            }
        }
    }
    for (i, &id) in landmass.iter().enumerate() {
        if id != 0 && !has_seed[id as usize] {
            has_seed[id as usize] = true;
            seeds.push(i);
        }
    }
    seeds.sort_unstable();

    let mut region = vec![0u16; CELLS];
    let mut heap = BinaryHeap::new();
    for (index, &cell) in seeds.iter().enumerate() {
        heap.push(Reverse((0u32, index as u16 + 1, cell as u32)));
    }
    while let Some(Reverse((cost, id, cell))) = heap.pop() {
        let i = cell as usize;
        if region[i] != 0 {
            continue;
        }
        region[i] = id;
        for n in neighbors4(i) {
            if landmass[n] != 0 && region[n] == 0 {
                let slope = ((height[n] - height[i]).abs() * 400.0) as u32;
                let crossing = if river[n] { 30 } else { 0 };
                let step = 10 + slope + crossing + rng.below(7);
                heap.push(Reverse((cost + step, id, n as u32)));
            }
        }
    }
    region
}

/// How many columns a cell lies east of `first`, the short way round.
fn east_of(first: i64, i: usize) -> i64 {
    across(first as f64, (i % W) as f64) as i64
}

fn describe_regions(
    cell_region: &[u16],
    biomes: &[u8],
    flags: &[u8],
    landmass: &[u16],
) -> Vec<Region> {
    const KINDS: usize = biome::COUNT as usize;
    #[derive(Clone)]
    struct Tally {
        area: u32,
        /// The column the others are counted from, as a region may lie across the map edge.
        first: i64,
        x: i64,
        y: u64,
        kinds: [u32; KINDS],
        rivers: u32,
        coasts: u32,
        landmass: u16,
        neighbors: Vec<u16>,
        center: (u64, usize),
    }
    let count = usize::from(*cell_region.iter().max().unwrap_or(&0)) + 1;
    let empty = Tally {
        area: 0,
        first: 0,
        x: 0,
        y: 0,
        kinds: [0; KINDS],
        rivers: 0,
        coasts: 0,
        landmass: 0,
        neighbors: Vec::new(),
        center: (u64::MAX, 0),
    };
    let mut tallies = vec![empty; count];
    for (i, &id) in cell_region.iter().enumerate() {
        if id == 0 {
            continue;
        }
        let tally = &mut tallies[id as usize];
        if tally.area == 0 {
            tally.first = (i % W) as i64;
        }
        tally.area += 1;
        tally.x += east_of(tally.first, i);
        tally.y += (i / W) as u64;
        tally.kinds[biomes[i] as usize] += 1;
        tally.rivers += u32::from(flags[i] & FLAG_RIVER != 0);
        tally.coasts += u32::from(flags[i] & FLAG_COAST != 0);
        tally.landmass = landmass[i];
        for n in neighbors4(i) {
            let other = cell_region[n];
            if other != 0 && other != id && !tally.neighbors.contains(&other) {
                tally.neighbors.push(other);
            }
        }
    }
    // The center is the region's own cell nearest to its average position.
    for (i, &id) in cell_region.iter().enumerate() {
        if id == 0 {
            continue;
        }
        let tally = &mut tallies[id as usize];
        let area = u64::from(tally.area);
        let dx = (east_of(tally.first, i) * i64::from(tally.area)).abs_diff(tally.x);
        let dy = ((i / W) as u64 * area).abs_diff(tally.y);
        tally.center = tally.center.min((dx * dx + dy * dy, i));
    }
    tallies
        .into_iter()
        .map(|mut tally| {
            tally.neighbors.sort_unstable();
            let mut main = 0;
            for kind in 0..KINDS {
                if tally.kinds[kind] > tally.kinds[main] {
                    main = kind;
                }
            }
            let food: f64 = (0..KINDS)
                .map(|kind| f64::from(tally.kinds[kind]) * feeds(kind as u8))
                .sum();
            let river = tally.rivers >= 4;
            let coast = tally.coasts >= 3;
            let area = f64::from(tally.area.max(1));
            let bonus = if river { 1.9 } else { 1.0 } * if coast { 1.2 } else { 1.0 };
            Region {
                name: String::new(),
                x: (tally.center.1 % W) as u16,
                y: (tally.center.1 / W) as u16,
                area: tally.area,
                biome: main as u8,
                fertility: food / area * bonus * PEOPLE_SCALE,
                river,
                river_name: String::new(),
                river_source: 0,
                coast,
                culture: 0,
                fire: 0.0,
                strain: 0.0,
                landmass: tally.landmass,
                neighbors: tally.neighbors,
                sea_links: Vec::new(),
            }
        })
        .collect()
}

/// People per cell that each biome can feed with the simplest tools.
fn feeds(kind: u8) -> f64 {
    match kind {
        biome::GRASSLAND => 3.0,
        biome::FOREST => 1.9,
        biome::STEPPE => 1.4,
        biome::JUNGLE => 1.2,
        biome::MOUNTAIN => 0.45,
        biome::DESERT => 0.3,
        biome::TUNDRA => 0.35,
        biome::SNOW => 0.06,
        _ => 0.0,
    }
}

/// Joins coasts that face each other across open water.
fn link_coasts(regions: &mut [Region], landmass: &[u16]) {
    const REACH: f64 = 85.0;
    const MOST: usize = 4;
    let coasts: Vec<u16> = (1..regions.len() as u16)
        .filter(|&id| regions[id as usize].coast)
        .collect();
    let mut pairs = Vec::new();
    for (index, &a) in coasts.iter().enumerate() {
        let from = &regions[a as usize];
        let (ax, ay) = (f64::from(from.x), f64::from(from.y));
        let mut options = Vec::new();
        for (other, &b) in coasts.iter().enumerate() {
            let to = &regions[b as usize];
            let (dx, dy) = (across(ax, f64::from(to.x)), f64::from(to.y) - ay);
            let distance = (dx * dx + dy * dy).sqrt();
            if index == other || distance > REACH || from.neighbors.contains(&b) {
                continue;
            }
            // Walk the straight line between them. Nearly all of the middle must be water.
            let steps = distance as u32;
            let land = (0..=steps)
                .filter(|&step| {
                    let t = f64::from(step) / f64::from(steps.max(1));
                    let x = (ax + dx * t).rem_euclid(W as f64) as usize % W;
                    let y = (ay + dy * t) as usize;
                    landmass[y * W + x] != 0
                })
                .count();
            if land <= 14 && land * 2 < steps as usize {
                options.push((distance as u32, b));
            }
        }
        options.sort_unstable();
        pairs.extend(options.into_iter().take(MOST).map(|(_, b)| (a, b)));
    }
    for (a, b) in pairs {
        for (from, to) in [(a, b), (b, a)] {
            let links = &mut regions[from as usize].sea_links;
            if !links.contains(&to) {
                links.push(to);
            }
        }
    }
    for region in regions {
        region.sea_links.sort_unstable();
    }
}

/// How many places the cultures of a world start from. Some start from two.
const HOMES: usize = 12;

/// Every region joins the nearest of a few scattered homelands. A world has eight
/// cultures, and each starts in a land that suits it if there is one.
fn assign_cultures(rng: &mut Rng, regions: &mut [Region]) {
    let mut left: Vec<u8> = (0..CULTURES).collect();
    for i in (1..left.len()).rev() {
        left.swap(i, rng.below(i as u32 + 1) as usize);
    }
    let mut homelands: Vec<(f64, f64, u8)> = Vec::new();
    let mut chosen: Vec<u8> = Vec::new();
    for number in 0..HOMES {
        let region = &regions[1 + rng.below(regions.len() as u32 - 1) as usize];
        let suits = |culture: &u8| HOMELANDS[*culture as usize].contains(&region.biome);
        let culture = if number < PER_WORLD {
            let at = left.iter().position(suits).unwrap_or(0);
            chosen.push(left.remove(at));
            chosen[number]
        } else {
            chosen[number - PER_WORLD]
        };
        homelands.push((f64::from(region.x), f64::from(region.y), culture));
    }
    for region in regions.iter_mut().skip(1) {
        let (x, y) = (f64::from(region.x), f64::from(region.y));
        let mut best = (f64::MAX, 0);
        for &(hx, hy, culture) in &homelands {
            let distance = across(hx, x).powi(2) + (hy - y).powi(2);
            if distance < best.0 {
                best = (distance, culture);
            }
        }
        region.culture = best.1;
    }
}

/// Water narrower than this many cells from shore may hold a strait.
const STRAIT_REACH: f64 = 12.0;
/// Land narrower than this many cells from the sea may form an isthmus.
const ISTHMUS_REACH: f64 = 20.0;
const MOST_STRAITS: usize = 3;
const MOST_ISTHMUSES: usize = 3;

struct Feature {
    cell: usize,
    rank: u64,
}

fn place_labels(
    regions: &[Region],
    to_land: &[f64],
    to_water: &[f64],
    landmass: &[u16],
    namer: &mut Namer,
) -> Vec<MapLabel> {
    let mut labels = Vec::new();

    // Seas: the points furthest from land and from each other.
    let room = |i: usize| {
        let (x, y) = (i % W, i / W);
        let edge = (x + 60).min(W + 59 - x).min(2 * y.min(H - 1 - y)) as f64;
        to_land[i].min(edge)
    };
    let mut open: Vec<(u32, usize)> = (0..CELLS)
        .filter(|i| i % 7 == 0 && (55..H - 35).contains(&(i / W)) && room(*i) >= 30.0)
        .map(|i| ((room(i) * 10.0) as u32, i))
        .collect();
    open.sort_unstable_by_key(|&(space, i)| (Reverse(space), i));
    let mut seas: Vec<(usize, usize)> = Vec::new();
    for (space, i) in open {
        let (x, y) = (i % W, i / W);
        let far = |&(sx, sy): &(usize, usize)| {
            let apart = sx.abs_diff(x);
            apart.min(W - apart).max(2 * sy.abs_diff(y)) > 190
        };
        if seas.len() < 6 && seas.iter().all(far) {
            seas.push((x, y));
            labels.push(MapLabel {
                text: namer.sea(space > 900 && seas.len() <= 2),
                kind: LabelKind::Sea,
                x: x as u16,
                y: y as u16,
                angle: 0,
            });
        }
    }

    // Rivers: one label per culture's river name, put where that river rises.
    // A river is a water feature, so it takes the sea label's look.
    let mut named = BTreeSet::new();
    for region in regions.iter().skip(1) {
        if region.river_name.is_empty() || !named.insert(region.river_name.clone()) {
            continue;
        }
        let source = &regions[region.river_source as usize];
        labels.push(MapLabel {
            text: format!("{} River", region.river_name),
            kind: LabelKind::Sea,
            x: source.x,
            y: source.y,
            angle: 0,
        });
    }

    for (kind, wanted, smallest, most) in [
        (LabelKind::Mountains, biome::MOUNTAIN, 6, 7),
        (LabelKind::Desert, biome::DESERT, 9, 4),
    ] {
        let mut groups = region_groups(regions, wanted);
        groups.retain(|group| group.len() >= smallest);
        groups.sort_by_key(|group| (Reverse(group.len()), group[0]));
        for group in groups.into_iter().take(most) {
            let (x, y, angle) = lay_along(regions, &group);
            let mountains = matches!(kind, LabelKind::Mountains);
            labels.push(MapLabel {
                text: if mountains {
                    namer.mountains()
                } else {
                    namer.desert()
                },
                kind,
                x,
                y,
                angle: if mountains { angle } else { 0 },
            });
        }
    }

    let mut used = Vec::new();
    let mut straits = find_straits(landmass, to_land);
    straits.sort_unstable_by_key(|feature| (Reverse(feature.rank), feature.cell));
    for feature in straits.into_iter().take(MOST_STRAITS) {
        if let Some(label) =
            feature_label(regions, feature.cell, "Strait", LabelKind::Sea, &mut used)
        {
            labels.push(label);
        }
    }
    let mut isthmuses = find_isthmuses(landmass, to_water);
    isthmuses.sort_unstable_by_key(|feature| (Reverse(feature.rank), feature.cell));
    for feature in isthmuses.into_iter().take(MOST_ISTHMUSES) {
        if let Some(label) = feature_label(
            regions,
            feature.cell,
            "Isthmus",
            LabelKind::Mountains,
            &mut used,
        ) {
            labels.push(label);
        }
    }
    labels
}

fn feature_label(
    regions: &[Region],
    cell: usize,
    feature: &str,
    kind: LabelKind,
    used: &mut Vec<String>,
) -> Option<MapLabel> {
    let name = nearest_region_name(regions, cell, used)?;
    used.push(name.clone());
    Some(MapLabel {
        text: format!("{feature} of {name}"),
        kind,
        x: (cell % W) as u16,
        y: (cell / W) as u16,
        angle: 0,
    })
}

fn nearest_region_name(regions: &[Region], cell: usize, used: &[String]) -> Option<String> {
    let (x, y) = ((cell % W) as f64, (cell / W) as f64);
    let mut best: Option<(f64, usize)> = None;
    let mut fallback: Option<(f64, usize)> = None;
    for (id, region) in regions.iter().enumerate().skip(1) {
        let dx = across(f64::from(region.x), x);
        let dy = f64::from(region.y) - y;
        let distance = dx * dx + dy * dy;
        if nearer(distance, id, fallback) {
            fallback = Some((distance, id));
        }
        if used.contains(&region.name) {
            continue;
        }
        if nearer(distance, id, best) {
            best = Some((distance, id));
        }
    }
    best.or(fallback).map(|(_, id)| regions[id].name.clone())
}

fn nearer(distance: f64, id: usize, best: Option<(f64, usize)>) -> bool {
    match best {
        None => true,
        Some((old, old_id)) => distance < old || (distance == old && id < old_id),
    }
}

/// Fills `dist` within one component from the cells beside its far sides.
fn component_distance(
    starts: impl Iterator<Item = usize>,
    id: u32,
    component: &[u32],
    dist: &mut [u32],
    queue: &mut Vec<usize>,
) {
    queue.clear();
    for cell in starts {
        if dist[cell] == u32::MAX {
            dist[cell] = 0;
            queue.push(cell);
        }
    }
    let mut next = 0;
    while next < queue.len() {
        let cell = queue[next];
        next += 1;
        let step = dist[cell] + 1;
        for n in neighbors4(cell) {
            if component[n] == id && dist[n] == u32::MAX {
                dist[n] = step;
                queue.push(n);
            }
        }
    }
}

/// Narrow water passages that touch at least two separate landmasses.
fn find_straits(landmass: &[u16], to_land: &[f64]) -> Vec<Feature> {
    let count = usize::from(landmass.iter().copied().max().unwrap_or(0)) + 1;
    let mut sizes = vec![0u32; count];
    for &id in landmass {
        if id != 0 {
            sizes[usize::from(id)] += 1;
        }
    }
    let mut component = vec![0u32; CELLS];
    let mut dist = vec![u32::MAX; CELLS];
    let mut cells = Vec::new();
    let mut walk = Vec::new();
    let mut out = Vec::new();
    let mut next_id = 0u32;
    for start in 0..CELLS {
        if component[start] != 0 || landmass[start] != 0 || to_land[start] > STRAIT_REACH {
            continue;
        }
        next_id += 1;
        component[start] = next_id;
        cells.clear();
        cells.push(start);
        let mut next = 0;
        let mut touched: Vec<u16> = Vec::new();
        while next < cells.len() {
            let cell = cells[next];
            next += 1;
            for n in neighbors4(cell) {
                let id = landmass[n];
                if id != 0 {
                    if !touched.contains(&id) {
                        touched.push(id);
                    }
                } else if to_land[n] <= STRAIT_REACH && component[n] == 0 {
                    component[n] = next_id;
                    cells.push(n);
                }
            }
        }
        if touched.len() < 2 {
            continue;
        }
        let mut sorted = touched;
        sorted.sort_unstable_by_key(|&id| (Reverse(sizes[usize::from(id)]), id));
        let (a, b) = (sorted[0], sorted[1]);
        component_distance(
            cells
                .iter()
                .copied()
                .filter(|&cell| neighbors4(cell).any(|n| landmass[n] == a)),
            next_id,
            &component,
            &mut dist,
            &mut walk,
        );
        let from_a: Vec<u32> = cells.iter().map(|&cell| dist[cell]).collect();
        for &cell in &cells {
            dist[cell] = u32::MAX;
        }
        component_distance(
            cells
                .iter()
                .copied()
                .filter(|&cell| neighbors4(cell).any(|n| landmass[n] == b)),
            next_id,
            &component,
            &mut dist,
            &mut walk,
        );
        let mut best = (u32::MAX, usize::MAX);
        for (&cell, &da) in cells.iter().zip(&from_a) {
            if da == u32::MAX || dist[cell] == u32::MAX {
                continue;
            }
            let total = da.saturating_add(dist[cell]);
            if total < best.0 || (total == best.0 && cell < best.1) {
                best = (total, cell);
            }
        }
        for &cell in &cells {
            dist[cell] = u32::MAX;
        }
        if best.1 != usize::MAX {
            out.push(Feature {
                cell: best.1,
                rank: u64::from(sizes[usize::from(a)]) + u64::from(sizes[usize::from(b)]),
            });
        }
    }
    out
}

/// Narrow land passages that join two larger pieces of the same landmass.
fn find_isthmuses(landmass: &[u16], to_water: &[f64]) -> Vec<Feature> {
    let mut wide = vec![0u32; CELLS];
    let mut wide_sizes = vec![0u32];
    let mut cells = Vec::new();
    let mut next_wide = 0u32;
    for start in 0..CELLS {
        if wide[start] != 0 || landmass[start] == 0 || to_water[start] < ISTHMUS_REACH {
            continue;
        }
        next_wide += 1;
        wide[start] = next_wide;
        cells.clear();
        cells.push(start);
        let mut next = 0;
        while next < cells.len() {
            let cell = cells[next];
            next += 1;
            for n in neighbors4(cell) {
                if wide[n] == 0 && landmass[n] != 0 && to_water[n] >= ISTHMUS_REACH {
                    wide[n] = next_wide;
                    cells.push(n);
                }
            }
        }
        wide_sizes.push(cells.len() as u32);
    }

    let mut narrow = vec![0u32; CELLS];
    let mut dist = vec![u32::MAX; CELLS];
    let mut walk = Vec::new();
    let mut out = Vec::new();
    let mut next_narrow = 0u32;
    for start in 0..CELLS {
        if narrow[start] != 0 || landmass[start] == 0 || to_water[start] >= ISTHMUS_REACH {
            continue;
        }
        next_narrow += 1;
        narrow[start] = next_narrow;
        cells.clear();
        cells.push(start);
        let mut next = 0;
        let mut touched: Vec<u32> = Vec::new();
        while next < cells.len() {
            let cell = cells[next];
            next += 1;
            for n in neighbors4(cell) {
                let id = wide[n];
                if id != 0 {
                    if !touched.contains(&id) {
                        touched.push(id);
                    }
                } else if landmass[n] != 0 && to_water[n] < ISTHMUS_REACH && narrow[n] == 0 {
                    narrow[n] = next_narrow;
                    cells.push(n);
                }
            }
        }
        if touched.len() < 2 {
            continue;
        }
        let mut sorted = touched;
        sorted.sort_unstable_by_key(|&id| (Reverse(wide_sizes[id as usize]), id));
        let (a, b) = (sorted[0], sorted[1]);
        component_distance(
            cells
                .iter()
                .copied()
                .filter(|&cell| neighbors4(cell).any(|n| wide[n] == a)),
            next_narrow,
            &narrow,
            &mut dist,
            &mut walk,
        );
        let from_a: Vec<u32> = cells.iter().map(|&cell| dist[cell]).collect();
        for &cell in &cells {
            dist[cell] = u32::MAX;
        }
        component_distance(
            cells
                .iter()
                .copied()
                .filter(|&cell| neighbors4(cell).any(|n| wide[n] == b)),
            next_narrow,
            &narrow,
            &mut dist,
            &mut walk,
        );
        let mut best = (u32::MAX, usize::MAX);
        for (&cell, &da) in cells.iter().zip(&from_a) {
            if da == u32::MAX || dist[cell] == u32::MAX {
                continue;
            }
            let total = da.saturating_add(dist[cell]);
            if total < best.0 || (total == best.0 && cell < best.1) {
                best = (total, cell);
            }
        }
        for &cell in &cells {
            dist[cell] = u32::MAX;
        }
        if best.1 != usize::MAX {
            out.push(Feature {
                cell: best.1,
                rank: u64::from(wide_sizes[a as usize]) + u64::from(wide_sizes[b as usize]),
            });
        }
    }
    out
}

/// Connected groups of regions that mostly share one biome.
fn region_groups(regions: &[Region], wanted: u8) -> Vec<Vec<u16>> {
    let mut seen = vec![false; regions.len()];
    let mut groups = Vec::new();
    for start in 1..regions.len() {
        if seen[start] || regions[start].biome != wanted {
            continue;
        }
        seen[start] = true;
        let mut group = vec![start as u16];
        let mut next = 0;
        while next < group.len() {
            for &n in &regions[group[next] as usize].neighbors {
                if !seen[n as usize] && regions[n as usize].biome == wanted {
                    seen[n as usize] = true;
                    group.push(n);
                }
            }
            next += 1;
        }
        groups.push(group);
    }
    groups
}

/// The middle of a group and the direction it stretches in, in whole degrees.
fn lay_along(regions: &[Region], group: &[u16]) -> (u16, u16, i16) {
    let size = group.len() as f64;
    let spot = |id: u16| {
        let region = &regions[id as usize];
        // A group across the map edge is laid out beyond it.
        let first = f64::from(regions[group[0] as usize].x);
        (
            first + across(first, f64::from(region.x)),
            f64::from(region.y),
        )
    };
    let (sx, sy) = group.iter().fold((0.0, 0.0), |(sx, sy), &id| {
        let (x, y) = spot(id);
        (sx + x, sy + y)
    });
    let (mx, my) = (sx / size, sy / size);
    let (mut xx, mut yy, mut xy) = (0.0, 0.0, 0.0);
    let mut middle = (f64::MAX, group[0]);
    for &id in group {
        let (dx, dy) = (spot(id).0 - mx, spot(id).1 - my);
        xx += dx * dx;
        yy += dy * dy;
        xy += dx * dy;
        let distance = dx * dx + dy * dy;
        if distance < middle.0 {
            middle = (distance, id);
        }
    }
    let angle = 0.5 * libm::atan2(2.0 * xy, xx - yy) * 180.0 / core::f64::consts::PI;
    let (x, y) = spot(middle.1);
    let x = mix(x, mx, 0.5).rem_euclid(W as f64) as u16;
    (x, mix(y, my, 0.5) as u16, angle as i16)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rng::Stream;

    /// `cargo test biome_shares -- --ignored --nocapture` prints how much of each land there is.
    #[test]
    #[ignore]
    fn biome_shares() {
        let mut totals = [0usize; biome::COUNT as usize];
        let mut regions = 0;
        for seed in 1..=30 {
            let world = world(seed);
            world.biome.iter().for_each(|&b| totals[b as usize] += 1);
            regions += world.regions.len();
        }
        let land: usize = totals[2..].iter().sum();
        let shares: Vec<String> = totals
            .iter()
            .map(|&n| format!("{:.1}", 100.0 * n as f64 / land as f64))
            .collect();
        println!(
            "{shares:?} land {:.3} regions {}",
            land as f64 / 30.0 / CELLS as f64,
            regions / 30
        );
    }

    fn world(seed: u32) -> World {
        let mut namer = Namer::new(Rng::new(seed, Stream::Names));
        World::generate(&mut Rng::new(seed, Stream::Terrain), &mut namer)
    }

    fn with(seed: u32, json: &str) -> World {
        let mut namer = Namer::new(Rng::new(seed, Stream::Names));
        let settings = WorldSettings::parse(json);
        World::generate_with(&mut Rng::new(seed, Stream::Terrain), &mut namer, &settings)
    }

    fn share(world: &World, kinds: &[u8]) -> f64 {
        let land = world
            .biome
            .iter()
            .filter(|&&b| b > biome::OCEAN_SHALLOW)
            .count();
        let some = world.biome.iter().filter(|b| kinds.contains(b)).count();
        some as f64 / land as f64
    }

    #[test]
    fn the_resolved_settings_make_the_same_world() {
        let plain = world(7);
        let again = with(7, &serde_json::to_string(&plain.settings).unwrap());
        assert_eq!(plain.biome, again.biome);
        assert_eq!(plain.elevation, again.elevation);
    }

    #[test]
    fn bad_settings_are_pulled_into_range() {
        let s = WorldSettings::parse(r#"{"land":9,"continents":40,"temperature":-5,"age":2}"#);
        assert_eq!(
            (s.land, s.continents, s.temperature, s.age),
            (Some(0.6), Some(8), Some(-1.0), Some(1.0))
        );
        assert_eq!(WorldSettings::parse("not json"), WorldSettings::default());
        assert_eq!(WorldSettings::parse(r#"{"continents":0}"#).continents, None);
    }

    #[test]
    fn each_setting_moves_the_world_the_right_way() {
        let cold = share(
            &with(3, r#"{"temperature":-1}"#),
            &[biome::SNOW, biome::TUNDRA],
        );
        let hot = share(
            &with(3, r#"{"temperature":1}"#),
            &[biome::SNOW, biome::TUNDRA],
        );
        assert!(cold > hot + 0.15, "{cold} {hot}");
        let dry = share(&with(3, r#"{"rain":-1}"#), &[biome::DESERT, biome::STEPPE]);
        let wet = share(&with(3, r#"{"rain":1}"#), &[biome::DESERT, biome::STEPPE]);
        assert!(dry > wet + 0.15, "{dry} {wet}");
        let young = share(&with(3, r#"{"age":0}"#), &[biome::MOUNTAIN, biome::SNOW]);
        let old = share(&with(3, r#"{"age":1}"#), &[biome::MOUNTAIN, biome::SNOW]);
        assert!(young > old, "{young} {old}");
        for (json, low, high) in [
            (r#"{"land":0.2}"#, 0.18, 0.22),
            (r#"{"land":0.6}"#, 0.56, 0.62),
        ] {
            let land = with(3, json)
                .cell_region
                .iter()
                .filter(|&&r| r != 0)
                .count() as f64
                / CELLS as f64;
            assert!((low..=high).contains(&land), "{json}: {land}");
        }
    }

    #[test]
    fn the_check_finds_the_broken_worlds() {
        let mut broken = world(3);
        assert_eq!(broken.problem(), None);
        broken.flags.iter_mut().for_each(|f| *f &= !FLAG_RIVER);
        assert_eq!(broken.problem(), Some("no rivers"));
        let mut barren = world(3);
        barren
            .regions
            .iter_mut()
            .for_each(|r| r.biome = biome::DESERT);
        assert_eq!(barren.problem(), Some("too little livable land"));
    }

    #[test]
    fn default_worlds_pass_the_check() {
        for seed in 1..=60 {
            assert_eq!(world(seed).problem(), None, "seed {seed}");
        }
    }

    #[test]
    fn twenty_seeds_meet_the_land_targets() {
        for seed in 1..=20 {
            let world = world(seed);
            let land = world.cell_region.iter().filter(|&&r| r != 0).count() as f64 / CELLS as f64;
            assert!((0.25..=0.45).contains(&land), "seed {seed}: {land} land");

            let pieces = world.regions.iter().map(|r| r.landmass).max().unwrap();
            let large = (1..=pieces)
                .filter(|&id| world.regions.iter().filter(|r| r.landmass == id).count() >= 100)
                .count();
            assert!(large >= 2, "seed {seed}: {large} continents");
            assert!((900..4_096).contains(&world.regions.len()), "seed {seed}");
        }
    }

    #[test]
    fn regions_and_layers_agree() {
        let world = world(42);
        for i in 0..CELLS {
            let land = world.biome[i] > biome::OCEAN_SHALLOW;
            assert_eq!(land, world.cell_region[i] != 0);
            assert_eq!(land, world.elevation[i] >= 100);
        }
        for (id, region) in world.regions.iter().enumerate().skip(1) {
            assert!(region.area > 0);
            let center = region.y as usize * W + region.x as usize;
            assert_eq!(world.cell_region[center] as usize, id);
            for &n in &region.neighbors {
                assert!(world.regions[n as usize].neighbors.contains(&(id as u16)));
            }
        }
    }

    #[test]
    fn the_map_has_no_edge_in_the_east_and_west() {
        let (mut over_land, mut over_sea) = (0, 0);
        for seed in 1..=12 {
            let world = world(seed);
            let mut jumps = 0;
            for y in 0..H {
                let (a, b) = (y * W + W - 1, y * W);
                assert_eq!(east(a), b);
                let gap = i32::from(world.elevation[a]) - i32::from(world.elevation[b]);
                jumps += usize::from(gap.abs() > 40);
                if world.cell_region[a] != 0 && world.cell_region[b] != 0 {
                    over_land += 1;
                }
            }
            assert!(jumps < 12, "seed {seed}: the edge shows in {jumps} rows");
            for region in &world.regions[1..] {
                for (list, count) in [(&region.neighbors, 0), (&region.sea_links, 1)] {
                    for &n in list {
                        let gap = region.x.abs_diff(world.regions[n as usize].x);
                        assert!(
                            !(110..=850).contains(&gap),
                            "seed {seed}: {gap} columns apart"
                        );
                        over_sea += usize::from(count == 1 && gap > 850);
                    }
                }
            }
        }
        assert!(over_land > 0, "no land runs over the edge");
        assert!(over_sea > 0, "no boats can cross the edge");
        println!("{over_land} rows of land, {over_sea} sea links over the edge");
    }

    #[test]
    fn currents_follow_the_wind_bands_and_close_over_the_edge() {
        for y in [0.0, 90.0, 270.0, 400.0, 539.0] {
            for x in [0.0, 240.0, 480.0, 719.0] {
                assert_eq!(current(x, y), current(x, y));
                // The map is round, so the field closes over the east edge.
                let (here, round) = (current(x, y), current(x + W as f64, y));
                assert!((here.0 - round.0).abs() < 1e-12, "{x},{y}");
                assert!((here.1 - round.1).abs() < 1e-12, "{x},{y}");
            }
        }
        // Westward by the equator, eastward in mid latitudes, westward at the poles.
        assert!(current(480.0, 270.0).0 < -0.9);
        assert!(current(480.0, 135.0).0 > 0.9);
        assert!(current(480.0, 10.0).0 < -0.6);
    }

    #[test]
    fn currents_from_the_equator_are_warmer_than_from_the_pole() {
        let warm = current_warmth(240.0, 150.0);
        let cold = current_warmth(720.0, 150.0);
        assert!(warm > 0.2, "{warm}");
        assert!(cold < -0.2, "{cold}");
        assert!(warm - cold > 0.4);
        // South of the equator the turning is the other way round.
        assert!(current_warmth(240.0, 390.0) > 0.2);
        assert!(current_warmth(720.0, 390.0) < -0.2);
    }

    #[test]
    fn rivers_reach_the_sea() {
        let world = world(42);
        let is_river = |i: usize| world.flags[i] & FLAG_RIVER != 0;
        let mut reached = vec![false; CELLS];
        let mut queue: Vec<usize> = (0..CELLS)
            .filter(|&i| is_river(i) && world.flags[i] & FLAG_COAST != 0)
            .collect();
        for &i in &queue {
            reached[i] = true;
        }
        while let Some(i) = queue.pop() {
            for n in neighbors8(i) {
                if is_river(n) && !reached[n] {
                    reached[n] = true;
                    queue.push(n);
                }
            }
        }
        assert!((0..CELLS).filter(|&i| is_river(i)).count() > 300);
        assert!((0..CELLS).all(|i| !is_river(i) || reached[i]));
    }

    /// 1237: property checks over several seeds: river cells drain to a neighbor no higher than
    /// themselves (all but under 5%, see below), and every region of a landmass can be walked to
    /// from any other on that landmass.
    #[test]
    fn map_properties_hold_for_many_seeds() {
        for seed in [1, 7, 42, 99, 1234, 31337] {
            let world = world(seed);
            let is_river = |i: usize| world.flags[i] & FLAG_RIVER != 0;
            // The river carver fills small pits so all water reaches the sea (no salt lakes yet, idea 0049),
            // so a few cells climb out of a filled pit. They must stay rare.
            let rivers = (0..CELLS).filter(|&i| is_river(i)).count();
            let mut climbs = 0;
            for i in (0..CELLS).filter(|&i| is_river(i) && world.flags[i] & FLAG_COAST == 0) {
                let (x, y) = (i % W, i / W);
                let lower = [
                    (1i64, 0i64),
                    (-1, 0),
                    (0, 1),
                    (0, -1),
                    (1, 1),
                    (1, -1),
                    (-1, 1),
                    (-1, -1),
                ]
                .iter()
                .any(|&(dx, dy)| {
                    let ny = y as i64 + dy;
                    if ny < 0 || ny >= HEIGHT as i64 {
                        return false;
                    }
                    let n = ny as usize * W + (x as i64 + dx).rem_euclid(W as i64) as usize;
                    (is_river(n) || world.biome[n] <= biome::OCEAN_SHALLOW)
                        && world.elevation[n] <= world.elevation[i]
                });
                climbs += usize::from(!lower);
            }
            assert!(
                climbs * 20 <= rivers,
                "seed {seed}: {climbs} of {rivers} river cells run uphill"
            );
            let mut seen = vec![false; world.regions.len()];
            for start in 1..world.regions.len() {
                if seen[start] {
                    continue;
                }
                let mass = world.regions[start].landmass;
                let mut stack = vec![start];
                seen[start] = true;
                while let Some(r) = stack.pop() {
                    for &n in &world.regions[r].neighbors {
                        let n = n as usize;
                        assert_eq!(
                            world.regions[n].landmass, mass,
                            "seed {seed}: a land neighbor across landmasses"
                        );
                        if !seen[n] {
                            seen[n] = true;
                            stack.push(n);
                        }
                    }
                }
                // Everything left on this landmass must have been reached.
                for (r, region) in world.regions.iter().enumerate().skip(1) {
                    assert!(
                        region.landmass != mass || seen[r],
                        "seed {seed}: region {r} cut off on its own landmass"
                    );
                }
            }
        }
    }

    #[test]
    fn rivers_take_the_name_of_their_source() {
        let mut namer = Namer::new(Rng::new(42, Stream::Names));
        let world = World::generate(&mut Rng::new(42, Stream::Terrain), &mut namer);
        let mut named = 0;
        for region in world.regions.iter().skip(1) {
            if region.river {
                named += 1;
                assert!(!region.river_name.is_empty(), "a river has no name");
            }
            if region.river_name.is_empty() {
                assert_eq!(region.river_source, 0, "an unnamed river has a source");
                continue;
            }
            assert_ne!(region.river_source, 0, "a river has no source");
            let source = &world.regions[region.river_source as usize];
            assert_eq!(region.river_name, namer.river(source.culture));
        }
        assert!(named > 0, "no river regions");
    }
}
