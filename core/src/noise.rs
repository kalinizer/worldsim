//! Smooth gradient noise. Uses only basic float math, so it is the same everywhere.

use crate::{contract::WIDTH, rng::Rng};

const ROUND: f64 = WIDTH as f64;
/// Over this many cells at the east edge the noise turns into what comes before the west edge.
const SEAM: f64 = 110.0;

const GRADIENTS: [(f64, f64); 8] = [
    (1.0, 0.0),
    (-1.0, 0.0),
    (0.0, 1.0),
    (0.0, -1.0),
    (0.707, 0.707),
    (-0.707, 0.707),
    (0.707, -0.707),
    (-0.707, -0.707),
];

pub struct Noise {
    table: [u8; 256],
}

impl Noise {
    pub fn new(rng: &mut Rng) -> Self {
        let mut table = [0u8; 256];
        for (value, slot) in (0u8..=255).zip(table.iter_mut()) {
            *slot = value;
        }
        for last in (1..256u32).rev() {
            table.swap(last as usize, rng.below(last + 1) as usize);
        }
        Self { table }
    }

    fn corner(&self, ix: i64, iy: i64, dx: f64, dy: f64) -> f64 {
        let first = self.table[(ix & 255) as usize];
        let second = self.table[((i64::from(first) + iy) & 255) as usize];
        let (gx, gy) = GRADIENTS[(second & 7) as usize];
        gx * dx + gy * dy
    }

    /// One layer of noise, roughly -1 to 1.
    pub fn at(&self, x: f64, y: f64) -> f64 {
        let (fx, fy) = (x.floor(), y.floor());
        let (ix, iy) = (fx as i64, fy as i64);
        let (dx, dy) = (x - fx, y - fy);
        let (sx, sy) = (fade(dx), fade(dy));
        let top = mix(
            self.corner(ix, iy, dx, dy),
            self.corner(ix + 1, iy, dx - 1.0, dy),
            sx,
        );
        let bottom = mix(
            self.corner(ix, iy + 1, dx, dy - 1.0),
            self.corner(ix + 1, iy + 1, dx - 1.0, dy - 1.0),
            sx,
        );
        mix(top, bottom, sy) * 1.5
    }

    /// Layers of noise for a spot of the map, `size` cells wide, that close up around the world.
    pub fn rolled(&self, x: f64, y: f64, size: f64, shift: (f64, f64), layers: u32) -> f64 {
        let at = |x: f64| self.layered(x / size + shift.0, y / size + shift.1, layers);
        let x = x.rem_euclid(ROUND);
        let beyond = smooth_step(ROUND - SEAM, ROUND, x);
        if beyond == 0.0 {
            return at(x);
        }
        // Halfway through, two noises would cancel out, so they are made as strong as one.
        let both = (beyond * beyond + (1.0 - beyond) * (1.0 - beyond)).sqrt();
        mix(at(x), at(x - ROUND), beyond) / both
    }

    /// Several layers, each twice as fine and half as strong. Roughly -1 to 1.
    pub fn layered(&self, x: f64, y: f64, layers: u32) -> f64 {
        let (mut sum, mut strength, mut scale, mut total) = (0.0, 1.0, 1.0, 0.0);
        for layer in 0..layers {
            let shift = f64::from(layer) * 37.3;
            sum += self.at(x * scale + shift, y * scale - shift) * strength;
            total += strength;
            strength *= 0.5;
            scale *= 2.0;
        }
        sum / total
    }
}

fn fade(t: f64) -> f64 {
    t * t * t * (t * (t * 6.0 - 15.0) + 10.0)
}

pub fn mix(a: f64, b: f64, t: f64) -> f64 {
    a + (b - a) * t
}

/// 0 below `low`, 1 above `high`, and a smooth step between.
pub fn smooth_step(low: f64, high: f64, value: f64) -> f64 {
    let t = ((value - low) / (high - low)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}
