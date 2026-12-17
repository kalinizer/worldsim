//! Is a guided people better off, and can it still fall? Plays many worlds twice: once with
//! a god that only watches, once with a simple player who acts every 100 years.
//!
//! cargo run --release --manifest-path core/Cargo.toml --example gods -- [seeds] [first seed]

use std::env;

use serde_json::Value;
use world_sim_core::Sim;

fn json(text: &str) -> Value {
    serde_json::from_str(text).unwrap()
}

#[derive(Default)]
struct Played {
    realms: usize,
    rank: u64,
    people: u64,
    god_rank: u64,
    ending: String,
    lost_at: i64,
    acts: u32,
    took: u32,
    favor: f64,
    usurpers: u32,
    laws: u64,
    echoes: usize,
    rivals_left: usize,
    best: f64,
}

fn play(seed: u32, guided: bool) -> Played {
    let mut sim = Sim::new(seed);
    let civs = json(&sim.take_changes_json());
    let pick = civs["civs"].as_array().unwrap();
    let tribe = pick[seed as usize % pick.len()]["id"].as_u64().unwrap() as u32;
    sim.act_json(0, tribe, 0);
    let mut out = Played::default();
    let mut had = false;
    let mut top = 0;
    let mut rounds = 0;
    for round in 0..55 {
        let god = json(&sim.god_json());
        let flock = god["civ"].as_u64().unwrap() as u32;
        if guided && flock != 0 {
            let mut act = |sim: &mut Sim, kind: u8, target: u32, choice: u32| {
                let quote = json(&sim.quote_json(kind, target, choice));
                if quote["blocked"] == "" && quote["odds"].as_u64() >= Some(55) {
                    let outcome = json(&sim.act_json(kind, target, choice));
                    out.acts += 1;
                    out.took += u32::from(outcome["took"] == true);
                }
            };
            for prayer in god["prayers"].as_array().unwrap() {
                act(&mut sim, 23, prayer["id"].as_u64().unwrap() as u32, 0);
            }
            match round % 6 {
                0 => act(
                    &mut sim,
                    12,
                    0,
                    [0, 3, 6, 15, 20, 12][(round / 6) as usize % 6],
                ),
                1 => act(&mut sim, 3, 0, round as u32 % 7),
                2 => act(&mut sim, 10, 0, 0),
                3 => act(&mut sim, 8, flock, 0),
                4 => {
                    let next = god["acts"]
                        .as_array()
                        .unwrap()
                        .iter()
                        .find(|a| a["kind"] == 4)
                        .unwrap();
                    if let Some(first) = next["choices"].get(0) {
                        act(&mut sim, 4, 0, first["id"].as_u64().unwrap() as u32);
                    }
                }
                _ => act(&mut sim, 5, flock, 0),
            }
        }
        for _ in 0..100 {
            sim.tick();
        }
        let after = json(&sim.god_json());
        out.favor = after["favor"].as_f64().unwrap();
        let now = !after["usurper"].is_null();
        out.usurpers += u32::from(now && !had);
        had = now;
        let sum = json(&sim.summary_json());
        rounds += 1;
        top += u32::from(sum["rank"].as_u64().is_some_and(|r| r > 0 && r <= 3));
        if out.lost_at == 0 && after["civ"] == 0 {
            out.lost_at = i64::from(sim.year());
        }
    }
    let god = json(&sim.god_json());
    let sum = json(&sim.summary_json());
    out.best = f64::from(top) / f64::from(rounds);
    out.rank = sum["rank"].as_u64().unwrap();
    out.people = sum["people"].as_u64().unwrap();
    out.god_rank = sum["godRank"].as_u64().unwrap();
    out.realms = god["ending"]["lines"][0]
        .as_str()
        .and_then(|l| l.split(' ').nth(3)?.parse().ok())
        .unwrap_or(0);
    out.ending = god["ending"]["kind"].as_str().unwrap_or("-").to_owned();
    out.laws = god["laws"].as_array().unwrap().len() as u64;
    out.echoes = god["deeds"]
        .as_array()
        .unwrap()
        .iter()
        .map(|d| d["echoes"].as_array().unwrap().len())
        .sum();
    out.rivals_left = god["gods"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|g| g["ended"].is_null())
        .count();
    out
}

fn main() {
    let mut args = env::args()
        .skip(1)
        .map(|a| a.parse::<u32>().expect("a number"));
    let count = args.next().unwrap_or(20);
    let first = args.next().unwrap_or(1);
    let (mut better, mut top, mut idle_top, mut lost, mut fell) = (0, 0.0, 0.0, [0, 0], 0);
    for seed in first..first + count {
        let (idle, guided) = (play(seed, false), play(seed, true));
        better += u32::from(
            guided.best > idle.best || (guided.best == idle.best && guided.people > idle.people),
        );
        top += guided.best;
        idle_top += idle.best;
        lost[0] += u32::from(idle.lost_at != 0);
        lost[1] += u32::from(guided.lost_at != 0);
        fell += u32::from(guided.realms > 2);
        for (name, p) in [("idle", &idle), ("guided", &guided)] {
            println!(
                "{seed:>4} {name:<7} top3 {:>3.0}%  rank {:>2}  people {:>11}  god {}  realms {}  {:<9} lost {:>5}  acts {:>3} took {:>3}  favor {:>3.0}  false voices {}  laws {}  echoes {:>3}  rivals {}",
                p.best * 100.0,
                p.rank,
                p.people,
                p.god_rank,
                p.realms,
                p.ending,
                p.lost_at,
                p.acts,
                p.took,
                p.favor,
                p.usurpers,
                p.laws,
                p.echoes,
                p.rivals_left
            );
        }
    }
    let n = f64::from(count);
    println!(
        "\nguided better in {:.0}% of worlds",
        f64::from(better) / n * 100.0
    );
    println!(
        "time among the top 3 realms: guided {:.0}%, only watched {:.0}%",
        top / n * 100.0,
        idle_top / n * 100.0
    );
    println!(
        "without a people at some point: guided {}, only watched {}; guided people fell twice or more in {fell}",
        lost[1], lost[0]
    );
}
