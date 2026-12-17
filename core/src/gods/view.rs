//! What the player sees: the god, the people, the choices, and the report after a skip.

use serde::Serialize;

use super::{
    Deed, Echo, Gods, PLAYER, TRAITS, acts, acts::act, laws, legacy, life, others, prayers,
};
use crate::{
    contract::{age, site_kind, stage},
    diplomacy::year_text,
    history::History,
    learning::DISCOVERIES,
};

/// The flock at one moment, for "before and after".
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub year: i32,
    pub civ: u16,
    pub name: String,
    pub people: u32,
    pub land: u32,
    pub towns: u32,
    pub age: u8,
    pub stage: u8,
    pub believers: u32,
    pub laws: u32,
    /// Place among the living realms by people, 1 is the largest. 0 for a tribe.
    pub rank: u32,
    /// Place among the gods by believers.
    pub god_rank: u32,
    deeds: u32,
}

#[derive(Clone, Debug, Serialize)]
pub struct Ending {
    pub year: i32,
    pub kind: &'static str,
    pub title: String,
    pub text: String,
    pub lines: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Choice {
    id: u32,
    label: String,
    note: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ActView {
    kind: u8,
    name: &'static str,
    group: &'static str,
    aim: acts::Aim,
    note: &'static str,
    /// Price for the own people and the first choice.
    cost: u32,
    blocked: String,
    choices: Vec<Choice>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct LawView {
    id: u32,
    year: i32,
    first: &'static str,
    now: &'static str,
    readings: Vec<(i32, &'static str)>,
    /// How strictly the own people keep it, 0 to 100.
    kept: u32,
    keepers: Vec<u16>,
    split: i32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct GodInfo {
    id: usize,
    name: String,
    nature: &'static str,
    note: &'static str,
    civ: u16,
    believers: u32,
    /// Roughly how it feels about the player, in words.
    feeling: &'static str,
    pact: i32,
    ended: Option<i32>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GodView<'a> {
    year: i32,
    since: i32,
    name: String,
    names: Vec<(u8, String)>,
    domain: &'static str,
    gift: &'static str,
    flaw: &'static str,
    mode: u8,
    /// The people it looks after, or 0.
    civ: u16,
    ended: Option<i32>,
    favor: f64,
    believers: u32,
    fervor: u32,
    spoiled: u32,
    image: u32,
    mood: &'static str,
    character: Vec<(&'static str, &'static str, i32)>,
    words: Vec<String>,
    acts: Vec<ActView>,
    prayers: &'a [prayers::Prayer],
    prayer_costs: Vec<u32>,
    laws: Vec<LawView>,
    gods: Vec<GodInfo>,
    deeds: Vec<&'a Deed>,
    offers: Vec<&'a others::Offer>,
    children: &'a [life::Child],
    family: &'a Option<life::Family>,
    life: &'a Option<life::Life>,
    lives: &'a [(String, &'static str, i32, i32)],
    blessings: Vec<(&'static str, u16, i32)>,
    apostle: &'a Option<legacy::Apostle>,
    manner: &'static str,
    relics: &'a [legacy::Relic],
    usurper: &'a Option<legacy::Usurper>,
    omen: Option<(i32, bool, bool)>,
    next_council: i32,
    trial: i32,
    kindnesses: usize,
    ending: &'a Option<Ending>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    before: Snapshot,
    after: Snapshot,
    /// Every realm the god looked after in between, oldest first.
    flocks: Vec<u16>,
    lines: Vec<String>,
    deeds: Vec<DeedReport>,
    /// What others did to the own people.
    others: Vec<(i32, String)>,
    life: Option<Vec<Echo>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DeedReport {
    id: u32,
    year: i32,
    name: &'static str,
    took: bool,
    text: String,
    echoes: Vec<Echo>,
    /// How people tell it today.
    told: String,
}

/// How a deed is told after a long time. The same deed always gives the same tale.
fn tale(deed: &Deed, age: i32, era: u8) -> String {
    let pick =
        |list: &[&str]| list[(deed.id as usize * 7 + age as usize / 100) % list.len()].to_owned();
    if age < 60 {
        return String::new();
    }
    if era >= age::MODERN {
        return pick(&[
            "Told today: a film got it wrong, and the costumes were good.",
            "Told today: scholars call it a metaphor for taxes.",
            "Told today: it is question four in a history test.",
            "Told today: there is a museum shop.",
            "Told today: a children's book gets it right.",
        ]);
    }
    if age > 400 {
        return pick(&[
            "Told now: there was a dragon in it.",
            "Told now: it happened to a man with a goat's head.",
            "Told now: it took seven days, and everyone was taller.",
            "Told now: two peoples claim it, and neither has the year right.",
            "Told now: it is a nursery rhyme.",
        ]);
    }
    pick(&[
        "Told now: a hero who never lived gets the credit.",
        "Told now: it was all a wise grandmother's plan.",
        "Told now: you were there in person, on a white horse.",
        "Told now: it began with a stolen loaf of bread.",
        "Told now: the priests tell it longer than the farmers do.",
    ])
}

fn feeling_words(value: f64) -> &'static str {
    match value {
        v if v > 0.6 => "a friend",
        v if v > 0.25 => "warm",
        v if v > -0.2 => "polite",
        v if v > -0.5 => "cold",
        _ => "an enemy",
    }
}

/// What the player may choose from at the start.
pub fn setup() -> serde_json::Value {
    let pairs = |list: &[(&'static str, &'static str, super::Push)]| -> Vec<serde_json::Value> {
        list.iter()
            .map(|one| serde_json::json!({ "name": one.0, "note": one.1 }))
            .collect()
    };
    let domains: Vec<serde_json::Value> = acts::DOMAINS
        .iter()
        .map(|(name, own)| {
            let easy: Vec<&str> = own
                .iter()
                .filter_map(|&id| acts::kind_of(id))
                .map(|k| k.name)
                .collect();
            serde_json::json!({ "name": name, "note": easy.join(", ") })
        })
        .collect();
    serde_json::json!({ "domains": domains, "gifts": pairs(&acts::GIFTS), "flaws": pairs(&acts::FLAWS) })
}

impl History {
    fn flock_now(&self, gods: &Gods) -> Snapshot {
        let god = &gods.gods[PLAYER];
        let civ = god.civ;
        let mut sizes: Vec<(u32, u16)> = self
            .realms()
            .into_iter()
            .map(|id| (self.civ(id).population as u32, id))
            .collect();
        sizes.sort_unstable_by_key(|&(people, id)| (std::cmp::Reverse(people), id));
        let rank = sizes
            .iter()
            .position(|s| s.1 == civ)
            .map_or(0, |at| at as u32 + 1);
        let ahead = gods
            .gods
            .iter()
            .filter(|g| g.ended.is_none() && g.believers > god.believers)
            .count();
        let people: f64 = self
            .lands_of(civ)
            .into_iter()
            .map(|r| self.people[r as usize])
            .sum();
        let realm = self.civ(civ);
        Snapshot {
            year: self.year,
            civ,
            name: realm.name.clone(),
            people: people as u32,
            land: self.lands_of(civ).len() as u32,
            towns: self.settlements_of(civ).len() as u32,
            age: realm.age,
            stage: realm.stage,
            believers: god.believers as u32,
            laws: gods
                .laws
                .iter()
                .filter(|l| l.ended.is_none() && l.kept_by(civ) > 0.25)
                .count() as u32,
            rank,
            god_rank: ahead as u32 + 1,
            deeds: gods.deeds.len() as u32,
        }
    }

    /// Remembers how things stand now, so the next report can compare.
    pub fn begin_round(&mut self) {
        let Some(mut gods) = self.gods.take() else {
            return;
        };
        gods.round = Some(self.flock_now(&gods));
        self.gods = Some(gods);
    }

    /// What became of the people since `begin_round`.
    pub fn god_report(&self) -> Option<Report> {
        let gods = self.gods.as_ref()?;
        let before = gods.round.clone()?;
        let after = self.flock_now(gods);
        let god = &gods.gods[PLAYER];
        let mut flocks = vec![before.civ];
        flocks.extend(god.flocks.iter().filter(|f| f.1 > before.year).map(|f| f.0));
        let era = self.furthest;
        let fresh = |deed: &&Deed| {
            deed.god == PLAYER
                && (deed.year >= before.year - 1
                    || deed.echoes.iter().any(|e| e.year > before.year))
        };
        let mut deeds: Vec<DeedReport> = gods
            .deeds
            .iter()
            .filter(fresh)
            .filter(|d| !matches!(d.act, act::LIVE | act::FOLLOW | act::WISH))
            .map(|d| DeedReport {
                id: d.id,
                year: d.year,
                name: acts::kind_of(d.act).map_or("", |k| k.name),
                took: d.took,
                text: d.text.clone(),
                echoes: d
                    .echoes
                    .iter()
                    .filter(|e| e.year > before.year && !e.text.is_empty())
                    .cloned()
                    .collect(),
                told: tale(d, self.year - d.year, era),
            })
            .collect();
        deeds.sort_by_key(|d| (d.echoes.is_empty(), d.year));
        deeds.truncate(14);
        let others = gods
            .deeds
            .iter()
            .skip(before.deeds as usize)
            .filter(|d| {
                d.god != PLAYER
                    && d.took
                    && flocks.contains(&d.civ)
                    && gods.gods[d.god].civ != d.civ
            })
            .map(|d| (d.year, d.text.clone()))
            .take(6)
            .collect();
        let life = gods
            .deeds
            .iter()
            .rev()
            .find(|d| d.act == act::LIVE && d.year >= before.year && !d.echoes.is_empty())
            .map(|d| d.echoes.clone());
        Some(Report {
            lines: self.report_lines(gods, &before, &after),
            before,
            after,
            flocks,
            deeds,
            others,
            life,
        })
    }

    /// Small things worth knowing after a long sleep.
    fn report_lines(&self, gods: &Gods, before: &Snapshot, after: &Snapshot) -> Vec<String> {
        let mut lines = Vec::new();
        let years = after.year - before.year;
        if after.civ == 0 {
            lines.push("You have no people any more. Only scattered prayers.".to_owned());
            return lines;
        }
        let generations = years / 25;
        if generations > 1 {
            lines.push(format!(
                "{generations} generations lived and died while you looked away."
            ));
        }
        let god = &gods.gods[PLAYER];
        let oldest = self
            .living
            .iter()
            .map(|&id| self.person(id))
            .filter(|p| p.civ == after.civ)
            .min_by_key(|p| p.born_year);
        if let Some(old) = oldest {
            let age = self.year - old.born_year;
            if age > 55 {
                lines.push(format!(
                    "The oldest person who matters is {}, {age}, {}.",
                    old.name,
                    if old.note.is_empty() {
                        "who says it used to be colder"
                    } else {
                        &old.note
                    }
                ));
            }
        }
        let saying = match (god.fervor, god.spoiled, gods.image) {
            (_, _, _) if gods.usurper.is_some() => {
                "Children say: be quiet, or the tower will hear you."
            }
            (_, s, _) if s > 0.45 => "Children say: why learn it, the god will do it.",
            (f, _, _) if f < 0.22 => "Children say: grandmother still talks to the ceiling.",
            (_, _, i) if i > 0.6 => {
                "Children say: the god has nine arms and hates onions. None of that is true."
            }
            _ if god.cruel > god.kind + 2 => "Children say: do not look up when it thunders.",
            _ if god.kind > god.cruel + 4 => {
                "Children say: if you drop your bread, the god picks it up."
            }
            _ => "Children say: the god is asleep, and we must not wake it.",
        };
        lines.push(saying.to_owned());
        let wars = self.wars_of(after.civ);
        if let Some(&foe) = wars.first() {
            lines.push(format!(
                "They are at war with {} as you look down.",
                self.civ(foe).name
            ));
        } else if self.civ(after.civ).golden_until > self.year {
            lines.push("They do not know it yet, but this is their golden age.".to_owned());
        }
        if let Some(law) = gods.laws.iter().find(|l| {
            l.ended.is_none() && l.reading != 0 && l.past.last().is_some_and(|p| p.0 > before.year)
        }) {
            lines.push(format!(
                "You said: \"{}\". They now say: \"{}\".",
                laws::Law::wording(law.kind, 0),
                law.text()
            ));
        }
        for child in gods
            .children
            .iter()
            .filter(|c| c.due > before.year && !c.fate.is_empty())
            .take(3)
        {
            lines.push(child.fate.clone());
        }
        if after.god_rank != before.god_rank {
            let way = if after.god_rank < before.god_rank {
                "rose"
            } else {
                "fell"
            };
            lines.push(format!(
                "Among the gods you {way} from place {} to place {}.",
                before.god_rank, after.god_rank
            ));
        }
        if gods
            .deeds
            .iter()
            .all(|d| d.god != PLAYER || d.year < before.year)
        {
            lines.push("You did nothing, and they did not ask why.".to_owned());
        }
        lines
    }

    /// A handful of numbers, to compare two histories of the same world.
    pub fn summary(&self) -> Option<Snapshot> {
        self.gods.as_ref().map(|gods| self.flock_now(gods))
    }

    pub fn god_view(&self) -> Option<GodView<'_>> {
        let gods = self.gods.as_ref()?;
        let god = &gods.gods[PLAYER];
        let flock = god.civ;
        let known = self.civ(flock).knowledge;
        let acts = acts::ACTS
            .iter()
            .filter(|kind| !matches!(kind.id, act::ANSWER | act::ACCEPT))
            .map(|kind| {
                let choices = self.choices_of(gods, kind, known);
                let target = match kind.aim {
                    acts::Aim::Own | acts::Aim::Realm => u32::from(flock),
                    _ => 0,
                };
                let quote = self.quote(kind.id, target, choices.first().map_or(0, |c| c.id));
                let needs_target = !matches!(kind.aim, acts::Aim::Own);
                ActView {
                    kind: kind.id,
                    name: kind.name,
                    group: kind.group,
                    aim: kind.aim,
                    note: kind.note,
                    cost: quote.cost,
                    blocked: if needs_target
                        || !choices.is_empty() && quote.blocked != "You do not have enough favor."
                    {
                        String::new()
                    } else {
                        quote.blocked
                    },
                    choices,
                }
            })
            .collect();
        let mut words = Vec::new();
        if let Some(usurper) = &gods.usurper {
            words.push(format!("{} speaks in your voice since {}. Signs, a chosen child, an apostle or a mortal life can break it.", usurper.name, year_text(usurper.since)));
        }
        if god.spoiled > 0.4 {
            words.push(
                "They wait for miracles and have stopped trying. Leave them alone for a while."
                    .to_owned(),
            );
        }
        if gods.image > 0.5 {
            words.push("The god they pray to does not look like you any more.".to_owned());
        }
        if flock == 0 {
            words
                .push("Nobody calls you their god. Prayers may still gather somewhere.".to_owned());
        }
        Some(GodView {
            year: self.year,
            since: gods.since,
            name: god.name.clone(),
            names: god.names.clone(),
            domain: acts::DOMAINS[god.nature as usize % 8].0,
            gift: acts::GIFTS[gods.gift as usize % 8].0,
            flaw: acts::FLAWS[gods.flaw as usize % 8].0,
            mode: gods.mode,
            civ: flock,
            ended: god.ended,
            favor: libm::round(god.favor * 10.0) / 10.0,
            believers: god.believers as u32,
            fervor: (god.fervor * 100.0) as u32,
            spoiled: (god.spoiled * 100.0) as u32,
            image: (gods.image * 100.0) as u32,
            mood: match (god.kind, god.cruel) {
                (0, 0) => "silent",
                (k, c) if c > k => "feared",
                (k, c) if c * 3 > k => "unpredictable",
                (k, _) if k > 12 => "generous",
                _ => "kind",
            },
            character: TRAITS
                .iter()
                .zip(gods.soul)
                .map(|(t, v)| (t.0, t.1, (v * 100.0) as i32))
                .collect(),
            words,
            acts,
            prayers: &gods.prayers,
            prayer_costs: gods
                .prayers
                .iter()
                .map(|p| self.quote(act::ANSWER, p.id, 0).cost)
                .collect(),
            laws: gods
                .laws
                .iter()
                .filter(|l| l.ended.is_none())
                .map(|l| LawView {
                    id: l.id,
                    year: l.year,
                    first: laws::Law::wording(l.kind, 0),
                    now: l.text(),
                    readings: l
                        .past
                        .iter()
                        .map(|p| (p.0, laws::Law::wording(l.kind, p.1)))
                        .collect(),
                    kept: (l.kept_by(flock) * 100.0) as u32,
                    keepers: l.keepers.iter().map(|k| k.0).collect(),
                    split: l.split,
                })
                .collect(),
            gods: gods
                .gods
                .iter()
                .enumerate()
                .skip(1)
                .map(|(id, g)| GodInfo {
                    id,
                    name: g.name.clone(),
                    nature: others::NATURES[g.nature as usize].name,
                    note: others::NATURES[g.nature as usize].note,
                    civ: g.civ,
                    believers: g.believers as u32,
                    feeling: feeling_words(g.feeling),
                    pact: g.pact,
                    ended: g.ended,
                })
                .collect(),
            deeds: {
                let mut own: Vec<&Deed> = gods
                    .deeds
                    .iter()
                    .rev()
                    .filter(|d| d.god == PLAYER)
                    .take(40)
                    .collect();
                own.reverse();
                own
            },
            offers: gods.offers.iter().filter(|o| !o.taken).collect(),
            children: &gods.children,
            family: &gods.family,
            life: &gods.life,
            lives: &gods.lives,
            blessings: gods
                .boons
                .iter()
                .filter(|b| b.god == PLAYER || b.civ == flock)
                .map(|b| (b.name, b.civ, b.until))
                .collect(),
            apostle: &gods.apostle,
            manner: gods
                .apostle
                .as_ref()
                .map_or("", |a| legacy::MANNERS[a.manner as usize]),
            relics: &gods.relics,
            usurper: &gods.usurper,
            omen: gods.omen.map(|o| (o.0, o.1 != 0, o.2)),
            next_council: if gods.rivals() { gods.next_council } else { 0 },
            trial: gods.trial,
            kindnesses: gods.kindnesses.len(),
            ending: &gods.ending,
        })
    }

    fn choices_of(&self, gods: &Gods, kind: &acts::ActKind, known: f64) -> Vec<Choice> {
        match kind.id {
            act::TEACH => DISCOVERIES
                .iter()
                .enumerate()
                .filter(|(_, d)| d.0 > known)
                .take(6)
                .map(|(id, d)| {
                    let gap = d.0 - known;
                    let note = match gap {
                        g if g < 0.2 => "almost there",
                        g if g < 0.45 => "ahead of their time",
                        _ => "far too early",
                    };
                    Choice {
                        id: id as u32,
                        label: format!("How to {}", d.1),
                        note: note.to_owned(),
                    }
                })
                .collect(),
            act::LAW => laws::LAWS
                .iter()
                .enumerate()
                .filter(|(id, _)| {
                    !gods
                        .laws
                        .iter()
                        .any(|l| l.ended.is_none() && l.kind as usize == *id)
                })
                .map(|(id, law)| Choice {
                    id: id as u32,
                    label: law.text.to_owned(),
                    note: String::new(),
                })
                .collect(),
            act::REMEMBER => self
                .the_gone(gods)
                .into_iter()
                .map(|id| Choice {
                    id: u32::from(id),
                    label: self.civ(id).name.clone(),
                    note: format!(
                        "gone since {}",
                        year_text(self.civ(id).ended.unwrap_or(self.year))
                    ),
                })
                .collect(),
            _ => kind
                .choices
                .iter()
                .enumerate()
                .map(|(id, label)| Choice {
                    id: id as u32,
                    label: (*label).to_owned(),
                    note: String::new(),
                })
                .collect(),
        }
    }

    /// Looks for a moment that closes the story. History itself goes on.
    pub(super) fn find_ending(&mut self, gods: &mut Gods) {
        if gods.ending.is_some() {
            return;
        }
        let god = &gods.gods[PLAYER];
        let name = god.name.clone();
        let years = self.year - gods.since;
        if god.ended.is_some() {
            let last = gods
                .namer
                .person(self.civ(god.flocks.last().map_or(0, |f| f.0)).culture);
            gods.ending = Some(self.close(
                gods, "forgotten", "The last believer".to_owned(),
                format!("{last} was the last person to say the name {name}. After that, you could only watch."),
            ));
            return;
        }
        let left_earth = self.sites.iter().any(|s| s.kind == site_kind::COLONY_SHIP);
        if !left_earth || god.civ == 0 {
            return;
        }
        let flock = god.civ;
        let belief = self.belief_in(god, flock);
        let ours = self
            .sites
            .iter()
            .any(|s| s.kind == site_kind::COLONY_SHIP && s.civ == flock);
        let (yes, no, _) = self.hold_vote(gods);
        let kept = gods
            .laws
            .iter()
            .filter(|l| l.ended.is_none() && l.kept_by(flock) > 0.2)
            .count();
        let people = self.civ(flock).name.clone();
        let vote =
            format!("All realms voted on whether the gods should stay: {yes} for, {no} against.");
        let (kind, title, text) = if belief < 0.45
            && kept > 0
            && self.civ(flock).stage > stage::TRIBE
        {
            (
                "free",
                "They no longer need you",
                format!(
                    "The first ship left for another star. {people} keeps {kept} of your laws and hardly remembers who gave them. {vote} This is what it looks like when it worked."
                ),
            )
        } else if yes > no && ours {
            (
                "together",
                "They take you along",
                format!(
                    "A small stone from the first camp of {people} is on the ship. {vote} Someone asked for a seat for you by the window."
                ),
            )
        } else if yes > no {
            (
                "asked",
                "They asked you to stay",
                format!(
                    "Others built the ship, but {people} looked up and asked you not to leave. {vote}"
                ),
            )
        } else if god.cruel > god.kind {
            (
                "left",
                "They leave without you",
                format!(
                    "{vote} On the ship, children are told that the sky out there is empty, and that this is good."
                ),
            )
        } else {
            (
                "story",
                "You become a story",
                format!(
                    "{vote} Nobody was angry. On the ship, {people} will tell your story on long evenings, with a dragon in it."
                ),
            )
        };
        let _ = years;
        gods.ending = Some(self.close(gods, kind, title.to_owned(), text));
    }

    fn close(&self, gods: &Gods, kind: &'static str, title: String, text: String) -> Ending {
        let god = &gods.gods[PLAYER];
        let mut lines = vec![
            format!(
                "You looked after {} realms in {} years.",
                god.flocks.len(),
                self.year - gods.since
            ),
            format!(
                "You helped {} times and struck {} times.",
                god.kind, god.cruel
            ),
        ];
        let best = gods
            .deeds
            .iter()
            .filter(|d| d.god == PLAYER)
            .max_by_key(|d| (d.echoes.len(), d.id));
        if let Some(deed) = best.filter(|d| !d.echoes.is_empty()) {
            lines.push(format!(
                "Your longest shadow: {} ({}).",
                deed.text,
                year_text(deed.year)
            ));
        }
        if !gods.kindnesses.is_empty() {
            lines.push(format!("A monk wrote down {} small kindnesses that nobody else noticed. The book turned up this year.", gods.kindnesses.len()));
        }
        if let Some(family) = &gods.family {
            let first = family.line.first().map_or("", |g| &g.name);
            let last = family.line.last().map_or("", |g| &g.name);
            lines.push(format!(
                "The family {}: {} generations, from {first} to {last}.",
                family.house,
                family.line.len()
            ));
        }
        for (name, what, born, died) in &gods.lives {
            lines.push(format!(
                "You were {name}, a {what}, {} to {}.",
                year_text(*born),
                year_text(*died)
            ));
        }
        for (index, other) in gods.gods.iter().enumerate().skip(1) {
            let nature = others::NATURES[other.nature as usize].name;
            let verdict = match (other.ended.is_some(), other.feeling) {
                (true, _) => "is silent, and an empty chair is all that is left",
                (_, f) if f > 0.5 => "will miss you",
                (_, f) if f > 0.0 => "says you were fair, most of the time",
                (_, f) if f > -0.5 => "says it has seen worse",
                _ => "turned its chair away",
            };
            debug_assert!(index > 0);
            lines.push(format!("{}, {nature}, {verdict}.", other.name));
        }
        Ending {
            year: self.year,
            kind,
            title,
            text,
            lines,
        }
    }
}
