//! Coalitions, leagues, alliances, unions, world wars and nuclear weapons.

use std::collections::BTreeMap;

use crate::{
    contract::{Bloc, age, bloc_kind, event, land_state, site_kind, stage, status},
    diplomacy::pair,
    effects::Effect,
    hash::StateHasher,
    history::History,
    plates::across,
    records::hash_records,
    rng::Rng,
};

/// Knowledge from which a realm may build nuclear weapons.
const NUCLEAR: f64 = 5.6;
/// Late Industrial counts as close enough to Modern for a world war.
const NEAR_MODERN: f64 = 4.6;
const MOST_COALITIONS: u8 = 12;
const MOST_WORLD_WARS: u8 = 3;
const MOST_STRIKES: u8 = 8;
/// Years a bloc must stand before it can fade on its own.
const COALITION_GRACE: i32 = 8;
const ALLIANCE_GRACE: i32 = 20;
const NUMBERS: [&str; 7] = ["Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];
/// Years a guarantee of independence usually stands before either side lets it lapse.
const GUARANTEE_TERM: (i32, i32) = (50, 130);
/// Years after one ends before the same guarantor may promise the same realm again.
const GUARANTEE_REST: i32 = 20;
/// Most guarantees standing at once.
const MOST_GUARANTEES: usize = 5;
/// Knowledge a realm needs before it thinks of shielding another.
const GUARANTEE_KNOWLEDGE: f64 = 2.0;
/// How much stronger than its client a guarantor must be.
const GUARANTEE_STRENGTH: f64 = 2.0;
/// Why a guarantee was given, in the words of its event.
const GIVEN_WHY: &str = "a promise to keep a realm independent";
/// Why a guarantor took up a war, in the words of its event.
const FIGHT_WHY: &str = "a guarantee of independence";

/// What a bloc needs beyond the record the page sees. Parallel to `blocs`.
#[derive(Clone, Copy)]
pub struct Plan {
    /// Year a coalition breaks up by itself, or 0.
    pub until: i32,
    /// The realm a coalition stands against, or 0.
    pub giant: u16,
}

/// The one world war that may be under way.
pub struct WorldWar {
    pub name: String,
    pub started: i32,
    pub ends: i32,
    /// The two alliances' members, the first of each being the leader.
    pub sides: [Vec<u16>; 2],
    pub turncoats: u8,
}

pub struct Fallout {
    pub region: u16,
    pub until: i32,
    /// The ground zero itself, not the land around it.
    pub core: bool,
}

/// A realm that left its friends in a war and is hated for it.
pub struct Grudge {
    pub civ: u16,
    pub with: Vec<u16>,
    pub until: i32,
}

pub struct Puppet {
    pub civ: u16,
    pub lord: u16,
    pub until: i32,
}

/// One realm's promise to keep another independent. The two need not share a border.
pub struct Guarantee {
    pub patron: u16,
    pub client: u16,
    pub since: i32,
    /// Last year the promise holds.
    pub until: i32,
    /// The event that told of the promise, so a war fought over it can name its cause.
    pub event: u32,
}

pub struct BlocState {
    /// Indexed by id. Slot 0 is a placeholder.
    pub blocs: Vec<Bloc>,
    pub plans: Vec<Plan>,
    pub war: Option<WorldWar>,
    pub wars_fought: u8,
    pub last_war_end: i32,
    /// The two rival alliances, or 0.
    pub camps: [u16; 2],
    pub coalitions: u8,
    /// A giant that was just opposed is left alone until this year.
    pub cool: BTreeMap<u16, i32>,
    /// Nuclear powers, in id order.
    pub nuclear: Vec<u16>,
    pub strikes: u8,
    pub last_strike: i32,
    /// Whether this world is one where the weapons get used.
    pub fated: bool,
    /// Year of the next arms treaty, or 0.
    pub treaty_at: i32,
    pub treaties: u8,
    pub fallout: Vec<Fallout>,
    /// What fallout does to a region's food.
    pub food: BTreeMap<u16, f64>,
    pub grudges: Vec<Grudge>,
    pub puppets: Vec<Puppet>,
    /// Year until which a realm called into a war is not called again, by civ.
    pub called: BTreeMap<u16, i32>,
    /// Standing guarantees of independence, oldest first.
    pub guarantees: Vec<Guarantee>,
    /// Years before a patron may guarantee the same realm again, by pair.
    pub guarantee_rest: BTreeMap<(u16, u16), i32>,
}

impl Default for BlocState {
    fn default() -> Self {
        BlocState {
            blocs: vec![Bloc {
                id: 0,
                name: String::new(),
                kind: 0,
                members: Vec::new(),
                founded_year: 0,
                ended_year: Some(0),
            }],
            plans: vec![Plan { until: 0, giant: 0 }],
            war: None,
            wars_fought: 0,
            last_war_end: 0,
            camps: [0; 2],
            coalitions: 0,
            cool: BTreeMap::new(),
            nuclear: Vec::new(),
            strikes: 0,
            last_strike: 0,
            fated: false,
            treaty_at: 0,
            treaties: 0,
            fallout: Vec::new(),
            food: BTreeMap::new(),
            grudges: Vec::new(),
            puppets: Vec::new(),
            called: BTreeMap::new(),
            guarantees: Vec::new(),
            guarantee_rest: BTreeMap::new(),
        }
    }
}

impl BlocState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        hash_records(&self.blocs, hasher);
        hasher.u32(self.plans.len() as u32);
        for plan in &self.plans {
            hasher.i32(plan.until);
            hasher.u16(plan.giant);
        }
        if let Some(war) = &self.war {
            hasher.str(&war.name);
            hasher.i32(war.started);
            hasher.i32(war.ends);
            for side in &war.sides {
                hasher.u32(side.len() as u32);
                for &civ in side {
                    hasher.u16(civ);
                }
            }
            hasher.bytes(&[war.turncoats]);
        }
        hasher.bytes(&[
            self.wars_fought,
            self.coalitions,
            self.strikes,
            self.treaties,
            u8::from(self.fated),
        ]);
        hasher.i32(self.last_war_end);
        hasher.i32(self.last_strike);
        hasher.i32(self.treaty_at);
        for camp in self.camps {
            hasher.u16(camp);
        }
        hasher.u32(self.cool.len() as u32);
        for (&civ, &year) in &self.cool {
            hasher.u16(civ);
            hasher.i32(year);
        }
        hasher.u32(self.nuclear.len() as u32);
        for &civ in &self.nuclear {
            hasher.u16(civ);
        }
        hasher.u32(self.fallout.len() as u32);
        for fallout in &self.fallout {
            hasher.u16(fallout.region);
            hasher.i32(fallout.until);
            hasher.bytes(&[u8::from(fallout.core)]);
        }
        hasher.u32(self.grudges.len() as u32);
        for grudge in &self.grudges {
            hasher.u16(grudge.civ);
            hasher.i32(grudge.until);
            hasher.u32(grudge.with.len() as u32);
            for &civ in &grudge.with {
                hasher.u16(civ);
            }
        }
        hasher.u32(self.puppets.len() as u32);
        for puppet in &self.puppets {
            hasher.u16(puppet.civ);
            hasher.u16(puppet.lord);
            hasher.i32(puppet.until);
        }
        hasher.u32(self.called.len() as u32);
        for (&civ, &until) in &self.called {
            hasher.u16(civ);
            hasher.i32(until);
        }
        hasher.u32(self.guarantees.len() as u32);
        for guarantee in &self.guarantees {
            hasher.u16(guarantee.patron);
            hasher.u16(guarantee.client);
            hasher.i32(guarantee.since);
            hasher.i32(guarantee.until);
            hasher.u32(guarantee.event);
        }
        hasher.u32(self.guarantee_rest.len() as u32);
        for (&(patron, client), &year) in &self.guarantee_rest {
            hasher.u16(patron);
            hasher.u16(client);
            hasher.i32(year);
        }
    }
}

/// "The Northern Pact" inside a sentence.
fn plain(name: &str) -> String {
    match name.strip_prefix("The ") {
        Some(rest) => format!("the {rest}"),
        None => name.to_owned(),
    }
}

fn alliance_name(rng: &mut Rng, side: &str, homes: &[String]) -> String {
    match rng.below(7) {
        0 | 1 => format!("The {side} Pact"),
        2 => format!("The {side} Accord"),
        3 => format!("The {side} Alliance"),
        4 => format!("The {side} Front"),
        5 => format!("The {} Treaty", rng.pick(homes)),
        _ => format!("The {} Entente", rng.pick(homes)),
    }
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_blocs(&mut self) {
        // Some worlds learn to fear the bomb in time, and some never fire it.
        self.blocs.fated = self.dice.blocs.chance(0.55);
    }

    /// Runs every year.
    pub fn bind_blocs(&mut self) {
        self.prune_blocs();
        self.keep_guarantees();
        self.pull_together_and_apart();
        match self.year.rem_euclid(8) {
            1 => self.raise_alliances(),
            2 => self.raise_coalitions(),
            3 => self.raise_leagues(),
            5 => self.raise_unions(),
            7 => self.welcome_to_camps(),
            _ => {}
        }
        self.run_world_war();
        self.build_nuclear_weapons();
        self.consider_strike();
        self.keep_arms_treaties();
        self.clear_fallout();
    }

    pub fn blocs_effect(&self, civ: u16) -> Effect {
        let mut effect = Effect::NONE;
        for bloc in self.blocs.blocs.iter().filter(|b| b.ended_year.is_none()) {
            if !bloc.members.contains(&civ) {
                continue;
            }
            match bloc.kind {
                bloc_kind::COALITION => {
                    effect.arms *= 1.06;
                    effect.stability += 0.01;
                }
                bloc_kind::ALLIANCE => {
                    effect.arms *= 1.04;
                    effect.stability += 0.02;
                }
                bloc_kind::UNION => {
                    effect.wealth *= 1.08;
                    effect.stability += 0.03;
                }
                _ => {
                    effect.wealth *= 1.05;
                    effect.stability += 0.01;
                }
            }
        }
        if self.blocs.nuclear.contains(&civ) {
            effect.temper -= 0.12;
        }
        if self.side_of(civ).is_some() {
            effect.stability -= 0.04;
        }
        // A realm under another's shield feels safer; one standing surety for others grows bold.
        let guaranteed = self.blocs.guarantees.iter().any(|g| g.client == civ);
        if guaranteed {
            effect.stability += 0.03;
        }
        let patrons = self
            .blocs
            .guarantees
            .iter()
            .filter(|g| g.patron == civ)
            .count();
        effect.temper += 0.04 * (patrons.min(2) as f64);
        effect
    }

    /// Multiplies what a region gives. 1 is neutral.
    pub fn blocs_food(&self, region: u16) -> f64 {
        self.blocs.food.get(&region).copied().unwrap_or(1.0)
    }

    // ---- Helpers ----

    fn live(&self, id: u16) -> bool {
        self.is_alive(id) && self.civ(id).stage > stage::TRIBE
    }

    fn power(&self, id: u16) -> f64 {
        let civ = self.civ(id);
        libm::pow(civ.population.max(1.0), 0.75) * (1.0 + civ.knowledge)
    }

    fn in_bloc(&self, civ: u16, kind: u8) -> Option<usize> {
        self.blocs
            .blocs
            .iter()
            .position(|b| b.ended_year.is_none() && b.kind == kind && b.members.contains(&civ))
    }

    fn side_of(&self, civ: u16) -> Option<usize> {
        let war = self.blocs.war.as_ref()?;
        war.sides.iter().position(|side| side.contains(&civ))
    }

    fn warmth_between(&self, a: u16, b: u16) -> Option<f64> {
        self.pacts.get(&pair(a, b)).map(|pact| pact.warmth)
    }

    fn nudge(&mut self, a: u16, b: u16, target: f64, rate: f64) {
        if let Some(pact) = self.pacts.get_mut(&pair(a, b))
            && pact.status != status::WAR
        {
            pact.warmth = (pact.warmth + rate * (target - pact.warmth)).clamp(-1.0, 1.0);
        }
    }

    fn bloc_say(&mut self, civs: &[u16], region: u16, major: bool, text: String, why: &str) -> u32 {
        let event = self.log(event::DIPLOMACY, civs, region, major, text);
        self.set_last_why(0, why);
        event
    }

    fn found(&mut self, kind: u8, name: String, members: Vec<u16>, plan: Plan) -> usize {
        let id = self.blocs.blocs.len();
        self.blocs.blocs.push(Bloc {
            id: id as u16,
            name,
            kind,
            members,
            founded_year: self.year,
            ended_year: None,
        });
        self.blocs.plans.push(plan);
        id
    }

    fn end_bloc(&mut self, index: usize) {
        self.blocs.blocs[index].ended_year = Some(self.year);
    }

    /// Takes the dead out of every bloc and ends the ones that are left too small.
    pub fn prune_blocs(&mut self) {
        for index in 0..self.blocs.puppets.len() {
            let (civ, lord) = (
                self.blocs.puppets[index].civ,
                self.blocs.puppets[index].lord,
            );
            if !self.is_alive(lord) && self.civ(civ).overlord == lord {
                self.civ_mut(civ).overlord = 0;
            }
        }
        for index in 1..self.blocs.blocs.len() {
            if self.blocs.blocs[index].ended_year.is_some() {
                continue;
            }
            let mut members = std::mem::take(&mut self.blocs.blocs[index].members);
            members.retain(|&id| self.live(id));
            self.blocs.blocs[index].members = members;
            let plan = self.blocs.plans[index];
            let kind = self.blocs.blocs[index].kind;
            let enough = self.blocs.blocs[index].members.len() >= 2;
            let expired = plan.until > 0 && self.year >= plan.until;
            let giant_gone = kind == bloc_kind::COALITION && !self.live(plan.giant);
            let fading = if !enough || expired || giant_gone {
                0.0
            } else if kind == bloc_kind::COALITION && self.coalition_threat_faded(index, plan) {
                0.1
            } else if kind == bloc_kind::ALLIANCE && self.alliance_no_longer_needed(index) {
                0.05
            } else {
                0.0
            };
            let faded = fading > 0.0 && self.dice.blocs.chance(fading);
            let bloc = &self.blocs.blocs[index];
            if bloc.members.len() >= 2 && !expired && !giant_gone && !faded {
                continue;
            }
            let (name, members, kind) = (bloc.name.clone(), bloc.members.clone(), bloc.kind);
            self.end_bloc(index);
            if let Some(&first) = members.first() {
                let civs: Vec<u16> = members.iter().copied().take(3).collect();
                let text = if kind == bloc_kind::COALITION {
                    let giant = self.civ(plan.giant).name.clone();
                    if faded {
                        match self.dice.blocs.below(3) {
                            0 => format!(
                                "Fear of *{giant}* faded, and {} broke apart.",
                                plain(&name)
                            ),
                            1 => format!(
                                "With *{giant}* no longer a threat, {} dissolved.",
                                plain(&name)
                            ),
                            _ => format!(
                                "*{giant}* lost its menace, and {} came apart.",
                                plain(&name)
                            ),
                        }
                    } else {
                        match self.dice.blocs.below(3) {
                            0 => format!("{name} broke up, and *{giant}* was left in peace."),
                            1 => format!(
                                "Fear of *{giant}* faded, and {} came to an end.",
                                plain(&name)
                            ),
                            _ => format!("{name} was dissolved."),
                        }
                    }
                } else if kind == bloc_kind::ALLIANCE && faded {
                    let member = self.civ(first).name.clone();
                    match self.dice.blocs.below(3) {
                        0 => format!(
                            "*{member}* and its friends drifted apart, and {} ended.",
                            plain(&name)
                        ),
                        1 => format!(
                            "Old ties wore thin, and *{member}* let {} lapse.",
                            plain(&name)
                        ),
                        _ => format!(
                            "{} dissolved as *{member}* turned to its own affairs.",
                            plain(&name)
                        ),
                    }
                } else {
                    format!("{name} came to an end.")
                };
                let region = self.civ(first).home;
                self.bloc_say(&civs, region, false, text, "its members drifted apart");
            }
        }
        let camps = self.blocs.camps;
        if camps
            .iter()
            .any(|&c| c != 0 && self.blocs.blocs[c as usize].ended_year.is_some())
        {
            self.blocs.camps = [0; 2];
        }
        let year = self.year;
        let called = std::mem::take(&mut self.blocs.called);
        self.blocs.called = called
            .into_iter()
            .filter(|&(civ, until)| until > year && self.is_alive(civ))
            .collect();
        self.keep_grudges_and_puppets();
    }

    /// Whether a coalition's shared fear has faded: its giant is no longer huge, or its members
    /// together could match it.
    fn coalition_threat_faded(&self, index: usize, plan: Plan) -> bool {
        let bloc = &self.blocs.blocs[index];
        if bloc.kind != bloc_kind::COALITION
            || bloc.members.len() < 2
            || self.year - bloc.founded_year < COALITION_GRACE
            || !self.live(plan.giant)
        {
            return false;
        }
        let total = (self.owner.len() - 1).max(1) as f64;
        let share = f64::from(self.civ(plan.giant).regions) / total;
        let mine = self.power(plan.giant);
        let strongest = bloc
            .members
            .iter()
            .map(|&member| self.power(member))
            .fold(0.0, f64::max);
        let combined: f64 = bloc.members.iter().map(|&member| self.power(member)).sum();
        let huge = share > 0.25 || (mine > 2.2 * strongest && share > 0.06);
        !huge || combined > 1.25 * mine
    }

    /// Whether an alliance has no rival or war left to hold it together.
    fn alliance_no_longer_needed(&self, index: usize) -> bool {
        let bloc = &self.blocs.blocs[index];
        if bloc.kind != bloc_kind::ALLIANCE
            || bloc.members.len() < 2
            || self.blocs.camps.contains(&bloc.id)
            || self.year - bloc.founded_year < ALLIANCE_GRACE
        {
            return false;
        }
        for &member in &bloc.members {
            for other in self.contacts_of(member) {
                if other == member || bloc.members.contains(&other) || !self.live(other) {
                    continue;
                }
                let stance = self.status_between(member, other);
                if stance == status::RIVAL || stance == status::WAR {
                    return false;
                }
            }
        }
        true
    }

    /// Keeps standing guarantees, ends the ones that cannot be kept, and offers new ones.
    fn keep_guarantees(&mut self) {
        self.prune_guarantees();
        self.defend_guarantees();
        self.offer_guarantees();
    }

    fn prune_guarantees(&mut self) {
        let year = self.year;
        let guarantees = std::mem::take(&mut self.blocs.guarantees);
        for guarantee in guarantees {
            let (patron, client) = (guarantee.patron, guarantee.client);
            // A promise dies with either realm, when the client is taken over, when its term
            // runs out, or when the two fall out.
            let holds = self.live(patron)
                && self.live(client)
                && self.civ(client).overlord == 0
                && year < guarantee.until
                && self.status_between(patron, client) != status::WAR;
            if holds {
                self.blocs.guarantees.push(guarantee);
            } else {
                self.blocs
                    .guarantee_rest
                    .insert((patron, client), year + GUARANTEE_REST);
            }
        }
        self.blocs.guarantee_rest.retain(|_, until| *until > year);
    }

    /// A strong realm that is friendly with a much weaker one may promise to keep it independent.
    fn offer_guarantees(&mut self) {
        if self.blocs.guarantees.len() >= MOST_GUARANTEES {
            return;
        }
        let year = self.year;
        let realms = self.realms();
        for &patron in &realms {
            if self.civ(patron).knowledge < GUARANTEE_KNOWLEDGE
                || self.civ(patron).overlord != 0
                || self
                    .blocs
                    .guarantees
                    .iter()
                    .filter(|guarantee| guarantee.patron == patron)
                    .count()
                    >= 2
                || !self.dice.blocs.chance(0.01)
            {
                continue;
            }
            let mine = self.power(patron);
            // The weakest friend needs the promise most, and is likeliest to be attacked.
            let client = realms
                .iter()
                .copied()
                .filter(|&client| {
                    client != patron
                        && self.civ(client).overlord == 0
                        && self.power(client) * GUARANTEE_STRENGTH < mine
                        && self
                            .blocs
                            .guarantees
                            .iter()
                            .all(|guarantee| guarantee.client != client)
                        && self
                            .blocs
                            .guarantee_rest
                            .get(&(patron, client))
                            .is_none_or(|&until| year >= until)
                        && self
                            .warmth_between(patron, client)
                            .is_some_and(|warmth| warmth > 0.25)
                        && !matches!(
                            self.status_between(patron, client),
                            status::RIVAL | status::WAR
                        )
                })
                .min_by(|&a, &b| {
                    self.power(a)
                        .partial_cmp(&self.power(b))
                        .expect("power is a number")
                        .then(a.cmp(&b))
                });
            let Some(client) = client else { continue };
            self.make_guarantee(patron, client);
            return;
        }
    }

    fn make_guarantee(&mut self, patron: u16, client: u16) {
        let term = self.dice.blocs.between(GUARANTEE_TERM.0, GUARANTEE_TERM.1);
        let until = self.year + term;
        let (p, c) = (self.civ(patron).name.clone(), self.civ(client).name.clone());
        let text = match self.dice.blocs.below(4) {
            0 => format!("*{p}* promised to keep *{c}* independent."),
            1 => format!("*{p}* guaranteed the borders of *{c}*."),
            2 => format!("*{c}* came under the protection of *{p}*."),
            _ => format!("*{p}* swore to defend *{c}* from conquest."),
        };
        let region = self.civ(client).home;
        let event = self.log_why(
            event::DIPLOMACY,
            &[patron, client],
            region,
            false,
            text,
            0,
            GIVEN_WHY,
        );
        self.blocs.guarantees.push(Guarantee {
            patron,
            client,
            since: self.year,
            until,
            event,
        });
    }

    /// How much guarantees of the defender's independence hold an attacker back. 1 is none.
    pub fn guarantee_deterrence(&self, defender: u16, attacker: u16) -> f64 {
        let mut deterrence = 1.0;
        for guarantee in &self.blocs.guarantees {
            if guarantee.client != defender || guarantee.patron == attacker {
                continue;
            }
            let patron = guarantee.patron;
            if !self.live(patron)
                || !self.guarantor_free(patron, attacker)
                || self.status_between(patron, attacker) == status::WAR
            {
                continue;
            }
            let ratio = self.strength(patron) / self.strength(attacker).max(1.0);
            deterrence *= 1.0 - (0.2 * ratio).min(0.35);
        }
        deterrence.max(0.3)
    }

    /// Whether a guarantor is free to fight a realm: it shares a border with it, and no pact,
    /// truce or promise stands in the way.
    fn guarantor_free(&self, patron: u16, against: u16) -> bool {
        let Some(pact) = self.pacts.get(&pair(patron, against)) else {
            return false;
        };
        pact.border > 0
            && pact.war.is_none()
            && self.year >= pact.truce
            && self.year >= pact.nap_until
            && pact.status != status::ALLIED
    }

    /// A guarantor may step into a war already being fought over its client, if it is free.
    fn defend_guarantees(&mut self) {
        let standing: Vec<(u16, u16, u32)> = self
            .blocs
            .guarantees
            .iter()
            .map(|guarantee| (guarantee.patron, guarantee.client, guarantee.event))
            .collect();
        for (patron, client, event) in standing {
            if !self.live(patron) || !self.live(client) {
                continue;
            }
            let mut enemies: Vec<u16> = self
                .pacts
                .iter()
                .filter_map(|(&(a, b), pact)| {
                    let enemy = if a == client {
                        b
                    } else if b == client {
                        a
                    } else {
                        return None;
                    };
                    let war = pact.war.as_ref()?;
                    (war.attacker != client && self.is_alive(enemy)).then_some(enemy)
                })
                .collect();
            enemies.sort_unstable();
            let Some(&enemy) = enemies
                .iter()
                .find(|&&enemy| self.guarantor_free(patron, enemy))
            else {
                continue;
            };
            let ratio = self.strength(patron) / self.strength(enemy).max(1.0);
            if !self.dice.blocs.chance((0.9 * ratio).clamp(0.25, 0.95)) {
                continue;
            }
            let pact = &self.pacts[&pair(client, enemy)];
            let name = pact
                .war
                .as_ref()
                .map(|war| war.name.clone())
                .unwrap_or_default();
            let focus = pact.focus;
            self.begin_war(patron, enemy, name);
            self.log_guarantee_war(patron, enemy, client, focus, event);
        }
    }

    /// Writes the event of a guarantor going to war for its client.
    fn log_guarantee_war(
        &mut self,
        patron: u16,
        attacker: u16,
        client: u16,
        focus: u16,
        cause: u32,
    ) {
        let (p, c, a) = (
            self.civ(patron).name.clone(),
            self.civ(client).name.clone(),
            self.civ(attacker).name.clone(),
        );
        let text = match self.dice.blocs.below(4) {
            0 => format!("*{p}* joined the war to keep *{c}* independent."),
            1 => format!("*{p}* took up arms for *{c}*, as it had promised."),
            2 => format!("*{p}* fought *{a}* over the independence of *{c}*."),
            _ => format!("*{a}* had to face *{p}* as well, for the sake of *{c}*."),
        };
        self.log_why(
            event::WAR,
            &[patron, attacker, client],
            focus,
            false,
            text,
            cause,
            FIGHT_WHY,
        );
    }

    /// Guarantors of an attacked realm may enter the war, if no pact or truce holds them back.
    pub fn call_guarantors(&mut self, attacker: u16, defender: u16, focus: u16, name: &str) {
        let guarantors: Vec<(u16, u32)> = self
            .blocs
            .guarantees
            .iter()
            .filter(|guarantee| guarantee.client == defender && guarantee.patron != attacker)
            .map(|guarantee| (guarantee.patron, guarantee.event))
            .collect();
        for (patron, event) in guarantors {
            if !self.live(patron) || !self.guarantor_free(patron, attacker) {
                continue;
            }
            let ratio = self.strength(patron) / self.strength(attacker).max(1.0);
            if !self.dice.war.chance((0.9 * ratio).clamp(0.25, 0.95)) {
                continue;
            }
            self.begin_war(patron, attacker, name.to_owned());
            self.log_guarantee_war(patron, attacker, defender, focus, event);
        }
    }

    /// A beaten realm keeps no promises, and no one keeps promises to it.
    pub fn guarantees_after_peace(&mut self, loser: u16) {
        let year = self.year;
        let guarantees = std::mem::take(&mut self.blocs.guarantees);
        for guarantee in guarantees {
            if guarantee.patron == loser || guarantee.client == loser {
                self.blocs
                    .guarantee_rest
                    .insert((guarantee.patron, guarantee.client), year + GUARANTEE_REST);
            } else {
                self.blocs.guarantees.push(guarantee);
            }
        }
    }

    fn keep_grudges_and_puppets(&mut self) {
        let year = self.year;
        let grudges = std::mem::take(&mut self.blocs.grudges);
        for grudge in &grudges {
            if year < grudge.until && self.live(grudge.civ) {
                for &other in &grudge.with {
                    self.nudge(grudge.civ, other, -0.6, 0.04);
                }
            }
        }
        self.blocs.grudges = grudges
            .into_iter()
            .filter(|g| year < g.until && self.live(g.civ))
            .collect();
        let puppets = std::mem::take(&mut self.blocs.puppets);
        for puppet in puppets {
            let lord_ok = self.live(puppet.lord);
            let held = self.live(puppet.civ) && self.civ(puppet.civ).overlord == puppet.lord;
            if held && lord_ok && year < puppet.until {
                self.blocs.puppets.push(puppet);
                continue;
            }
            if held {
                self.civ_mut(puppet.civ).overlord = 0;
                if lord_ok {
                    let (p, l) = (
                        self.civ(puppet.civ).name.clone(),
                        self.civ(puppet.lord).name.clone(),
                    );
                    let text = match self.dice.blocs.below(2) {
                        0 => format!("*{p}* shook off the rule of *{l}*."),
                        _ => format!("*{l}* let *{p}* govern itself again."),
                    };
                    let region = self.civ(puppet.civ).home;
                    self.bloc_say(
                        &[puppet.civ, puppet.lord],
                        region,
                        false,
                        text,
                        "the overlord's hold had lapsed",
                    );
                }
            }
        }
    }

    /// Warmth rises inside blocs, and falls towards giants and between the two camps.
    fn pull_together_and_apart(&mut self) {
        for index in 1..self.blocs.blocs.len() {
            let bloc = &self.blocs.blocs[index];
            if bloc.ended_year.is_some() {
                continue;
            }
            let (members, kind) = (bloc.members.clone(), bloc.kind);
            let giant = self.blocs.plans[index].giant;
            let aim = match kind {
                bloc_kind::COALITION => 0.8,
                bloc_kind::ALLIANCE => 0.7,
                bloc_kind::UNION => 0.8,
                _ => 0.5,
            };
            for (i, &a) in members.iter().enumerate() {
                for &b in &members[i + 1..] {
                    self.nudge(a, b, aim, 0.05);
                    if kind == bloc_kind::UNION {
                        self.keep_union_peace(a, b);
                    }
                }
                if kind == bloc_kind::COALITION {
                    self.nudge(a, giant, -0.7, 0.05);
                }
            }
        }
        let camps = self.blocs.camps;
        if camps[0] != 0 && camps[1] != 0 {
            let sides: Vec<Vec<u16>> = camps
                .iter()
                .map(|&c| self.blocs.blocs[c as usize].members.clone())
                .collect();
            for &a in &sides[0] {
                for &b in &sides[1] {
                    let same_union = self
                        .in_bloc(a, bloc_kind::UNION)
                        .is_some_and(|u| self.blocs.blocs[u].members.contains(&b));
                    if !same_union {
                        self.nudge(a, b, -0.5, 0.03);
                    }
                }
            }
        }
        // Nuclear powers hold each other back.
        let powers = self.blocs.nuclear.clone();
        for (i, &a) in powers.iter().enumerate() {
            for &b in &powers[i + 1..] {
                let year = self.year;
                let calm = self.dice.blocs.chance(0.97);
                if let Some(pact) = self.pacts.get_mut(&pair(a, b))
                    && pact.status != status::WAR
                    && calm
                {
                    pact.truce = pact.truce.max(year + 3);
                }
            }
        }
    }

    fn keep_union_peace(&mut self, a: u16, b: u16) {
        let key = pair(a, b);
        let year = self.year;
        if self.status_between(a, b) == status::WAR {
            self.make_peace(key);
        }
        if let Some(pact) = self.pacts.get_mut(&key) {
            if pact.status == status::RIVAL {
                pact.status = status::NEUTRAL;
                pact.since = year;
            }
            pact.warmth = pact.warmth.max(0.3);
            pact.truce = pact.truce.max(year + 10);
        }
    }

    fn direction_name(&self, a: u16, b: u16) -> (String, String) {
        let (ra, rb) = (self.civ(a).home, self.civ(b).home);
        let (ha, hb) = (
            &self.world.regions[ra as usize],
            &self.world.regions[rb as usize],
        );
        let (dx, dy) = (
            across(f64::from(hb.x), f64::from(ha.x)) as i32,
            i32::from(ha.y) - i32::from(hb.y),
        );
        let (first, second) = if dy.abs() >= dx.abs() {
            (
                if dy < 0 { "Northern" } else { "Southern" },
                if dy < 0 { "Southern" } else { "Northern" },
            )
        } else {
            (
                if dx < 0 { "Western" } else { "Eastern" },
                if dx < 0 { "Eastern" } else { "Western" },
            )
        };
        (first.to_owned(), second.to_owned())
    }

    // ---- Coalitions ----

    fn raise_coalitions(&mut self) {
        if self.blocs.coalitions >= MOST_COALITIONS {
            return;
        }
        let total = (self.owner.len() - 1).max(1) as f64;
        for giant in self.realms() {
            if self.blocs.cool.get(&giant).is_some_and(|&y| y > self.year) {
                continue;
            }
            let neighbors: Vec<u16> = self
                .contacts_of(giant)
                .into_iter()
                .filter(|&n| self.live(n))
                .collect();
            let top = neighbors.iter().map(|&n| self.power(n)).fold(0.0, f64::max);
            let share = f64::from(self.civ(giant).regions) / total;
            let mine = self.power(giant);
            let huge = share > 0.25 || (mine > 2.2 * top && share > 0.06);
            if neighbors.len() < 2 || !huge || !self.dice.blocs.chance(0.35) {
                continue;
            }
            let mut members: Vec<u16> = neighbors
                .into_iter()
                .filter(|&n| {
                    self.in_bloc(n, bloc_kind::COALITION).is_none()
                        && self.power(n) < 0.85 * mine
                        && self.status_between(n, giant) != status::ALLIED
                })
                .collect();
            if members.len() < 2 {
                continue;
            }
            members.sort_by(|&a, &b| {
                self.power(b)
                    .partial_cmp(&self.power(a))
                    .expect("power is a number")
                    .then(a.cmp(&b))
            });
            let wanted = self.dice.blocs.between(2, 6) as usize;
            members.truncate(wanted);
            members.sort_unstable();
            self.form_coalition(giant, members);
            return;
        }
    }

    fn form_coalition(&mut self, giant: u16, members: Vec<u16>) {
        let name_of = self.civ(giant).name.clone();
        let homes = self.homes_of(&members);
        let name = self.namer.special(|rng| {
            let home = rng.pick(&homes).clone();
            match rng.below(8) {
                0 => format!("The Coalition against {name_of}"),
                1 => format!("The League against {name_of}"),
                2 => format!("The Wary Pact of {name_of}'s Neighbors"),
                3 => format!("The {home} Coalition"),
                4 => format!("The Oath of {home}"),
                5 => format!("The Brotherhood of {home}"),
                6 => format!("The Sworn League of {home}"),
                _ => format!("The Shield of {home}"),
            }
        });
        let years = self.dice.blocs.between(20, 80);
        let until = self.year + years;
        self.found(
            bloc_kind::COALITION,
            name.clone(),
            members.clone(),
            Plan { until, giant },
        );
        self.blocs.coalitions += 1;
        self.blocs.cool.insert(giant, until + 25);
        let first = self.civ(members[0]).name.clone();
        let count = members.len();
        let text = match self.dice.blocs.below(3) {
            0 if count == 2 => format!(
                "*{first}* and *{}* joined against *{name_of}*.",
                self.civ(members[1]).name
            ),
            0 => format!(
                "*{first}* and {} others joined against *{name_of}*.",
                count - 1
            ),
            1 => format!("The neighbors of *{name_of}* formed {}.", plain(&name)),
            _ => format!("*{first}* led {count} realms to stand against *{name_of}*."),
        };
        let mut civs = vec![giant];
        civs.extend(members.iter().take(3));
        let region = self.civ(giant).home;
        self.bloc_say(
            &civs,
            region,
            true,
            text,
            "fear of one realm grown too large",
        );
    }

    // ---- Leagues ----

    fn raise_leagues(&mut self) {
        let open = self
            .blocs
            .blocs
            .iter()
            .filter(|b| b.ended_year.is_none() && b.kind == bloc_kind::TRADE_LEAGUE)
            .count();
        if open >= 5 {
            return;
        }
        for founder in self.realms() {
            if self.civ(founder).knowledge < 2.5
                || self.in_bloc(founder, bloc_kind::TRADE_LEAGUE).is_some()
                || !self.dice.blocs.chance(0.2)
            {
                continue;
            }
            let mut friends: Vec<(f64, u16)> = self
                .contacts_of(founder)
                .into_iter()
                .filter(|&n| {
                    self.live(n)
                        && self.civ(n).knowledge >= 2.3
                        && self.in_bloc(n, bloc_kind::TRADE_LEAGUE).is_none()
                        && matches!(
                            self.status_between(founder, n),
                            status::TRADE | status::ALLIED
                        )
                })
                .map(|n| (self.warmth_between(founder, n).unwrap_or(0.0), n))
                .collect();
            if friends.is_empty() {
                continue;
            }
            friends.sort_by(|a, b| {
                b.0.partial_cmp(&a.0)
                    .expect("warmth is a number")
                    .then(a.1.cmp(&b.1))
            });
            friends.truncate(4);
            let mut members = vec![founder];
            members.extend(friends.iter().map(|f| f.1));
            members.sort_unstable();
            let count = NUMBERS[members.len() - 2];
            let homes = self.homes_of(&members);
            let name = self.namer.special(|rng| {
                let home = rng.pick(&homes).clone();
                match rng.below(7) {
                    0 => format!("The League of {count} Ports"),
                    1 => format!("The {home} Trade League"),
                    2 => format!("The {count} Cities Compact"),
                    3 => format!("The Hansa of {home}"),
                    4 => format!("The {home} Exchange"),
                    5 => format!("The Merchants' Bond of {home}"),
                    _ => format!("The {home} Customs League"),
                }
            });
            self.found(
                bloc_kind::TRADE_LEAGUE,
                name.clone(),
                members.clone(),
                Plan { until: 0, giant: 0 },
            );
            let first = self.civ(founder).name.clone();
            let text = match self.dice.blocs.below(3) {
                0 => format!("*{first}* and its partners founded {}.", plain(&name)),
                1 => format!(
                    "Merchants of {} realms formed {}.",
                    count.to_lowercase(),
                    plain(&name)
                ),
                _ => format!("{name} opened its markets, led by *{first}*."),
            };
            let civs: Vec<u16> = members.iter().copied().take(3).collect();
            let region = self.civ(founder).home;
            self.bloc_say(&civs, region, false, text, "merchants wanted open markets");
            return;
        }
    }

    // ---- Alliances ----

    fn raise_alliances(&mut self) {
        if self.furthest < age::INDUSTRIAL {
            return;
        }
        let near_modern = self
            .realms()
            .iter()
            .filter(|&&c| self.civ(c).knowledge >= NEAR_MODERN)
            .count();
        if self.blocs.camps != [0; 2] {
            return;
        }
        if near_modern >= 3 && self.blocs.wars_fought < MOST_WORLD_WARS {
            self.realign();
        }
        if self.blocs.camps == [0; 2] {
            self.raise_local_alliance();
        }
    }

    fn raise_local_alliance(&mut self) {
        for founder in self.realms() {
            if self.civ(founder).knowledge < 4.0
                || self.in_bloc(founder, bloc_kind::ALLIANCE).is_some()
                || !self.dice.blocs.chance(0.25)
            {
                continue;
            }
            let mut friends: Vec<(f64, u16)> = self
                .contacts_of(founder)
                .into_iter()
                .filter(|&n| {
                    self.live(n)
                        && self.civ(n).knowledge >= 3.0
                        && self.in_bloc(n, bloc_kind::ALLIANCE).is_none()
                })
                .filter_map(|n| {
                    let warmth = self.warmth_between(founder, n)?;
                    let allied = self.status_between(founder, n) == status::ALLIED;
                    (allied || warmth > 0.35).then_some((warmth, n))
                })
                .collect();
            if friends.is_empty() {
                continue;
            }
            friends.sort_by(|a, b| {
                b.0.partial_cmp(&a.0)
                    .expect("warmth is a number")
                    .then(a.1.cmp(&b.1))
            });
            friends.truncate(2);
            let mut members = vec![founder];
            members.extend(friends.iter().map(|f| f.1));
            let (north, _) = self.direction_name(founder, members[1]);
            let homes = self.homes_of(&members);
            let name = self.namer.special(|rng| alliance_name(rng, &north, &homes));
            let text = format!(
                "*{}* and its friends signed {}.",
                self.civ(founder).name,
                plain(&name)
            );
            self.found(
                bloc_kind::ALLIANCE,
                name,
                members.clone(),
                Plan { until: 0, giant: 0 },
            );
            let region = self.civ(founder).home;
            self.bloc_say(
                &members,
                region,
                true,
                text,
                "friends who feared the same enemies",
            );
            return;
        }
    }

    fn affinity(&self, civ: u16, leader: u16) -> f64 {
        let (a, b) = (self.civ(civ), self.civ(leader));
        let mut score = self.warmth_between(civ, leader).unwrap_or(0.0);
        if a.culture == b.culture {
            score += 0.25;
        }
        if a.faith != 0 && a.faith == b.faith {
            score += 0.2;
        }
        if self.status_between(civ, leader) == status::ALLIED {
            score += 0.3;
        }
        score
    }

    /// Splits the advanced realms into two camps along the sharpest real enmity.
    fn realign(&mut self) {
        let mut leaders: Vec<u16> = self
            .realms()
            .into_iter()
            .filter(|&c| self.civ(c).knowledge >= 4.3)
            .collect();
        leaders.sort_by(|&a, &b| {
            self.power(b)
                .partial_cmp(&self.power(a))
                .expect("power is a number")
                .then(a.cmp(&b))
        });
        leaders.truncate(6);
        let mut best: Option<(f64, u16, u16)> = None;
        for (i, &a) in leaders.iter().enumerate() {
            for &b in &leaders[i + 1..] {
                let warmth = self.warmth_between(a, b).unwrap_or(0.2);
                if best.is_none_or(|(w, _, _)| warmth < w) {
                    best = Some((warmth, a, b));
                }
            }
        }
        let Some((_, la, lb)) = best else { return };
        let mut rest: Vec<u16> = self
            .realms()
            .into_iter()
            .filter(|&c| c != la && c != lb && self.civ(c).knowledge >= 3.0)
            .collect();
        if rest.len() < 2 {
            return;
        }
        rest.sort_by(|&a, &b| {
            self.power(b)
                .partial_cmp(&self.power(a))
                .expect("power is a number")
                .then(a.cmp(&b))
        });
        let old: Vec<Vec<u16>> = self
            .blocs
            .blocs
            .iter()
            .filter(|b| b.ended_year.is_none() && b.kind == bloc_kind::ALLIANCE)
            .map(|b| b.members.clone())
            .collect();
        let mut camps = [vec![la], vec![lb]];
        for &civ in &rest {
            let mut score = [0.0; 2];
            for k in 0..2 {
                let ties = old
                    .iter()
                    .any(|m| m.contains(&civ) && camps[k].iter().any(|x| m.contains(x)));
                score[k] = self.affinity(civ, camps[k][0])
                    + if ties { 0.5 } else { 0.0 }
                    + self.dice.blocs.range(-0.1, 0.1);
            }
            camps[usize::from(score[1] > score[0])].push(civ);
        }
        // Each camp needs a second member.
        for k in 0..2 {
            if camps[k].len() < 2 {
                let other = 1 - k;
                let moved = camps[other].pop().expect("the other camp is large");
                camps[k].push(moved);
            }
        }
        for index in 1..self.blocs.blocs.len() {
            if self.blocs.blocs[index].ended_year.is_none()
                && self.blocs.blocs[index].kind == bloc_kind::ALLIANCE
            {
                self.end_bloc(index);
            }
        }
        let (first, second) = self.direction_name(la, lb);
        let mut ids = [0u16; 2];
        for (k, dir) in [first, second].into_iter().enumerate() {
            let homes = self.homes_of(&camps[k]);
            let name = self.namer.special(|rng| alliance_name(rng, &dir, &homes));
            ids[k] = self.found(
                bloc_kind::ALLIANCE,
                name,
                camps[k].clone(),
                Plan { until: 0, giant: 0 },
            ) as u16;
        }
        self.blocs.camps = ids;
        let names = ids.map(|id| plain(&self.blocs.blocs[id as usize].name));
        let (a, b) = (self.civ(la).name.clone(), self.civ(lb).name.clone());
        let text = match self.dice.blocs.below(3) {
            0 => format!(
                "The powers chose sides: {} behind *{a}*, {} behind *{b}*.",
                names[0], names[1]
            ),
            1 => format!("*{a}* and *{b}* each gathered allies, and the world split in two."),
            _ => format!(
                "*{a}* gathered {} around it, and *{b}* answered with {}.",
                names[0], names[1]
            ),
        };
        let region = self.civ(la).home;
        let event = self.bloc_say(
            &[la, lb],
            region,
            true,
            text,
            "two great powers competing for the world",
        );
        self.mark_key(la, event);
        self.mark_key(lb, event);
    }

    /// Realms that reach the industrial age later pick a camp.
    fn welcome_to_camps(&mut self) {
        let camps = self.blocs.camps;
        if camps == [0; 2] || self.blocs.war.is_some() {
            return;
        }
        for civ in self.realms() {
            if self.civ(civ).knowledge < 3.0 || self.in_bloc(civ, bloc_kind::ALLIANCE).is_some() {
                continue;
            }
            let leaders = camps.map(|c| self.blocs.blocs[c as usize].members[0]);
            let scores = leaders.map(|l| self.affinity(civ, l));
            let k = usize::from(scores[1] > scores[0]);
            if scores[k] < -0.1 || !self.dice.blocs.chance(0.3) {
                continue;
            }
            self.blocs.blocs[camps[k] as usize].members.push(civ);
            let text = format!(
                "*{}* joined {}, standing with *{}*.",
                self.civ(civ).name,
                plain(&self.blocs.blocs[camps[k] as usize].name),
                self.civ(leaders[k]).name
            );
            let region = self.civ(civ).home;
            self.bloc_say(
                &[civ, leaders[k]],
                region,
                false,
                text,
                "it feared the other camp more",
            );
            return;
        }
    }

    /// Alliances and coalitions can widen a war: when a realm is attacked, partners of its
    /// blocs may join in. Called from `war.rs` right after a declaration.
    pub fn alliance_web(&mut self, attacker: u16, defender: u16, war_name: &str) {
        // World wars already gather their sides, so leave them to `run_world_war`.
        if self.blocs.war.is_some() {
            return;
        }
        // The realm attacked calls on its web first; the attacker's partners come later.
        if self.call_web(defender, attacker, war_name, true) {
            return;
        }
        self.call_web(attacker, defender, war_name, false);
    }

    /// Maybe one partner of `side` joins its war against `foe`. True when one did.
    fn call_web(&mut self, side: u16, foe: u16, war_name: &str, defending: bool) -> bool {
        let year = self.year;
        let candidates: Vec<u16> = self
            .web_members(side)
            .into_iter()
            .filter(|&member| {
                member != foe
                    && self.live(member)
                    && self.civ(member).overlord != foe
                    && !self.in_union_with(member, foe)
                    && self
                        .pacts
                        .get(&pair(member, foe))
                        .is_some_and(|pact| pact.border > 0)
                    && !matches!(
                        self.status_between(member, foe),
                        status::WAR | status::ALLIED
                    )
                    && self
                        .blocs
                        .called
                        .get(&member)
                        .is_none_or(|&until| until <= year)
            })
            .collect();
        if candidates.is_empty() {
            return false;
        }
        // More partners, and warmer ones, make a web likelier to answer.
        let keen = candidates
            .iter()
            .map(|&member| self.affinity(member, side))
            .fold(f64::MIN, f64::max);
        let odds = (0.06 + 0.04 * candidates.len() as f64 + 0.15 * keen.max(0.0))
            .min(if defending { 0.35 } else { 0.2 });
        if !self.dice.blocs.chance(odds) {
            return false;
        }
        // A sworn ally comes first, then the warmest, then the lowest id.
        let pulled = *candidates
            .iter()
            .min_by(|&&a, &&b| {
                let rank = |member: u16| {
                    (
                        u8::from(self.status_between(member, side) != status::ALLIED),
                        -self.affinity(member, side),
                        member,
                    )
                };
                rank(a).partial_cmp(&rank(b)).expect("ranks are numbers")
            })
            .expect("candidates are not empty");
        let sworn = self.status_between(pulled, side) == status::ALLIED;
        self.begin_war(pulled, foe, war_name.to_owned());
        self.civ_mut(pulled).weariness += 0.05;
        self.nudge(pulled, side, 0.85, 0.2);
        let until = year + self.dice.blocs.between(15, 35);
        self.blocs.called.insert(pulled, until);
        let (pn, sn, fn_) = (
            self.civ(pulled).name.clone(),
            self.civ(side).name.clone(),
            self.civ(foe).name.clone(),
        );
        let roll = self.dice.blocs.below(3);
        let text = if defending {
            match (roll, sworn) {
                (0, true) => {
                    format!("*{pn}* honored its alliance and joined *{sn}* against *{fn_}*.")
                }
                (0, false) => format!(
                    "*{pn}* answered the call of *{sn}* and joined the war against *{fn_}*."
                ),
                (1, _) => format!("The web of alliances pulled *{pn}* into war with *{fn_}*."),
                _ => format!("*{pn}* was drawn into the war between *{sn}* and *{fn_}*."),
            }
        } else {
            match roll {
                0 => format!("*{pn}* joined *{sn}* in its war against *{fn_}*."),
                1 => format!("An old pact brought *{pn}* into the war on the side of *{sn}*."),
                _ => format!("*{pn}* took up arms beside *{sn}* against *{fn_}*."),
            }
        };
        let region = self.civ(pulled).home;
        self.log(event::WAR, &[pulled, side, foe], region, false, text);
        true
    }

    /// The members of the alliances and coalitions a realm belongs to, in id order.
    fn web_members(&self, civ: u16) -> Vec<u16> {
        let mut members = Vec::new();
        for bloc in &self.blocs.blocs {
            if bloc.ended_year.is_some()
                || !matches!(bloc.kind, bloc_kind::ALLIANCE | bloc_kind::COALITION)
                || !bloc.members.contains(&civ)
            {
                continue;
            }
            for &member in &bloc.members {
                if !members.contains(&member) {
                    members.push(member);
                }
            }
        }
        members.sort_unstable();
        members
    }

    /// Whether two realms belong to the same union, which keeps them at peace.
    fn in_union_with(&self, a: u16, b: u16) -> bool {
        self.in_bloc(a, bloc_kind::UNION)
            .is_some_and(|union| self.blocs.blocs[union].members.contains(&b))
    }

    // ---- Unions ----
    fn raise_unions(&mut self) {
        let realms: Vec<u16> = self
            .realms()
            .into_iter()
            .filter(|&c| self.civ(c).knowledge >= 6.0)
            .collect();
        if realms.len() < 2 {
            return;
        }
        let mean = realms.iter().map(|&c| self.civ(c).wealth).sum::<f64>() / realms.len() as f64;
        let fit = |h: &History, a: u16, b: u16| {
            let Some(pact) = h.pacts.get(&pair(a, b)) else {
                return false;
            };
            pact.border > 0
                && pact.warmth > 0.4
                && matches!(pact.status, status::TRADE | status::ALLIED)
                && h.in_bloc(a, bloc_kind::ALLIANCE) == h.in_bloc(b, bloc_kind::ALLIANCE)
                && h.civ(a).wealth >= mean
                && h.civ(b).wealth >= mean
        };
        for &a in &realms {
            if let Some(union) = self.in_bloc(a, bloc_kind::UNION) {
                if self.blocs.blocs[union].members.len() >= 7 || !self.dice.blocs.chance(0.3) {
                    continue;
                }
                let joiner = realms
                    .iter()
                    .copied()
                    .find(|&b| self.in_bloc(b, bloc_kind::UNION).is_none() && fit(self, a, b));
                if let Some(b) = joiner {
                    self.blocs.blocs[union].members.push(b);
                    let name = plain(&self.blocs.blocs[union].name);
                    let text = format!("*{}* joined {name}.", self.civ(b).name);
                    let region = self.civ(b).home;
                    self.bloc_say(
                        &[b, a],
                        region,
                        false,
                        text,
                        "close ties of trade and peace",
                    );
                    return;
                }
            }
        }
        for &a in &realms {
            if self.in_bloc(a, bloc_kind::UNION).is_some() || !self.dice.blocs.chance(0.3) {
                continue;
            }
            let partner = self.contacts_of(a).into_iter().find(|&b| {
                realms.contains(&b)
                    && self.in_bloc(b, bloc_kind::UNION).is_none()
                    && fit(self, a, b)
            });
            let Some(b) = partner else { continue };
            let homes = self.homes_of(&[a, b]);
            let name = self.namer.special(|rng| {
                let home = rng.pick(&homes).clone();
                match rng.below(5) {
                    0 => format!("The Union of {home}"),
                    1 => format!("The {home} Concord"),
                    2 => format!("The {home} Commonwealth"),
                    3 => format!("The {home} Community"),
                    _ => format!("The Council of {home}"),
                }
            });
            let (an, bn) = (self.civ(a).name.clone(), self.civ(b).name.clone());
            let text = match self.dice.blocs.below(3) {
                0 => format!(
                    "*{an}* and *{bn}* merged their markets and borders into {}.",
                    plain(&name)
                ),
                1 => format!(
                    "*{an}* and *{bn}* founded {}, and gave up war between them.",
                    plain(&name)
                ),
                _ => format!("{name} was founded by *{an}* and *{bn}*."),
            };
            self.found(
                bloc_kind::UNION,
                name,
                vec![a, b],
                Plan { until: 0, giant: 0 },
            );
            let region = self.civ(a).home;
            self.bloc_say(
                &[a, b],
                region,
                true,
                text,
                "long friendship and shared trade",
            );
            return;
        }
    }

    // ---- World wars ----

    fn run_world_war(&mut self) {
        if self.blocs.war.is_none() {
            self.maybe_start_world_war();
            return;
        }
        let year = self.year;
        let (ends, sides) = {
            let war = self.blocs.war.as_mut().expect("a war is on");
            for side in &mut war.sides {
                side.retain(|&c| self.civs[c as usize].ended.is_none());
            }
            (war.ends, war.sides.clone())
        };
        if year >= ends || sides.iter().any(|s| s.is_empty()) {
            self.end_world_war();
            return;
        }
        let name = self.blocs.war.as_ref().expect("a war is on").name.clone();
        for (k, side) in sides.iter().enumerate() {
            for &a in side {
                self.civ_mut(a).weariness += 0.03;
                for &b in &sides[1 - k] {
                    if k == 0
                        && self
                            .pacts
                            .get(&pair(a, b))
                            .is_some_and(|p| p.border > 0 && p.status != status::WAR)
                        && self.dice.blocs.chance(0.5)
                    {
                        self.fight_in_world_war(a, b, &name);
                    }
                }
            }
        }
        self.bleed_border_regions(&sides);
        let turncoats = self.blocs.war.as_ref().expect("a war is on").turncoats;
        if turncoats < 2 && year < ends - 1 && self.dice.blocs.chance(0.03) {
            self.turn_coat(&sides);
        }
    }

    /// The names of the members' home lands, to name a bloc after.
    fn homes_of(&self, members: &[u16]) -> Vec<String> {
        members
            .iter()
            .map(|&id| self.region_name(self.civ(id).home).to_owned())
            .collect()
    }

    fn fight_in_world_war(&mut self, a: u16, b: u16, name: &str) {
        let same_union = self
            .in_bloc(a, bloc_kind::UNION)
            .is_some_and(|u| self.blocs.blocs[u].members.contains(&b));
        if !same_union {
            self.begin_war(a, b, name.to_owned());
        }
    }

    fn maybe_start_world_war(&mut self) {
        let camps = self.blocs.camps;
        if camps == [0; 2]
            || self.blocs.wars_fought >= MOST_WORLD_WARS
            || self.year < self.blocs.last_war_end + 35
        {
            return;
        }
        let sides: [Vec<u16>; 2] = camps.map(|c| self.blocs.blocs[c as usize].members.clone());
        let mut best: Option<(f64, u16, u16)> = None;
        for &a in &sides[0] {
            for &b in &sides[1] {
                let Some(pact) = self.pacts.get(&pair(a, b)) else {
                    continue;
                };
                if pact.border == 0 || pact.status == status::WAR {
                    continue;
                }
                if best.is_none_or(|(w, _, _)| pact.warmth < w) {
                    best = Some((pact.warmth, a, b));
                }
            }
        }
        let Some((warmth, a, b)) = best else { return };
        let rival = self.status_between(a, b) == status::RIVAL;
        let odds = if rival {
            0.06
        } else if warmth < -0.15 {
            0.02
        } else {
            0.0
        };
        // Each world war makes the next one less likely.
        let sobered = [1.0, 0.25, 0.08][usize::from(self.blocs.wars_fought.min(2))];
        if !self.dice.blocs.chance(odds * sobered) {
            return;
        }
        let (attacker, defender) =
            if self.power(a) * self.civ(a).temper >= self.power(b) * self.civ(b).temper {
                (a, b)
            } else {
                (b, a)
            };
        self.start_world_war(attacker, defender, sides);
    }

    fn start_world_war(&mut self, attacker: u16, defender: u16, sides: [Vec<u16>; 2]) {
        let count = self.blocs.wars_fought;
        let two_pacts = self
            .blocs
            .camps
            .iter()
            .all(|&c| self.blocs.blocs[c as usize].name.contains("Pact"));
        let name = match count {
            0 if two_pacts => "War of Two Pacts".to_owned(),
            0 => ["Great War", "War of the Camps"][self.dice.blocs.below(2) as usize].to_owned(),
            1 => ["Second Great War", "Second World War"][self.dice.blocs.below(2) as usize]
                .to_owned(),
            _ => ["Third Great War", "War of Ashes"][self.dice.blocs.below(2) as usize].to_owned(),
        };
        let years = self.dice.blocs.between(4, 9);
        let year = self.year;
        self.blocs.war = Some(WorldWar {
            name: name.clone(),
            started: year,
            ends: year + years,
            sides: sides.clone(),
            turncoats: 0,
        });
        let (ca, cb) = (
            plain(&self.blocs.blocs[self.blocs.camps[0] as usize].name),
            plain(&self.blocs.blocs[self.blocs.camps[1] as usize].name),
        );
        let (an, dn) = (
            self.civ(attacker).name.clone(),
            self.civ(defender).name.clone(),
        );
        let text = match self.dice.blocs.below(3) {
            0 => format!("The {name}: *{an}* attacked *{dn}*, and {ca} fought {cb}."),
            1 => format!("*{an}* struck *{dn}*, and the {name} swept in {ca} and {cb}."),
            _ => format!("War between *{an}* and *{dn}* grew into the {name}."),
        };
        let region = self.civ(attacker).home;
        let epoch = self.log(event::WAR, &[attacker, defender], region, true, text);
        self.set_last_why(0, "a war between two camps of allies");
        self.mark_epoch(epoch);
        self.mark_key(attacker, epoch);
        self.mark_key(defender, epoch);
        let mut told = 0;
        for &a in &sides[0] {
            for &b in &sides[1] {
                let (x, y) = (a, b);
                let fights = self
                    .pacts
                    .get(&pair(x, y))
                    .is_some_and(|p| p.border > 0 && p.status != status::WAR);
                if fights {
                    self.fight_in_world_war(x, y, &name);
                } else if told < 4
                    && x != attacker
                    && y != defender
                    && self.status_between(x, y) != status::WAR
                {
                    told += 1;
                    let (xn, yn) = (self.civ(x).name.clone(), self.civ(y).name.clone());
                    let text = match self.dice.blocs.below(3) {
                        0 => format!("*{xn}* declared war on *{yn}* in solidarity."),
                        1 => format!("*{xn}* sent its armies against *{yn}* in the {name}."),
                        _ => format!("*{xn}* and *{yn}* took opposite sides in the {name}."),
                    };
                    self.log(event::WAR, &[x, y], self.civ(x).home, false, text);
                    self.set_last_why(0, "its allies were already at war");
                }
            }
        }
        // The opening attack always stands, even between unlikely pairs.
        if self.status_between(attacker, defender) != status::WAR
            && self
                .pacts
                .get(&pair(attacker, defender))
                .is_some_and(|p| p.border > 0)
        {
            self.begin_war(attacker, defender, name);
        }
    }

    /// Fighting costs the land between the two camps a few percent of its people a year.
    fn bleed_border_regions(&mut self, sides: &[Vec<u16>; 2]) {
        for region in 1..self.owner.len() {
            let owner = self.owner[region];
            let Some(k) = sides.iter().position(|s| s.contains(&owner)) else {
                continue;
            };
            let contested = self.world.regions[region]
                .neighbors
                .iter()
                .any(|&n| sides[1 - k].contains(&self.owner[n as usize]));
            if contested {
                let loss = self.dice.blocs.range(0.015, 0.045);
                self.people[region] *= 1.0 - loss;
                self.ruin[region] = (self.ruin[region] + 0.05).min(0.7);
            }
        }
    }

    /// A member walks out of the war: it makes its own peace, or changes sides.
    fn turn_coat(&mut self, sides: &[Vec<u16>; 2]) {
        let k = self.dice.blocs.below(2) as usize;
        if sides[k].len() < 3 {
            return;
        }
        let pick = 1 + self.dice.blocs.below(sides[k].len() as u32 - 1) as usize;
        let civ = sides[k][pick];
        let others: Vec<u16> = sides[k].iter().copied().filter(|&c| c != civ).collect();
        let foes = sides[1 - k].clone();
        for &foe in &foes {
            let key = pair(civ, foe);
            if self.pacts.get(&key).is_some_and(|p| p.war.is_some()) {
                self.make_peace(key);
            }
        }
        let camp = self.blocs.camps[k] as usize;
        self.blocs.blocs[camp].members.retain(|&c| c != civ);
        let switch = self.dice.blocs.chance(0.5);
        let name = self.blocs.war.as_ref().expect("a war is on").name.clone();
        let (cn, lead) = (self.civ(civ).name.clone(), self.civ(others[0]).name.clone());
        let until = self.year + self.dice.blocs.between(40, 80);
        let war = self.blocs.war.as_mut().expect("a war is on");
        war.turncoats += 1;
        war.sides[k].retain(|&c| c != civ);
        let text = if switch {
            war.sides[1 - k].push(civ);
            let to = self.blocs.camps[1 - k] as usize;
            self.blocs.blocs[to].members.push(civ);
            format!("*{cn}* betrayed *{lead}* and changed sides in the {name}.")
        } else {
            format!("*{cn}* left *{lead}* in the {name} and made a separate peace.")
        };
        self.blocs.grudges.push(Grudge {
            civ,
            with: others,
            until,
        });
        if switch {
            for &old in &sides[k] {
                self.fight_in_world_war(civ, old, &name);
            }
        }
        let region = self.civ(civ).home;
        let event = self.log(event::WAR, &[civ, sides[k][0]], region, true, text);
        self.set_last_why(
            0,
            if switch {
                "the war turned against its side"
            } else {
                "it was tired of a war not its own"
            },
        );
        self.mark_key(civ, event);
    }

    fn end_world_war(&mut self) {
        let war = self.blocs.war.take().expect("a war is on");
        let mut score = [0i64; 2];
        let mut fronts = Vec::new();
        for a_side in &war.sides[0] {
            for b in &war.sides[1] {
                let key = pair(*a_side, *b);
                let Some(pact) = self.pacts.get(&key) else {
                    continue;
                };
                if let Some(fight) = &pact.war {
                    let (lo, hi) = (i64::from(fight.taken[0]), i64::from(fight.taken[1]));
                    let (a_gain, b_gain) = if key.0 == *a_side { (lo, hi) } else { (hi, lo) };
                    score[0] += a_gain;
                    score[1] += b_gain;
                    fronts.push(key);
                }
            }
        }
        for key in fronts {
            self.make_peace(key);
        }
        self.blocs.wars_fought += 1;
        self.blocs.last_war_end = self.year;
        // A whole side can be wiped out before anyone signs a peace.
        let gone = [0, 1].map(|side: usize| war.sides[side].is_empty());
        if gone != [false; 2] {
            let Some(&lead) = war.sides.iter().flatten().next() else {
                return;
            };
            let name = self.civ(lead).name.clone();
            let text = match self.dice.blocs.below(2) {
                0 => format!(
                    "The {} ended with no enemy left to sign a peace with *{name}*.",
                    war.name
                ),
                _ => format!(
                    "Every foe of *{name}* had fallen, and the {} was over.",
                    war.name
                ),
            };
            let region = self.civ(lead).home;
            self.log(event::WAR, &[lead], region, true, text);
            self.set_last_why(0, "no enemy was left standing");
            return;
        }
        let winner = if score[0] == score[1] {
            usize::from(self.dice.blocs.chance(0.5))
        } else {
            usize::from(score[1] > score[0])
        };
        let (winners, losers) = (&war.sides[winner], &war.sides[1 - winner]);
        let (lead_w, lead_l) = (winners[0], losers[0]);
        let place = self.region_name(self.civ(lead_w).home).to_owned();
        let (w, l) = (self.civ(lead_w).name.clone(), self.civ(lead_l).name.clone());
        let mut text = match self.dice.blocs.below(3) {
            0 => format!(
                "Envoys met at {place} and ended the {}, with *{w}* on top.",
                war.name
            ),
            1 => format!(
                "The peace of {place} closed the {}, and *{l}* paid for it.",
                war.name
            ),
            _ => format!(
                "At the {place} conference, *{w}* and *{l}* ended the {}.",
                war.name
            ),
        };
        if text.chars().count() > 120 {
            text = format!("Envoys ended the {} with *{w}* on top.", war.name);
        }
        if text.chars().count() > 120 {
            text = "Envoys met and ended the war.".to_owned();
        }
        let region = self.civ(lead_w).home;
        self.log(event::WAR, &[lead_w, lead_l], region, true, text);
        self.set_last_why(0, "years of war had worn both camps down");
        self.make_puppets(winners, losers);
        // The fighting leaves bitterness, but also tired people.
        for &a in &war.sides[0] {
            for &b in &war.sides[1] {
                self.nudge(a, b, -0.1, 0.5);
            }
        }
    }

    fn make_puppets(&mut self, winners: &[u16], losers: &[u16]) {
        let mut weak: Vec<u16> = losers.iter().skip(1).copied().collect();
        weak.sort_by(|&a, &b| {
            self.power(a)
                .partial_cmp(&self.power(b))
                .expect("power is a number")
                .then(a.cmp(&b))
        });
        let mut made = 0;
        for civ in weak {
            let lord = winners
                .iter()
                .copied()
                .filter(|&w| self.live(w) && self.civ(w).overlord == 0)
                .max_by(|&a, &b| {
                    self.power(a)
                        .partial_cmp(&self.power(b))
                        .expect("power is a number")
                        .then(b.cmp(&a))
                });
            let Some(lord) = lord else { return };
            let owns_colonies = self.alive.iter().any(|&c| self.civ(c).overlord == civ);
            let is_lord = self
                .blocs
                .puppets
                .iter()
                .any(|p| p.lord == civ || p.civ == lord);
            if made >= 2
                || self.civ(civ).overlord != 0
                || owns_colonies
                || is_lord
                || !self.live(civ)
            {
                continue;
            }
            if !self.dice.blocs.chance(0.6) {
                continue;
            }
            made += 1;
            self.civ_mut(civ).overlord = lord;
            let until = self.year + self.dice.blocs.between(30, 60);
            self.blocs.puppets.push(Puppet { civ, lord, until });
            let (p, l) = (self.civ(civ).name.clone(), self.civ(lord).name.clone());
            let text = match self.dice.blocs.below(3) {
                0 => format!("Beaten, *{p}* became a puppet of *{l}*."),
                1 => format!("*{l}* made *{p}* a dependent state."),
                _ => format!("*{p}* kept its throne only by bowing to *{l}*."),
            };
            let region = self.civ(civ).home;
            self.bloc_say(&[civ, lord], region, false, text, "it lost the great war");
        }
    }

    // ---- Nuclear weapons ----

    fn build_nuclear_weapons(&mut self) {
        for civ in self.realms() {
            if self.civ(civ).knowledge < NUCLEAR || self.blocs.nuclear.contains(&civ) {
                continue;
            }
            let pressure = self
                .blocs
                .nuclear
                .iter()
                .any(|&p| p != civ && self.pacts.contains_key(&pair(p, civ)));
            let odds = if pressure { 0.12 } else { 0.04 };
            if !self.dice.blocs.chance(odds) {
                continue;
            }
            self.blocs.nuclear.push(civ);
            self.blocs.nuclear.sort_unstable();
            let name = self.civ(civ).name.clone();
            let first = self.blocs.nuclear.len() == 1;
            let text = if first {
                match self.dice.blocs.below(3) {
                    0 => format!("*{name}* set off the first nuclear weapon."),
                    1 => format!("A nuclear test in *{name}* showed the world a new weapon."),
                    _ => format!("*{name}* built the first nuclear bomb."),
                }
            } else {
                match self.dice.blocs.below(3) {
                    0 => format!("*{name}* tested its own nuclear weapon."),
                    1 => format!("*{name}* joined the nuclear powers."),
                    _ => format!("*{name}* now held the bomb as well."),
                }
            };
            let region = self.civ(civ).home;
            let event = self.log(event::WAR, &[civ], region, first, text);
            self.set_last_why(
                0,
                if first {
                    "new physics made the bomb possible"
                } else {
                    "a race to match its rivals' arms"
                },
            );
            if first {
                self.mark_epoch(event);
            }
            return;
        }
    }

    fn consider_strike(&mut self) {
        let blocs = &self.blocs;
        if !blocs.fated || blocs.strikes >= MOST_STRIKES || self.year < blocs.last_strike + 3 {
            return;
        }
        let banned = if self.blocs.treaties > 0 { 0.15 } else { 1.0 };
        let base = if self.blocs.strikes == 0 { 0.05 } else { 0.2 };
        for attacker in self.blocs.nuclear.clone() {
            if !self.live(attacker) {
                continue;
            }
            for target in self.contacts_of(attacker) {
                if self.status_between(attacker, target) != status::WAR || !self.live(target) {
                    continue;
                }
                let shield = if self.blocs.nuclear.contains(&target) {
                    0.1
                } else {
                    1.0
                };
                if self
                    .dice
                    .blocs
                    .chance(base * banned * shield * self.hotline_factor(attacker, target))
                {
                    self.nuclear_strike(attacker, target);
                    return;
                }
            }
        }
    }

    fn nuclear_strike(&mut self, attacker: u16, target: u16) {
        let capital_region = self.settlements[self.civ(target).capital as usize].region;
        let mut best: Option<(f64, u16)> = None;
        for region in self.regions_of(target) {
            let town = self.settled[region as usize];
            if town == 0 || region == capital_region {
                continue;
            }
            let people = self.people[region as usize];
            if best.is_none_or(|(most, _)| people > most) {
                best = Some((people, region));
            }
        }
        let Some((_, region)) = best else { return };
        let place = self.settlements[self.settled[region as usize] as usize]
            .name
            .clone();
        let share = self.dice.blocs.range(0.6, 0.9);
        self.people[region as usize] *= 1.0 - share;
        self.ruin[region as usize] = 0.8;
        let year = self.year;
        let years = self.dice.blocs.between(60, 150);
        self.blocs.fallout.push(Fallout {
            region,
            until: year + years,
            core: true,
        });
        for near in self.world.regions[region as usize].neighbors.clone() {
            let loss = self.dice.blocs.range(0.03, 0.1);
            self.people[near as usize] *= 1.0 - loss;
            self.ruin[near as usize] = self.ruin[near as usize].max(0.35);
            let years = self.dice.blocs.between(40, 100);
            self.blocs.fallout.push(Fallout {
                region: near,
                until: year + years,
                core: false,
            });
            self.set_state(near, land_state::FALLOUT, true);
        }
        self.set_state(region, land_state::FALLOUT, true);
        self.refresh_fallout_food();
        self.add_site(
            site_kind::CRATER,
            target,
            region,
            format!("The {place} Crater"),
        );
        let (a, t) = (
            self.civ(attacker).name.clone(),
            self.civ(target).name.clone(),
        );
        let text = match self.dice.blocs.below(3) {
            0 => format!("*{a}* destroyed *{place}* with a nuclear weapon."),
            1 => format!("A bomb from *{a}* wiped out *{place}* in *{t}*."),
            _ => format!("*{place}* of *{t}* vanished under a nuclear blast from *{a}*."),
        };
        let first = self.blocs.strikes == 0;
        let event = self.log(event::WAR, &[attacker, target], region, true, text);
        self.set_last_why(0, "a war between powers armed with the bomb");
        if first {
            self.mark_epoch(event);
        }
        self.mark_key(target, event);
        self.mark_key(attacker, event);
        self.civ_mut(target).stability = (self.civ(target).stability - 0.12).max(0.0);
        self.blocs.strikes += 1;
        self.blocs.last_strike = year;
        if self.blocs.treaty_at == 0 && self.blocs.treaties < 2 {
            self.blocs.treaty_at = year + self.dice.blocs.between(6, 20);
        }
        if self.dice.blocs.chance(0.6)
            && self
                .pacts
                .get(&pair(attacker, target))
                .is_some_and(|p| p.war.is_some())
        {
            self.make_peace(pair(attacker, target));
        }
    }

    fn keep_arms_treaties(&mut self) {
        if self.blocs.treaty_at == 0 && self.blocs.treaties == 0 && self.blocs.nuclear.len() >= 3 {
            self.blocs.treaty_at = self.year + self.dice.blocs.between(5, 25);
        }
        if self.blocs.treaty_at == 0 || self.year < self.blocs.treaty_at {
            return;
        }
        self.blocs.treaty_at = 0;
        self.blocs.treaties += 1;
        let signers: Vec<u16> = self
            .blocs
            .nuclear
            .iter()
            .copied()
            .filter(|&c| self.live(c))
            .take(4)
            .collect();
        let Some(&first) = signers.first() else {
            return;
        };
        let names: Vec<String> = signers
            .iter()
            .map(|&c| format!("*{}*", self.civ(c).name))
            .collect();
        let list = match names.split_last() {
            Some((last, rest)) if !rest.is_empty() => format!("{} and {last}", rest.join(", ")),
            _ => names.join(""),
        };
        let mut text = match (self.blocs.treaties, self.dice.blocs.below(2)) {
            (1, 0) => format!("{list} signed a treaty to ban nuclear weapons."),
            (1, _) => format!("{list} agreed to stop testing and spreading nuclear arms."),
            (_, 0) => format!("{list} renewed the ban on nuclear weapons."),
            _ => format!("{list} signed a second treaty to limit nuclear arms."),
        };
        if text.chars().count() > 120 {
            text = format!("{} and others signed a nuclear arms treaty.", names[0]);
        }
        if text.chars().count() > 120 {
            text = "The nuclear powers signed an arms treaty.".to_owned();
        }
        let region = self.civ(first).home;
        self.bloc_say(
            &signers,
            region,
            true,
            text,
            "fear of a war no one would survive",
        );
    }

    fn refresh_fallout_food(&mut self) {
        let mut food = BTreeMap::new();
        for entry in &self.blocs.fallout {
            let level = if entry.core { 0.2 } else { 0.7 };
            let slot = food.entry(entry.region).or_insert(1.0f64);
            *slot = slot.min(level);
        }
        self.blocs.food = food;
    }

    fn clear_fallout(&mut self) {
        let year = self.year;
        if self.blocs.fallout.iter().all(|f| f.until > year) {
            return;
        }
        let gone: Vec<u16> = self
            .blocs
            .fallout
            .iter()
            .filter(|f| f.until <= year)
            .map(|f| f.region)
            .collect();
        self.blocs.fallout.retain(|f| f.until > year);
        for region in gone {
            if !self.blocs.fallout.iter().any(|f| f.region == region) {
                self.set_state(region, land_state::FALLOUT, false);
            }
        }
        self.refresh_fallout_food();
    }
}
