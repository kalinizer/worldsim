//! Names made from syllables. Place and civ names join in later milestones.

use crate::rng::Rng;

const STARTS: &[&str] = &[
    "As", "Bel", "Cor", "Dra", "El", "Fen", "Gal", "Hal", "Il", "Kar", "Lor", "Mar", "Nor", "Or",
    "Per", "Sel", "Tal", "Ul", "Var", "Yr",
];
const MIDDLES: &[&str] = &["a", "e", "i", "o", "an", "en", "ir", "or"];
const ENDS: &[&str] = &[
    "dor", "lia", "mar", "nia", "ra", "ris", "ster", "than", "ther", "via",
];

pub fn world_name(rng: &mut Rng) -> String {
    let start = rng.pick(STARTS);
    let middle = if rng.below(2) == 0 {
        ""
    } else {
        rng.pick(MIDDLES)
    };
    let end = rng.pick(ENDS);
    format!("{start}{middle}{end}")
}
