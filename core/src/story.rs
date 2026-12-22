//! The story layer: reads history once a year and tells it as chapters, arcs, omens and
//! obituaries, so watching a world feels like following a few people through big events.
//!
//! Reporting only. Nothing here is read by the simulation, it draws no random numbers and it
//! is not part of `state_hash`, so the golden run and every saved game stay the same. Where
//! it needs variety it hashes the seed, the year and a counter instead of rolling dice.

use std::collections::{BTreeMap, BTreeSet};

use crate::{
    contract::{
        Arc, CastEntry, Chapter, PersonTies, START_YEAR, StoryChanges, StoryNote, Tension, Tie,
        age, arc_kind, climate_era, event, faith_kind, government, land_state, note_kind,
        person_kind, route_kind, stage, status,
    },
    diplomacy::{pair, year_text},
    history::History,
};

/// A town that once held this many people gets a death notice when it is abandoned.
const GREAT_CITY: u32 = 20_000;

/// Years in one chapter.
pub const CHAPTER_YEARS: i32 = 100;
/// Tension at which the map shows a storm cloud and the chronicle an omen.
pub const STORM: f64 = 0.6;
/// Tension must fall below this before the same realm can bring another omen.
const CALM: f64 = 0.45;
/// Years between two omens about the same realm or pair.
const OMEN_GAP: i32 = 25;

/// 0810: the sign each culture saw in a realm's trouble, in the order of the cultures (contract Folk.culture).
const OMEN_SIGNS: [&str; 18] = [
    "Its priests saw the great bell crack on a feast day.",
    "Its augurs saw it in birds that flew to the left.",
    "Its astrologers read it in a red star over the citadel.",
    "Its seers saw ravens fly south out of season.",
    "Its druids found the sacred spring gone muddy.",
    "Its monks said the temple bees had swarmed away.",
    "Its diviners read it in cracked oracle bones.",
    "Its shrine keepers saw the cherry trees bloom in autumn.",
    "Its sages saw a comet with two tails.",
    "Its learned men read it in an eclipse at the new moon.",
    "Its griots sang of a lion seen in the market.",
    "Its elders dreamed of the rain bird falling silent.",
    "Its priests saw the sun eaten at noon.",
    "Its seers found the signs wrong in the offerings.",
    "Its navigators saw the stars wrong in the sky.",
    "Its shamans heard the drum split in the cold.",
    "Its priests saw the river rise too little.",
    "Its elders saw the elk herds turn away from the valley.",
];
/// Importance from which an event joins the arcs it touches.
const ARC_WORTHY: u8 = 45;
/// Wars between the same pair before they count as a feud.
const FEUD_WARS: u32 = 3;
/// Importance at least of a watch moment.
pub const MOMENT: u8 = 70;
/// Note text limit, in characters.
const NOTE_TEXT: usize = 280;

/// Base importance by event type, in `contract::event` order.
const BASE: [u8; 11] = [35, 20, 15, 25, 55, 30, 25, 10, 10, 20, 25];

/// What the story layer remembers about one civ.
#[derive(Clone, Default)]
struct CivTrack {
    began_as_tribe: bool,
    /// Born when it broke away from another realm.
    breakaway: u16,
    peak_people: f64,
    peak_year: i32,
    peak_regions: u32,
    rise_arc: u32,
    rebel_arc: u32,
    stand_arc: u32,
    /// Last year it was at war.
    last_war: i32,
    omen_year: i32,
    warned: bool,
    stage: u8,
}

/// A war the story layer is following.
struct WarTrack {
    arc: u32,
    started: i32,
    /// Population of the lower and the higher id when it started.
    people: [f64; 2],
    taken: [u32; 2],
    name: String,
}

/// A ruler on the throne, for reign arcs.
struct Reign {
    person: u32,
    since: i32,
    regions: u32,
}

/// A prophecy made when a faith was founded, and how it can come true.
struct Prophecy {
    faith: u16,
    kind: u8,
    founded: i32,
    done: bool,
}

/// 0104: a long drought the story gives a name, and whom it struck.
struct Drought {
    civ: u16,
    region: u16,
    event: u32,
    start: i32,
    years: i32,
    name: String,
    people: f64,
    /// 0 waiting for the end, 1 told at the end, 2 remembered a century on.
    told: u8,
}

#[derive(Default)]
pub struct StoryState {
    prologue: Option<String>,
    notes: Vec<StoryNote>,
    note_count: u32,
    arcs: Vec<Arc>,
    changed_arcs: BTreeSet<u32>,
    tensions: Vec<Tension>,
    chapters_out: Vec<Chapter>,
    chapter_count: u32,
    cast: Vec<CastEntry>,
    cast_changed: bool,
    moments: Vec<u32>,

    civs: BTreeMap<u16, CivTrack>,
    /// 0574: named fights each general has won.
    battle_wins: BTreeMap<u32, u32>,
    /// 0618: royal houses that have had their motto told.
    houses: BTreeSet<String>,
    /// 0877: towns that grew large: their most people and the year of it, by settlement.
    cities: BTreeMap<u16, (u32, i32)>,
    /// 0433: the last year each realm's festival was told.
    festivals: BTreeMap<u16, i32>,
    /// 0499: faiths whose calendar has been told, counted like `faiths_seen`.
    calendars_seen: usize,
    /// 0824: great realms that fell, with the year and their old seat, waiting for the news to
    /// travel to far lands.
    rumors: Vec<(u16, i32, u16)>,
    /// 0768: falls of realms of six regions or more: who, when, on which landmass.
    falls: Vec<(u16, i32, u16)>,
    /// When a systems collapse was last told.
    collapse_told: i32,
    /// 0742: pairs whose stronger side's scribes have called the other barbarians.
    barbarians: BTreeSet<(u16, u16)>,
    /// 0494: faiths whose followers were tried as heretics, so it is told once per faith.
    heresies: BTreeSet<u16>,
    /// 0501: the year each realm's end-of-the-world preachers were last told.
    doom_told: BTreeMap<u16, i32>,
    /// 0501: the last year each realm was at war, and the last year it had a disaster or a fall.
    hard_years: BTreeMap<u16, (i32, i32)>,
    /// 0506: tribes whose shamans have been told.
    shamans: BTreeSet<u16>,
    /// 0814: realms that nearly fell and held on: the year of their last stand and their peak lands then.
    near_falls: BTreeMap<u16, (i32, u32)>,
    /// 0816: the year each great realm was last at war, or was founded.
    peace_since: BTreeMap<u16, i32>,
    /// 0669: realms whose golden age has been marked with a parade, until the year it ends.
    parades: BTreeMap<u16, i32>,
    /// 0630: regions whose battlefield already has a name.
    fields: BTreeSet<u16>,
    /// 0363: named fights where coins may have been buried: (year, region, battle name, loser).
    hoards: Vec<(i32, u16, String, u16)>,
    hoard_told: i32,
    /// 0118: each climate era the world has had, with the year it began.
    climate_past: Vec<(i32, u8)>,
    /// 0118: kinds of old climate already found, and the last year one was told.
    climate_read: BTreeSet<u8>,
    climate_told: i32,
    /// 0317: pairs of realms whose trade road has a name.
    named_roads: BTreeSet<(u16, u16)>,
    /// 0296: per realm, its ruler and how many roads opened in that reign.
    road_reigns: BTreeMap<u16, (u32, u32)>,
    /// 0681: pairs of great realms that have met, so each first meeting is told once.
    met: BTreeSet<(u16, u16)>,
    /// 0270: the last year a town of each realm was told as newly risen from a village.
    promoted: BTreeMap<u16, i32>,
    /// 0722: the last year each pair of allied rulers visited one another.
    visits: BTreeMap<(u16, u16), i32>,
    /// 0104: long droughts with names, until the century after they end.
    droughts: Vec<Drought>,
    wars: BTreeMap<(u16, u16), WarTrack>,
    war_counts: BTreeMap<(u16, u16), u32>,
    feud_arcs: BTreeMap<(u16, u16), u32>,
    pair_omens: BTreeMap<(u16, u16), (bool, i32)>,
    ruler_wars: BTreeMap<(u32, u32), u32>,
    /// Per realm: how many discoveries it knew and since when (0399).
    learning: BTreeMap<u16, (u8, i32, bool)>,
    /// Wars each general won (0574), for the cast and for legends.
    victories: BTreeMap<u32, u32>,
    reigns: BTreeMap<u16, Reign>,
    leader: u16,
    last_owner: Vec<u16>,
    last_status: BTreeMap<(u16, u16), u8>,
    /// How each pair's relation changed: year and new status, at most 12, oldest first.
    relation_log: BTreeMap<(u16, u16), Vec<(i32, u8)>>,
    prophecies: Vec<Prophecy>,
    faiths_seen: usize,
    /// This chapter's events: importance, id, type, civs, text.
    chapter_events: Vec<(u8, u32, u8, Vec<u16>, String)>,
    chapter_arcs: BTreeSet<u32>,
    chapter_people: BTreeMap<u32, (u8, u16, String)>,
    chapter_plagues: u32,
    chapter_wars: u32,
    chapter_discoveries: u32,
    /// Last variant used per grammar key, so lines do not repeat back to back.
    said: BTreeMap<&'static str, u64>,
    salt: u64,
}

/// A small text grammar: `[a|b|c]` picks one choice, and groups may nest. The choice comes
/// from a hash, never from the dice.
pub fn expand(template: &str, mut roll: u64) -> String {
    fn next(roll: &mut u64) -> u64 {
        *roll = roll
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        *roll >> 33
    }
    fn group(chars: &[char], at: &mut usize, roll: &mut u64) -> String {
        // `at` points just past '['. Split the group into top-level choices.
        let mut choices: Vec<(usize, usize)> = Vec::new();
        let mut depth = 0;
        let mut start = *at;
        while *at < chars.len() {
            match chars[*at] {
                '[' => depth += 1,
                ']' if depth == 0 => break,
                ']' => depth -= 1,
                '|' if depth == 0 => {
                    choices.push((start, *at));
                    start = *at + 1;
                }
                _ => {}
            }
            *at += 1;
        }
        choices.push((start, *at));
        *at += 1;
        let (from, to) = choices[(next(roll) % choices.len() as u64) as usize];
        let inner: String = chars[from..to].iter().collect();
        expand_with(&inner, roll)
    }
    fn expand_with(text: &str, roll: &mut u64) -> String {
        let chars: Vec<char> = text.chars().collect();
        let mut out = String::new();
        let mut at = 0;
        while at < chars.len() {
            if chars[at] == '[' {
                at += 1;
                out.push_str(&group(&chars, &mut at, roll));
            } else {
                out.push(chars[at]);
                at += 1;
            }
        }
        out
    }
    expand_with(template, &mut roll)
}

/// Mixes numbers into one, for choices that must look random but stay the same every run.
pub(crate) fn mix(parts: &[u64]) -> u64 {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for &part in parts {
        for byte in part.to_le_bytes() {
            h = (h ^ u64::from(byte)).wrapping_mul(0x0000_0100_0000_01b3);
        }
    }
    h
}

fn clamp_text(text: String) -> String {
    if text.chars().count() <= NOTE_TEXT {
        return text;
    }
    let cut: String = text.chars().take(NOTE_TEXT - 1).collect();
    let cut = cut
        .rsplit_once(' ')
        .map_or(cut.clone(), |(head, _)| head.to_owned());
    // Never leave a name half wrapped.
    let cut = if cut.matches('*').count() % 2 == 1 {
        cut.rsplit_once('*')
            .map_or(cut.clone(), |(head, _)| head.trim_end().to_owned())
    } else {
        cut
    };
    format!("{}…", cut.trim_end_matches([',', ';', ' ']))
}

/// A whole number with thousands separators. From 10,000 up it is rounded to four figures:
/// 3,990,757 is "3,990,000".
/// The same text with its first letter in upper case.
fn upper_first(text: &str) -> String {
    let mut chars = text.chars();
    chars
        .next()
        .map_or_else(String::new, |c| c.to_uppercase().chain(chars).collect())
}

pub fn about(value: f64) -> String {
    let mut n = value.max(0.0) as u64;
    let mut scale = 1;
    while n >= 10_000 {
        n /= 10;
        scale *= 10;
    }
    let digits = (n * scale).to_string();
    let mut out = String::new();
    for (i, c) in digits.chars().enumerate() {
        if i > 0 && (digits.len() - i).is_multiple_of(3) {
            out.push(',');
        }
        out.push(c);
    }
    out
}

fn number_word(n: usize) -> &'static str {
    match n {
        2 => "Two",
        3 => "Three",
        4 => "Four",
        5 => "Five",
        _ => "Many",
    }
}

fn plural(n: u32, one: &str, many: &str) -> String {
    if n == 1 {
        format!("1 {one}")
    } else {
        format!("{n} {many}")
    }
}

impl StoryState {
    pub fn take(&mut self) -> StoryChanges {
        let arcs = std::mem::take(&mut self.changed_arcs)
            .into_iter()
            .map(|id| self.arcs[id as usize - 1].clone())
            .collect();
        StoryChanges {
            prologue: self.prologue.take(),
            notes: std::mem::take(&mut self.notes),
            arcs,
            tensions: self.tensions.clone(),
            chapters: std::mem::take(&mut self.chapters_out),
            cast: std::mem::replace(&mut self.cast_changed, false).then(|| self.cast.clone()),
            moments: std::mem::take(&mut self.moments),
        }
    }

    fn arc_mut(&mut self, id: u32) -> &mut Arc {
        self.changed_arcs.insert(id);
        &mut self.arcs[id as usize - 1]
    }
}

/// Default importance at the moment an event is written. Refined at the end of the year.
pub fn first_importance(kind: u8, major: bool) -> u8 {
    BASE.get(kind as usize).copied().unwrap_or(10) + if major { 25 } else { 0 }
}

impl History {
    /// Writes the prologue. Called once, right after the world is made.
    pub fn write_prologue(&mut self, world_name: &str) {
        let land = self.world.regions.len().saturating_sub(1);
        let mut masses: BTreeMap<u16, u32> = BTreeMap::new();
        let mut rivers = 0;
        let mut biomes = [0u32; 10];
        for region in self.world.regions.iter().skip(1) {
            *masses.entry(region.landmass).or_insert(0) += region.area;
            rivers += u32::from(region.river);
            if let Some(count) = biomes.get_mut(region.biome as usize) {
                *count += 1;
            }
        }
        let big = masses.values().filter(|&&area| area > 2_000).count();
        let tribes = self.alive.len();
        let feature = match (0..10)
            .max_by_key(|&b| (biomes[b], std::cmp::Reverse(b)))
            .unwrap_or(2)
        {
            2 => "[green grassland|long grasslands]",
            3 => "[open steppe|wind-swept steppe]",
            4 => "[deep forest|old forests]",
            5 => "[steaming jungle|thick jungle]",
            6 => "[dry desert|wide deserts]",
            7 | 8 => "[cold tundra|frozen plains]",
            _ => "[high mountains|stone peaks]",
        };
        let lands = match big {
            0 | 1 => "one great land".to_owned(),
            n => format!("{} great lands", number_word(n).to_lowercase()),
        };
        let roll = mix(&[u64::from(self.seed), 0x9e11]);
        let text = expand(
            &format!(
                "[Before the first city|Before any crown|In the beginning] there was *{world_name}*: {lands} of {feature}, cut by {rivers} rivers and parted into {} regions. \
                 {tribes} [wandering bands|small peoples|families of hunters] [walked it|lived on it|followed its herds], and none of them knew the others. \
                 [This is their story.|What follows is what became of them.|Their story begins here.]",
                about(land as f64)
            ),
            roll,
        );
        self.story.prologue = Some(text);
        self.story.last_owner = self.owner.clone();
    }

    /// The narrator's yearly pass. Runs last in the tick. Reads history, never changes it.
    pub fn tell_story(&mut self) {
        self.story.salt = mix(&[u64::from(self.seed), self.year as u64]);
        let ranks = self.story_ranks();
        self.story_score(&ranks);
        self.story_civs(&ranks);
        self.story_wars(&ranks);
        self.story_barbarians();
        self.story_battles(&ranks);
        self.story_reigns(&ranks);
        self.story_meetings(&ranks);
        self.story_roads(&ranks);
        self.story_customs(&ranks);
        self.story_old_climates(&ranks);
        self.story_calendars();
        self.story_hoards(&ranks);
        self.story_peace_and_parades(&ranks);
        self.story_near_falls();
        self.story_rumors(&ranks);
        self.story_collapses();
        self.story_heresies();
        self.story_doom();
        self.story_shamans();
        self.story_fields();
        self.story_relations();
        self.story_tension();
        self.story_prophecies();
        self.story_gather();
        self.story_learning(&ranks);
        self.story_cities(&ranks);
        self.story_droughts();
        self.story_visits(&ranks);
        self.story_mottos(&ranks);
        if (self.year - START_YEAR) % 50 == 0 {
            self.story_census(&ranks);
        }
        if (self.year - START_YEAR) % 10 == 0 {
            self.story_cast(&ranks);
        }
        if (self.year - START_YEAR) % CHAPTER_YEARS == 0 {
            self.story_chapter(&ranks);
        }
        self.story.last_owner.clone_from(&self.owner);
    }

    /// Living realms, most people first, lowest id on ties.
    fn story_ranks(&self) -> Vec<u16> {
        let mut realms = self.realms();
        realms.sort_by(|&a, &b| {
            self.civ(b)
                .population
                .total_cmp(&self.civ(a).population)
                .then(a.cmp(&b))
        });
        realms
    }

    fn rank_bonus(ranks: &[u16], civs: &[u16]) -> u8 {
        let best = civs
            .iter()
            .filter_map(|c| ranks.iter().position(|r| r == c))
            .min();
        match best {
            Some(0) => 15,
            Some(1..=2) => 10,
            Some(3..=7) => 5,
            _ => 0,
        }
    }

    /// 0013: one importance score per event, the same for speed rules, alerts and chronicle.
    fn story_score(&mut self, ranks: &[u16]) {
        let year = self.year;
        let mut moments = Vec::new();
        // Watch moments: new rulers, new realms and declarations of war (1309).
        let mut crowned: Vec<(u16, String)> = Vec::new();
        for &civ in ranks {
            let ruler = self.civ(civ).ruler;
            let before = self.story.reigns.get(&civ).map_or(0, |r| r.person);
            if ruler != 0
                && ruler != before
                && let Some(person) = self.persons.get(ruler as usize)
            {
                crowned.push((civ, person.name.clone()));
            }
        }
        let mut new_realms: Vec<u16> = Vec::new();
        for &civ in ranks {
            let was = self.story.civs.get(&civ).map(|t| t.stage);
            let now = self.civ(civ).stage;
            let founded = self.civ(civ).founded == year;
            if (founded || was == Some(stage::TRIBE)) && now != stage::TRIBE {
                new_realms.push(civ);
            }
        }
        let mut new_wars: Vec<(u16, u16)> = Vec::new();
        for (&key, pact) in &self.pacts {
            if pact.status == status::WAR
                && self
                    .story
                    .last_status
                    .get(&key)
                    .copied()
                    .unwrap_or(status::NEUTRAL)
                    != status::WAR
            {
                new_wars.push(key);
            }
        }
        let mut crowned_done: BTreeSet<u16> = BTreeSet::new();
        let mut wars_done: BTreeSet<(u16, u16)> = BTreeSet::new();
        let mut realms_done: BTreeSet<u16> = BTreeSet::new();
        for event in self.events.iter_mut().rev() {
            if event.year != year {
                break;
            }
            let mut score = u32::from(BASE.get(event.kind as usize).copied().unwrap_or(10));
            if event.major {
                score += 25;
            }
            if event.epoch {
                score += 20;
            }
            score += u32::from(Self::rank_bonus(ranks, &event.civs));
            let mut moment = false;
            if let Some(&(civ, _)) = crowned
                .iter()
                .find(|(civ, name)| event.civs.contains(civ) && event.text.contains(name.as_str()))
                .filter(|(civ, _)| !crowned_done.contains(civ))
            {
                crowned_done.insert(civ);
                moment = true;
            }
            if event.kind == event::WAR && event.civs.len() >= 2 {
                let key = crate::diplomacy::pair(event.civs[0], event.civs[1]);
                if new_wars.contains(&key) && wars_done.insert(key) {
                    moment = true;
                }
            }
            if event.kind == event::FOUNDING
                && let Some(&civ) = event.civs.first()
                && new_realms.contains(&civ)
                && realms_done.insert(civ)
            {
                moment = true;
            }
            if moment {
                score = score.max(u32::from(MOMENT));
                moments.push(event.id);
            }
            event.importance = score.min(100) as u8;
        }
        moments.reverse();
        self.story.moments.extend(moments);
    }

    /// Births, peaks, rises, falls, last stands and the leading power.
    fn story_civs(&mut self, ranks: &[u16]) {
        let year = self.year;
        // New civs and growth.
        for &id in &self.alive.clone() {
            let civ = self.civ(id);
            let (population, regions, stage_now, founded) =
                (civ.population, civ.regions, civ.stage, civ.founded);
            let mut breakaway = 0;
            if founded == year && stage_now != stage::TRIBE {
                breakaway = self
                    .events
                    .iter()
                    .rev()
                    .take_while(|e| e.year == year)
                    .find(|e| e.kind == event::COLLAPSE && e.civs.first() == Some(&id))
                    .and_then(|e| e.civs.get(1).copied())
                    .unwrap_or(0);
            }
            let track = self.story.civs.entry(id).or_insert_with(|| CivTrack {
                began_as_tribe: stage_now == stage::TRIBE,
                breakaway,
                peak_year: year,
                omen_year: i32::MIN / 2,
                stage: stage_now,
                ..CivTrack::default()
            });
            if population > track.peak_people {
                track.peak_people = population;
                track.peak_year = year;
            }
            track.peak_regions = track.peak_regions.max(regions);
            track.stage = stage_now;
        }
        // The leading power and turning points (0813), rise of a nobody (0826),
        // rebellion to empire (0807).
        let leader = ranks.first().copied().unwrap_or(0);
        let old = self.story.leader;
        if leader != old && leader != 0 {
            if old != 0 && self.is_alive(old) && (self.year - START_YEAR) > 50 {
                let event = self.story_biggest(leader);
                let (a, b) = (self.civ(leader).name.clone(), self.civ(old).name.clone());
                let text = self.story_say(
                    "turn",
                    &format!(
                        "[*{a}* overtook *{b}* as the greatest power in the world.|The world's first place passed from *{b}* to *{a}*.|*{a}* now outnumbered *{b}*, and the balance of the world turned.]"
                    ),
                );
                let region = self.civ(leader).home;
                self.story_note(
                    note_kind::TURNING_POINT,
                    &[leader, old],
                    region,
                    &[],
                    event,
                    0,
                    65,
                    text,
                );
            }
            if let Some(arc) = self
                .story
                .civs
                .get(&old)
                .map(|t| t.rise_arc)
                .filter(|&a| a != 0)
            {
                self.story_end_arc(
                    arc,
                    "It held the first place in the world until another rose.",
                );
                if let Some(track) = self.story.civs.get_mut(&old) {
                    track.rise_arc = 0;
                }
            }
            let track = self.story.civs.get(&leader).cloned().unwrap_or_default();
            if track.began_as_tribe && track.rise_arc == 0 && (self.year - START_YEAR) > 100 {
                let name = self.civ(leader).name.clone();
                let founded = self.civ(leader).founded;
                let recap = format!(
                    "Once a band of wanderers, *{name}* grew into the largest realm in the world by {}.",
                    year_text(year)
                );
                let title = self.story_say("rise", &format!("[The Rise of *{name}*|From Camps to Crowns: *{name}*|The Rise of a Nobody: *{name}*]"));
                let arc = self.story_open_arc(
                    arc_kind::RISE,
                    title,
                    &[leader],
                    &[],
                    self.civ(leader).home,
                    founded,
                    recap,
                );
                if let Some(t) = self.story.civs.get_mut(&leader) {
                    t.rise_arc = arc;
                }
            }
            self.story.leader = leader;
        }
        for &id in ranks.iter().take(3) {
            let track = self.story.civs.get(&id).cloned().unwrap_or_default();
            if track.breakaway == 0 || track.rebel_arc != 0 {
                continue;
            }
            if self.civ(id).stage >= stage::EMPIRE || ranks.first() == Some(&id) {
                let name = self.civ(id).name.clone();
                let from = self.civ(track.breakaway).name.clone();
                let recap = format!(
                    "*{name}* began as rebels against *{from}* and became one of the great powers of the world by {}.",
                    year_text(year)
                );
                let title = self.story_say("rebel", &format!("[From Rebellion to Empire: *{name}*|The Rebels Who Took the World: *{name}*]"));
                let start = self.civ(id).founded;
                let arc = self.story_open_arc(
                    arc_kind::REBEL_TO_EMPIRE,
                    title,
                    &[id, track.breakaway],
                    &[],
                    self.civ(id).home,
                    start,
                    recap,
                );
                self.story_end_arc(arc, "");
                if let Some(t) = self.story.civs.get_mut(&id) {
                    t.rebel_arc = arc;
                }
            }
        }
        // Last stands (0805).
        for &id in &self.realms() {
            let track = self.story.civs.get(&id).cloned().unwrap_or_default();
            let regions = self.civ(id).regions;
            let at_war = !self.wars_of(id).is_empty();
            if at_war && let Some(t) = self.story.civs.get_mut(&id) {
                t.last_war = year;
            }
            if track.stand_arc == 0
                && track.peak_regions >= 6
                && regions <= (track.peak_regions / 5).max(2)
                && regions > 0
                && at_war
            {
                let name = self.civ(id).name.clone();
                let seat = self.civ(id).home;
                let place = self.region_name(seat).to_owned();
                let recap = format!(
                    "Once master of {} lands, *{name}* was down to {} and fought on from {place}.",
                    track.peak_regions, regions
                );
                let title = self.story_say(
                    "stand",
                    &format!(
                        "[The Last Stand of *{name}*|*{name}* at Bay|The Last Days of *{name}*]"
                    ),
                );
                let arc =
                    self.story_open_arc(arc_kind::LAST_STAND, title, &[id], &[], seat, year, recap);
                let text = self.story_say(
                    "stand-note",
                    &format!("[With its back to the wall, *{name}* gathered what was left at {place}.|*{name}* made ready for a last stand at {place}.]"),
                );
                self.story_note(note_kind::ARC, &[id], seat, &[], 0, arc, 55, text);
                if let Some(t) = self.story.civs.get_mut(&id) {
                    t.stand_arc = arc;
                }
            } else if track.stand_arc != 0 && !at_war && year - track.last_war >= 10 {
                let began = self
                    .story
                    .arcs
                    .iter()
                    .find(|a| a.id == track.stand_arc)
                    .map_or(year, |a| a.start_year);
                self.story
                    .near_falls
                    .insert(id, (began, track.peak_regions));
                let name = self.civ(id).name.clone();
                self.story_end_arc(
                    track.stand_arc,
                    &format!("Against the odds, *{name}* held on."),
                );
                if let Some(t) = self.story.civs.get_mut(&id) {
                    t.stand_arc = 0;
                }
            }
        }
        // Falls and obituaries (0845).
        let ended: Vec<u16> = self
            .story
            .civs
            .keys()
            .copied()
            .filter(|&id| self.civ(id).ended == Some(year))
            .collect();
        for id in ended {
            self.story_obituary(id);
            // 0824: the fall of a great realm reaches far lands later, as a rumor.
            if let Some(track) = self.story.civs.get(&id)
                && track.peak_regions >= 15
            {
                let seat = self.civ(id).home;
                self.story.rumors.push((id, year, seat));
            }
            // 0768: a systems collapse: three or more realms of some size on one landmass fall in one generation.
            if let Some(track) = self.story.civs.get(&id)
                && track.peak_regions >= 6
            {
                let mass = self.world.regions[self.civ(id).home as usize].landmass;
                self.story.falls.push((id, year, mass));
            }
            self.story.civs.remove(&id);
        }
    }

    fn story_obituary(&mut self, id: u16) {
        let year = self.year;
        let track = self.story.civs.get(&id).cloned().unwrap_or_default();
        if track.peak_regions < 2 {
            // A band that never held land leaves no obituary.
            return;
        }
        let civ = self.civ(id);
        let name = civ.name.clone();
        let founded = civ.founded;
        let mut heirs: Vec<u16> = Vec::new();
        let mut seat = civ.home;
        for region in 1..self.story.last_owner.len().min(self.owner.len()) {
            if self.story.last_owner[region] == id {
                seat = region as u16;
                let now = self.owner[region];
                if now != 0 && now != id && !heirs.contains(&now) {
                    heirs.push(now);
                }
            }
        }
        heirs.sort_unstable();
        let fall = self
            .events
            .iter()
            .rev()
            .take_while(|e| e.year == year)
            .find(|e| e.civs.contains(&id) && e.kind == event::COLLAPSE);
        let (why, fall_event) = fall.map_or((String::new(), 0), |e| (e.why.clone(), e.id));
        let born = if track.breakaway != 0 {
            format!(
                "Born when it broke away from *{}*",
                self.civ(track.breakaway).name
            )
        } else if track.began_as_tribe {
            "Born as a wandering people".to_owned()
        } else {
            "Born as a young realm".to_owned()
        };
        let height = if track.peak_regions >= 2 {
            format!(
                " At its height in {} it held {} lands and about {} people.",
                year_text(track.peak_year),
                track.peak_regions,
                about(track.peak_people)
            )
        } else {
            String::new()
        };
        let cause = if why.is_empty() {
            String::new()
        } else {
            format!(", brought down by {why}")
        };
        // 0615: the last ruler is remembered by the title the realm gave them.
        let last_ruler = self.story.reigns.get(&id).map_or(0, |r| r.person);
        let last_text = match self
            .persons
            .get(last_ruler as usize)
            .filter(|_| last_ruler != 0)
        {
            Some(person) => {
                let title = match self.civ(id).government {
                    government::EMPIRE => "Emperor",
                    government::MONARCHY => "King",
                    government::CHIEFDOM => "Chief",
                    government::THEOCRACY => "High Priest",
                    government::DICTATORSHIP => "Strongman",
                    _ => "Consul",
                };
                format!(" {} is remembered as the Last {title}.", person.name)
            }
            None => String::new(),
        };
        let heirs_text = match heirs.len() {
            0 => String::new(),
            1 => format!(" Its lands passed to *{}*.", self.civ(heirs[0]).name),
            _ => {
                let names: Vec<String> = heirs
                    .iter()
                    .take(4)
                    .map(|&h| format!("*{}*", self.civ(h).name))
                    .collect();
                let (last, rest) = names.split_last().expect("two or more");
                format!(" Its lands passed to {} and {last}.", rest.join(", "))
            }
        };
        let text = format!(
            "*{name}* ({} to {}). {born}.{height} It fell in {}{cause}.{last_text}{heirs_text}",
            year_text(founded),
            year_text(year),
            year_text(year)
        );
        let mut civs = vec![id];
        civs.extend(heirs.iter().take(3));
        let importance = if track.peak_regions >= 5 { 60 } else { 35 };
        let persons: Vec<u32> = if last_ruler != 0 {
            vec![last_ruler]
        } else {
            Vec::new()
        };
        self.story_note(
            note_kind::OBITUARY,
            &civs,
            seat,
            &persons,
            fall_event,
            0,
            importance,
            text.clone(),
        );
        // Arcs end with the realm; a big realm gets a fall arc of its own.
        let open: Vec<u32> = self
            .story
            .arcs
            .iter()
            .filter(|a| a.end_year.is_none() && a.civs.first() == Some(&id))
            .map(|a| a.id)
            .collect();
        for arc in open {
            self.story_end_arc(arc, &format!("*{name}* fell in {}.", year_text(year)));
        }
        if track.peak_regions >= 5 {
            let title = self.story_say(
                "fall",
                &format!("[The Fall of *{name}*|The End of *{name}*|The Twilight of *{name}*]"),
            );
            let arc = self.story_open_arc(
                arc_kind::FALL,
                title,
                &civs,
                &[],
                seat,
                track.peak_year,
                text,
            );
            if fall_event != 0 {
                self.story.arc_mut(arc).events.push(fall_event);
            }
            self.story_end_arc(arc, "");
        }
    }

    /// Wars as arcs, feuds that flare again and again (0705), underdog legends (0806).
    fn story_wars(&mut self, ranks: &[u16]) {
        let year = self.year;
        let top: Vec<u16> = ranks.iter().take(6).copied().collect();
        let mut at_war: Vec<(u16, u16)> = Vec::new();
        for (&key, pact) in &self.pacts {
            if pact.status == status::WAR {
                at_war.push(key);
            }
        }
        // New wars.
        for &key in &at_war {
            if self.story.wars.contains_key(&key) {
                continue;
            }
            let name = self.pacts[&key]
                .war
                .as_ref()
                .map_or_else(String::new, |w| w.name.clone());
            let people = [self.civ(key.0).population, self.civ(key.1).population];
            let rulers = [self.civ(key.0).ruler, self.civ(key.1).ruler];
            self.story.wars.insert(
                key,
                WarTrack {
                    arc: 0,
                    started: year,
                    people,
                    taken: [0, 0],
                    name,
                },
            );
            let count = {
                let count = self.story.war_counts.entry(key).or_insert(0);
                *count += 1;
                *count
            };
            if count >= FEUD_WARS {
                self.story_feud(key, count);
            }
            // Rulers who meet in war a second time are rivals for life.
            if rulers[0] != 0 && rulers[1] != 0 {
                let pair = (rulers[0].min(rulers[1]), rulers[0].max(rulers[1]));
                let met = {
                    let met = self.story.ruler_wars.entry(pair).or_insert(0);
                    *met += 1;
                    *met
                };
                if met == 2 {
                    let (a, b) = (
                        self.persons[rulers[0] as usize].name.clone(),
                        self.persons[rulers[1] as usize].name.clone(),
                    );
                    let (ca, cb) = (self.civ(key.0).name.clone(), self.civ(key.1).name.clone());
                    let text = self.story_say(
                        "rivals",
                        &format!("[{a} of *{ca}* and {b} of *{cb}* met in war a second time, rivals for life.|Again {a} of *{ca}* and {b} of *{cb}* sent armies against each other.]"),
                    );
                    let region = self.pacts[&key].focus;
                    self.story_note(
                        note_kind::FEUD,
                        &[key.0, key.1],
                        region,
                        &[rulers[0], rulers[1]],
                        0,
                        0,
                        45,
                        text,
                    );
                }
            }
        }
        // Wars go on: keep what was taken, open an arc when the war matters.
        for &key in &at_war {
            let taken = self.pacts[&key].war.as_ref().map_or([0, 0], |w| w.taken);
            let notable = top.contains(&key.0) || top.contains(&key.1);
            let (arc, started, name) = {
                let track = self.story.wars.get_mut(&key).expect("added above");
                track.taken = taken;
                (track.arc, track.started, track.name.clone())
            };
            if arc == 0 && (notable || year - started >= 10) {
                let (a, b) = (self.civ(key.0).name.clone(), self.civ(key.1).name.clone());
                let title = if name.is_empty() {
                    format!("The War of *{a}* and *{b}*")
                } else {
                    name.clone()
                };
                let recap = format!("*{a}* and *{b}* went to war in {}.", year_text(started));
                let region = self.pacts[&key].focus;
                let arc = self.story_open_arc(
                    arc_kind::WAR,
                    title,
                    &[key.0, key.1],
                    &[],
                    region,
                    started,
                    recap,
                );
                self.story.wars.get_mut(&key).expect("added above").arc = arc;
            }
        }
        // Wars that ended.
        let ended: Vec<(u16, u16)> = self
            .story
            .wars
            .keys()
            .copied()
            .filter(|key| !at_war.contains(key))
            .collect();
        for key in ended {
            let track = self.story.wars.remove(&key).expect("listed above");
            let years = year - track.started;
            let (lo, hi) = key;
            let (winner, loser, gained, side) = if track.taken[0] > track.taken[1] {
                (lo, hi, track.taken[0] - track.taken[1], 0)
            } else if track.taken[1] > track.taken[0] {
                (hi, lo, track.taken[1] - track.taken[0], 1)
            } else {
                (0, 0, 0, 0)
            };
            if track.arc != 0 {
                let line = if winner != 0 {
                    format!(
                        "After {}, *{}* came out ahead with {} more.",
                        plural(years.max(1) as u32, "year", "years"),
                        self.civ(winner).name,
                        plural(gained, "land", "lands")
                    )
                } else {
                    format!(
                        "After {}, neither side gained ground.",
                        plural(years.max(1) as u32, "year", "years")
                    )
                };
                self.story_end_arc(track.arc, &line);
            }
            // 0574 and 0575: the general who won it, and the one who keeps winning.
            if winner != 0 {
                let general = self.general_of(winner);
                let alive = general != 0
                    && self
                        .persons
                        .get(general as usize)
                        .is_some_and(|p| p.died_year.is_none());
                if alive {
                    let wins = {
                        let wins = self.story.victories.entry(general).or_insert(0);
                        *wins += 1;
                        *wins
                    };
                    let who = self.persons[general as usize].name.clone();
                    let w = self.civ(winner).name.clone();
                    let war = if track.name.is_empty() {
                        "the war".to_owned()
                    } else {
                        track.name.clone()
                    };
                    let region = self
                        .pacts
                        .get(&key)
                        .map_or(self.civ(winner).home, |p| p.focus);
                    if track.arc != 0 {
                        let arc = self.story.arc_mut(track.arc);
                        if !arc.persons.contains(&general) {
                            arc.persons.push(general);
                        }
                    }
                    let (text, importance) = if wins == 2 {
                        (
                            self.story_say(
                                "hero",
                                &format!("[{who} of *{w}* won a second war, and songs about the general spread far beyond *{w}*.|Twice victorious, {who} of *{w}* became a legend in their own life.]"),
                            ),
                            60,
                        )
                    } else {
                        (
                            self.story_say(
                                "victor",
                                &format!("[{who} was hailed in *{w}* as the victor of {war}.|*{w}* owed {war} to its general, {who}.]"),
                            ),
                            if wins > 2 { 55 } else { 45 },
                        )
                    };
                    let event = self.story_biggest(winner);
                    self.story_note(
                        note_kind::LEGEND,
                        &[winner, loser],
                        region,
                        &[general],
                        event,
                        track.arc,
                        importance,
                        text,
                    );
                }
            }
            // 0806: the small beat the big.
            if winner != 0 {
                let (mine, theirs) = (track.people[side], track.people[1 - side]);
                if mine > 0.0 && theirs >= mine * 2.0 && gained >= 1 {
                    let times = theirs / mine;
                    let size = if times >= 3.0 { "three times" } else { "twice" };
                    let (w, l) = (self.civ(winner).name.clone(), self.civ(loser).name.clone());
                    let text = self.story_say(
                        "underdog",
                        &format!("[Against all odds, *{w}* beat *{l}*, a realm {size} its size.|Songs were sung of how little *{w}* humbled mighty *{l}*.|*{w}* won a war no one thought it could win: *{l}* was {size} its size.]"),
                    );
                    let region = self
                        .pacts
                        .get(&key)
                        .map_or(self.civ(winner).home, |p| p.focus);
                    let event = self.story_biggest(winner);
                    self.story_note(
                        note_kind::LEGEND,
                        &[winner, loser],
                        region,
                        &[],
                        event,
                        track.arc,
                        55,
                        text,
                    );
                }
            }
        }
        // Feud arcs close when a side is gone.
        let feuds: Vec<((u16, u16), u32)> =
            self.story.feud_arcs.iter().map(|(&k, &v)| (k, v)).collect();
        for (key, arc) in feuds {
            if !self.is_alive(key.0) || !self.is_alive(key.1) {
                self.story_end_arc(arc, "The feud ended only when one side was gone.");
                self.story.feud_arcs.remove(&key);
            }
        }
    }

    fn story_feud(&mut self, key: (u16, u16), count: u32) {
        let (a, b) = (self.civ(key.0).name.clone(), self.civ(key.1).name.clone());
        let region = self.pacts.get(&key).map_or(0, |p| p.focus);
        let arc = match self.story.feud_arcs.get(&key) {
            Some(&arc) => arc,
            None => {
                let title = self.story_say("feud", &format!("[The Long Feud of *{a}* and *{b}*|*{a}* and *{b}*: Old Enemies|The Endless Quarrel of *{a}* and *{b}*]"));
                let start = self.civ(key.0).founded.max(self.civ(key.1).founded);
                let arc = self.story_open_arc(
                    arc_kind::FEUD,
                    title,
                    &[key.0, key.1],
                    &[],
                    region,
                    start,
                    String::new(),
                );
                self.story.feud_arcs.insert(key, arc);
                arc
            }
        };
        let recap = format!("*{a}* and *{b}* have gone to war {count} times.");
        self.story.arc_mut(arc).recap = recap;
        let nth = match count {
            3 => "a third",
            4 => "a fourth",
            5 => "a fifth",
            _ => "yet another",
        };
        let text = self.story_say(
            "feud-note",
            &format!("[The old feud flared again: *{a}* and *{b}* were at war for {nth} time.|For {nth} time *{a}* and *{b}* took up arms against each other.]"),
        );
        self.story_note(
            note_kind::FEUD,
            &[key.0, key.1],
            region,
            &[],
            0,
            arc,
            45,
            text,
        );
    }

    /// Long reigns become arcs when they end.
    fn story_reigns(&mut self, ranks: &[u16]) {
        let year = self.year;
        let ids: Vec<u16> = ranks.to_vec();
        for civ in ids {
            let ruler = self.civ(civ).ruler;
            let regions = self.civ(civ).regions;
            let old = self
                .story
                .reigns
                .get(&civ)
                .map(|r| (r.person, r.since, r.regions));
            match old {
                Some((person, since, start_regions)) if person != ruler => {
                    let length = year - since;
                    if person != 0
                        && length >= 30
                        && (regions >= start_regions * 3 / 2 || ranks.first() == Some(&civ))
                    {
                        let name = self.persons[person as usize].name.clone();
                        let realm = self.civ(civ).name.clone();
                        let title = format!("The Reign of {name}");
                        let recap = format!(
                            "{name} ruled *{realm}* for {length} years, and the realm grew from {start_regions} to {regions} lands."
                        );
                        let arc = self.story_open_arc(
                            arc_kind::REIGN,
                            title,
                            &[civ],
                            &[person],
                            self.civ(civ).home,
                            since,
                            recap,
                        );
                        self.story_end_arc(arc, "");
                    }
                    self.story.reigns.insert(
                        civ,
                        Reign {
                            person: ruler,
                            since: year,
                            regions,
                        },
                    );
                }
                None => {
                    self.story.reigns.insert(
                        civ,
                        Reign {
                            person: ruler,
                            since: year,
                            regions,
                        },
                    );
                }
                _ => {}
            }
        }
        let alive: BTreeSet<u16> = self.alive.iter().copied().collect();
        self.story.reigns.retain(|civ, _| alive.contains(civ));
    }

    /// 0681: the first time two great realms know of each other, the story says so. A pair
    /// that knew each other when the story began is only marked as met.
    fn story_meetings(&mut self, ranks: &[u16]) {
        let year = self.year;
        let great: Vec<u16> = ranks.iter().take(12).copied().collect();
        let fresh: Vec<(u16, u16)> = self
            .pacts
            .keys()
            .copied()
            .filter(|&(a, b)| great.contains(&a) && great.contains(&b))
            .filter(|key| !self.story.met.contains(key))
            .collect();
        for (a, b) in fresh {
            self.story.met.insert((a, b));
            // A realm born this half century knew its neighbors from the start: its parent did.
            let young = |h: &Self, c: u16| year - h.civ(c).founded < 50;
            if year <= START_YEAR + 1
                || self.story.last_status.contains_key(&(a, b))
                || young(self, a)
                || young(self, b)
            {
                continue;
            }
            let (x, y) = (self.civ(a).name.clone(), self.civ(b).name.clone());
            let strange = self.civ(a).culture != self.civ(b).culture;
            let after = if strange {
                "[, and neither side knew a word of the other's tongue|, and both sides marveled at strange clothes and gods|, and the envoys spoke through a merchant who knew both tongues]"
            } else {
                "[, and the courts found they shared old songs|, and gifts passed between the two courts|, and both sides took the measure of the other]"
            };
            let text = self.story_say(
                "first meeting",
                &format!("[Envoys of *{x}* reached *{y}* for the first time|*{x}* and *{y}* met for the first time]{after}."),
            );
            let region = self.civ(b).home;
            self.story_note(note_kind::ARC, &[a, b], region, &[], 0, 0, 25, text);
        }
    }

    /// 0317: a busy trade road or sea lane between two realms gets a name from what it carries,
    /// once a pair. 0296: a ruler under whom a great realm opened four roads is remembered for
    /// them. Story layer only.
    fn story_roads(&mut self, ranks: &[u16]) {
        const ROAD_BUILDER: u32 = 4;
        let year = self.year;
        let great: Vec<u16> = ranks.iter().take(12).copied().collect();
        let opened: Vec<(u8, u16, u16, u8)> = self
            .routes
            .routes
            .iter()
            .filter(|r| r.opened_year == year && r.closed_year.is_none())
            .map(|r| (r.kind, r.from, r.to, r.traffic))
            .collect();
        let mut named = false;
        for (kind, from, to, traffic) in opened {
            let (a, b) = (
                self.settlements[from as usize].civ,
                self.settlements[to as usize].civ,
            );
            for civ in [a, b] {
                if civ == 0 || !great.contains(&civ) {
                    continue;
                }
                let ruler = self.civ(civ).ruler;
                let entry = self.story.road_reigns.entry(civ).or_insert((ruler, 0));
                if entry.0 != ruler {
                    *entry = (ruler, 0);
                }
                entry.1 += 1;
                let living = ruler != 0
                    && self
                        .persons
                        .get(ruler as usize)
                        .is_some_and(|p| p.died_year.is_none());
                if entry.1 == ROAD_BUILDER && living {
                    let (name, realm) = (
                        self.persons[ruler as usize].name.clone(),
                        self.civ(civ).name.clone(),
                    );
                    let region = self.civ(civ).home;
                    let text = self.story_say(
                        "road builder",
                        &format!("[Four new roads opened in *{realm}* under {name}, and people spoke of the Long Roads of {name}.|{name} of *{realm}* was called a builder of roads: four were opened in that reign.]"),
                    );
                    self.story_note(note_kind::LEGEND, &[civ], region, &[ruler], 0, 0, 25, text);
                }
            }
            if named
                || traffic < 3
                || a == 0
                || b == 0
                || a == b
                || !(great.contains(&a) || great.contains(&b))
                || !matches!(kind, route_kind::CARAVAN | route_kind::SEA)
            {
                continue;
            }
            let key = pair(a, b);
            if !self.story.named_roads.insert(key) {
                continue;
            }
            let Some(good) = self
                .goods_of(self.settlements[from as usize].region)
                .into_iter()
                .next()
            else {
                continue;
            };
            named = true;
            let way = if kind == route_kind::SEA {
                "Sea Lane"
            } else {
                "Road"
            };
            // "Horses" names "the Horse Road", as a spice trade names "the Spice Road".
            let title = match good.strip_suffix('s') {
                Some(one) if !good.ends_with("ss") => one.to_owned(),
                _ => good.clone(),
            };
            let (x, y) = (self.civ(a).name.clone(), self.civ(b).name.clone());
            let region = self.settlements[from as usize].region;
            let text = self.story_say(
                "road name",
                &format!("[Merchants between *{x}* and *{y}* came to call their way the {title} {way}.|The new way from *{x}* to *{y}* was known for its {}, and people called it the {title} {way}.]", good.to_lowercase()),
            );
            self.story_note(note_kind::LEGEND, &[a, b], region, &[], 0, 0, 20, text);
        }
    }

    /// 0433 and 0461: after a run of good years a great realm holds a festival with its games,
    /// at most once in 30 years. 0395: when one of the first three realms keeps written records, the
    /// story says what kind of script it uses. The picks come from the realm's people, so a
    /// people keeps its festival, games and script. Story layer only.
    fn story_customs(&mut self, ranks: &[u16]) {
        const APART: i32 = 30;
        let year = self.year;
        let great: Vec<u16> = ranks.iter().take(12).copied().collect();
        let news: Vec<(u32, u8, u16, String, String)> = self
            .events
            .iter()
            .rev()
            .take_while(|e| e.year == year)
            .filter_map(|e| {
                Some((
                    e.id,
                    e.kind,
                    *e.civs.first()?,
                    e.text.clone(),
                    e.why.clone(),
                ))
            })
            .filter(|(_, kind, civ, text, _)| {
                great.contains(civ)
                    || (*kind == event::DISCOVERY && text.contains("keep written records"))
            })
            .collect();
        for (id, kind, civ, text, why) in news.into_iter().rev() {
            let folk = self.civ(civ).folk;
            let realm = self.civ(civ).name.clone();
            let region = self.civ(civ).home;
            let seed = mix(&[u64::from(self.seed), u64::from(folk)]);
            if why == "a long run of good years" {
                if self
                    .story
                    .festivals
                    .get(&civ)
                    .is_some_and(|&last| year - last < APART)
                {
                    continue;
                }
                self.story.festivals.insert(civ, year);
                const FEASTS: [&str; 6] = [
                    "the Feast of First Grain",
                    "the Lantern Nights",
                    "the Days of the Full Granary",
                    "the River Festival",
                    "the Midsummer Fires",
                    "the Harvest Crowning",
                ];
                const GAMES: [&str; 6] = [
                    "horse races",
                    "wrestling bouts",
                    "a ball game played with sticks",
                    "boat races",
                    "archery contests",
                    "foot races through the streets",
                ];
                let feast = FEASTS[(seed % 6) as usize];
                let games = GAMES[((seed >> 8) % 6) as usize];
                let line = self.story_say(
                    "festival",
                    &format!("[The good years were marked in *{realm}* with {feast}, and {games} drew great crowds.|*{realm}* held {feast} that year, with {games}.]"),
                );
                self.story_note(note_kind::ARC, &[civ], region, &[], id, 0, 12, line);
            } else if kind == event::DISCOVERY && text.contains("keep written records") {
                const SCRIPTS: [&str; 3] = [
                    "small pictures, one for each word",
                    "signs that each stood for a sound of the tongue",
                    "a short alphabet of letters",
                ];
                let script = SCRIPTS[((seed >> 16) % 3) as usize];
                let line = self.story_say(
                    "script",
                    &format!("[The scribes of *{realm}* wrote with {script}.|In *{realm}* the first records were kept in {script}.]"),
                );
                self.story_note(note_kind::ARC, &[civ], region, &[], id, 0, 15, line);
            }
        }
    }

    /// 0118: once a great realm reaches the Industrial Age, its scholars may find signs of a
    /// climate long gone: scratches of old ice, thin tree rings, raised shorelines. Each kind of
    /// past era is found once per world, only if it lasted a century and ended at least 300 years
    /// before, and the world hears of it at most once in 40 years. Story layer only.
    fn story_old_climates(&mut self, ranks: &[u16]) {
        let year = self.year;
        let era = self.climate.era;
        if self.story.climate_past.last().map(|&(_, e)| e) != Some(era) {
            self.story.climate_past.push((year, era));
        }
        if year - self.story.climate_told < 40 {
            return;
        }
        // The oldest era unlike today's that ended long enough ago to leave only traces.
        let past = &self.story.climate_past;
        let Some((began, old)) = past.iter().enumerate().find_map(|(i, &(began, e))| {
            let ended = past.get(i + 1).map_or(year, |&(next, _)| next);
            (e != era
                && e != climate_era::MILD
                && ended - began >= 100
                && year - ended >= 300
                && !self.story.climate_read.contains(&e))
            .then_some((began, e))
        }) else {
            return;
        };
        let Some(&civ) = ranks
            .iter()
            .take(12)
            .find(|&&civ| self.civ(civ).age >= age::INDUSTRIAL)
        else {
            return;
        };
        self.story.climate_read.insert(old);
        self.story.climate_told = year;
        let realm = self.civ(civ).name.clone();
        let centuries = ((year - began) / 100).max(3);
        let (sign, what) = match old {
            climate_era::ICE_AGE => ("scratches of old ice on the hill stones", "an age of ice"),
            climate_era::COLD => ("tree rings packed thin and tight", "a long cold"),
            climate_era::WARM => ("old shorelines far above the sea", "a warm age"),
            _ => ("dry riverbeds where no river runs", "a burning age"),
        };
        let line = self.story_say(
            "old climate",
            &format!("[Scholars of *{realm}* read {sign}: the world had known {what} some {centuries} centuries before.|In *{realm}* the learned found {sign}, the mark of {what} some {centuries} centuries gone.]"),
        );
        let region = self.civ(civ).home;
        self.story_note(note_kind::LEGEND, &[civ], region, &[], 0, 0, 14, line);
    }

    /// Status changes per pair, for the relationship strip (1311).
    fn story_relations(&mut self) {
        let year = self.year;
        let mut now: BTreeMap<(u16, u16), u8> = BTreeMap::new();
        for (&key, pact) in &self.pacts {
            now.insert(key, pact.status);
            let before = self.story.last_status.get(&key).copied();
            if before != Some(pact.status) && (before.is_some() || pact.status != status::NEUTRAL) {
                let log = self.story.relation_log.entry(key).or_default();
                if log.len() == 12 {
                    log.remove(0);
                }
                log.push((year, pact.status));
            }
        }
        let alive: BTreeSet<u16> = self.alive.iter().copied().collect();
        self.story
            .relation_log
            .retain(|&(a, b), _| alive.contains(&a) && alive.contains(&b));
        self.story.last_status = now;
    }

    /// 1305 tension, 1306 foreshadowing, 1307 storm data.
    fn story_tension(&mut self) {
        let year = self.year;
        let mut list: Vec<Tension> = Vec::new();
        for id in self.realms() {
            let civ = self.civ(id);
            let mut parts: Vec<(f64, &'static str, String)> = Vec::new();
            let pressure = self.pressure_of(id);
            if pressure > 0.6 {
                let trouble = self
                    .troubles_of(id)
                    .into_iter()
                    .next()
                    .unwrap_or_else(|| "Unrest at home".to_owned());
                parts.push((
                    ((pressure - 0.6) / 1.2).min(1.0) * 0.4,
                    "pressure",
                    trouble.to_lowercase(),
                ));
            }
            if civ.stability < 0.5 {
                parts.push((
                    (0.5 - civ.stability) * 0.7,
                    "unstable",
                    "an unsteady realm".to_owned(),
                ));
            }
            if let Some(court) = self.court_view(id) {
                let ruler_age = self
                    .persons
                    .get(court.ruler as usize)
                    .filter(|_| court.ruler != 0)
                    .map(|p| year - p.born_year);
                if court.disputed {
                    parts.push((0.25, "dispute", "a crown in dispute".to_owned()));
                } else if court.regent != 0 || ruler_age.is_some_and(|age| age < 16) {
                    parts.push((0.2, "child", "a child on the throne".to_owned()));
                } else if ruler_age.is_some_and(|age| age >= 65) && court.kin.is_empty() {
                    parts.push((0.18, "old", "an old ruler with no heir".to_owned()));
                }
            }
            if civ.treasury < 0.0 {
                parts.push((
                    (-civ.treasury).min(1.0) * 0.2 + 0.05,
                    "treasury",
                    "an empty treasury".to_owned(),
                ));
            }
            if civ.weariness > 0.5 {
                parts.push((
                    (civ.weariness / 3.0).min(1.0) * 0.15,
                    "weary",
                    "weary of war".to_owned(),
                ));
            }
            let grudges = self.grudges_against(id);
            if grudges > 0 {
                parts.push((
                    0.05 * f64::from(grudges.min(3)),
                    "grudges",
                    "old grudges against it".to_owned(),
                ));
            }
            parts.sort_by(|a, b| b.0.total_cmp(&a.0));
            let level = parts.iter().map(|p| p.0).sum::<f64>().min(1.0);
            let home = civ.home;
            if level >= 0.3 {
                list.push(Tension {
                    civ: id,
                    other: 0,
                    level: level as f32,
                    region: home,
                    reasons: parts.iter().take(3).map(|p| p.2.clone()).collect(),
                });
            }
            // Omens.
            let track = self.story.civs.get(&id).cloned().unwrap_or_default();
            if level >= STORM
                && !track.warned
                && year - track.omen_year >= OMEN_GAP
                && civ.stage != stage::TRIBE
            {
                let name = civ.name.clone();
                let ruler = civ.ruler;
                let civ_folk = civ.folk;
                let key = parts.first().map_or("unstable", |p| p.1);
                let trouble = parts.first().map_or_else(String::new, |p| p.2.clone());
                let ruler_name = self
                    .persons
                    .get(ruler as usize)
                    .filter(|_| ruler != 0)
                    .map(|p| p.name.clone());
                let template = match key {
                    "child" => format!(
                        "[Whispers grew in *{name}* that the child on the throne would not keep it.|In *{name}* the great families watched the young ruler and waited.]"
                    ),
                    "dispute" => format!(
                        "[In *{name}* more than one claimant eyed the crown.|Rival claims to the throne of *{name}* divided the court.]"
                    ),
                    "old" => match ruler_name {
                        Some(r) => format!(
                            "[{r} of *{name}* grew old, and no heir stood ready.|The court of *{name}* counted the years left to {r}, and found no heir.]"
                        ),
                        None => {
                            format!("[The ruler of *{name}* grew old, and no heir stood ready.]")
                        }
                    },
                    "treasury" => format!(
                        "[The coffers of *{name}* ran dry, and the soldiers' pay came late.|*{name}* borrowed to pay its bills, and the lenders grew uneasy.]"
                    ),
                    "weary" => format!(
                        "[*{name}* grew weary of endless war.|In *{name}* mothers cursed the recruiters.]"
                    ),
                    "grudges" => format!(
                        "[Old grudges against *{name}* festered among its neighbors.|The neighbors of *{name}* had long memories.]"
                    ),
                    "pressure" => format!(
                        "[Murmurs spread through *{name}*: {trouble}.|In the markets of *{name}* people said it plainly: {trouble}.]"
                    ),
                    _ => format!(
                        "[An uneasy quiet settled over *{name}*.|Something was wrong in *{name}*, and everyone felt it.]"
                    ),
                };
                let text = self.story_say("omen", &template);
                // 0810: each culture reads its own signs into the same trouble.
                let culture = self
                    .folk
                    .folks
                    .get(civ_folk as usize)
                    .map_or(usize::MAX, |f| usize::from(f.culture));
                let text = match OMEN_SIGNS.get(culture) {
                    Some(sign) => format!("{text} {sign}"),
                    None => text,
                };
                let persons: Vec<u32> = if ruler != 0 { vec![ruler] } else { Vec::new() };
                self.story_note(note_kind::OMEN, &[id], home, &persons, 0, 0, 45, text);
                if let Some(t) = self.story.civs.get_mut(&id) {
                    t.warned = true;
                    t.omen_year = year;
                }
            } else if level < CALM
                && let Some(t) = self.story.civs.get_mut(&id)
            {
                t.warned = false;
            }
        }
        // Pairs of rivals.
        let mut pairs: Vec<Tension> = Vec::new();
        let keys: Vec<(u16, u16)> = self.pacts.keys().copied().collect();
        for key in keys {
            let pact = &self.pacts[&key];
            if pact.status == status::WAR
                || !self.is_alive(key.0)
                || !self.is_alive(key.1)
                || self.civ(key.0).stage == stage::TRIBE
                || self.civ(key.1).stage == stage::TRIBE
            {
                continue;
            }
            let mut parts: Vec<(f64, String)> = Vec::new();
            let friction = self.border_friction(key.0, key.1);
            if friction > 0.2 {
                parts.push((friction * 0.35, "a border that rubs".to_owned()));
            }
            if self.grudge_between(key.0, key.1) {
                parts.push((0.25, "an old grudge".to_owned()));
            }
            let wars = self.story.war_counts.get(&key).copied().unwrap_or(0);
            if wars > 0 {
                parts.push((
                    (0.1 * f64::from(wars)).min(0.3),
                    plural(wars, "past war", "past wars"),
                ));
            }
            if pact.status == status::RIVAL {
                parts.push((0.2, "open rivals".to_owned()));
            }
            if pact.warmth < -0.3 {
                parts.push(((-pact.warmth - 0.3) * 0.3, "bad blood".to_owned()));
            }
            parts.sort_by(|a, b| b.0.total_cmp(&a.0));
            let level = parts.iter().map(|p| p.0).sum::<f64>().min(1.0);
            let focus = pact.focus;
            if level >= 0.3 {
                pairs.push(Tension {
                    civ: key.0,
                    other: key.1,
                    level: level as f32,
                    region: focus,
                    reasons: parts.iter().take(3).map(|p| p.1.clone()).collect(),
                });
            }
            let (warned, last) = self
                .story
                .pair_omens
                .get(&key)
                .copied()
                .unwrap_or((false, i32::MIN / 2));
            if level >= STORM && !warned && year - last >= OMEN_GAP {
                let (a, b) = (self.civ(key.0).name.clone(), self.civ(key.1).name.clone());
                let place = self.region_name(focus).to_owned();
                let text = self.story_say(
                    "pair-omen",
                    &format!("[Bad blood between *{a}* and *{b}* thickened along the border near {place}.|Soldiers of *{a}* and *{b}* glared at each other across {place}.|Travellers said war between *{a}* and *{b}* was only a matter of time.]"),
                );
                self.story_note(note_kind::OMEN, &[key.0, key.1], focus, &[], 0, 0, 45, text);
                self.story.pair_omens.insert(key, (true, year));
            } else if level < CALM && warned {
                self.story.pair_omens.insert(key, (false, last));
            }
        }
        pairs.sort_by(|a, b| {
            b.level
                .total_cmp(&a.level)
                .then(a.civ.cmp(&b.civ))
                .then(a.other.cmp(&b.other))
        });
        pairs.truncate(8);
        list.sort_by(|a, b| b.level.total_cmp(&a.level).then(a.civ.cmp(&b.civ)));
        list.extend(pairs);
        self.story.tensions = list;
    }

    /// 0499, 0498: each new faith or sect gets its holy days, a way of counting years and a
    /// sacred animal. The picks
    /// come from the faith's id, so a faith always keeps the same calendar. Story layer only.
    fn story_calendars(&mut self) {
        while self.story.calendars_seen + 1 < self.faith.faiths.len() {
            self.story.calendars_seen += 1;
            let id = self.story.calendars_seen as u16;
            let faith = &self.faith.faiths[id as usize];
            if faith.kind == faith_kind::IDEOLOGY || faith.kind == faith_kind::FOLK {
                continue;
            }
            const DAYS: [&str; 6] = [
                "at midwinter, when the lamps are lit",
                "at the first full moon of spring",
                "at harvest's end, with the first loaves",
                "on the longest day",
                "for nine days of fasting before the new year",
                "at the dark of the moon each month",
            ];
            const COUNTS: [&str; 4] = [
                "from the year of its founding",
                "from the founder's birth",
                "by the reigns of its high priests",
                "from a great sign seen in the sky",
            ];
            let seed = mix(&[u64::from(self.seed), u64::from(id), 0x499]);
            let days = DAYS[(seed % 6) as usize];
            let count = COUNTS[((seed >> 8) % 4) as usize];
            let (name, region, founded) =
                (faith.name.clone(), faith.holy_region, faith.founded_year);
            if founded != self.year {
                continue;
            }
            let line = self.story_say(
                "calendar",
                &format!("[The *{name}* keeps its holy days {days}, and counts its years {count}.|Followers of the *{name}* gather {days}; they count the years {count}.]"),
            );
            self.story_note(note_kind::ARC, &[], region, &[], 0, 0, 10, line);
            // 0498: a sacred animal, kept safe at the faith's holy place.
            const ANIMALS: [&str; 8] = [
                "the white heron",
                "the river otter",
                "the grey owl",
                "the stag",
                "the swift",
                "the black bull",
                "the tortoise",
                "the wild goat",
            ];
            let animal = ANIMALS[((seed >> 16) % 8) as usize];
            let place = self.region_name(region).to_owned();
            if !place.is_empty() {
                let line = self.story_say(
                    "sacred animal",
                    &format!("[To the *{name}*, {animal} is sacred, and no one may hunt it near *{place}*.|The *{name}* holds {animal} holy; at *{place}* it walks unharmed.]"),
                );
                self.story_note(note_kind::ARC, &[], region, &[], 0, 0, 8, line);
            }
        }
    }

    /// 0799: prophecies at a faith's founding, marked fulfilled when chance makes them true.
    fn story_prophecies(&mut self) {
        let year = self.year;
        while self.story.faiths_seen + 1 < self.faith.faiths.len() {
            self.story.faiths_seen += 1;
            let id = self.story.faiths_seen as u16;
            let faith = self.faith.faiths[id as usize].clone();
            if faith.kind == faith_kind::IDEOLOGY {
                continue;
            }
            let kind = (mix(&[u64::from(self.seed), u64::from(id), 0x70]) % 5) as u8;
            let holy = self.region_name(faith.holy_region).to_owned();
            let name = faith.name.clone();
            let text = match kind {
                0 => format!(
                    "The founders of *{name}* foretold that holy {holy} would one day fall to strangers."
                ),
                1 => format!("It was foretold that *{name}* would be believed in thirty lands."),
                2 => {
                    format!("A seer of *{name}* warned that the faithful would one day be divided.")
                }
                3 => format!("The first teachers of *{name}* spoke of a great sickness to come."),
                _ => format!("It was foretold that a ruler of *{name}* would rule an empire."),
            };
            let civ = self
                .owner
                .get(faith.holy_region as usize)
                .copied()
                .unwrap_or(0);
            let civs: Vec<u16> = if civ != 0 { vec![civ] } else { Vec::new() };
            self.story_note(
                note_kind::PROPHECY,
                &civs,
                faith.holy_region,
                &[],
                0,
                0,
                30,
                text,
            );
            self.story.prophecies.push(Prophecy {
                faith: id,
                kind,
                founded: year,
                done: false,
            });
        }
        for index in 0..self.story.prophecies.len() {
            let p = &self.story.prophecies[index];
            if p.done || year - p.founded < 20 || year - p.founded > 1_500 {
                continue;
            }
            let (faith, kind) = (p.faith, p.kind);
            let Some(record) = self.faith.faiths.get(faith as usize) else {
                continue;
            };
            if record.ended_year.is_some() {
                continue;
            }
            let holy = record.holy_region;
            let name = record.name.clone();
            let (fulfilled, civ) = match kind {
                0 => {
                    let owner = self.owner[holy as usize];
                    (
                        owner != 0
                            && self.civ(owner).faith != faith
                            && self.story.last_owner.get(holy as usize) != Some(&owner),
                        owner,
                    )
                }
                1 => (
                    self.faith_of.iter().filter(|&&f| f == faith).count() >= 30,
                    self.owner[holy as usize],
                ),
                2 => (
                    self.faith
                        .faiths
                        .iter()
                        .any(|f| f.parent == faith && f.founded_year == year),
                    self.owner[holy as usize],
                ),
                3 => {
                    let hit = (1..self.faith_of.len()).find(|&r| {
                        self.faith_of[r] == faith && self.has_state(r as u16, land_state::PLAGUE)
                    });
                    (hit.is_some(), hit.map_or(0, |r| self.owner[r]))
                }
                _ => {
                    let empire = self.realms().into_iter().find(|&c| {
                        self.civ(c).faith == faith && self.civ(c).stage >= stage::EMPIRE
                    });
                    (empire.is_some(), empire.unwrap_or(0))
                }
            };
            if !fulfilled {
                continue;
            }
            self.story.prophecies[index].done = true;
            let founded = self.story.prophecies[index].founded;
            let text = self.story_say(
                "fulfilled",
                &format!("[As foretold at the founding of *{name}* in {}, it came to pass.|The old prophecy of *{name}* was fulfilled, {} years after it was spoken.|The faithful of *{name}* said the prophecy had come true.]", year_text(founded), year - founded),
            );
            let civs: Vec<u16> = if civ != 0 { vec![civ] } else { Vec::new() };
            let event = if civ != 0 { self.story_biggest(civ) } else { 0 };
            self.story_note(note_kind::FULFILLED, &civs, holy, &[], event, 0, 55, text);
        }
    }

    /// The year's events go into the chapter, and big ones into the arcs they touch.
    fn story_gather(&mut self) {
        let year = self.year;
        let todays: Vec<(u8, u32, u8, Vec<u16>, String)> = self
            .events
            .iter()
            .rev()
            .take_while(|e| e.year == year)
            .map(|e| (e.importance, e.id, e.kind, e.civs.clone(), e.text.clone()))
            .collect();
        for (importance, id, kind, civs, text) in todays.into_iter().rev() {
            match kind {
                event::DISASTER
                    if text.to_lowercase().contains("plague")
                        || text.to_lowercase().contains("sickness") =>
                {
                    self.story.chapter_plagues += 1;
                }
                event::WAR => self.story.chapter_wars += 1,
                event::DISCOVERY => self.story.chapter_discoveries += 1,
                _ => {}
            }
            if importance >= ARC_WORTHY {
                let open: Vec<u32> = self
                    .story
                    .arcs
                    .iter()
                    .filter(|a| a.end_year.is_none() && civs.iter().any(|c| a.civs.contains(c)))
                    .map(|a| a.id)
                    .collect();
                for arc in open {
                    let a = self.story.arc_mut(arc);
                    if !a.events.contains(&id) {
                        a.events.push(id);
                        if a.events.len() > 8 {
                            a.events.remove(1);
                        }
                    }
                }
            }
            let list = &mut self.story.chapter_events;
            list.push((importance, id, kind, civs, text));
            if list.len() > 24 {
                // Keep the biggest, lowest id first on ties.
                list.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.cmp(&b.1)));
                list.truncate(16);
            }
        }
    }

    /// 0399: a realm that learns nothing new for two hundred years gets a line from the narrator.
    fn story_learning(&mut self, ranks: &[u16]) {
        let year = self.year;
        for &id in ranks {
            let (learned, top_age) = (self.civ(id).learned, self.civ(id).age >= age::SPACE);
            let entry = self
                .story
                .learning
                .entry(id)
                .or_insert((learned, year, false));
            if learned != entry.0 {
                *entry = (learned, year, false);
                continue;
            }
            if entry.2 || year - entry.1 < 200 || top_age {
                continue;
            }
            entry.2 = true;
            let name = self.civ(id).name.clone();
            let text = self.story_say(
                "stagnation",
                &format!("[For two hundred years *{name}* had learned nothing new.|Learning stood still in *{name}*: no new art or craft in two centuries.|The scholars of *{name}* copied old books and wrote no new ones.]"),
            );
            let home = self.civ(id).home;
            self.story_note(note_kind::OMEN, &[id], home, &[], 0, 0, 35, text);
        }
        let alive: BTreeSet<u16> = self.alive.iter().copied().collect();
        self.story.learning.retain(|civ, _| alive.contains(civ));
    }

    /// 0363: in a named fight, a loser that minted coins may leave a hoard buried. Four
    /// centuries or more later, a great realm that holds the place may dig one up. At most one
    /// find in 60 years, and each hoard once. Story layer only.
    fn story_hoards(&mut self, ranks: &[u16]) {
        let year = self.year;
        const COINS: usize = 5; // "mint coins" in DISCOVERIES, counted from 0.
        let buried: Vec<(i32, u16, String, u16)> = self
            .battles_out
            .iter()
            .filter(|b| b.year == year && !b.name.is_empty())
            .filter(|b| self.is_alive(b.loser) && usize::from(self.civ(b.loser).learned) > COINS)
            .map(|b| {
                let name = b.name.strip_prefix("The ").unwrap_or(&b.name).to_owned();
                (year, b.region, name, b.loser)
            })
            .collect();
        self.story.hoards.extend(buried);
        if self.story.hoards.len() > 400 {
            let extra = self.story.hoards.len() - 400;
            self.story.hoards.drain(..extra);
        }
        if year - self.story.hoard_told < 60 {
            return;
        }
        let great: Vec<u16> = ranks.iter().take(12).copied().collect();
        let found = self
            .story
            .hoards
            .iter()
            .position(|(when, region, _, loser)| {
                let holder = self.owner[usize::from(*region)];
                year - when >= 400
                    && holder != *loser
                    && great.contains(&holder)
                    && self.civ(holder).age >= age::MEDIEVAL
                    && mix(&[u64::from(self.seed), u64::from(*region), year as u64]) % 40 == 0
            });
        let Some(at) = found else { return };
        let (when, region, battle, loser) = self.story.hoards.remove(at);
        self.story.hoard_told = year;
        let holder = self.owner[usize::from(region)];
        let (realm, old) = (self.civ(holder).name.clone(), self.civ(loser).name.clone());
        let place = self.region_name(region).to_owned();
        let ago = (year - when) / 100;
        let line = self.story_say(
            "hoard",
            &format!("[Farmers of *{realm}* near *{place}* dug up a pot of old coins of *{old}*, buried {ago} centuries before, in the days of the {battle}.|At *{place}* a plough struck a hoard of coins of *{old}*, hidden {ago} centuries ago when the {battle} was fought.]"),
        );
        self.story_note(
            note_kind::ARC,
            &[holder, loser],
            region,
            &[],
            0,
            0,
            12,
            line,
        );
    }

    /// 0824: news of a great realm's fall reaches the greatest realm on another landmass 8 to 40
    /// years late, and a little wrong. Story layer only.
    fn story_rumors(&mut self, ranks: &[u16]) {
        let year = self.year;
        let pending = std::mem::take(&mut self.story.rumors);
        for (fallen, when, seat) in pending {
            let delay = 8 + (mix(&[u64::from(self.seed), u64::from(fallen), 0x824]) % 33) as i32;
            if year - when < delay {
                self.story.rumors.push((fallen, when, seat));
                continue;
            }
            let far = self.world.regions[seat as usize].landmass;
            let Some(&hearer) = ranks
                .iter()
                .take(12)
                .find(|&&civ| self.world.regions[self.civ(civ).home as usize].landmass != far)
            else {
                continue;
            };
            let (old, who) = (self.civ(fallen).name.clone(), self.civ(hearer).name.clone());
            const TWISTS: [&str; 4] = [
                "swallowed by the sea",
                "struck down by its own gods",
                "burned in a single night",
                "betrayed by its own king",
            ];
            let twist =
                TWISTS[(mix(&[u64::from(self.seed), u64::from(hearer), when as u64]) % 4) as usize];
            let line = self.story_say(
                "rumor",
                &format!("[Travelers brought *{who}* word that far *{old}* had been {twist}; it had in truth fallen {} years before.|In *{who}* it was told that distant *{old}* had been {twist}. The news was {} years old, and not quite right.]", year - when, year - when),
            );
            self.story_note(
                note_kind::LEGEND,
                &[hearer, fallen],
                self.civ(hearer).home,
                &[],
                0,
                0,
                13,
                line,
            );
        }
    }

    /// 0742: an empire or kingdom at war with a tribe or a realm two ages behind it writes of its
    /// enemy only as barbarians. Its own chronicle is one-sided; the story says so, once per pair.
    fn story_barbarians(&mut self) {
        let year = self.year;
        let new: Vec<(u16, u16)> = self
            .story
            .wars
            .iter()
            .filter(|(_, w)| w.started == year)
            .map(|(&k, _)| k)
            .collect();
        for (a, b) in new {
            let (ca, cb) = (self.civ(a), self.civ(b));
            let looks_down = |high: &crate::history::Civ, low: &crate::history::Civ| {
                high.stage >= stage::KINGDOM
                    && (low.stage <= stage::CHIEFDOM || high.age >= low.age + 2)
            };
            let (high, low) = if looks_down(ca, cb) {
                (a, b)
            } else if looks_down(cb, ca) {
                (b, a)
            } else {
                continue;
            };
            if !self.story.barbarians.insert((high, low)) {
                continue;
            }
            let (proud, other) = (self.civ(high).name.clone(), self.civ(low).name.clone());
            let line = self.story_say(
                "barbarians",
                &format!("[The scribes of *{proud}* wrote of the *{other}* only as barbarians, and wrote down none of their names.|In the annals of *{proud}* the *{other}* were barbarians from the edge of the world. The *{other}* told it otherwise.]"),
            );
            self.story_note(
                note_kind::ARC,
                &[high, low],
                self.civ(low).home,
                &[],
                0,
                0,
                9,
                line,
            );
        }
    }

    /// 0494: when a faith breaks away, the biggest realm that keeps the old faith puts its
    /// followers on trial. Told once per new faith, plainly.
    fn story_heresies(&mut self) {
        let year = self.year;
        let splits: Vec<(u16, u16)> = self
            .events
            .iter()
            .rev()
            .take_while(|e| e.year == year)
            .filter(|e| e.why == "a quarrel over what the old faith taught")
            .filter_map(|e| Some((*e.civs.first()?, e.region)))
            .collect();
        for (civ, seat) in splits {
            let new = self.faith_of[seat as usize];
            let Some(faith) = self.faith.faiths.get(new as usize) else {
                continue;
            };
            let parent = faith.parent;
            if new == 0 || parent == 0 || !self.story.heresies.insert(new) {
                continue;
            }
            let judge = self
                .alive
                .iter()
                .copied()
                .filter(|&c| {
                    c != civ && self.civ(c).faith == parent && self.civ(c).stage >= stage::KINGDOM
                })
                .max_by_key(|&c| (self.civ(c).regions, std::cmp::Reverse(c)));
            let Some(judge) = judge else {
                continue;
            };
            let (j, new_ref) = (
                self.civ(judge).name.clone(),
                crate::faith::faith_ref(&self.faith.faiths[new as usize]),
            );
            let line = self.story_say(
                "heresy",
                &format!("[In *{j}*, followers of {new_ref} were put on trial as heretics, and some were put to death.|The priests of *{j}* called {new_ref} a heresy. Its followers there were tried, fined or driven out.|*{j}* hunted the followers of {new_ref} as heretics, and many fled.]"),
            );
            self.story_note(
                note_kind::ARC,
                &[judge, civ],
                self.civ(judge).home,
                &[],
                0,
                0,
                8,
                line,
            );
        }
    }

    /// 0501: in a realm worn down by war, sickness and failing order, preachers cry that the end
    /// of the world is near. Once in three centuries per realm at most.
    fn story_doom(&mut self) {
        let year = self.year;
        // This year's wars and hard years, kept in the story, since older events may already
        // have been taken by the page.
        for e in self.events.iter().rev().take_while(|e| e.year == year) {
            for &c in &e.civs {
                let entry = self
                    .story
                    .hard_years
                    .entry(c)
                    .or_insert((i32::MIN, i32::MIN));
                if e.kind == event::WAR {
                    entry.0 = year;
                }
                // Plague, famine, quakes and fallen order all count as hard years.
                if matches!(e.kind, event::DISASTER | event::COLLAPSE) {
                    entry.1 = year;
                }
            }
        }
        // At most one such movement in the world in fifty years.
        let last = self
            .story
            .doom_told
            .values()
            .copied()
            .max()
            .unwrap_or(i32::MIN);
        if year.rem_euclid(5) != 0 || (last != i32::MIN && year - last < 50) {
            return;
        }
        let recent = |when: i32| when != i32::MIN && year - when <= 10;
        let war: BTreeSet<u16> = self
            .story
            .hard_years
            .iter()
            .filter(|(_, (w, _))| recent(*w))
            .map(|(&c, _)| c)
            .collect();
        let sick: BTreeSet<u16> = self
            .story
            .hard_years
            .iter()
            .filter(|(_, (_, h))| recent(*h))
            .map(|(&c, _)| c)
            .collect();
        let doomed: Vec<u16> = war
            .intersection(&sick)
            .copied()
            .filter(|&c| {
                self.is_alive(c)
                    && self.civ(c).stage >= stage::CHIEFDOM
                    && self.civ(c).stability < 0.4
                    && self
                        .story
                        .doom_told
                        .get(&c)
                        .is_none_or(|&told| year - told >= 500)
            })
            .collect();
        for civ in doomed.into_iter().take(1) {
            self.story.doom_told.insert(civ, year);
            let name = self.civ(civ).name.clone();
            let line = self.story_say(
                "doom",
                &format!("[With war and ruin on every road, preachers in *{name}* cried that the end of the world was near, and crowds followed them.|In *{name}* the hard years bred prophets of doom, who told the people to sell their fields and wait for the last day.|Bands of the penitent walked the roads of *{name}*, sure the world would end within the year.]"),
            );
            self.story_note(
                note_kind::ARC,
                &[civ],
                self.civ(civ).home,
                &[],
                0,
                0,
                7,
                line,
            );
        }
    }

    /// 0506: the first holy men and women were shamans of the tribes. A few tribes have theirs
    /// told in the first age.
    fn story_shamans(&mut self) {
        let year = self.year;
        if self.story.shamans.len() >= 6 {
            return;
        }
        let tribes: Vec<u16> = self
            .alive
            .iter()
            .copied()
            .filter(|&c| self.civ(c).age == 0 && !self.story.shamans.contains(&c))
            .filter(|&c| mix(&[u64::from(self.seed), u64::from(c), year as u64, 0x5a4a]) % 400 == 0)
            .collect();
        for civ in tribes.into_iter().take(1) {
            self.story.shamans.insert(civ);
            let (name, place) = (
                self.civ(civ).name.clone(),
                self.region_name(self.civ(civ).home).to_owned(),
            );
            let line = self.story_say(
                "shaman",
                &format!("[The shamans of the *{name}* spoke with the spirits of {place}, and the people did nothing great without them.|Among the *{name}*, a shaman drummed through the night to call the herds back to {place}.|The *{name}* buried their shamans with masks and bones, so the spirits of {place} would know them.]"),
            );
            self.story_note(
                note_kind::LEGEND,
                &[civ],
                self.civ(civ).home,
                &[],
                0,
                0,
                6,
                line,
            );
        }
    }

    /// 0768: when three or more realms of six regions or more on one landmass fall within thirty
    /// years, the story names it as the end of an old order. Once in 150 years at most.
    fn story_collapses(&mut self) {
        let year = self.year;
        self.story.falls.retain(|&(_, when, _)| year - when <= 30);
        if self.story.collapse_told != 0 && year - self.story.collapse_told < 150 {
            return;
        }
        let Some(&(_, newest, mass)) = self.story.falls.last() else {
            return;
        };
        if newest != year {
            return;
        }
        let fallen: Vec<u16> = self
            .story
            .falls
            .iter()
            .filter(|f| f.2 == mass)
            .map(|f| f.0)
            .collect();
        if fallen.len() < 3 {
            return;
        }
        self.story.collapse_told = year;
        let first = self
            .story
            .falls
            .iter()
            .filter(|f| f.2 == mass)
            .map(|f| f.1)
            .min()
            .unwrap_or(year);
        let names: Vec<String> = fallen
            .iter()
            .map(|&id| format!("*{}*", self.civ(id).name))
            .collect();
        let list = match names.as_slice() {
            [rest @ .., last] => format!("{} and {last}", rest.join(", ")),
            [] => String::new(),
        };
        let years = (year - first).max(1);
        let line = self.story_say(
            "collapse",
            &format!("[An old order ended in one generation: {list} all fell within {years} years.|In {years} years the world of {list} came apart; none of them outlived the others for long.]"),
        );
        let region = self.civ(fallen[fallen.len() - 1]).home;
        self.story_note(
            note_kind::TURNING_POINT,
            &fallen,
            region,
            &[],
            0,
            0,
            20,
            line,
        );
    }

    /// 0814: what nearly happened. When a realm that held on after a last stand grows back to a
    /// third of the land it once had, or is still standing a century later, the story recalls how
    /// close it came.
    fn story_near_falls(&mut self) {
        let year = self.year;
        let back: Vec<(u16, i32, bool)> = self
            .story
            .near_falls
            .iter()
            .filter(|&(&id, &(when, peak))| {
                self.is_alive(id)
                    && year - when >= 30
                    && (self.civ(id).regions * 3 >= peak || year - when >= 100)
            })
            .map(|(&id, &(when, peak))| (id, when, self.civ(id).regions * 3 >= peak))
            .collect();
        for (id, when, strong) in back {
            self.story.near_falls.remove(&id);
            let name = self.civ(id).name.clone();
            let line = self.story_say(
                "near fall",
                &if strong {
                    format!("[Few in *{name}* now remembered how close it came to falling in {}.|*{name}* had nearly fallen in {}; now it was strong again.]", year_text(when), year_text(when))
                } else {
                    format!("[A century on, *{name}* still stood, though it had nearly fallen in {}.|*{name}* had nearly fallen in {}, and it was still standing.]", year_text(when), year_text(when))
                },
            );
            self.story_note(
                note_kind::TURNING_POINT,
                &[id],
                self.civ(id).home,
                &[],
                0,
                0,
                22,
                line,
            );
        }
    }

    /// 0816: a great realm that reaches a hundred, two hundred or three hundred years without war
    /// celebrates it. 0669: a great realm entering a golden age holds a parade of its soldiers.
    /// Story layer only.
    fn story_peace_and_parades(&mut self, ranks: &[u16]) {
        let year = self.year;
        for &id in ranks.iter().take(12) {
            let founded = self.civ(id).founded;
            let since = *self.story.peace_since.entry(id).or_insert(founded);
            if !self.wars_of(id).is_empty() {
                self.story.peace_since.insert(id, year);
                continue;
            }
            let calm = year - since;
            if calm > 0 && calm % 100 == 0 && calm <= 300 && self.civ(id).stage > stage::TRIBE {
                let name = self.civ(id).name.clone();
                let words =
                    ["a hundred", "two hundred", "three hundred"][(calm / 100 - 1) as usize];
                let line = self.story_say(
                    "long peace",
                    &format!("[*{name}* marked {words} years without war, and its bells rang for a day.|{words} years had passed since *{name}* last went to war, and its people feasted the peace.]"),
                );
                let mut chars = line.chars();
                let line = chars
                    .next()
                    .map(|c| c.to_uppercase().chain(chars).collect())
                    .unwrap_or(line);
                self.story_note(
                    note_kind::ARC,
                    &[id],
                    self.civ(id).home,
                    &[],
                    0,
                    0,
                    14,
                    line,
                );
            }
        }
        for &id in ranks.iter().take(12) {
            let until = self.civ(id).golden_until;
            if until <= year || self.story.parades.get(&id) == Some(&until) {
                continue;
            }
            self.story.parades.insert(id, until);
            let name = self.civ(id).name.clone();
            let capital = self.civ(id).capital;
            let town = self
                .settlements
                .get(capital as usize)
                .filter(|_| capital != 0)
                .map(|t| t.name.clone())
                .unwrap_or_default();
            if town.is_empty() {
                continue;
            }
            let line = self.story_say(
                "parade",
                &format!("[In its golden years, *{name}* marched its soldiers through *{town}* to the sound of drums.|The army of *{name}* paraded through *{town}*, banners high, in the good years.]"),
            );
            self.story_note(
                note_kind::ARC,
                &[id],
                self.civ(id).home,
                &[],
                0,
                0,
                10,
                line,
            );
        }
    }

    /// 0630: where a named fight leaves many dead, the place takes a name of its own, once.
    fn story_fields(&mut self) {
        let year = self.year;
        let fights: Vec<(u16, u32, String)> = self
            .battles_out
            .iter()
            .filter(|b| b.year == year && !b.name.is_empty() && b.fallen >= 5_000)
            .map(|b| (b.region, b.fallen, b.name.clone()))
            .collect();
        for (region, fallen, battle) in fights {
            if !self.story.fields.insert(region) {
                continue;
            }
            const FIELDS: [&str; 6] = [
                "the Field of Ash",
                "the Field of Crows",
                "the Field of Tears",
                "the Bone Meadow",
                "the Red Field",
                "the Field of the Fallen",
            ];
            let field = FIELDS[(mix(&[u64::from(self.seed), u64::from(region)]) % 6) as usize];
            let battle = battle.strip_prefix("The ").unwrap_or(&battle).to_owned();
            let dead = if fallen >= 50_000 {
                "tens of thousands"
            } else {
                "thousands"
            };
            let line = self.story_say(
                "battlefield",
                &format!("[After the {battle}, where {dead} fell, the ground there was called {field}.|The {battle} left {dead} dead, and people named the place {field}.]"),
            );
            self.story_note(note_kind::ARC, &[], region, &[], 0, 0, 16, line);
        }
    }

    /// 0574: a general of a great realm who wins a named fight is remembered for it: the first
    /// such win, a siege or fall of a capital, and every third win after that.
    fn story_battles(&mut self, ranks: &[u16]) {
        let year = self.year;
        let fights: Vec<(u16, u16, String, u16, u32)> = self
            .battles_out
            .iter()
            .filter(|b| b.year == year)
            .map(|b| (b.winner, b.loser, b.name.clone(), b.region, b.event))
            .collect();
        for (winner, loser, name, region, event) in fights {
            if !ranks.iter().take(12).any(|&c| c == winner) {
                continue;
            }
            let general = self.general_of(winner);
            if general == 0
                || self
                    .persons
                    .get(general as usize)
                    .is_none_or(|p| p.died_year.is_some())
            {
                continue;
            }
            let wins = {
                let wins = self.story.battle_wins.entry(general).or_insert(0);
                *wins += 1;
                *wins
            };
            let great = name.starts_with("The Fall") || name.starts_with("The Siege");
            if !(wins == 1 || (great && wins <= 3) || wins % 3 == 0) {
                continue;
            }
            let (who, w, l) = (
                self.persons[general as usize].name.clone(),
                self.civ(winner).name.clone(),
                self.civ(loser).name.clone(),
            );
            let fight = name.replacen("The ", "the ", 1);
            let text = if wins == 1 {
                self.story_say(
                    "battle",
                    &format!("[{who}, general of *{w}*, won {fight} against *{l}*.|{name} went to *{w}*, and its general {who} was cheered in the streets.]"),
                )
            } else {
                self.story_say(
                    "battles",
                    &format!("[{who} of *{w}* won {fight}, the general's {} named victory.|With {fight}, {who} of *{w}* had won {} named fights.]", ordinal_word(wins), wins),
                )
            };
            self.story_note(
                note_kind::LEGEND,
                &[winner, loser],
                region,
                &[general],
                event,
                0,
                if great { 55 } else { 40 },
                text,
            );
        }
    }

    /// 0618: when a royal house first holds one of the great thrones, its motto is told.
    fn story_mottos(&mut self, ranks: &[u16]) {
        for &civ in ranks.iter().take(12) {
            let Some(house) = self.house_of(civ).map(str::to_owned) else {
                continue;
            };
            if !self.story.houses.insert(house.clone()) {
                continue;
            }
            let (realm, home) = (self.civ(civ).name.clone(), self.civ(civ).home);
            let motto = self.story_say(
                "motto words",
                "[Steel|Grain|Patience|The river|The old oath|Our blood|The hearth|The crown|The long road|Faith] [endures|provides|remembers|does not bend|waits for no one|keeps the gate|outlasts the storm|answers all]",
            );
            let text = self.story_say(
                "motto",
                &format!(
                    "[The House of {house}, on the throne of *{realm}*, took the motto \"{motto}.\"|On the banners of the House of {house}, rulers of *{realm}*, the words read \"{motto}.\"]"
                ),
            );
            self.story_note(note_kind::ARC, &[civ], home, &[], 0, 0, 20, text);
        }
    }

    /// 0722: now and then the rulers of two allied great realms visit each other's courts.
    /// Picked by hash, at most once in 20 years a pair. Story only.
    fn story_visits(&mut self, ranks: &[u16]) {
        const APART: i32 = 40;
        let year = self.year;
        let great: Vec<u16> = ranks.iter().take(12).copied().collect();
        let pairs: Vec<(u16, u16)> = self
            .pacts
            .iter()
            .filter(|&(&(a, b), pact)| {
                pact.status == status::ALLIED && great.contains(&a) && great.contains(&b)
            })
            .map(|(&key, _)| key)
            .collect();
        for (a, b) in pairs {
            if self
                .story
                .visits
                .get(&(a, b))
                .is_some_and(|&last| year - last < APART)
            {
                continue;
            }
            let roll = mix(&[
                u64::from(self.seed),
                year as u64,
                u64::from(a),
                u64::from(b),
            ]);
            if roll % 90 != 0 {
                continue;
            }
            let (host, guest) = if roll & 64 == 0 { (a, b) } else { (b, a) };
            let (host_ruler, guest_ruler) = (self.civ(host).ruler, self.civ(guest).ruler);
            let living = |h: &Self, p: u32| {
                p != 0
                    && h.persons
                        .get(p as usize)
                        .is_some_and(|p| p.died_year.is_none())
            };
            if !living(self, host_ruler) || !living(self, guest_ruler) {
                continue;
            }
            let capital = self.civ(host).capital as usize;
            let Some(town) = self.settlements.get(capital).filter(|t| t.ended.is_none()) else {
                continue;
            };
            let (place, region) = (town.name.clone(), town.region);
            self.story.visits.insert((a, b), year);
            let (h, g) = (
                self.persons[host_ruler as usize].name.clone(),
                self.persons[guest_ruler as usize].name.clone(),
            );
            let (hr, gr) = (self.civ(host).name.clone(), self.civ(guest).name.clone());
            let gift = self
                .goods_of(self.civ(guest).home)
                .into_iter()
                .next()
                .unwrap_or_else(|| "fine horses".to_owned())
                .to_lowercase();
            let text = self.story_say(
                "royal visit",
                &format!(
                    "[{h} of *{hr}* welcomed {g} of *{gr}* to *{place}*|{g} of *{gr}* came to *{place}* as the guest of {h} of *{hr}*][, and the courts feasted for a week.|, and gifts of {gift} were given.|, and the allies swore their oath anew.]"
                ),
            );
            // Long names would cut the line at 120 characters.
            let text = if text.chars().count() <= 120 {
                text
            } else {
                format!("{h} of *{hr}* welcomed {g} of *{gr}* to *{place}*.")
            };
            if text.chars().count() > 120 {
                continue;
            }
            self.story_note(
                note_kind::ARC,
                &[host, guest],
                region,
                &[host_ruler, guest_ruler],
                0,
                0,
                15,
                text,
            );
        }
    }

    /// 0104: a drought of seven years or more gets a name. When it ends the story says what it
    /// cost the realm it struck, and a century later the realm, if it still stands, remembers it.
    fn story_droughts(&mut self) {
        const LONG: i32 = 7;
        const MEMORY: i32 = 100;
        let year = self.year;
        let started: Vec<(u32, u16, u16, i32)> = self
            .events
            .iter()
            .rev()
            .take_while(|e| e.year == year)
            .filter_map(|e| {
                let years = e
                    .why
                    .strip_prefix("rain failed for ")?
                    .strip_suffix(" years")?;
                let years: i32 = years.parse().ok()?;
                let civ = *e.civs.first()?;
                (years >= LONG).then_some((e.id, civ, e.region, years))
            })
            .collect();
        for (event, civ, region, years) in started.into_iter().rev() {
            let place = self.region_name(region).to_owned();
            let name = self.story_say(
                "drought name",
                &format!("[the Long Drought|the Great Thirst|the Dry Years|the Years of Dust|the Burning Years] of {place}"),
            );
            let people = self.civ(civ).population;
            self.story.droughts.push(Drought {
                civ,
                region,
                event,
                start: year,
                years,
                name,
                people,
                told: 0,
            });
        }
        let mut index = 0;
        while index < self.story.droughts.len() {
            let d = &self.story.droughts[index];
            let (civ, region, event, told) = (d.civ, d.region, d.event, d.told);
            let (name, years, people) = (d.name.clone(), d.years, d.people);
            let ends = d.start + years;
            if told == 0 && year == ends {
                self.story.droughts[index].told = 1;
                if self.is_alive(civ) {
                    let realm = self.civ(civ).name.clone();
                    let now = self.civ(civ).population;
                    let title = upper_first(&name);
                    let text = if now < people * 0.9 {
                        self.story_say(
                            "drought end",
                            &format!("[{title} ended after {years} years. *{realm}* had about {} fewer people than when the rains first failed.|The rains came back, and {name} was over. It had cost *{realm}* about {} people.]", about(people - now), about(people - now)),
                        )
                    } else {
                        self.story_say(
                            "drought end",
                            &format!("[{title} ended after {years} years, and *{realm}* came through it with its people.|The rains came back after {years} years. *{realm}* had held on through {name}.]"),
                        )
                    };
                    self.story_note(note_kind::LEGEND, &[civ], region, &[], event, 0, 35, text);
                }
            } else if told == 1 && year == ends + MEMORY {
                self.story.droughts[index].told = 2;
                if self.is_alive(civ) {
                    let realm = self.civ(civ).name.clone();
                    let text = self.story_say(
                        "drought memory",
                        &format!("[A century on, the people of *{realm}* still told their children of {name}.|In *{realm}*, old songs still spoke of {name}, a hundred years gone.]"),
                    );
                    self.story_note(note_kind::LEGEND, &[civ], region, &[], event, 0, 20, text);
                }
            }
            if self.story.droughts[index].told == 2 || year > ends + MEMORY {
                self.story.droughts.remove(index);
            } else {
                index += 1;
            }
        }
    }

    /// 0877: a great city gets a death notice when it is abandoned: when it was founded, when it
    /// was greatest, and when it fell.
    fn story_cities(&mut self, ranks: &[u16]) {
        let year = self.year;
        let mut risen = Vec::new();
        for id in 1..self.settlements.len() {
            let town = &self.settlements[id];
            let key = id as u16;
            if town.ended.is_none() {
                if town.size < crate::contract::size::TOWN {
                    continue;
                }
                let people = self.people[town.region as usize] as u32;
                if !self.story.cities.contains_key(&key) && year > START_YEAR + 1 {
                    risen.push(key);
                }
                let peak = self.story.cities.entry(key).or_insert((0, year));
                if people > peak.0 {
                    *peak = (people, year);
                }
                continue;
            }
            let Some((peak, peak_year)) = self.story.cities.remove(&key) else {
                continue;
            };
            if peak < GREAT_CITY || town.ended != Some(year) {
                continue;
            }
            let (name, founded, civ, region) =
                (town.name.clone(), town.founded, town.civ, town.region);
            let text = self.story_say(
                "city end",
                &format!(
                    "[*{name}* is no more. Founded in {}, it was greatest in {}, with about {} people, and it came to its end in {}.|*{name}* came to its end in {}. It was founded in {} and held about {} people at its height in {}.]",
                    year_text(founded),
                    year_text(peak_year),
                    about(f64::from(peak)),
                    year_text(year),
                    year_text(year),
                    year_text(founded),
                    about(f64::from(peak)),
                    year_text(peak_year),
                ),
            );
            let civs: Vec<u16> = [civ].into_iter().filter(|&c| c != 0).collect();
            self.story_note(note_kind::OBITUARY, &civs, region, &[], 0, 0, 45, text);
        }
        self.story_risen(&risen, ranks);
    }

    /// 0270: a village of a great realm grows into a town, with a short line on the day. At
    /// most one in 25 years a realm, so the busy centuries do not fill the story with them.
    fn story_risen(&mut self, risen: &[u16], ranks: &[u16]) {
        const APART: i32 = 25;
        let year = self.year;
        for &key in risen {
            let town = &self.settlements[key as usize];
            let (civ, region, name) = (town.civ, town.region, town.name.clone());
            if !ranks.iter().take(12).any(|&c| c == civ) {
                continue;
            }
            if self
                .story
                .promoted
                .get(&civ)
                .is_some_and(|&last| year - last < APART)
            {
                continue;
            }
            self.story.promoted.insert(civ, year);
            let realm = self.civ(civ).name.clone();
            let text = self.story_say(
                "town risen",
                &format!(
                    "[*{name}* in *{realm}* was a village no longer: [its market got a charter|its first stone hall went up|its elders took the name of town council], and the bells rang.|The people of *{name}*, in *{realm}*, [set up a market stone|marked out a town square|built a gatehouse] and called their village a town.]"
                ),
            );
            self.story_note(note_kind::ARC, &[civ], region, &[], 0, 0, 12, text);
        }
    }

    /// 0183: every fifty years the scribes of the greatest literate realm count its people.
    fn story_census(&mut self, ranks: &[u16]) {
        for &id in ranks.iter().take(1) {
            let civ = self.civ(id);
            if civ.age < age::ANCIENT {
                continue;
            }
            let (name, people, home) = (civ.name.clone(), civ.population, civ.home);
            let text = self.story_say(
                "census",
                &format!("[The scribes of *{name}* counted about {} people.|A census in *{name}* found about {} souls.]", about(people), about(people)),
            );
            self.story_note(note_kind::ARC, &[id], home, &[], 0, 0, 15, text);
        }
    }

    /// 0595: who matters most right now.
    fn story_cast(&mut self, ranks: &[u16]) {
        let year = self.year;
        let mut cast: Vec<CastEntry> = Vec::new();
        for &id in &self.living {
            let person = &self.persons[id as usize];
            if person.died_year.is_some() {
                continue;
            }
            let rank = ranks.iter().position(|&c| c == person.civ);
            let ruling = person.civ != 0
                && self
                    .civs
                    .get(person.civ as usize)
                    .is_some_and(|c| c.ruler == id);
            let realm = self
                .civs
                .get(person.civ as usize)
                .map_or(String::new(), |c| c.name.clone());
            let mut score: i32 = match person.kind {
                person_kind::RULER => 10,
                person_kind::CONQUEROR => 35,
                person_kind::PROPHET => 30,
                person_kind::REBEL => 28,
                _ => 22,
            };
            if ruling {
                score += 25;
            }
            score += match rank {
                Some(0) => 25,
                Some(1..=2) => 18,
                Some(3..=7) => 10,
                Some(_) => 3,
                None => 0,
            };
            if !person.note.is_empty() {
                score += 8;
            }
            let wins = self.story.victories.get(&id).copied().unwrap_or(0);
            score += (12 * wins as i32).min(30);
            if let Some(reign) = self
                .story
                .reigns
                .get(&person.civ)
                .filter(|r| r.person == id)
            {
                score += ((year - reign.since) / 5).min(15);
            }
            let role = if ruling {
                format!("ruler of *{realm}*")
            } else {
                let what = match person.kind {
                    person_kind::CONQUEROR if wins >= 2 => "hero of many wars",
                    person_kind::CONQUEROR if person.note.starts_with("general") => "general",
                    person_kind::CONQUEROR => "conqueror",
                    person_kind::PROPHET => "prophet",
                    person_kind::INVENTOR => "inventor",
                    person_kind::ARTIST => "artist",
                    person_kind::THINKER => "thinker",
                    person_kind::EXPLORER => "explorer",
                    person_kind::REBEL => "rebel",
                    _ => "of the royal house",
                };
                if realm.is_empty() {
                    what.to_owned()
                } else {
                    format!("{what}, *{realm}*")
                }
            };
            cast.push(CastEntry {
                person: id,
                civ: person.civ,
                score: score.clamp(0, 100) as u8,
                role,
            });
        }
        cast.sort_by(|a, b| b.score.cmp(&a.score).then(a.person.cmp(&b.person)));
        cast.truncate(12);
        for entry in &cast {
            let seen = self.story.chapter_people.entry(entry.person).or_insert((
                0,
                entry.civ,
                entry.role.clone(),
            ));
            if entry.score >= seen.0 {
                *seen = (entry.score, entry.civ, entry.role.clone());
            }
        }
        if cast != self.story.cast {
            self.story.cast = cast;
            self.story.cast_changed = true;
        }
    }

    /// 0832, 0833, 0840, 1302, 1310: one chapter per hundred years.
    fn story_chapter(&mut self, ranks: &[u16]) {
        let year = self.year;
        self.story.chapter_count += 1;
        let index = self.story.chapter_count;
        let mut events = std::mem::take(&mut self.story.chapter_events);
        events.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.cmp(&b.1)));
        let biggest = events.first().map_or(0, |e| e.1);
        let arcs: Vec<u32> = std::mem::take(&mut self.story.chapter_arcs)
            .into_iter()
            .collect();
        // Title from the biggest event, or the arc it belongs to.
        let title = if let Some(arc) = self
            .story
            .arcs
            .iter()
            .find(|a| a.events.contains(&biggest) && arcs.contains(&a.id))
        {
            arc.title.clone()
        } else if let Some((_, _, kind, civs, _)) = events.first() {
            let name = |i: usize| {
                civs.get(i).map_or_else(
                    || "the World".to_owned(),
                    |&c| format!("*{}*", self.civ(c).name),
                )
            };
            let (a, b) = (name(0), name(1));
            let template = match *kind {
                event::WAR => {
                    format!("[The Wars of {a}|Fire and Steel: {a} and {b}|The Sword of {a}]")
                }
                event::COLLAPSE => format!("[The Fall of {a}|The Breaking of {a}]"),
                event::FOUNDING => format!("[The Founding of {a}|New Walls: {a}]"),
                event::RELIGION => format!("[A New Faith in {a}|The Prophets of {a}]"),
                event::DISCOVERY => format!("[The Wonders of {a}|What {a} Learned]"),
                event::DISASTER => format!("[The Dark Years of {a}|When the Earth Turned on {a}]"),
                event::POLITICS => format!("[The Crowns of {a}|Throne and Street in {a}]"),
                event::EXPLORATION => format!("[Beyond the Horizon: {a}|The Voyages of {a}]"),
                event::DIPLOMACY => format!("[Oaths and Treaties: {a} and {b}|The Peace of {a}]"),
                _ => format!("[The Years of {a}|A Century of {a}]"),
            };
            self.story_say("chapter", &template)
        } else {
            "The Quiet Years".to_owned()
        };
        let era = self.story_era(ranks);
        let mut summary: Vec<String> = events
            .iter()
            .take(4)
            .map(|(_, _, _, _, text)| text.clone())
            .collect();
        // Four lines of events and endings at most, so the leader and the chronicler fit in six.
        for &arc in &arcs {
            let a = &self.story.arcs[arc as usize - 1];
            if let Some(end) = a.end_year.filter(|&end| end > year - CHAPTER_YEARS)
                && summary.len() < 4
            {
                summary.push(format!("{} ended in {}.", a.title, year_text(end)));
            }
        }
        if let Some(&leader) = ranks.first() {
            summary.push(format!(
                "At the chapter's end *{}* was the greatest power in the world.",
                self.civ(leader).name
            ));
        }
        // 0839: the chapter is signed by a living thinker or artist, from the greatest realm first.
        let leader = ranks.first().copied().unwrap_or(0);
        let writer = self
            .persons
            .iter()
            .skip(1)
            .filter(|p| {
                p.died_year.is_none()
                    && (p.kind == person_kind::THINKER || p.kind == person_kind::ARTIST)
            })
            .max_by_key(|p| (p.civ == leader, p.born_year, p.id))
            .map(|p| (p.name.clone(), p.civ));
        if let Some((name, civ)) = writer
            && civ != 0
            && summary.len() < 6
        {
            summary.push(format!(
                "So it was written by {name} of *{}*.",
                self.civ(civ).name
            ));
        }
        let mut people: Vec<(u32, (u8, u16, String))> =
            std::mem::take(&mut self.story.chapter_people)
                .into_iter()
                .collect();
        people.sort_by(|a, b| b.1.0.cmp(&a.1.0).then(a.0.cmp(&b.0)));
        let cast: Vec<CastEntry> = people
            .iter()
            .take(5)
            .map(|(person, (score, civ, role))| CastEntry {
                person: *person,
                civ: *civ,
                score: *score,
                role: role.clone(),
            })
            .collect();
        // Picks: three living people from three realms.
        let mut picks: Vec<u32> = Vec::new();
        let mut realms: BTreeSet<u16> = BTreeSet::new();
        for entry in &self.story.cast {
            if picks.len() == 3 {
                break;
            }
            let alive = self
                .persons
                .get(entry.person as usize)
                .is_some_and(|p| p.died_year.is_none());
            if alive && (entry.civ == 0 || realms.insert(entry.civ)) {
                picks.push(entry.person);
            }
        }
        self.story.chapters_out.push(Chapter {
            index,
            start_year: year - CHAPTER_YEARS + 1,
            end_year: year,
            title,
            era,
            summary,
            cast,
            picks,
            biggest,
            arcs,
        });
        self.story.chapter_plagues = 0;
        self.story.chapter_wars = 0;
        self.story.chapter_discoveries = 0;
        // Arcs still open carry into the next chapter.
        let open: Vec<u32> = self
            .story
            .arcs
            .iter()
            .filter(|a| a.end_year.is_none())
            .map(|a| a.id)
            .collect();
        self.story.chapter_arcs.extend(open);
    }

    /// 0833: a name for the age from the state of the world.
    fn story_era(&mut self, ranks: &[u16]) -> String {
        let total: f64 = ranks.iter().map(|&c| self.civ(c).population).sum();
        let share = |i: usize| {
            ranks
                .get(i)
                .map_or(0.0, |&c| self.civ(c).population / total.max(1.0))
        };
        let leader = ranks
            .first()
            .map_or_else(String::new, |&c| self.civ(c).name.clone());
        let tribes = self.tribes().len();
        let wars = self
            .pacts
            .values()
            .filter(|p| p.status == status::WAR)
            .count();
        let great = (0..5).take_while(|&i| share(i) >= 0.12).count();
        let template = if ranks.is_empty() || tribes > ranks.len() * 2 {
            "[The Age of Wandering|The Age of Campfires|The Long Wandering]".to_owned()
        } else if self.story.chapter_plagues >= 8 {
            "[The Pale Century|The Age of Fevers|The Century of Graves]".to_owned()
        } else if share(0) >= 0.4 {
            if wars <= 1 {
                format!("[The Peace of *{leader}*|The *{leader}* Peace]")
            } else {
                format!("[The Age of *{leader}*|The *{leader}* Hegemony]")
            }
        } else if (2..=4).contains(&great) && (0..great).map(share).sum::<f64>() >= 0.5 {
            format!(
                "[The Age of the {} Crowns|The Age of {} Powers]",
                number_word(great),
                number_word(great)
            )
        } else if wars * 2 >= ranks.len().max(2) || self.story.chapter_wars >= 40 {
            "[The Warring Century|An Age of Iron|The Century of Swords]".to_owned()
        } else if self.story.chapter_discoveries >= 6 {
            "[The Age of Learning|The Bright Century|The Age of Wonders]".to_owned()
        } else {
            "[The Quiet Century|The Long Peace|The Age of Small Kingdoms]".to_owned()
        };
        self.story_say("era", &template)
    }

    /// The most important event of this year that names a civ, or 0.
    fn story_biggest(&self, civ: u16) -> u32 {
        self.events
            .iter()
            .rev()
            .take_while(|e| e.year == self.year)
            .filter(|e| e.civs.contains(&civ))
            .max_by(|a, b| a.importance.cmp(&b.importance).then(b.id.cmp(&a.id)))
            .map_or(0, |e| e.id)
    }

    /// Expands a grammar template. The same key never gives the same line twice in a row.
    fn story_say(&mut self, key: &'static str, template: &str) -> String {
        self.story.salt = self.story.salt.wrapping_add(1);
        let mut roll = mix(&[self.story.salt, key.len() as u64]);
        let mut text = expand(template, roll);
        let fingerprint = mix(&[
            text.len() as u64,
            text.chars().next().map_or(0, |c| c as u64),
        ]);
        if self.story.said.get(key) == Some(&fingerprint) {
            roll = roll.wrapping_add(0x9e37_79b9);
            text = expand(template, roll);
        }
        let fingerprint = mix(&[
            text.len() as u64,
            text.chars().next().map_or(0, |c| c as u64),
        ]);
        self.story.said.insert(key, fingerprint);
        text
    }

    #[allow(clippy::too_many_arguments)]
    fn story_note(
        &mut self,
        kind: u8,
        civs: &[u16],
        region: u16,
        persons: &[u32],
        event: u32,
        arc: u32,
        importance: u8,
        text: String,
    ) {
        self.story.note_count += 1;
        let note = StoryNote {
            id: self.story.note_count,
            year: self.year,
            kind,
            civs: civs.iter().copied().take(4).collect(),
            region,
            persons: persons.to_vec(),
            event,
            arc,
            importance,
            text: clamp_text(text),
        };
        self.story.notes.push(note);
    }

    #[allow(clippy::too_many_arguments)]
    fn story_open_arc(
        &mut self,
        kind: u8,
        title: String,
        civs: &[u16],
        persons: &[u32],
        region: u16,
        start: i32,
        recap: String,
    ) -> u32 {
        let id = self.story.arcs.len() as u32 + 1;
        self.story.arcs.push(Arc {
            id,
            kind,
            title,
            civs: civs.to_vec(),
            persons: persons.to_vec(),
            region,
            start_year: start,
            end_year: None,
            recap,
            events: Vec::new(),
        });
        self.story.changed_arcs.insert(id);
        self.story.chapter_arcs.insert(id);
        id
    }

    fn story_end_arc(&mut self, id: u32, line: &str) {
        let year = self.year;
        let arc = self.story.arc_mut(id);
        if arc.end_year.is_some() {
            return;
        }
        arc.end_year = Some(year);
        if !line.is_empty() {
            if !arc.recap.is_empty() {
                arc.recap.push(' ');
            }
            arc.recap.push_str(line);
        }
    }

    /// 1311: family, allies and rivals of one person, with how each tie changed.
    pub fn person_ties(&self, id: u32) -> Option<PersonTies> {
        let person = self.persons.get(id as usize).filter(|_| id != 0)?;
        let mut family = Vec::new();
        let tie = |other: u32, label: &str| Tie {
            person: other,
            civ: self.persons[other as usize].civ,
            label: label.to_owned(),
            history: String::new(),
        };
        if person.parent != 0 {
            family.push(tie(person.parent, "parent"));
        }
        if person.spouse != 0 {
            family.push(tie(person.spouse, "spouse"));
        }
        for (other, p) in self.persons.iter().enumerate().skip(1) {
            let other = other as u32;
            if other == id {
                continue;
            }
            if p.parent == id {
                family.push(tie(other, "child"));
            } else if person.parent != 0 && p.parent == person.parent {
                family.push(tie(other, "sibling"));
            }
            if family.len() >= 12 {
                break;
            }
        }
        let mut allies = Vec::new();
        let mut rivals = Vec::new();
        let civ = person.civ;
        if civ != 0 {
            for (&key, log) in &self.story.relation_log {
                let other_civ = if key.0 == civ {
                    key.1
                } else if key.1 == civ {
                    key.0
                } else {
                    continue;
                };
                let Some(other) = self.civs.get(other_civ as usize) else {
                    continue;
                };
                let history: Vec<String> = log
                    .iter()
                    .map(|&(year, s)| {
                        let word = match s {
                            status::TRADE => "trading",
                            status::ALLIED => "allied",
                            status::RIVAL => "rivals",
                            status::WAR => "at war",
                            _ => "at peace",
                        };
                        format!("{word} {}", year_text(year))
                    })
                    .collect();
                let now = log.last().map_or(status::NEUTRAL, |l| l.1);
                let ruler = other.ruler;
                if ruler == 0 || other.ended.is_some() {
                    continue;
                }
                let entry = Tie {
                    person: ruler,
                    civ: other_civ,
                    label: String::new(),
                    history: history.join(", "),
                };
                match now {
                    status::ALLIED => allies.push(Tie {
                        label: "allied ruler".to_owned(),
                        ..entry
                    }),
                    status::TRADE => allies.push(Tie {
                        label: "trading partner".to_owned(),
                        ..entry
                    }),
                    status::RIVAL => rivals.push(Tie {
                        label: "rival ruler".to_owned(),
                        ..entry
                    }),
                    status::WAR => rivals.push(Tie {
                        label: "enemy ruler".to_owned(),
                        ..entry
                    }),
                    _ => {}
                }
            }
        }
        for (&(a, b), &count) in &self.story.ruler_wars {
            let other = if a == id {
                b
            } else if b == id {
                a
            } else {
                continue;
            };
            if count >= 2 && !rivals.iter().any(|t| t.person == other) {
                rivals.push(Tie {
                    person: other,
                    civ: self.persons[other as usize].civ,
                    label: "rival for life".to_owned(),
                    history: format!("met in war {count} times"),
                });
            }
        }
        allies.truncate(8);
        rivals.truncate(8);
        Some(PersonTies {
            person: id,
            family,
            allies,
            rivals,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn grammar_picks_one_choice_and_nests() {
        for roll in 0..50 {
            let text = expand("[a|b[c|d]]!", roll);
            assert!(["a!", "bc!", "bd!"].contains(&text.as_str()), "{text}");
        }
        let all: BTreeSet<String> = (0..200).map(|r| expand("[x|y|z]", r)).collect();
        assert_eq!(all.len(), 3, "every choice is used");
        assert_eq!(expand("plain", 3), "plain");
    }

    #[test]
    fn rounded_numbers_read_well() {
        assert_eq!(about(3_990_757.0), "3,990,000");
        assert_eq!(about(951_652.0), "951,600");
        assert_eq!(about(55_504.0), "55,500");
        assert_eq!(about(812.0), "812");
        assert_eq!(about(1_334.0), "1,334");
    }

    #[test]
    fn long_notes_are_cut_on_a_word_and_keep_names_whole() {
        let text = format!("*Vaelor* {}", "word ".repeat(100));
        let cut = clamp_text(text);
        assert!(cut.chars().count() <= NOTE_TEXT);
        assert!(cut.ends_with('…'));
        assert_eq!(cut.matches('*').count() % 2, 0);
    }
}

/// "second", "third" and so on, then "21st" past twenty.
fn ordinal_word(n: u32) -> String {
    const WORDS: [&str; 21] = [
        "zeroth",
        "first",
        "second",
        "third",
        "fourth",
        "fifth",
        "sixth",
        "seventh",
        "eighth",
        "ninth",
        "tenth",
        "eleventh",
        "twelfth",
        "thirteenth",
        "fourteenth",
        "fifteenth",
        "sixteenth",
        "seventeenth",
        "eighteenth",
        "nineteenth",
        "twentieth",
    ];
    match WORDS.get(n as usize) {
        Some(word) => (*word).to_owned(),
        None => match n % 10 {
            1 if n % 100 != 11 => format!("{n}st"),
            2 if n % 100 != 12 => format!("{n}nd"),
            3 if n % 100 != 13 => format!("{n}rd"),
            _ => format!("{n}th"),
        },
    }
}
