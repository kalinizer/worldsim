//! The crust: plates that drift, push up mountains where they meet, tear open where
//! they part, and leave chains of islands where one slides over a hot spot.

use serde::Serialize;

use crate::{
    contract::{HEIGHT, WIDTH},
    noise::{Noise, smooth_step},
    rng::Rng,
};

const W: f64 = WIDTH as f64;
const H: f64 = HEIGHT as f64;

/// One piece of the crust. Its name on the map is its number.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Plate {
    pub id: u8,
    pub x: f64,
    pub y: f64,
    /// Where it drifts, in cells per million years or so. The length is 0.3 to 1.
    pub dx: f64,
    pub dy: f64,
}

/// What the crust does at one spot.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Crust {
    pub plate: u8,
    /// Cells to the nearest border between plates.
    pub gap: f64,
    /// How fast the plates close in on each other there: above 0 they collide, below they part.
    pub closing: f64,
    /// The way to the border and beyond, of length 1.
    pub nx: f64,
    pub ny: f64,
    /// Whether this side rides over the other when they collide.
    pub over: bool,
}

pub struct Plates {
    pub list: Vec<Plate>,
    /// Middles and sizes of the volcanoes over hot spots.
    pub cones: Vec<(f64, f64, f64)>,
    warp: Noise,
}

/// How far `to` lies east of `from`, the short way round. The world is round, so east and west meet.
pub fn across(from: f64, to: f64) -> f64 {
    let d = to - from;
    if d > W / 2.0 {
        d - W
    } else if d < -W / 2.0 {
        d + W
    } else {
        d
    }
}

/// A direction without trigonometry, so every machine gets the same one.
fn direction(rng: &mut Rng) -> (f64, f64) {
    for _ in 0..50 {
        let (x, y) = (2.0 * rng.fraction() - 1.0, 2.0 * rng.fraction() - 1.0);
        let length = (x * x + y * y).sqrt();
        if (0.1..=1.0).contains(&length) {
            return (x / length, y / length);
        }
    }
    (1.0, 0.0)
}

impl Plates {
    pub fn draw(rng: &mut Rng) -> Plates {
        let warp = Noise::new(rng);
        let count = 11 + rng.below(5) as usize;
        let mut list: Vec<Plate> = Vec::new();
        while list.len() < count {
            let mut best = (-1.0, 0.0, 0.0);
            for _ in 0..6 {
                let (x, y) = (W * rng.fraction(), H * rng.fraction());
                let gap = list
                    .iter()
                    .map(|p| across(p.x, x).powi(2) + (p.y - y).powi(2))
                    .fold(f64::MAX, f64::min);
                if gap > best.0 {
                    best = (gap, x, y);
                }
            }
            let (dx, dy) = direction(rng);
            let speed = 0.3 + 0.7 * rng.fraction();
            list.push(Plate {
                id: list.len() as u8 + 1,
                x: best.1,
                y: best.2,
                dx: dx * speed,
                dy: dy * speed,
            });
        }
        let mut plates = Plates {
            list,
            cones: Vec::new(),
            warp,
        };
        // The plate slides over the hot spot, so the older cones have drifted along with it.
        for _ in 0..2 + rng.below(3) {
            let (x, y) = (W * rng.fraction(), 90.0 + (H - 180.0) * rng.fraction());
            let plate = &plates.list[usize::from(plates.at(x, y).plate) - 1];
            let (dx, dy) = (plate.dx, plate.dy);
            for age in 0..4 + rng.below(4) {
                let step = f64::from(age);
                let gap = step * (15.0 + 6.0 * rng.fraction());
                plates
                    .cones
                    .push((x + dx * gap, y + dy * gap, 10.0 - 0.8 * step));
            }
        }
        plates
    }

    pub fn at(&self, x: f64, y: f64) -> Crust {
        // Borders wind like coasts do.
        let wx = x + 34.0 * self.warp.rolled(x, y, 95.0, (0.0, 0.0), 4);
        let wy = y + 34.0 * self.warp.rolled(x, y, 95.0, (37.0, 71.0), 4);
        let (mut first, mut second) = ((f64::MAX, 0), (f64::MAX, 0));
        for (index, plate) in self.list.iter().enumerate() {
            let d = across(wx, plate.x).powi(2) + (plate.y - wy).powi(2);
            if d < first.0 {
                second = first;
                first = (d, index);
            } else if d < second.0 {
                second = (d, index);
            }
        }
        let (a, b) = (&self.list[first.1], &self.list[second.1]);
        let (sx, sy) = (across(a.x, b.x), b.y - a.y);
        let apart = (sx * sx + sy * sy).sqrt().max(1.0);
        let (nx, ny) = (sx / apart, sy / apart);
        Crust {
            plate: a.id,
            gap: (second.0 - first.0) / (2.0 * apart),
            closing: (a.dx - b.dx) * nx + (a.dy - b.dy) * ny,
            nx,
            ny,
            over: (a.id ^ b.id) & 1 == u8::from(a.id < b.id),
        }
    }

    /// Turns the world, so that `seam` becomes the edge of the map.
    pub fn turn(&mut self, seam: f64) {
        let turned = |x: f64| (x - seam).rem_euclid(W);
        for plate in &mut self.list {
            plate.x = turned(plate.x);
        }
        for cone in &mut self.cones {
            cone.0 = turned(cone.0);
        }
    }

    /// How much the cones of the hot spots lift this spot, 0 to 1.
    pub fn cone(&self, x: f64, y: f64) -> f64 {
        self.cones
            .iter()
            .map(|&(cx, cy, r)| {
                let d = (across(x, cx).powi(2) + (cy - y).powi(2)).sqrt();
                (1.0 - d / (r * 1.6)).max(0.0)
            })
            .fold(0.0, f64::max)
    }
}

impl Crust {
    /// How much the sea floor and the coast rise here: up where plates meet, down where they part.
    pub fn lift(&self) -> f64 {
        if self.closing > 0.0 {
            0.42 * self.closing.min(1.2) * (1.0 - smooth_step(8.0, 62.0, self.gap))
        } else {
            0.55 * self.closing.max(-1.2) * (1.0 - smooth_step(0.0, 46.0, self.gap))
        }
    }

    /// The row of volcanoes behind a deep-sea trench, 0 to 1.
    pub fn arc(&self) -> f64 {
        if self.closing <= 0.15 || !self.over {
            return 0.0;
        }
        smooth_step(0.15, 0.7, self.closing)
            * (1.0 - smooth_step(3.0, 11.0, (self.gap - 13.0).abs()))
    }

    /// How high the crust folds up on land, 0 to 1. `both` is true where land meets land.
    pub fn fold(&self, both: bool) -> f64 {
        let push = smooth_step(0.05, 0.75, self.closing);
        let shape = if both {
            1.0 - smooth_step(5.0, 31.0, self.gap)
        } else {
            1.0 - smooth_step(3.0, 19.0, (self.gap - 17.0).abs())
        };
        push * shape
    }

    /// How deep the land tears open, 0 to 1.
    pub fn rift(&self) -> f64 {
        smooth_step(0.2, 0.9, -self.closing) * (1.0 - smooth_step(2.0, 17.0, self.gap))
    }

    /// How often the ground shakes, 0 to 1. Plates that slide past each other shake too.
    pub fn strain(&self) -> f64 {
        let near = 1.0 - smooth_step(4.0, 40.0, self.gap);
        near * (0.35 + 0.65 * smooth_step(0.0, 0.8, self.closing.abs()))
    }
}
