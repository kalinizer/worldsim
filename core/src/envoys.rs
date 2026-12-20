//! Envoys, treaties and quarrels: the quiet work between realms that decides who goes to war.
//!
//! Realms send ambassadors that warm relations and warn of war, insult each other, hold
//! hostages, sign secret treaties that come out later, trade on terms, stay neutral, swap
//! students, turn spies away, break off and are recognized, dispute names, trade villages
//! at the treaty table, marry badly, shake hands on neutral ground, buy land, lease ports for
//! ninety-nine years, ask forgiveness centuries late, hand back stolen treasures and keep
//! friendships longer than the dynasties that began them. In the later ages a world council
//! votes on sanctions, and small states sell their votes. The wars themselves are fought by
//! `war.rs`: this file only changes the odds, the warmth between pairs and who owns what.
//!
//! Every thread of this system is a small record. `tie_warmth` turns the live ones into a
//! yearly push on the pact between two realms, and `envoys_war_odds` into a factor on the
//! chance of war. Most threads are silent: a story is told only when the rationing in `GAPS`
//! allows it, so the effects never depend on whether the log said something.

use std::collections::{BTreeMap, BTreeSet};

use crate::{
    contract::{age, event, person_kind, size, stage, status},
    diplomacy::{pair, year_text},
    effects::Effect,
    hash::StateHasher,
    history::{History, pair_key, trace},
    war::fit,
};

/// Kinds of stories. Each has a gap in years: the world and one realm are rationed separately.
mod told {
    pub const EMBASSY: u8 = 0;
    pub const WARNED: u8 = 1;
    pub const INSULT: u8 = 2;
    pub const HOSTAGE: u8 = 3;
    pub const WARD: u8 = 4;
    pub const SECRET: u8 = 5;
    pub const DEAL: u8 = 6;
    pub const NEUTRAL: u8 = 7;
    pub const COUNCIL: u8 = 8;
    pub const VOTE: u8 = 9;
    pub const SANCTION: u8 = 10;
    pub const SPY: u8 = 11;
    pub const EXCHANGE: u8 = 12;
    pub const RECOGNIZE: u8 = 13;
    pub const DISPUTE: u8 = 14;
    pub const VILLAGE: u8 = 15;
    pub const PRIZE: u8 = 16;
    pub const MARRIAGE: u8 = 17;
    pub const HOTLINE: u8 = 18;
    pub const SUMMIT: u8 = 19;
    pub const BOUGHT: u8 = 20;
    pub const LEASE: u8 = 21;
    pub const APOLOGY: u8 = 22;
    pub const TREASURE: u8 = 23;
    pub const FRIEND: u8 = 24;
    pub const HANDBACK: u8 = 25;
    pub const JOIN: u8 = 26;
    pub const IMMUNITY: u8 = 27;
}

/// Years that must pass between two stories of a kind: anywhere in the world, and about one realm.
const GAPS: [(i32, i32); 28] = [
    (200, 400),
    (40, 150),
    (100, 300),
    (90, 300),
    (0, 0),
    (200, 400),
    (200, 400),
    (100, 300),
    (0, 0),
    (60, 200),
    (60, 200),
    (150, 400),
    (200, 400),
    (80, 300),
    (150, 400),
    (200, 500),
    (100, 400),
    (150, 400),
    (40, 0),
    (150, 400),
    (150, 400),
    (150, 500),
    (100, 400),
    (120, 400),
    (200, 500),
    (0, 0),
    (100, 400),
    (150, 400),
];

/// Where the pairs live in a year of ten: each thread looks at a pair once in so many years.
const LOOK: i32 = 10;
const COUNCIL_NAMES: [&str; 4] = [
    "Council of Nations",
    "World Assembly",
    "Concord of States",
    "Grand Assembly of Peoples",
];
const TREASURES: [&str; 7] = [
    "crown",
    "coronation stone",
    "temple bells",
    "war banner",
    "golden throne",
    "great seal",
    "library chests",
];
/// Things that can wrong a realm, and what it will cite when it goes to war over them.
const WHY_INSULT: &str = "an insult it would not forgive";
const WHY_MARRIAGE: &str = "a marriage that ended in shame";
const WHY_VILLAGE: &str = "a village lost at the treaty table";
const WHY_PORT: &str = "a port kept past the lease";
const WHY_IMMUNITY: &str = "its envoy was seized under safe conduct";

/// A wrong one realm holds against another, which makes it likelier to attack.
struct Grievance {
    holder: u16,
    against: u16,
    until: i32,
    event: u32,
    /// How many times likelier a war becomes.
    boost: f64,
    why: &'static str,
}

/// A child of one court raised in another, as a pledge of peace.
struct Hostage {
    ward: u32,
    home: u16,
    host: u16,
    /// Year the child may go home.
    until: i32,
    released: bool,
    /// After the ward took the throne, the year the friendship ends. 0 before.
    rules_until: i32,
}

struct Secret {
    a: u16,
    b: u16,
    target: u16,
    signed: i32,
    reveal: i32,
}

struct Deal {
    until: i32,
    /// 1 favors the lower id, -1 the higher, 0 neither.
    tilt: i8,
}

struct Sanction {
    target: u16,
    backers: Vec<u16>,
    until: i32,
    event: u32,
}

struct Spy {
    owner: u16,
    target: u16,
}

/// A new realm that left another and is not yet accepted as a state.
struct Breakaway {
    parent: u16,
    since: i32,
    by: Vec<u16>,
}

struct Dispute {
    region: u16,
    holder: u16,
    claimant: u16,
    /// The name the claimant uses.
    name: String,
    since: i32,
    event: u32,
}

struct Marriage {
    a: u16,
    b: u16,
    since: i32,
    /// 0 while all is well, else the year the quarrel dies down.
    bad_until: i32,
}

struct Lease {
    region: u16,
    lessor: u16,
    lessee: u16,
    until: i32,
    /// Whether the signing was written up, so the end is too.
    told: bool,
}

struct Friendship {
    houses: (String, String),
    bonded: bool,
}

struct OldWar {
    attacker: u16,
    year: i32,
    event: u32,
}

struct Treasure {
    owner: u16,
    holder: u16,
    item: u8,
    year: i32,
    event: u32,
}

struct Council {
    name: String,
    founded: i32,
    members: Vec<u16>,
}

#[derive(Default)]
pub struct EnvoyState {
    /// Sender and host, with the year the embassy opened.
    embassies: BTreeMap<(u16, u16), i32>,
    grievances: Vec<Grievance>,
    hostages: Vec<Hostage>,
    secrets: Vec<Secret>,
    /// Pair to the year a revealed secret stops being resented.
    angers: BTreeMap<(u16, u16), i32>,
    deals: BTreeMap<(u16, u16), Deal>,
    /// Realm to the year its neutrality ends.
    neutral: BTreeMap<u16, i32>,
    council: Option<Council>,
    councils: u8,
    council_ended: i32,
    /// Small states that sold a vote: who bought it and until when.
    favors: BTreeMap<u16, (u16, i32)>,
    sanctions: Vec<Sanction>,
    spies: Vec<Spy>,
    /// Pairs with students and teachers on loan, with the year it ends.
    exchanges: BTreeMap<(u16, u16), i32>,
    breakaways: BTreeMap<u16, Breakaway>,
    disputes: Vec<Dispute>,
    marriages: Vec<Marriage>,
    hotlines: BTreeSet<(u16, u16)>,
    /// Pairs whose last summit went well, with the year the warmth fades.
    afterglow: BTreeMap<(u16, u16), i32>,
    leases: Vec<Lease>,
    friendships: BTreeMap<(u16, u16), Friendship>,
    old_wars: BTreeMap<(u16, u16), OldWar>,
    treasures: Vec<Treasure>,
    /// Realm to the year its peace prize is forgotten.
    prizes: BTreeMap<u16, i32>,
    /// Realm to the year an early warning of war stops helping.
    alerts: BTreeMap<u16, i32>,
    told: BTreeMap<(u8, u16), i32>,
}

impl EnvoyState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        for (&(from, to), &year) in &self.embassies {
            hasher.u16(from);
            hasher.u16(to);
            hasher.i32(year);
        }
        for g in &self.grievances {
            hasher.u16(g.holder);
            hasher.u16(g.against);
            hasher.i32(g.until);
            hasher.u32(g.event);
            hasher.f64(g.boost);
            hasher.str(g.why);
        }
        for h in &self.hostages {
            hasher.u32(h.ward);
            hasher.u16(h.home);
            hasher.u16(h.host);
            hasher.i32(h.until);
            hasher.bytes(&[u8::from(h.released)]);
            hasher.i32(h.rules_until);
        }
        for s in &self.secrets {
            hasher.u16(s.a);
            hasher.u16(s.b);
            hasher.u16(s.target);
            hasher.i32(s.signed);
            hasher.i32(s.reveal);
        }
        for (&(a, b), &until) in &self.angers {
            hasher.u16(a);
            hasher.u16(b);
            hasher.i32(until);
        }
        for (&(a, b), deal) in &self.deals {
            hasher.u16(a);
            hasher.u16(b);
            hasher.i32(deal.until);
            hasher.bytes(&[deal.tilt as u8]);
        }
        for (&civ, &until) in &self.neutral {
            hasher.u16(civ);
            hasher.i32(until);
        }
        if let Some(council) = &self.council {
            hasher.str(&council.name);
            hasher.i32(council.founded);
            for &member in &council.members {
                hasher.u16(member);
            }
        }
        hasher.bytes(&[self.councils]);
        hasher.i32(self.council_ended);
        for (&civ, &(patron, until)) in &self.favors {
            hasher.u16(civ);
            hasher.u16(patron);
            hasher.i32(until);
        }
        for s in &self.sanctions {
            hasher.u16(s.target);
            hasher.i32(s.until);
            hasher.u32(s.event);
            for &backer in &s.backers {
                hasher.u16(backer);
            }
        }
        for s in &self.spies {
            hasher.u16(s.owner);
            hasher.u16(s.target);
        }
        for (&(a, b), &until) in &self.exchanges {
            hasher.u16(a);
            hasher.u16(b);
            hasher.i32(until);
        }
        for (&civ, b) in &self.breakaways {
            hasher.u16(civ);
            hasher.u16(b.parent);
            hasher.i32(b.since);
            for &by in &b.by {
                hasher.u16(by);
            }
        }
        for d in &self.disputes {
            hasher.u16(d.region);
            hasher.u16(d.holder);
            hasher.u16(d.claimant);
            hasher.str(&d.name);
            hasher.i32(d.since);
            hasher.u32(d.event);
        }
        for m in &self.marriages {
            hasher.u16(m.a);
            hasher.u16(m.b);
            hasher.i32(m.since);
            hasher.i32(m.bad_until);
        }
        for &(a, b) in &self.hotlines {
            hasher.u16(a);
            hasher.u16(b);
        }
        for (&(a, b), &until) in &self.afterglow {
            hasher.u16(a);
            hasher.u16(b);
            hasher.i32(until);
        }
        for l in &self.leases {
            hasher.u16(l.region);
            hasher.u16(l.lessor);
            hasher.u16(l.lessee);
            hasher.i32(l.until);
            hasher.bytes(&[u8::from(l.told)]);
        }
        for (&(a, b), f) in &self.friendships {
            hasher.u16(a);
            hasher.u16(b);
            hasher.str(&f.houses.0);
            hasher.str(&f.houses.1);
            hasher.bytes(&[u8::from(f.bonded)]);
        }
        for (&(a, b), w) in &self.old_wars {
            hasher.u16(a);
            hasher.u16(b);
            hasher.u16(w.attacker);
            hasher.i32(w.year);
            hasher.u32(w.event);
        }
        for t in &self.treasures {
            hasher.u16(t.owner);
            hasher.u16(t.holder);
            hasher.bytes(&[t.item]);
            hasher.i32(t.year);
            hasher.u32(t.event);
        }
        for (&civ, &until) in self.prizes.iter().chain(&self.alerts) {
            hasher.u16(civ);
            hasher.i32(until);
        }
        for (&(kind, civ), &year) in &self.told {
            hasher.bytes(&[kind]);
            hasher.u16(civ);
            hasher.i32(year);
        }
    }
}

impl History {
    /// Runs once, when the world is made. Nobody has met anybody yet.
    pub fn begin_envoys(&mut self) {}

    // ---- Small helpers ----

    /// A realm that can keep ambassadors and sign treaties: a state with letters and laws.
    fn envoy_court(&self, id: u16) -> bool {
        let civ = self.civ(id);
        self.is_alive(id)
            && civ.stage >= stage::KINGDOM
            && civ.knowledge >= 1.0
            && !self.envoys.breakaways.contains_key(&id)
    }

    /// Once in `LOOK` years for each pair, at a different year for each kind of thread.
    fn envoy_due(&self, key: (u16, u16), slot: i32) -> bool {
        (self.year + i32::from(key.0) + i32::from(key.1) + slot).rem_euclid(LOOK) == 0
    }

    fn envoy_name(&self, id: u16) -> String {
        self.civ(id).name.clone()
    }

    fn envoy_region(&self, id: u16) -> u16 {
        self.settlements[self.civ(id).capital as usize].region
    }

    /// Whether a story of this kind may be told now.
    fn envoy_said(&mut self, story: u8, civ: u16) -> bool {
        let (world, own) = GAPS[usize::from(story)];
        let year = self.year;
        let recent = |key: (u8, u16), gap: i32| {
            self.envoys
                .told
                .get(&key)
                .is_some_and(|&at| year - at < gap)
        };
        if recent((story, civ), own) || recent((story, 0), world) {
            return false;
        }
        self.envoys.told.insert((story, civ), year);
        self.envoys.told.insert((story, 0), year);
        true
    }

    /// One of the texts, picked by the dice, that fits in an event. The last should be short.
    fn envoy_pick(&mut self, texts: &[String]) -> String {
        let first = self.dice.envoys.below(texts.len() as u32) as usize;
        let fits = |text: &&String| text.chars().count() <= 120;
        (0..texts.len())
            .map(|i| &texts[(first + i) % texts.len()])
            .find(fits)
            .or_else(|| texts.iter().min_by_key(|text| text.chars().count()))
            .cloned()
            .unwrap_or_default()
    }

    /// Writes the story if the rationing allows it. Returns the event id, or 0 when silent.
    #[allow(clippy::too_many_arguments)]
    fn envoy_tell(
        &mut self,
        story: u8,
        kind: u8,
        civs: &[u16],
        region: u16,
        major: bool,
        texts: &[String],
        cause: u32,
        why: &str,
    ) -> u32 {
        let first = civs.first().copied().unwrap_or(0);
        if !self.envoy_said(story, first) {
            return 0;
        }
        let text = self.envoy_pick(texts);
        self.log_why(kind, civs, region, major, text, cause, why)
    }

    fn envoy_warm(&mut self, a: u16, b: u16, by: f64) {
        if let Some(pact) = self.pacts.get_mut(&pair(a, b)) {
            pact.warmth = (pact.warmth + by).clamp(-1.0, 1.0);
        }
    }

    fn envoy_grievance(
        &mut self,
        holder: u16,
        against: u16,
        years: i32,
        event: u32,
        boost: f64,
        why: &'static str,
    ) {
        let until = self.year + years;
        self.envoys.grievances.push(Grievance {
            holder,
            against,
            until,
            event,
            boost,
            why,
        });
    }

    fn envoy_has_embassy(&self, from: u16, to: u16) -> bool {
        self.envoys.embassies.contains_key(&(from, to))
    }

    fn envoy_neutral(&self, id: u16) -> bool {
        self.envoys.neutral.contains_key(&id)
    }

    // ---- The yearly step ----

    pub fn send_envoys(&mut self) {
        self.envoy_tidy();
        for (key, push) in self.envoy_tie_warmth() {
            if self.status_between(key.0, key.1) != status::WAR {
                self.envoy_warm(key.0, key.1, push);
            }
        }
        self.envoy_pair_affairs();
        self.envoy_watch_hostages();
        self.envoy_reveal_secrets();
        self.envoy_watch_neutrals();
        self.envoy_run_council();
        self.envoy_run_sanctions();
        self.envoy_run_spies();
        self.envoy_watch_breakaways();
        self.envoy_watch_disputes();
        self.envoy_watch_marriages();
        self.envoy_make_hotlines();
        self.envoy_keep_leases();
        self.envoy_look_around();
    }

    /// Drops everything that lost a party or ran out.
    fn envoy_tidy(&mut self) {
        let year = self.year;
        let alive = |this: &Self, id: u16| this.is_alive(id);
        let mut state = std::mem::take(&mut self.envoys);
        state.embassies.retain(|&(from, to), _| {
            alive(self, from)
                && alive(self, to)
                && self
                    .pacts
                    .get(&pair(from, to))
                    .is_some_and(|p| p.status != status::WAR)
        });
        state
            .grievances
            .retain(|g| g.until > year && alive(self, g.holder) && alive(self, g.against));
        state.hostages.retain(|h| {
            alive(self, h.home) && alive(self, h.host) && self.person(h.ward).died_year.is_none()
        });
        state
            .secrets
            .retain(|s| alive(self, s.a) && alive(self, s.b) && alive(self, s.target));
        state
            .angers
            .retain(|&(a, b), until| *until > year && alive(self, a) && alive(self, b));
        state.deals.retain(|&(a, b), deal| {
            let st = self.status_between(a, b);
            deal.until > year && matches!(st, status::TRADE | status::ALLIED)
        });
        state.neutral.retain(|&civ, _| alive(self, civ));
        state.favors.retain(|&civ, (patron, until)| {
            *until > year && alive(self, civ) && alive(self, *patron)
        });
        state.exchanges.retain(|&(a, b), until| {
            let st = self.status_between(a, b);
            *until > year && matches!(st, status::TRADE | status::ALLIED)
        });
        state
            .spies
            .retain(|s| alive(self, s.owner) && alive(self, s.target));
        state.marriages.retain(|m| {
            alive(self, m.a)
                && alive(self, m.b)
                && self.status_between(m.a, m.b) != status::WAR
                && year - m.since < 40
        });
        state
            .hotlines
            .retain(|&(a, b)| alive(self, a) && alive(self, b));
        state.afterglow.retain(|_, until| *until > year);
        state
            .leases
            .retain(|l| alive(self, l.lessee) && alive(self, l.lessor));
        state
            .friendships
            .retain(|&(a, b), _| alive(self, a) && alive(self, b));
        state
            .old_wars
            .retain(|&(a, b), _| alive(self, a) && alive(self, b));
        state
            .treasures
            .retain(|t| alive(self, t.owner) && alive(self, t.holder) && year - t.year < 900);
        state.prizes.retain(|_, until| *until > year);
        state.alerts.retain(|_, until| *until > year);
        self.envoys = state;
    }

    /// Everything that warms or chills a pair a little each year.
    fn envoy_tie_warmth(&self) -> BTreeMap<(u16, u16), f64> {
        let e = &self.envoys;
        let year = self.year;
        let mut map: BTreeMap<(u16, u16), f64> = BTreeMap::new();
        let mut add = |a: u16, b: u16, by: f64| *map.entry(pair(a, b)).or_insert(0.0) += by;
        for &(from, to) in e.embassies.keys() {
            add(from, to, 0.003);
        }
        for &(a, b) in e.exchanges.keys() {
            add(a, b, 0.002);
        }
        for (&(a, b), deal) in &e.deals {
            add(a, b, if deal.tilt == 0 { 0.0015 } else { -0.0005 });
        }
        for m in &e.marriages {
            add(m.a, m.b, if m.bad_until > year { -0.004 } else { 0.002 });
        }
        for h in &e.hostages {
            add(
                h.home,
                h.host,
                if h.rules_until > year { 0.004 } else { 0.001 },
            );
        }
        for (&(a, b), f) in &e.friendships {
            if f.bonded {
                add(a, b, 0.004);
            }
        }
        for d in &e.disputes {
            add(d.holder, d.claimant, -0.003);
        }
        for &(a, b) in e.angers.keys() {
            add(a, b, -0.004);
        }
        for t in &e.treasures {
            add(t.owner, t.holder, -0.0015);
        }
        for l in &e.leases {
            add(l.lessor, l.lessee, 0.002);
        }
        for &civ in e.neutral.keys() {
            for other in self.contacts_of(civ) {
                add(civ, other, 0.002);
            }
        }
        map
    }

    /// Threads that look at each neighboring pair once in a while.
    fn envoy_pair_affairs(&mut self) {
        let keys: Vec<(u16, u16)> = self.pacts.keys().copied().collect();
        for key in keys {
            let Some(pact) = self.pacts.get(&key) else {
                continue;
            };
            if pact.status == status::WAR || pact.border == 0 {
                continue;
            }
            if !(self.envoy_court(key.0) && self.envoy_court(key.1)) {
                continue;
            }
            self.envoy_embassies(key);
            self.envoy_immunity(key);
            self.envoy_insult(key);
            self.envoy_trade_deal(key);
            self.envoy_exchange(key);
            self.envoy_place_spy(key);
            self.envoy_secret(key);
            self.envoy_dispute(key);
            self.envoy_swap_villages(key);
            self.envoy_summit(key);
            self.envoy_apology(key);
            self.envoy_friendship(key);
        }
    }

    // ---- 476 Ambassadors ----

    fn envoy_embassies(&mut self, key: (u16, u16)) {
        if !self.envoy_due(key, 0) {
            return;
        }
        let (a, b) = key;
        let st = self.status_between(a, b);
        let both = self.envoy_has_embassy(a, b) && self.envoy_has_embassy(b, a);
        if st == status::RIVAL && self.envoy_has_embassy(a, b) && self.dice.envoys.chance(0.08) {
            // A cold rival sends the ambassador home.
            self.envoys.embassies.remove(&(a, b));
            self.envoys.embassies.remove(&(b, a));
            return;
        }
        let odds = match st {
            status::ALLIED => 0.22,
            status::TRADE => 0.16,
            status::NEUTRAL => 0.05,
            _ => 0.02,
        };
        if both || !self.dice.envoys.chance(odds) {
            return;
        }
        let year = self.year;
        let mutual = self.dice.envoys.chance(0.4);
        let (from, to) = if self.dice.envoys.chance(0.5) {
            (a, b)
        } else {
            (b, a)
        };
        self.envoys.embassies.entry((from, to)).or_insert(year);
        if mutual {
            self.envoys.embassies.entry((to, from)).or_insert(year);
        }
        let (x, y) = (self.envoy_name(from), self.envoy_name(to));
        let texts = if mutual {
            vec![
                format!("*{x}* and *{y}* sent ambassadors to live at each other's courts."),
                format!("*{x}* and *{y}* opened embassies in their capitals."),
                format!("Ambassadors of *{x}* and *{y}* took up houses in each other's capitals."),
                format!("*{x}* and *{y}* swapped ambassadors."),
            ]
        } else {
            vec![
                format!("*{x}* sent an ambassador to live at the court of *{y}*."),
                format!("*{x}* opened an embassy in the capital of *{y}*."),
                format!("A permanent ambassador of *{x}* took a house in the capital of *{y}*."),
                format!("*{x}* kept a man at the court of *{y}* to hear the news."),
            ]
        };
        let region = self.envoy_region(to);
        let why = "each wanted to hear news early";
        self.envoy_tell(
            told::EMBASSY,
            event::DIPLOMACY,
            &[from, to],
            region,
            false,
            &texts,
            0,
            why,
        );
    }

    /// An ambassador at the attacker's court hears of the war early: it may talk the ruler
    /// out of it, and if not, the defender has time to arm.
    pub fn envoys_talk_down(&mut self, attacker: u16, defender: u16) -> bool {
        if !self.envoy_has_embassy(defender, attacker) || !self.dice.envoys.chance(0.3) {
            return false;
        }
        let rest = self.dice.envoys.between(6, 14);
        let year = self.year;
        if let Some(pact) = self.pacts.get_mut(&pair(attacker, defender)) {
            pact.truce = pact.truce.max(year + rest);
            pact.warmth = (pact.warmth + 0.12).min(1.0);
        }
        let (a, d) = (self.envoy_name(attacker), self.envoy_name(defender));
        let texts = vec![
            format!("The ambassador of *{d}* talked the ruler of *{a}* out of a war."),
            format!("Warned by its ambassador, *{d}* sent gifts, and *{a}* put the war off."),
            format!("An ambassador of *{d}* heard of the war plans of *{a}* and argued them down."),
            format!("*{a}* held back its army after the ambassador of *{d}* spoke."),
        ];
        let region = self.envoy_region(attacker);
        let why = "the ambassador heard the plans in time";
        self.envoy_tell(
            told::WARNED,
            event::DIPLOMACY,
            &[defender, attacker],
            region,
            false,
            &texts,
            0,
            why,
        );
        true
    }

    /// Called when a war is declared: the defender with an ambassador is warned a little earlier,
    /// the embassies close, and the war is remembered for later apologies.
    pub fn envoys_war_declared(&mut self, attacker: u16, defender: u16, event: u32) {
        let year = self.year;
        if self.envoy_has_embassy(defender, attacker) {
            self.envoys.alerts.insert(defender, year + 6);
        }
        for key in [(attacker, defender), (defender, attacker)] {
            self.envoys.embassies.remove(&key);
        }
        self.envoys.old_wars.insert(
            pair(attacker, defender),
            OldWar {
                attacker,
                year,
                event,
            },
        );
    }

    /// A reason for a war that the realms' dealings gave: the event and a few words.
    pub fn envoys_cause(&self, attacker: u16, defender: u16) -> Option<(u32, String)> {
        let year = self.year;
        let found = self
            .envoys
            .grievances
            .iter()
            .filter(|g| g.holder == attacker && g.against == defender && g.until > year)
            .max_by(|x, y| x.boost.total_cmp(&y.boost))
            .map(|g| (g.event, g.why.to_owned()));
        found.or_else(|| {
            let dispute = self
                .envoys
                .disputes
                .iter()
                .find(|d| d.claimant == attacker && d.holder == defender)?;
            let place = self.region_name(dispute.region);
            Some((dispute.event, fit("the claim to ", place)))
        })
    }

    // ---- 514 Diplomatic immunity ----

    /// Envoys usually travel under immunity. Rarely a court breaks it, and the insult lasts.
    fn envoy_immunity(&mut self, key: (u16, u16)) {
        if !self.envoy_due(key, 5) {
            return;
        }
        let (a, b) = key;
        let ab = self.envoy_has_embassy(a, b);
        let ba = self.envoy_has_embassy(b, a);
        if !ab && !ba {
            return;
        }
        if !self.dice.envoys.chance(0.006) {
            return;
        }
        let (from, to) = if ab && ba {
            if self.dice.envoys.chance(0.5) {
                (a, b)
            } else {
                (b, a)
            }
        } else if ab {
            (a, b)
        } else {
            (b, a)
        };
        let (x, y) = (self.envoy_name(from), self.envoy_name(to));
        self.envoy_warm(from, to, -0.25);
        let texts = vec![
            format!("An envoy of *{x}* was seized in *{y}*, and *{x}* demanded justice."),
            format!("*{y}* violated the immunity of an envoy of *{x}*, and *{x}* protested."),
            format!("An envoy of *{x}* was held by force in *{y}*, against the custom of realms."),
            format!("An envoy of *{x}* was harmed in *{y}* under its safe conduct."),
        ];
        let region = self.envoy_region(to);
        let why = "the immunity of envoys was violated";
        let said = self.envoy_tell(
            told::IMMUNITY,
            event::DIPLOMACY,
            &[from, to],
            region,
            false,
            &texts,
            0,
            why,
        );
        self.envoy_grievance(from, to, 30, said, 2.0, WHY_IMMUNITY);
    }

    // ---- 478 Insults ----

    fn envoy_insult(&mut self, key: (u16, u16)) {
        if !self.envoy_due(key, 1) {
            return;
        }
        let st = self.status_between(key.0, key.1);
        let Some(pact) = self.pacts.get(&key) else {
            return;
        };
        let year = self.year;
        let already = self
            .envoys
            .grievances
            .iter()
            .any(|g| pair(g.holder, g.against) == key && g.until > year);
        if already || st == status::ALLIED || year < pact.truce {
            return;
        }
        let heat = self.civ(key.0).temper + self.civ(key.1).temper;
        let cold = if pact.warmth < 0.1 { 1.0 } else { 0.3 };
        if !self.dice.envoys.chance(0.006 * (0.5 + 2.0 * heat) * cold) {
            return;
        }
        let (insulter, insulted) = if self.civ(key.0).temper >= self.civ(key.1).temper {
            (key.0, key.1)
        } else {
            (key.1, key.0)
        };
        let (x, y) = (self.envoy_name(insulted), self.envoy_name(insulter));
        let ambassador = self.envoy_has_embassy(insulted, insulter);
        let texts = if ambassador {
            vec![
                format!("*{y}* threw the ambassador of *{x}* out of its court."),
                format!("The ambassador of *{x}* was mocked at a feast in *{y}* and sent home."),
                format!("*{y}* sent the ambassador of *{x}* back with his beard shorn."),
                format!("*{y}* insulted the ambassador of *{x}*."),
            ]
        } else {
            vec![
                format!("*{y}* answered a letter from *{x}* with a joke about its ruler."),
                format!("A ruler of *{y}* spat on the gifts of *{x}* at a feast."),
                format!("The envoy of *{x}* was laughed at in the hall of *{y}*."),
                format!("*{y}* called the ruler of *{x}* a thief to his face."),
                format!("*{y}* insulted *{x}*."),
            ]
        };
        self.envoys.embassies.remove(&(insulted, insulter));
        self.envoys.embassies.remove(&(insulter, insulted));
        self.envoy_warm(key.0, key.1, -0.3);
        if let Some(pact) = self.pacts.get_mut(&key) {
            pact.truce = pact.truce.min(year);
        }
        if st != status::RIVAL {
            self.set_status(key, status::RIVAL);
        }
        let region = self.envoy_region(insulter);
        let why = "a quarrel at the royal courts";
        let said = self.envoy_tell(
            told::INSULT,
            event::DIPLOMACY,
            &[insulted, insulter],
            region,
            false,
            &texts,
            0,
            why,
        );
        self.envoy_grievance(insulted, insulter, 25, said, 5.0, WHY_INSULT);
    }

    // ---- 479 Hostages ----

    /// A court that lost a war may send a child to the winner's court as a pledge.
    fn envoy_give_hostage(&mut self, host: u16, home: u16, peace: u32) {
        let year = self.year;
        if self
            .envoys
            .hostages
            .iter()
            .any(|h| h.home == home && h.host == host)
            || self.civ(home).ruler == 0
            || !self.envoy_court(home)
            || !self.envoy_court(host)
        {
            return;
        }
        let Some(house) = self.house_of(home).map(str::to_owned) else {
            return;
        };
        let age = self.dice.envoys.between(5, 12);
        let ward = self.add_person(person_kind::RULER, home, &house, age);
        // The ruler's child when the ruler is old enough, else a younger sibling.
        let ruler = self.civ(home).ruler;
        let born = self.year - age;
        let parent = if self.person(ruler).born_year + 16 <= born {
            ruler
        } else {
            self.person(ruler).parent
        };
        let host_name = self.envoy_name(host);
        let region = self.civ(host).home;
        let person = self.person_mut(ward);
        person.parent = parent;
        person.region = region;
        person.note = format!("raised at the court of {host_name}");
        if !self.adopt_kin(home, ward) {
            self.end_person(ward);
            return;
        }
        let until = year + self.dice.envoys.between(8, 16);
        self.envoys.hostages.push(Hostage {
            ward,
            home,
            host,
            until,
            released: false,
            rules_until: 0,
        });
        let (x, y) = (self.envoy_name(home), self.envoy_name(host));
        let name = self.person(ward).name.clone();
        let texts = vec![
            format!(
                "To keep the peace, *{x}* sent a child of its ruling house, *{name}*, to live at the court of *{y}*."
            ),
            format!("*{x}* gave *{name}*, a child of its ruler, to *{y}* as a pledge of peace."),
            format!(
                "A prince of *{x}*, little *{name}*, was sent to grow up in *{y}* as a hostage."
            ),
            format!("*{y}* took *{name}* of *{x}* as a hostage for the peace."),
        ];
        let why = "a pledge to keep the peace";
        self.envoy_tell(
            told::HOSTAGE,
            event::DIPLOMACY,
            &[home, host],
            region,
            false,
            &texts,
            peace,
            why,
        );
    }

    fn envoy_watch_hostages(&mut self) {
        let year = self.year;
        for index in 0..self.envoys.hostages.len() {
            let (ward, home, host, until, rules_until) = {
                let h = &self.envoys.hostages[index];
                (h.ward, h.home, h.host, h.until, h.rules_until)
            };
            // A war or the end of the term sends the child home.
            if year >= until || self.status_between(home, host) == status::WAR {
                self.envoys.hostages[index].released = true;
            }
            if rules_until != 0 || self.civ(home).ruler != ward {
                continue;
            }
            let (x, y) = (self.envoy_name(home), self.envoy_name(host));
            let name = self.person(ward).name.clone();
            self.envoys.hostages[index].rules_until = year + 40;
            self.envoys.hostages[index].released = true;
            self.envoy_warm(home, host, 0.35);
            let texts = vec![
                format!(
                    "*{name}*, raised at the court of *{y}*, took the throne of *{x}* as a friend."
                ),
                format!("*{x}* crowned *{name}*, who had grown up as a hostage in *{y}*."),
                format!(
                    "The old hostage *{name}* came home to rule *{x}*, and spoke well of *{y}*."
                ),
                format!("*{name}* of *{x}* ruled with the manners of *{y}*, where he was raised."),
            ];
            let region = self.civ(home).home;
            let why = "the new ruler grew up at that court";
            let said = self.envoy_tell(
                told::WARD,
                event::DIPLOMACY,
                &[home, host],
                region,
                false,
                &texts,
                0,
                why,
            );
            if said != 0 {
                self.mark_key(home, said);
            }
        }
        // A ward that went home is forgotten after a while, unless he took the throne.
        self.envoys.hostages.retain(|h| {
            if h.rules_until != 0 {
                h.rules_until > year
            } else {
                !h.released || year - h.until < 60
            }
        });
    }

    // ---- 480 Secret treaties ----

    fn envoy_secret(&mut self, key: (u16, u16)) {
        if !self.envoy_due(key, 2) {
            return;
        }
        let (a, b) = key;
        let Some(pact) = self.pacts.get(&key) else {
            return;
        };
        if !matches!(pact.status, status::ALLIED | status::TRADE)
            || pact.warmth < 0.4
            || self.envoys.secrets.iter().any(|s| pair(s.a, s.b) == key)
            || self.envoys.secrets.len() >= 6
        {
            return;
        }
        let fear = [self.mind(a).fears, self.mind(b).fears];
        let rival = [a, b].into_iter().find_map(|x| {
            self.contacts_of(x)
                .into_iter()
                .find(|&c| self.status_between(x, c) == status::RIVAL)
        });
        let target = fear.into_iter().chain(rival).find(|&t| {
            t != 0
                && t != a
                && t != b
                && self.envoy_court(t)
                && self.status_between(t, a) != status::ALLIED
        });
        let Some(target) = target else { return };
        if !self.dice.envoys.chance(0.05) {
            return;
        }
        let reveal = self.year + self.dice.envoys.between(8, 60);
        self.envoys.secrets.push(Secret {
            a,
            b,
            target,
            signed: self.year,
            reveal,
        });
    }

    fn envoy_reveal_secrets(&mut self) {
        let year = self.year;
        for index in (0..self.envoys.secrets.len()).rev() {
            let (a, b, target, signed, reveal) = {
                let s = &self.envoys.secrets[index];
                (s.a, s.b, s.target, s.signed, s.reveal)
            };
            let fought = [a, b]
                .iter()
                .any(|&x| self.status_between(x, target) == status::WAR);
            if year < reveal && !fought {
                continue;
            }
            self.envoys.secrets.remove(index);
            let until = year + 25;
            for x in [a, b] {
                self.envoy_warm(x, target, -0.3);
                self.envoys.angers.insert(pair(x, target), until);
                if self.status_between(x, target) == status::ALLIED {
                    self.set_status(pair(x, target), status::TRADE);
                }
            }
            let (x, y, t) = (
                self.envoy_name(a),
                self.envoy_name(b),
                self.envoy_name(target),
            );
            let when = year_text(signed);
            let texts = vec![
                format!(
                    "Papers came to light: *{x}* and *{y}* had signed a secret treaty against *{t}* in {when}."
                ),
                format!(
                    "*{t}* learned that *{x}* and *{y}* had plotted against it in secret since {when}."
                ),
                format!(
                    "A secret pact of *{x}* and *{y}* against *{t}* was found out, years after {when}."
                ),
                format!("The secret treaty of *{x}* and *{y}* against *{t}* came out."),
            ];
            let region = self.envoy_region(target);
            let why = "an old secret pact came out";
            self.envoy_tell(
                told::SECRET,
                event::DIPLOMACY,
                &[target, a, b],
                region,
                false,
                &texts,
                0,
                why,
            );
        }
    }

    // ---- 481 Trade deals ----

    fn envoy_trade_deal(&mut self, key: (u16, u16)) {
        if !self.envoy_due(key, 3) {
            return;
        }
        let (a, b) = key;
        if !matches!(self.status_between(a, b), status::TRADE | status::ALLIED) {
            return;
        }
        if let Some(deal) = self.envoys.deals.get_mut(&key) {
            // An ended deal is renewed on new terms, or lapses.
            if deal.until > self.year {
                return;
            }
        }
        let odds = if self.envoy_has_embassy(a, b) || self.envoy_has_embassy(b, a) {
            0.3
        } else {
            0.14
        };
        if !self.dice.envoys.chance(odds) {
            return;
        }
        let until = self.year + self.dice.envoys.between(25, 60);
        let tilt = match self.dice.envoys.below(4) {
            0 => 1,
            1 => -1,
            _ => 0,
        };
        self.envoys.deals.insert(key, Deal { until, tilt });
        let (fa, fb) = (self.envoy_name(a), self.envoy_name(b));
        let (win, lose) = if tilt >= 0 { (&fa, &fb) } else { (&fb, &fa) };
        let texts = if tilt == 0 {
            vec![
                format!("*{fa}* and *{fb}* agreed to let each other's caravans pass without toll."),
                format!("*{fa}* and *{fb}* fixed the price of salt and grain between them."),
                format!("*{fa}* and *{fb}* opened their harbors to each other on equal terms."),
                format!("The merchants of *{fa}* and *{fb}* won a treaty of free passage."),
            ]
        } else {
            vec![
                format!("*{win}* won lower tariffs in *{lose}*, and gave less in return."),
                format!("*{lose}* gave the ships of *{win}* free harbor for a yearly gift."),
                format!("*{win}* made *{lose}* sign a trade treaty on its own terms."),
                format!("*{lose}* bought *{win}* goods at a fixed price it did not like."),
            ]
        };
        let region = self.pacts[&key].focus;
        let why = if tilt == 0 {
            "profit for both sides"
        } else {
            "the stronger bargained harder"
        };
        self.envoy_tell(
            told::DEAL,
            event::ECONOMY,
            &[a, b],
            region,
            false,
            &texts,
            0,
            why,
        );
    }

    // ---- 483 Neutral countries ----

    fn envoy_watch_neutrals(&mut self) {
        let year = self.year;
        let neutrals: Vec<u16> = self.envoys.neutral.keys().copied().collect();
        for civ in neutrals {
            let until = self.envoys.neutral[&civ];
            let attacked = !self.wars_of(civ).is_empty();
            if attacked || year >= until {
                self.envoys.neutral.remove(&civ);
                if attacked {
                    let name = self.envoy_name(civ);
                    let texts = vec![
                        format!("*{name}* gave up its neutrality when war found it anyway."),
                        format!("The neutrality of *{name}* was broken by an invading army."),
                        format!("Neutral *{name}* was dragged into the war."),
                    ];
                    let region = self.civ(civ).home;
                    let why = "a neighbor did not respect it";
                    self.envoy_tell(
                        told::NEUTRAL,
                        event::DIPLOMACY,
                        &[civ],
                        region,
                        false,
                        &texts,
                        0,
                        why,
                    );
                }
            }
        }
        let worldwar = self.blocs.war.is_some();
        for civ in self.realms() {
            if (year + i32::from(civ)).rem_euclid(LOOK) != 4 || !self.envoy_court(civ) {
                continue;
            }
            if self.envoy_neutral(civ)
                || self.civ(civ).knowledge < 1.5
                || !self.wars_of(civ).is_empty()
            {
                continue;
            }
            let contacts = self.contacts_of(civ);
            let burning = worldwar || contacts.iter().any(|&c| !self.wars_of(c).is_empty());
            let mine = self.strength(civ);
            let weaker = contacts.iter().any(|&c| self.strength(c) > mine * 1.3);
            if !burning || !weaker || !self.dice.envoys.chance(0.14) {
                continue;
            }
            let until = year + self.dice.envoys.between(50, 150);
            self.envoys.neutral.insert(civ, until);
            let name = self.envoy_name(civ);
            let texts = vec![
                format!("*{name}* declared itself neutral in the wars around it."),
                format!("*{name}* promised to side with nobody, and to trade with everyone."),
                format!("*{name}* closed its borders to armies and opened them to merchants."),
                format!("*{name}* chose to stay out of the wars of its neighbors."),
            ];
            let region = self.civ(civ).home;
            let why = "a weak realm between strong ones";
            self.envoy_tell(
                told::NEUTRAL,
                event::DIPLOMACY,
                &[civ],
                region,
                false,
                &texts,
                0,
                why,
            );
        }
    }

    // ---- 484, 485, 486 The council, vote trading and sanctions ----

    fn envoy_council_members(&self) -> Vec<u16> {
        self.realms()
            .into_iter()
            .filter(|&id| self.civ(id).knowledge >= 4.0 && self.envoy_court(id))
            .collect()
    }

    fn envoy_run_council(&mut self) {
        let year = self.year;
        let eligible = self.envoy_council_members();
        let Some(council) = self.envoys.council.as_ref() else {
            let again = self.envoys.councils == 0 || year - self.envoys.council_ended > 50;
            if self.furthest >= age::MODERN
                && eligible.len() >= 4
                && again
                && self.dice.envoys.chance(0.1)
            {
                self.envoy_found_council(eligible);
            }
            return;
        };
        let mut members = council.members.clone();
        members.retain(|&m| self.is_alive(m));
        let name = council.name.clone();
        for &id in &eligible {
            if !members.contains(&id) && self.dice.envoys.chance(0.06) {
                members.push(id);
                members.sort_unstable();
                let c = self.envoy_name(id);
                let texts = vec![
                    format!("*{c}* took a seat in the {name}."),
                    format!("*{c}* joined the {name}."),
                    format!("The {name} admitted *{c}*."),
                ];
                let region = self.civ(id).home;
                self.envoy_tell(
                    told::JOIN,
                    event::DIPLOMACY,
                    &[id],
                    region,
                    false,
                    &texts,
                    0,
                    "it wanted a voice among the powers",
                );
            }
        }
        let broken = self.blocs.war.is_some() && self.dice.envoys.chance(0.05);
        if let Some(council) = self.envoys.council.as_mut() {
            council.members = members;
        }
        let few = self
            .envoys
            .council
            .as_ref()
            .is_some_and(|c| c.members.len() < 3);
        if few || broken {
            self.envoy_end_council(broken);
        }
    }

    fn envoy_found_council(&mut self, members: Vec<u16>) {
        let name = COUNCIL_NAMES[(self.envoys.councils as usize) % COUNCIL_NAMES.len()].to_owned();
        let first = members[0];
        let count = members.len();
        self.envoys.councils += 1;
        let others: Vec<u16> = members.iter().copied().take(4).collect();
        let (x, y) = (self.envoy_name(others[0]), self.envoy_name(others[1]));
        let texts = vec![
            format!(
                "*{x}*, *{y}* and {} other realms founded the {name} to settle quarrels by talk.",
                count - 2
            ),
            format!("The {name} met for the first time, with {count} realms around the table."),
            format!("{count} realms, led by *{x}* and *{y}*, set up the {name} to keep the peace."),
        ];
        let region = self.civ(first).home;
        let why = "the powers wanted a table for quarrels";
        let first_time = self.envoys.councils == 1;
        let said = self.envoy_tell(
            told::COUNCIL,
            event::DIPLOMACY,
            &others,
            region,
            true,
            &texts,
            0,
            why,
        );
        if said != 0 && first_time {
            self.mark_epoch(said);
        }
        self.envoys.council = Some(Council {
            name,
            founded: self.year,
            members,
        });
    }

    fn envoy_end_council(&mut self, broken: bool) {
        let Some(council) = self.envoys.council.take() else {
            return;
        };
        self.envoys.council_ended = self.year;
        self.envoys.favors.clear();
        let name = council.name;
        let years = self.year - council.founded;
        let first = council.members.first().copied().unwrap_or(0);
        if first == 0 || !self.is_alive(first) {
            return;
        }
        let x = self.envoy_name(first);
        let texts = if broken {
            vec![
                format!("The {name} could not stop the great war, and fell apart."),
                format!("The {name} broke up as its members armed against each other."),
                format!("After {years} years, the {name} ended in the great war."),
            ]
        } else {
            vec![
                format!("The {name} fell empty after {years} years."),
                format!("Its members drifted away, and the {name} closed."),
                format!("*{x}* was the last to leave the {name}."),
            ]
        };
        let region = self.civ(first).home;
        let why = if broken {
            "a world war it could not stop"
        } else {
            "the powers lost interest"
        };
        self.envoy_tell(
            told::COUNCIL,
            event::DIPLOMACY,
            &[first],
            region,
            true,
            &texts,
            0,
            why,
        );
    }

    fn envoy_is_member(&self, id: u16) -> bool {
        self.envoys
            .council
            .as_ref()
            .is_some_and(|c| c.members.contains(&id))
    }

    fn envoy_run_sanctions(&mut self) {
        let year = self.year;
        // Sanctions end with the war, or when the world loses interest.
        let mut lifted = Vec::new();
        for index in (0..self.envoys.sanctions.len()).rev() {
            let s = &self.envoys.sanctions[index];
            let fighting = !self.wars_of(s.target).is_empty();
            if year >= s.until || !self.is_alive(s.target) || (!fighting && year > s.until - 6) {
                lifted.push(self.envoys.sanctions.remove(index));
            }
        }
        for s in lifted {
            if !self.is_alive(s.target) || s.event == 0 {
                continue;
            }
            let x = self.envoy_name(s.target);
            let texts = vec![
                format!("The sanctions on *{x}* were lifted."),
                format!("Merchants of the world went back to *{x}*, as the sanctions ended."),
                format!("The ban on trade with *{x}* ran out."),
            ];
            let region = self.civ(s.target).home;
            self.envoy_tell(
                told::SANCTION,
                event::ECONOMY,
                &[s.target],
                region,
                false,
                &texts,
                s.event,
                "the war had ended or been forgotten",
            );
        }
        if self.envoys.sanctions.len() >= 3 {
            return;
        }
        let wars: Vec<(u16, u16)> = self
            .pacts
            .iter()
            .filter(|(key, pact)| {
                pact.status == status::WAR && (year + i32::from(key.0)).rem_euclid(3) == 0
            })
            .filter_map(|(key, pact)| {
                let attacker = pact.war.as_ref()?.attacker;
                Some((attacker, key.0 + key.1 - attacker))
            })
            .collect();
        for (attacker, defender) in wars {
            let started = self
                .pacts
                .get(&pair(attacker, defender))
                .and_then(|p| p.war.as_ref())
                .map_or(year, |w| w.started);
            let big = self.strength(attacker) > self.strength(defender) * 1.3;
            let known = self.envoys.sanctions.iter().any(|s| s.target == attacker);
            if year - started < 1 || !big || known || !self.dice.envoys.chance(0.18) {
                continue;
            }
            if self.envoy_is_member(attacker) || self.envoy_is_member(defender) {
                self.envoy_vote_sanctions(attacker, defender);
            } else {
                self.envoy_embargo(attacker, defender);
            }
            if self.envoys.sanctions.len() >= 3 {
                break;
            }
        }
    }

    /// Friends of the defender stop trading with the attacker.
    fn envoy_embargo(&mut self, attacker: u16, defender: u16) {
        let backers: Vec<u16> = self
            .contacts_of(defender)
            .into_iter()
            .filter(|&c| {
                c != attacker
                    && self.envoy_court(c)
                    && matches!(
                        self.status_between(defender, c),
                        status::TRADE | status::ALLIED
                    )
                    && self.status_between(c, attacker) != status::ALLIED
            })
            .collect();
        if backers.is_empty() {
            return;
        }
        self.envoy_impose(attacker, defender, backers, "Friends of the defender");
    }

    fn envoy_impose(&mut self, attacker: u16, defender: u16, backers: Vec<u16>, who: &str) {
        let years = self.dice.envoys.between(6, 24);
        let until = self.year + years;
        let (a, d) = (self.envoy_name(attacker), self.envoy_name(defender));
        let texts = vec![
            format!("{who} cut off trade with *{a}* for its attack on *{d}*."),
            format!("Sanctions fell on *{a}* after its attack on *{d}*."),
            format!("*{a}* was shut out of foreign markets for attacking *{d}*."),
            format!("Merchants stopped selling to *{a}*, to punish its war on *{d}*."),
        ];
        let war = self.trace_of(trace::WAR, pair_key(attacker, defender), 100);
        let why = fit("its attack on ", &d);
        let region = self.civ(attacker).home;
        let event = self.envoy_tell(
            told::SANCTION,
            event::ECONOMY,
            &[attacker, defender],
            region,
            false,
            &texts,
            war,
            &why,
        );
        self.envoys.sanctions.push(Sanction {
            target: attacker,
            backers,
            until,
            event,
        });
    }

    /// The council votes on sanctions. Small states may sell their votes to a great power.
    fn envoy_vote_sanctions(&mut self, attacker: u16, defender: u16) {
        let members: Vec<u16> = self
            .envoys
            .council
            .as_ref()
            .map(|c| c.members.clone())
            .unwrap_or_default();
        let voters: Vec<u16> = members
            .iter()
            .copied()
            .filter(|&m| m != attacker && m != defender)
            .collect();
        if voters.is_empty() {
            return;
        }
        let mut sizes: Vec<f64> = voters.iter().map(|&m| self.civ(m).population).collect();
        sizes.sort_by(f64::total_cmp);
        let median = sizes[sizes.len() / 2];
        let strongest = |this: &Self, side: u16| {
            voters
                .iter()
                .copied()
                .filter(|&m| {
                    this.civ(m).population >= median
                        && (m == side
                            || matches!(
                                this.status_between(m, side),
                                status::TRADE | status::ALLIED
                            ))
                })
                .max_by(|&x, &y| {
                    this.strength(x)
                        .total_cmp(&this.strength(y))
                        .then(y.cmp(&x))
                })
        };
        let (for_patron, against_patron) = (strongest(self, defender), strongest(self, attacker));
        let (mut yes, mut no) = (vec![defender], vec![attacker]);
        let mut sold: Option<(u16, u16)> = None;
        for &m in &voters {
            let small = self.civ(m).population < median;
            let patron = match (for_patron, against_patron) {
                (Some(p), Some(q)) if p != q => {
                    Some(if self.dice.envoys.chance(0.5) { p } else { q })
                }
                (Some(p), _) | (_, Some(p)) => Some(p),
                _ => None,
            };
            if small && patron.is_some_and(|p| p != m) && self.dice.envoys.chance(0.6) {
                let p = patron.expect("checked");
                let until = self.year + 15;
                self.envoys.favors.insert(m, (p, until));
                self.civ_mut(p).treasury = (self.civ(p).treasury - 0.03).max(-3.0);
                if Some(p) == for_patron {
                    yes.push(m);
                } else {
                    no.push(m);
                }
                sold.get_or_insert((m, p));
                continue;
            }
            let like = |x: u16, y: u16| self.pacts.get(&pair(x, y)).map_or(0.0, |p| p.warmth);
            let lean = like(m, defender) - like(m, attacker) + self.dice.envoys.range(-0.2, 0.2);
            if lean >= 0.0 { yes.push(m) } else { no.push(m) }
        }
        let passed = yes.len() > no.len();
        let (a, d) = (self.envoy_name(attacker), self.envoy_name(defender));
        let region = self.civ(attacker).home;
        if let Some((small, patron)) = sold {
            let (s, p) = (self.envoy_name(small), self.envoy_name(patron));
            let texts = vec![
                format!("*{s}* traded its vote in the council to *{p}* for a loan."),
                format!("*{p}* bought the vote of small *{s}* with grain and credit."),
                format!("In return for harbor dues forgiven, *{s}* voted as *{p}* wished."),
            ];
            self.envoy_tell(
                told::VOTE,
                event::DIPLOMACY,
                &[small, patron],
                region,
                false,
                &texts,
                0,
                "a small state sold its vote",
            );
        }
        if passed {
            let backers: Vec<u16> = yes.into_iter().filter(|&m| m != defender).collect();
            let who = "The council";
            self.envoy_impose(attacker, defender, backers, who);
        } else {
            let texts = vec![
                format!("The council voted down sanctions on *{a}* for its attack on *{d}*."),
                format!("No sanctions fell on *{a}*, as the council could not agree on *{d}*."),
                format!("The council split on *{a}* and did nothing."),
            ];
            let war = self.trace_of(trace::WAR, pair_key(attacker, defender), 100);
            self.envoy_tell(
                told::VOTE,
                event::DIPLOMACY,
                &[attacker, defender],
                region,
                false,
                &texts,
                war,
                "the vote was split",
            );
        }
    }

    // ---- 487 Spies ----

    fn envoy_place_spy(&mut self, key: (u16, u16)) {
        if !self.envoy_due(key, 4) {
            return;
        }
        let (a, b) = key;
        let st = self.status_between(a, b);
        let odds = match st {
            status::RIVAL => 0.07,
            status::NEUTRAL => 0.02,
            _ => return,
        };
        if self.civ(a).knowledge < 2.0
            || self.civ(b).knowledge < 2.0
            || self
                .envoys
                .spies
                .iter()
                .any(|s| pair(s.owner, s.target) == key)
            || !self.dice.envoys.chance(odds)
        {
            return;
        }
        let behind = if self.civ(a).knowledge <= self.civ(b).knowledge {
            a
        } else {
            b
        };
        let (owner, target) = if self.dice.envoys.chance(0.6) {
            (behind, a + b - behind)
        } else {
            (a + b - behind, behind)
        };
        self.envoys.spies.push(Spy { owner, target });
    }

    fn envoy_run_spies(&mut self) {
        for index in (0..self.envoys.spies.len()).rev() {
            let (owner, target) = {
                let s = &self.envoys.spies[index];
                (s.owner, s.target)
            };
            if self.status_between(owner, target) == status::ALLIED {
                self.envoys.spies.remove(index);
                continue;
            }
            if !self.dice.envoys.chance(0.04) {
                continue;
            }
            self.envoys.spies.remove(index);
            let traded = self.dice.envoys.chance(0.55);
            let (x, y) = (self.envoy_name(owner), self.envoy_name(target));
            let (texts, why) = if traded {
                self.envoy_warm(owner, target, 0.06);
                (
                    vec![
                        format!(
                            "*{y}* caught a spy of *{x}* and traded him back for two of its own men."
                        ),
                        format!(
                            "A spy of *{x}* was caught in *{y}*, and swapped on the border for prisoners."
                        ),
                        format!("*{x}* got its spy back from *{y}* in an exchange of prisoners."),
                    ],
                    "both sides preferred a swap to a quarrel",
                )
            } else {
                self.envoy_warm(owner, target, -0.14);
                (
                    vec![
                        format!("*{y}* hanged a spy of *{x}* in its capital."),
                        format!(
                            "A spy of *{x}* was caught stealing secrets in *{y}* and put to death."
                        ),
                        format!("*{y}* caught the agents of *{x}* and made an example of one."),
                    ],
                    "its spy was caught at the court",
                )
            };
            let region = self.envoy_region(target);
            self.envoy_tell(
                told::SPY,
                event::DIPLOMACY,
                &[owner, target],
                region,
                false,
                &texts,
                0,
                why,
            );
        }
    }

    // ---- 488 Cultural exchange ----

    fn envoy_exchange(&mut self, key: (u16, u16)) {
        if !self.envoy_due(key, 5) {
            return;
        }
        let (a, b) = key;
        let Some(pact) = self.pacts.get(&key) else {
            return;
        };
        if !matches!(pact.status, status::TRADE | status::ALLIED)
            || self.envoys.exchanges.contains_key(&key)
            || self.civ(a).knowledge < 1.5
            || self.civ(b).knowledge < 1.5
            || !self.dice.envoys.chance(0.1 + 0.1 * pact.warmth.max(0.0))
        {
            return;
        }
        let until = self.year + self.dice.envoys.between(40, 100);
        self.envoys.exchanges.insert(key, until);
        let (x, y) = if self.civ(a).knowledge >= self.civ(b).knowledge {
            (self.envoy_name(b), self.envoy_name(a))
        } else {
            (self.envoy_name(a), self.envoy_name(b))
        };
        let texts = vec![
            format!("*{x}* sent students to the schools of *{y}*, and *{y}* sent teachers back."),
            format!("Scholars of *{x}* and *{y}* began to study in each other's schools."),
            format!("*{x}* and *{y}* swapped teachers and books for a generation."),
            format!("The learned of *{y}* took in the students of *{x}*."),
        ];
        let region = self.pacts[&key].focus;
        self.envoy_tell(
            told::EXCHANGE,
            event::CULTURE,
            &[a, b],
            region,
            false,
            &texts,
            0,
            "trade made them curious about each other",
        );
    }

    // ---- 489 Recognized and unrecognized states ----

    /// A realm broke away from its parent and now waits to be recognized. Called by `memory.rs`.
    pub fn envoys_breakaway(&mut self, id: u16, parent: u16) {
        if self.civ(id).stage < stage::KINGDOM {
            return;
        }
        let since = self.year;
        self.envoys.breakaways.insert(
            id,
            Breakaway {
                parent,
                since,
                by: Vec::new(),
            },
        );
    }

    fn envoy_watch_breakaways(&mut self) {
        let year = self.year;
        let ids: Vec<u16> = self.envoys.breakaways.keys().copied().collect();
        for id in ids {
            let (parent, since, by) = {
                let b = &self.envoys.breakaways[&id];
                (b.parent, b.since, b.by.clone())
            };
            if !self.is_alive(id) || !self.is_alive(parent) {
                self.envoys.breakaways.remove(&id);
                continue;
            }
            let age = year - since;
            let name = self.envoy_name(id);
            let region = self.civ(id).home;
            for c in self.contacts_of(id) {
                if c == parent || by.contains(&c) || !self.envoy_court(c) {
                    continue;
                }
                let st = self.status_between(c, parent);
                let weight = match st {
                    status::RIVAL | status::WAR => 3.0,
                    status::ALLIED => 0.2,
                    _ => 1.0,
                };
                if !self.dice.envoys.chance(0.04 * weight) {
                    continue;
                }
                if let Some(b) = self.envoys.breakaways.get_mut(&id) {
                    b.by.push(c);
                }
                self.envoy_warm(c, parent, -0.06);
                self.envoy_warm(c, id, 0.15);
                if by.is_empty() {
                    let (p, x) = (self.envoy_name(parent), self.envoy_name(c));
                    let texts = vec![
                        format!(
                            "*{x}* was the first to recognize *{name}*, which *{p}* still called a rebel."
                        ),
                        format!(
                            "*{x}* sent an ambassador to *{name}*, and *{p}* called it an insult."
                        ),
                        format!(
                            "*{x}* recognized *{name}* as a state, against the wishes of *{p}*."
                        ),
                        format!("*{x}* named *{name}* a state, not a rebel province."),
                    ];
                    self.envoy_tell(
                        told::RECOGNIZE,
                        event::DIPLOMACY,
                        &[c, id, parent],
                        region,
                        false,
                        &texts,
                        0,
                        "it hoped for a friend and spited the parent",
                    );
                }
                break;
            }
            let count = self.envoys.breakaways[&id].by.len();
            let agrees = age >= 15 && self.dice.envoys.chance(0.03);
            if count >= 3 || agrees || age >= 45 {
                self.envoys.breakaways.remove(&id);
                if agrees {
                    self.envoy_warm(id, parent, 0.3);
                }
                let p = self.envoy_name(parent);
                let texts = if agrees {
                    vec![
                        format!("*{p}* at last accepted the independence of *{name}*."),
                        format!("*{p}* signed away its claim on *{name}*."),
                        format!("*{p}* gave up calling *{name}* a rebel."),
                    ]
                } else {
                    vec![
                        format!("*{name}* was now a state in the eyes of most of its neighbors."),
                        format!("Embassies opened in *{name}*, a state at last."),
                        format!("The neighbors of *{name}* stopped calling it a rebel."),
                    ]
                };
                let why = "years passed and nobody wanted to fight over it";
                self.envoy_tell(
                    told::RECOGNIZE,
                    event::DIPLOMACY,
                    &[id, parent],
                    region,
                    false,
                    &texts,
                    0,
                    why,
                );
            }
        }
    }

    // ---- 490 Disputed regions with two names ----

    fn envoy_dispute(&mut self, key: (u16, u16)) {
        if !self.envoy_due(key, 6) {
            return;
        }
        let Some(pact) = self.pacts.get(&key) else {
            return;
        };
        let focus = pact.focus;
        let owner = self.owner[focus as usize];
        if pact.status != status::RIVAL
            || (owner != key.0 && owner != key.1)
            || self.envoys.disputes.iter().any(|d| d.region == focus)
            || self.envoys.disputes.len() >= 5
            || !self.dice.envoys.chance(0.06)
        {
            return;
        }
        let claimant = key.0 + key.1 - owner;
        let culture = self.civ(claimant).culture;
        let name = self.namer.place(culture);
        let (c, h) = (self.envoy_name(claimant), self.envoy_name(owner));
        let place = self.region_name(focus).to_owned();
        let texts = vec![
            format!(
                "*{c}* called {place} by another name, {name}, and said it was always its own."
            ),
            format!("{place}, to *{h}*, was {name} to *{c}*, and both would not give it up."),
            format!("Maps of *{c}* wrote {name} where *{h}* wrote {place}."),
            format!("*{h}* said {place}, *{c}* said {name}, and neither would give way."),
        ];
        let why = "two peoples, two names for one land";
        let event = self.envoy_tell(
            told::DISPUTE,
            event::DIPLOMACY,
            &[claimant, owner],
            focus,
            false,
            &texts,
            0,
            why,
        );
        self.envoys.disputes.push(Dispute {
            region: focus,
            holder: owner,
            claimant,
            name,
            since: self.year,
            event,
        });
    }

    fn envoy_watch_disputes(&mut self) {
        let year = self.year;
        for index in (0..self.envoys.disputes.len()).rev() {
            let (region, holder, claimant, since) = {
                let d = &self.envoys.disputes[index];
                (d.region, d.holder, d.claimant, d.since)
            };
            let key = pair(holder, claimant);
            let (warmth, st) = self
                .pacts
                .get(&key)
                .map_or((0.0, status::NEUTRAL), |p| (p.warmth, p.status));
            let owner = self.owner[region as usize];
            let gone = !self.is_alive(holder) || !self.is_alive(claimant) || owner != holder;
            let cooled =
                st != status::RIVAL && st != status::WAR && warmth > 0.2 && year - since > 25;
            if !(gone || cooled || year - since > 140) {
                continue;
            }
            let dispute = self.envoys.disputes.remove(index);
            if cooled && !gone {
                self.envoy_warm(holder, claimant, 0.1);
                let (h, c) = (self.envoy_name(holder), self.envoy_name(claimant));
                let place = self.region_name(region).to_owned();
                let name = dispute.name;
                let texts = vec![
                    format!(
                        "*{h}* and *{c}* agreed to use both names, {place} and {name}, for the border land."
                    ),
                    format!("A joint survey settled {place}, or {name}, between *{h}* and *{c}*."),
                    format!("*{c}* gave up its claim on {place}, which it called {name}."),
                ];
                self.envoy_tell(
                    told::DISPUTE,
                    event::DIPLOMACY,
                    &[holder, claimant],
                    region,
                    false,
                    &texts,
                    dispute.event,
                    "the quarrel had cooled",
                );
            }
        }
    }

    // ---- 491 Border villages split by a treaty ----

    /// A village of `from` next to `to`, and an empty tract of `to` next to `from`.
    fn envoy_swap_candidates(&self, from: u16, to: u16) -> Option<(u16, u16)> {
        let touches = |region: u16, owner: u16| {
            self.world.regions[region as usize]
                .neighbors
                .iter()
                .any(|&n| self.owner[n as usize] == owner)
        };
        let village = self.regions_of(from).into_iter().find(|&r| {
            let town = self.settled[r as usize];
            town != 0
                && self.settlements[town as usize].size <= size::TOWN
                && self.civ(from).capital != town
                && touches(r, to)
        })?;
        let tract = self
            .regions_of(to)
            .into_iter()
            .find(|&r| self.settled[r as usize] == 0 && touches(r, from))?;
        Some((village, tract))
    }

    fn envoy_swap_villages(&mut self, key: (u16, u16)) {
        if !self.envoy_due(key, 7) {
            return;
        }
        let Some(pact) = self.pacts.get(&key) else {
            return;
        };
        let year = self.year;
        if pact.status == status::RIVAL
            || pact.border < 6
            || pact.warmth < 0.1
            || year < pact.truce
            || self.civ(key.0).regions < 4
            || self.civ(key.1).regions < 4
            || !self.dice.envoys.chance(0.03)
        {
            return;
        }
        let (from, to) = if self.dice.envoys.chance(0.5) {
            key
        } else {
            (key.1, key.0)
        };
        let Some((village, tract)) = self.envoy_swap_candidates(from, to) else {
            return;
        };
        let town = self.settled[village as usize];
        let town_name = self.settlements[town as usize].name.clone();
        let tract_name = self.region_name(tract).to_owned();
        self.give(village, to);
        self.give(tract, from);
        let (x, y) = (self.envoy_name(from), self.envoy_name(to));
        let texts = vec![
            format!(
                "A treaty drew the border of *{x}* and *{y}* through *{town_name}*, and gave it to *{y}*."
            ),
            format!(
                "*{town_name}* was split from *{x}* by a treaty, and *{x}* took {tract_name} in return."
            ),
            format!("The border between *{x}* and *{y}* cut across *{town_name}*; *{y}* kept it."),
            format!("*{x}* gave up *{town_name}* for {tract_name} in a treaty with *{y}*."),
        ];
        let why = "the treaty line ran through a village";
        let said = self.envoy_tell(
            told::VILLAGE,
            event::DIPLOMACY,
            &[from, to],
            village,
            false,
            &texts,
            0,
            why,
        );
        self.envoy_grievance(from, to, 60, said, 1.4, WHY_VILLAGE);
    }

    // ---- 492 Peace prizes, 499 treasures, and the other things a peace leaves ----

    /// Called when a war ends. A losing court may give a hostage, the winner may keep
    /// a treasure, and in the later ages the peace may win a prize.
    pub fn envoys_after_peace(
        &mut self,
        winner: u16,
        loser: u16,
        gained: u32,
        years: i32,
        peace: u32,
    ) {
        if !self.is_alive(winner) || !self.is_alive(loser) {
            return;
        }
        if (gained >= 3 || years >= 4) && self.dice.envoys.chance(0.3) {
            self.envoy_give_hostage(winner, loser, peace);
        }
        if gained >= 3 && self.civ(loser).stage >= stage::KINGDOM && self.dice.envoys.chance(0.3) {
            let item = self.dice.envoys.below(TREASURES.len() as u32) as u8;
            let year = self.year;
            self.envoys.treasures.push(Treasure {
                owner: loser,
                holder: winner,
                item,
                year,
                event: peace,
            });
        }
        let modern = self.civ(winner).knowledge >= 4.0 && self.civ(loser).knowledge >= 4.0;
        if modern && gained < 3 && years >= 3 && self.dice.envoys.chance(0.5) {
            self.envoy_award_prize(winner, loser, peace);
        }
    }

    fn envoy_award_prize(&mut self, a: u16, b: u16, peace: u32) {
        let winner = if self.civ(a).temper <= self.civ(b).temper {
            a
        } else {
            b
        };
        let laureate = self.civ(winner).ruler;
        if laureate == 0 {
            return;
        }
        let until = self.year + 15;
        self.envoys.prizes.insert(winner, until);
        self.envoy_warm(a, b, 0.1);
        let name = self.person(laureate).name.clone();
        let (x, y) = (self.envoy_name(winner), self.envoy_name(a + b - winner));
        let texts = vec![
            format!("*{name}* of *{x}* won the peace prize for ending the war with *{y}*."),
            format!("A prize for peace went to *{name}* of *{x}* after the war with *{y}*."),
            format!("The peace prize was given to *{name}*, who ended the war of *{x}* and *{y}*."),
        ];
        let region = self.civ(winner).home;
        self.envoy_tell(
            told::PRIZE,
            event::DIPLOMACY,
            &[winner, a + b - winner],
            region,
            false,
            &texts,
            peace,
            "the war ended without a clear winner",
        );
    }

    fn envoy_return_treasures(&mut self) {
        let year = self.year;
        for index in (0..self.envoys.treasures.len()).rev() {
            let (owner, holder, item, taken, event_id) = {
                let t = &self.envoys.treasures[index];
                (t.owner, t.holder, t.item, t.year, t.event)
            };
            let held = year - taken;
            if held < 60 {
                continue;
            }
            let Some(pact) = self.pacts.get(&pair(owner, holder)) else {
                continue;
            };
            let friendly =
                matches!(pact.status, status::TRADE | status::ALLIED) || pact.warmth > 0.3;
            let museum = self.civ(holder).knowledge >= 5.0 && pact.status != status::WAR;
            let odds = if friendly {
                0.08
            } else if museum {
                0.04
            } else {
                0.0
            };
            if !self.dice.envoys.chance(odds) {
                continue;
            }
            self.envoys.treasures.remove(index);
            self.envoy_warm(owner, holder, 0.25);
            let civ = self.civ_mut(owner);
            civ.stability = (civ.stability + 0.03).min(1.0);
            let (o, h) = (self.envoy_name(owner), self.envoy_name(holder));
            let thing = TREASURES[usize::from(item)];
            let when = year_text(taken);
            let texts = vec![
                format!("*{h}* gave back the {thing} of *{o}*, taken in the war of {when}."),
                format!("The {thing} of *{o}* came home after {held} years in *{h}*."),
                format!(
                    "*{h}* returned the {thing} it had carried off from *{o}* {held} years before."
                ),
                format!("*{o}* cheered as *{h}* handed back its {thing}."),
            ];
            let region = self.envoy_region(owner);
            let why = fit("it had been kept since ", &when);
            self.envoy_tell(
                told::TREASURE,
                event::CULTURE,
                &[owner, holder],
                region,
                false,
                &texts,
                event_id,
                &why,
            );
        }
    }

    // ---- 493 Diplomatic marriages ----

    /// Called by `dynasty.rs` when two rulers wed.
    pub fn envoys_wed(&mut self, a: u16, b: u16) {
        let since = self.year;
        self.envoys.marriages.push(Marriage {
            a,
            b,
            since,
            bad_until: 0,
        });
    }

    fn envoy_watch_marriages(&mut self) {
        let year = self.year;
        for index in 0..self.envoys.marriages.len() {
            let (a, b, bad_until) = {
                let m = &self.envoys.marriages[index];
                (m.a, m.b, m.bad_until)
            };
            if bad_until != 0 || !self.dice.envoys.chance(0.005) {
                continue;
            }
            self.envoys.marriages[index].bad_until = year + 25;
            self.envoy_warm(a, b, -0.4);
            let (wronged, other) = if self.dice.envoys.chance(0.5) {
                (a, b)
            } else {
                (b, a)
            };
            let (x, y) = (self.envoy_name(wronged), self.envoy_name(other));
            let texts = vec![
                format!("The princess of *{x}* was sent home from *{y}* in disgrace."),
                format!("The marriage of the houses of *{x}* and *{y}* ended in open scandal."),
                format!(
                    "The ruler of *{y}* mistreated his bride from *{x}*, and *{x}* did not forget."
                ),
                format!("A royal marriage between *{x}* and *{y}* turned into a feud."),
            ];
            let region = self.envoy_region(other);
            let said = self.envoy_tell(
                told::MARRIAGE,
                event::DIPLOMACY,
                &[wronged, other],
                region,
                false,
                &texts,
                0,
                "a royal marriage went wrong",
            );
            self.envoy_grievance(wronged, other, 30, said, 2.0, WHY_MARRIAGE);
            if self.status_between(a, b) == status::ALLIED {
                self.set_status(pair(a, b), status::TRADE);
            }
        }
    }

    // ---- 494 Hotlines ----

    fn envoy_make_hotlines(&mut self) {
        if self.blocs.nuclear.len() < 2 || self.envoys.hotlines.len() >= 6 {
            return;
        }
        let powers = self.blocs.nuclear.clone();
        for (i, &a) in powers.iter().enumerate() {
            for &b in &powers[i + 1..] {
                let key = pair(a, b);
                if self.envoys.hotlines.contains(&key)
                    || !self.is_alive(a)
                    || !self.is_alive(b)
                    || !self.dice.envoys.chance(0.05)
                {
                    continue;
                }
                self.envoys.hotlines.insert(key);
                let (x, y) = (self.envoy_name(a), self.envoy_name(b));
                let first = self.envoys.hotlines.len() == 1;
                let texts = vec![
                    format!(
                        "*{x}* and *{y}* set up a direct line between their leaders, to stop a war by mistake."
                    ),
                    format!("A hotline linked the leaders of *{x}* and *{y}*."),
                    format!(
                        "*{x}* and *{y}* agreed to a telephone line between their capitals, for crises."
                    ),
                ];
                let region = self.civ(a).home;
                let said = self.envoy_tell(
                    told::HOTLINE,
                    event::DIPLOMACY,
                    &[a, b],
                    region,
                    first,
                    &texts,
                    0,
                    "both held the bomb and feared a mistake",
                );
                if said != 0 && first {
                    self.mark_epoch(said);
                }
                return;
            }
        }
    }

    /// Nuclear powers with a direct line are slower to strike. 1 means no change.
    pub fn hotline_factor(&self, a: u16, b: u16) -> f64 {
        if self.envoys.hotlines.contains(&pair(a, b)) {
            0.4
        } else {
            1.0
        }
    }

    // ---- 495 Summits ----

    fn envoy_summit(&mut self, key: (u16, u16)) {
        if !self.envoy_due(key, 8) {
            return;
        }
        let (a, b) = key;
        let Some(pact) = self.pacts.get(&key) else {
            return;
        };
        if pact.status != status::RIVAL
            || self.civ(a).knowledge < 1.5
            || self.civ(b).knowledge < 1.5
            || !self.dice.envoys.chance(0.05)
        {
            return;
        }
        let mut hosts: Vec<u16> = self
            .contacts_of(a)
            .into_iter()
            .chain(self.contacts_of(b))
            .filter(|&h| {
                h != a
                    && h != b
                    && self.envoy_court(h)
                    && self.status_between(h, a) != status::WAR
                    && self.status_between(h, b) != status::WAR
            })
            .collect();
        hosts.sort_unstable();
        hosts.dedup();
        hosts.sort_by_key(|&h| (!self.envoy_neutral(h), h));
        let Some(&host) = hosts.first() else { return };
        let neutral_host = self.envoy_neutral(host);
        let success = self
            .dice
            .envoys
            .chance(if neutral_host { 0.6 } else { 0.45 });
        let (x, y, h) = (
            self.envoy_name(a),
            self.envoy_name(b),
            self.envoy_name(host),
        );
        let year = self.year;
        let modern = self.civ(a).knowledge >= 4.0 && self.civ(b).knowledge >= 4.0;
        let region = self.envoy_region(host);
        if success {
            let rest = self.dice.envoys.between(10, 25);
            self.envoy_warm(a, b, 0.35);
            self.set_status(key, status::NEUTRAL);
            if let Some(pact) = self.pacts.get_mut(&key) {
                pact.truce = year + rest;
            }
            self.envoys.afterglow.insert(key, year + 20);
            let texts = vec![
                format!(
                    "The rulers of *{x}* and *{y}* met in *{h}* and agreed to stop quarreling."
                ),
                format!("Talks held in *{h}* ended the quarrel of *{x}* and *{y}*."),
                format!("*{h}* hosted a summit of *{x}* and *{y}*, and they left on good terms."),
                format!("*{x}* and *{y}* shook hands in *{h}*."),
            ];
            self.envoy_tell(
                told::SUMMIT,
                event::DIPLOMACY,
                &[a, b, host],
                region,
                modern,
                &texts,
                0,
                "rivals met on neutral ground",
            );
        } else {
            self.envoy_warm(a, b, -0.08);
            let texts = vec![
                format!("A summit of *{x}* and *{y}* in *{h}* broke up in anger."),
                format!("*{x}* and *{y}* walked out of the talks in *{h}*."),
                format!("The talks in *{h}* only made *{x}* and *{y}* angrier."),
            ];
            self.envoy_tell(
                told::SUMMIT,
                event::DIPLOMACY,
                &[a, b, host],
                region,
                false,
                &texts,
                0,
                "each wanted the other to give way first",
            );
        }
    }

    // ---- 496 Buying land, 497 leases, and 498 apologies ----

    fn envoy_look_around(&mut self) {
        let year = self.year;
        self.envoy_return_treasures();
        for id in self.realms() {
            if (year + i32::from(id)).rem_euclid(LOOK) != 7 || !self.envoy_court(id) {
                continue;
            }
            self.envoy_buy_land(id);
            self.envoy_lease_port(id);
        }
    }

    fn envoy_buy_land(&mut self, buyer: u16) {
        let rich = self.civ(buyer).treasury;
        if rich < 0.8 || self.civ(buyer).regions < 3 {
            return;
        }
        for seller in self.contacts_of(buyer) {
            let civ = self.civ(seller);
            let poor = civ.treasury < -0.3 || civ.stability < 0.35 || civ.weariness > 0.5;
            if !poor
                || civ.regions < 5
                || !self.envoy_court(seller)
                || !matches!(
                    self.status_between(buyer, seller),
                    status::NEUTRAL | status::TRADE | status::ALLIED
                )
                || !self.dice.envoys.chance(0.08)
            {
                continue;
            }
            let neighbors_buyer = |this: &Self, r: u16| {
                this.world.regions[r as usize]
                    .neighbors
                    .iter()
                    .any(|&n| this.owner[n as usize] == buyer)
            };
            let Some(region) = self
                .regions_of(seller)
                .into_iter()
                .find(|&r| self.settled[r as usize] == 0 && neighbors_buyer(self, r))
            else {
                continue;
            };
            self.give(region, buyer);
            self.civ_mut(buyer).treasury -= 0.3;
            let paid = self.civ_mut(seller);
            paid.treasury = (paid.treasury + 0.3).min(6.0);
            paid.stability = (paid.stability + 0.02).min(1.0);
            let (x, y) = (self.envoy_name(buyer), self.envoy_name(seller));
            let place = self.region_name(region).to_owned();
            let texts = vec![
                format!("*{x}* bought {place} from *{y}* for a heap of gold."),
                format!("*{y}* sold {place} to *{x}* to pay its debts."),
                format!("{place} changed hands: *{x}* paid *{y}* in silver."),
                format!("Short of coin, *{y}* sold the land of {place} to *{x}*."),
            ];
            self.envoy_tell(
                told::BOUGHT,
                event::ECONOMY,
                &[buyer, seller],
                region,
                false,
                &texts,
                0,
                "the seller needed money more than land",
            );
            return;
        }
    }

    fn envoy_lease_port(&mut self, lessee: u16) {
        let year = self.year;
        if self.civ(lessee).knowledge < 3.0
            || self.civ(lessee).regions < 4
            || self.civ(lessee).treasury < 0.0
            || self.envoys.leases.len() >= 5
            || self
                .envoys
                .leases
                .iter()
                .filter(|l| l.lessee == lessee)
                .count()
                >= 2
        {
            return;
        }
        for lessor in self.contacts_of(lessee) {
            if !self.envoy_court(lessor)
                || self.strength(lessor) * 1.25 > self.strength(lessee)
                || !matches!(
                    self.status_between(lessee, lessor),
                    status::NEUTRAL | status::TRADE | status::ALLIED
                )
                || !self.dice.envoys.chance(0.04)
            {
                continue;
            }
            let capital = self.civ(lessor).capital;
            let port = self.regions_of(lessor).into_iter().find(|&r| {
                let town = self.settled[r as usize];
                town != 0
                    && town != capital
                    && self.world.regions[r as usize].coast
                    && self.settlements[town as usize].size >= size::TOWN
            });
            let Some(region) = port else { continue };
            let town = self.settled[region as usize];
            let town_name = self.settlements[town as usize].name.clone();
            self.give(region, lessee);
            let index = self.envoys.leases.len();
            self.envoys.leases.push(Lease {
                region,
                lessor,
                lessee,
                until: year + 99,
                told: false,
            });
            let (x, y) = (self.envoy_name(lessee), self.envoy_name(lessor));
            let texts = vec![
                format!("*{y}* leased the port of *{town_name}* to *{x}* for 99 years."),
                format!("*{x}* took *{town_name}* on a 99 year lease from *{y}*."),
                format!(
                    "For rent and a promise of help, *{y}* gave *{town_name}* to *{x}* for 99 years."
                ),
                format!(
                    "*{town_name}* became a leased port of *{x}*, to return to *{y}* in 99 years."
                ),
            ];
            let said = self.envoy_tell(
                told::LEASE,
                event::ECONOMY,
                &[lessee, lessor],
                region,
                false,
                &texts,
                0,
                "rent and a strong friend in return",
            );
            self.envoys.leases[index].told = said != 0;
            return;
        }
    }

    fn envoy_keep_leases(&mut self) {
        let year = self.year;
        for index in (0..self.envoys.leases.len()).rev() {
            let (region, lessor, lessee, until, written) = {
                let l = &self.envoys.leases[index];
                (l.region, l.lessor, l.lessee, l.until, l.told)
            };
            if self.owner[region as usize] != lessee || year < until {
                if self.owner[region as usize] != lessee {
                    self.envoys.leases.remove(index);
                }
                continue;
            }
            self.envoys.leases.remove(index);
            if !self.is_alive(lessor) {
                continue;
            }
            let town = self.settled[region as usize];
            let town_name = if town == 0 {
                self.region_name(region).to_owned()
            } else {
                self.settlements[town as usize].name.clone()
            };
            let (x, y) = (self.envoy_name(lessee), self.envoy_name(lessor));
            // A realm whose court moved into the leased town keeps it: handing back its capital
            // would leave it with none.
            let capital = town != 0 && self.civ(lessee).capital == town;
            let keep = capital
                || (self.strength(lessee) > self.strength(lessor) * 1.2
                    && self.dice.envoys.chance(0.3));
            if keep {
                self.envoy_warm(lessor, lessee, -0.3);
                let texts = vec![
                    format!("*{x}* would not give back *{town_name}* when the 99 years ended."),
                    format!("The lease of *{town_name}* ran out, and *{x}* kept it anyway."),
                    format!("*{y}* asked for *{town_name}* back, and *{x}* said no."),
                ];
                let said = if written || self.dice.envoys.chance(0.3) {
                    self.envoy_tell(
                        told::HANDBACK,
                        event::DIPLOMACY,
                        &[lessee, lessor],
                        region,
                        false,
                        &texts,
                        0,
                        "the lease ended and the port stayed",
                    )
                } else {
                    0
                };
                self.envoy_grievance(lessor, lessee, 40, said, 2.0, WHY_PORT);
            } else {
                self.give(region, lessor);
                self.envoy_warm(lessor, lessee, 0.2);
                let texts = vec![
                    format!("*{x}* handed *{town_name}* back to *{y}* after 99 years."),
                    format!(
                        "After 99 years, the lease ended and *{town_name}* went home to *{y}*."
                    ),
                    format!("The flag of *{y}* rose again over *{town_name}*."),
                ];
                if written {
                    self.envoy_tell(
                        told::HANDBACK,
                        event::DIPLOMACY,
                        &[lessor, lessee],
                        region,
                        true,
                        &texts,
                        0,
                        "the 99 years of the lease were over",
                    );
                }
            }
        }
    }

    fn envoy_apology(&mut self, key: (u16, u16)) {
        if !self.envoy_due(key, 9) {
            return;
        }
        let year = self.year;
        let Some(war) = self.envoys.old_wars.get(&key) else {
            return;
        };
        let (attacker, when, cause) = (war.attacker, war.year, war.event);
        let Some(pact) = self.pacts.get(&key) else {
            return;
        };
        if year - when < 150
            || !matches!(
                pact.status,
                status::NEUTRAL | status::TRADE | status::ALLIED
            )
            || pact.warmth > 0.5
            || !self.dice.envoys.chance(0.08)
        {
            return;
        }
        let victim = key.0 + key.1 - attacker;
        self.envoys.old_wars.remove(&key);
        self.forgive_grudge(key);
        self.envoy_warm(attacker, victim, 0.3);
        let (x, y) = (self.envoy_name(attacker), self.envoy_name(victim));
        let years = year - when;
        let date = year_text(when);
        let texts = vec![
            format!("*{x}* apologized to *{y}* for the war it began in {date}."),
            format!(
                "The ruler of *{x}* begged the forgiveness of *{y}* for a war {years} years gone."
            ),
            format!("After {years} years, *{x}* said it was sorry to *{y}* for the war of {date}."),
            format!("*{x}* admitted it was wrong to attack *{y}* in {date}."),
        ];
        let region = self.envoy_region(victim);
        self.envoy_tell(
            told::APOLOGY,
            event::DIPLOMACY,
            &[attacker, victim],
            region,
            true,
            &texts,
            cause,
            "an old war that neither had forgotten",
        );
    }

    // ---- 500 Friendships that outlive dynasties ----

    fn envoy_friendship(&mut self, key: (u16, u16)) {
        if !self.envoy_due(key, 3) {
            return;
        }
        let Some(pact) = self.pacts.get(&key) else {
            return;
        };
        let warm = matches!(pact.status, status::TRADE | status::ALLIED) && pact.warmth > 0.35;
        let held = pact.warmth > 0.1 && pact.status != status::WAR && pact.status != status::RIVAL;
        let since = pact.since;
        let (a, b) = key;
        match (self.envoys.friendships.get(&key), warm) {
            (None, true) => {
                let houses = (
                    self.house_of(a).map(str::to_owned),
                    self.house_of(b).map(str::to_owned),
                );
                if let (Some(x), Some(y)) = houses {
                    self.envoys.friendships.insert(
                        key,
                        Friendship {
                            houses: (x, y),
                            bonded: false,
                        },
                    );
                }
            }
            (Some(_), _) if !held => {
                self.envoys.friendships.remove(&key);
            }
            (Some(f), _) if !f.bonded => {
                let (ha, hb) = (self.house_of(a), self.house_of(b));
                let both_new =
                    ha.is_some_and(|h| h != f.houses.0) && hb.is_some_and(|h| h != f.houses.1);
                if !both_new || self.year - since < 60 {
                    return;
                }
                if let Some(f) = self.envoys.friendships.get_mut(&key) {
                    f.bonded = true;
                }
                let (x, y) = (self.envoy_name(a), self.envoy_name(b));
                let texts = vec![
                    format!(
                        "The friendship of *{x}* and *{y}* outlasted the royal houses of both."
                    ),
                    format!("Kings came and went, yet *{x}* and *{y}* stayed friends."),
                    format!("*{x}* and *{y}* stayed friends through two dynasties."),
                    format!(
                        "Neither house that began the friendship of *{x}* and *{y}* still ruled."
                    ),
                ];
                let region = self.pacts[&key].focus;
                self.envoy_tell(
                    told::FRIEND,
                    event::DIPLOMACY,
                    &[a, b],
                    region,
                    true,
                    &texts,
                    0,
                    "both courts changed and the friendship stayed",
                );
            }
            _ => {}
        }
    }

    // ---- What other systems ask ----

    /// How much likelier or less likely a war is, given the ties between two realms.
    pub fn envoys_war_odds(&self, attacker: u16, defender: u16) -> f64 {
        let e = &self.envoys;
        let year = self.year;
        let key = pair(attacker, defender);
        let mut odds = 1.0;
        for (from, to) in [(attacker, defender), (defender, attacker)] {
            if e.embassies.contains_key(&(from, to)) {
                odds *= 0.85;
            }
        }
        for h in &e.hostages {
            if h.released {
                continue;
            }
            if h.home == attacker && h.host == defender {
                odds *= 0.3;
            } else if h.host == attacker && h.home == defender {
                odds *= 0.7;
            }
        }
        for h in &e.hostages {
            if h.rules_until > year && pair(h.home, h.host) == key {
                odds *= 0.3;
            }
        }
        if e.neutral.contains_key(&defender) {
            odds *= 0.4;
        }
        if e.neutral.contains_key(&attacker) {
            odds *= 0.2;
        }
        if e.hotlines.contains(&key) {
            odds *= 0.35;
        }
        if self.envoy_is_member(attacker) && self.envoy_is_member(defender) {
            odds *= 0.75;
        }
        if e.afterglow.contains_key(&key) {
            odds *= 0.5;
        }
        if let Some(boost) = e
            .grievances
            .iter()
            .filter(|g| g.holder == attacker && g.against == defender && g.until > year)
            .map(|g| g.boost)
            .max_by(f64::total_cmp)
        {
            odds *= boost;
        }
        if e.secrets
            .iter()
            .any(|s| (s.a == attacker || s.b == attacker) && s.target == defender)
        {
            odds *= 1.3;
        }
        if e.disputes
            .iter()
            .any(|d| d.claimant == attacker && d.holder == defender)
        {
            odds *= 1.35;
        }
        if e.sanctions.iter().any(|s| s.target == attacker) {
            odds *= 0.8;
        }
        if e.friendships.get(&key).is_some_and(|f| f.bonded) {
            odds *= 0.3;
        }
        if e.exchanges.contains_key(&key) {
            odds *= 0.8;
        }
        if e.marriages
            .iter()
            .any(|m| pair(m.a, m.b) == key && m.bad_until == 0)
        {
            odds *= 0.7;
        }
        odds.clamp(0.05, 8.0)
    }

    /// What dealings with other realms do to a realm's wealth, learning and temper.
    pub fn envoys_effect(&self, civ: u16) -> Effect {
        let e = &self.envoys;
        let year = self.year;
        let mut effect = Effect::NONE;
        for (&(a, b), deal) in &e.deals {
            if a != civ && b != civ {
                continue;
            }
            let ours = if a == civ { deal.tilt } else { -deal.tilt };
            effect.wealth *= match ours {
                1 => 1.03,
                -1 => 1.0,
                _ => 1.02,
            };
        }
        // Exchange and spies help a realm catch up with those ahead, never push the front
        // runner further, and the best single source counts, so they don't pile up.
        let mut catch_up: f64 = 1.0;
        for &(a, b) in e.exchanges.keys() {
            if a != civ && b != civ {
                continue;
            }
            let other = if a == civ { b } else { a };
            if self.civ(other).knowledge > self.civ(civ).knowledge + 0.5 {
                catch_up = catch_up.max(1.05);
            }
        }
        for spy in e.spies.iter().filter(|s| s.owner == civ) {
            if self.civ(spy.target).knowledge > self.civ(civ).knowledge {
                catch_up = catch_up.max(1.025);
            }
        }
        effect.learning *= catch_up;
        if e.neutral.contains_key(&civ) {
            effect.wealth *= 1.03;
            effect.temper -= 0.1;
        }
        for s in &e.sanctions {
            if s.target == civ {
                effect.wealth *= 0.94;
                effect.arms *= 0.95;
                effect.stability -= 0.02;
            } else if s.backers.contains(&civ) {
                effect.wealth *= 0.995;
            }
        }
        for l in e
            .leases
            .iter()
            .filter(|l| l.lessor == civ || l.lessee == civ)
        {
            effect.wealth *= if l.lessee == civ { 1.02 } else { 1.015 };
        }
        if e.favors.get(&civ).is_some_and(|&(_, until)| until > year) {
            effect.wealth *= 1.03;
        }
        if self.envoy_is_member(civ) {
            effect.wealth *= 1.01;
        }
        if e.breakaways.contains_key(&civ) {
            effect.wealth *= 0.95;
            effect.stability -= 0.02;
        }
        if e.prizes.contains_key(&civ) {
            effect.stability += 0.02;
        }
        if e.alerts.contains_key(&civ) {
            effect.arms *= 1.06;
        }
        effect
    }
}
