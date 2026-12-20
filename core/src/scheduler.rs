//! The tick scheduler: how long one tick is, from the in-game date alone (0007, 0008).
//!
//! Hard rule: tick length depends only on the date, never on the camera, the speed setting or the
//! frame rate. Today every era uses one year per tick, because every system's yearly odds, the
//! golden run, the history targets and god-game saves are built on yearly ticks. The table is the
//! single place to change that once a shorter tick is chosen for some eras; each system will then
//! need its yearly odds scaled by `tick_twelfths(year) / 12`.

use crate::contract::START_YEAR;

/// One row of the era tick table: from this year on, a tick is this many twelfths of a year.
/// Twelfths, so a month is 1 and a year is 12.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct EraTick {
    pub from_year: i32,
    pub twelfths: u32,
    pub name: &'static str,
}

/// 0008: the era tick table, oldest era first. All rows are one year until the switch to
/// shorter ticks is decided; the rows name the eras the plan in WORLD_SIM.md Part 3 uses.
pub const ERA_TICKS: [EraTick; 4] = [
    EraTick {
        from_year: START_YEAR,
        twelfths: 12,
        name: "Deep past",
    },
    EraTick {
        from_year: -800,
        twelfths: 12,
        name: "Classical",
    },
    EraTick {
        from_year: 1_500,
        twelfths: 12,
        name: "Early modern",
    },
    EraTick {
        from_year: 1_900,
        twelfths: 12,
        name: "Modern",
    },
];

/// 0007: the length of the tick that starts in `year`, in twelfths of a year.
pub fn tick_twelfths(year: i32) -> u32 {
    ERA_TICKS
        .iter()
        .rev()
        .find(|row| year >= row.from_year)
        .map_or(ERA_TICKS[0].twelfths, |row| row.twelfths)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_table_runs_in_date_order_and_covers_the_whole_run() {
        for pair in ERA_TICKS.windows(2) {
            assert!(pair[0].from_year < pair[1].from_year);
        }
        assert_eq!(ERA_TICKS[0].from_year, START_YEAR);
        assert!(ERA_TICKS.iter().all(|row| (1..=12).contains(&row.twelfths)));
    }

    #[test]
    fn every_tick_is_a_year_until_shorter_ticks_are_chosen() {
        for year in [START_YEAR, -1, 0, 1_499, 1_500, 2_400, 9_000] {
            assert_eq!(tick_twelfths(year), 12, "{year}");
        }
        // Before the start, the first row still answers.
        assert_eq!(tick_twelfths(START_YEAR - 100), 12);
    }
}
