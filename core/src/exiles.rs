//! Exiled heirs. When a royal house falls, one of its grown kin may flee to a foreign court.
//! Years later that court may march on the conqueror to put the heir back on the throne, and
//! if the old seat is won, the fallen realm rises again under its protector.

use crate::{
    contract::{event, stage, status},
    diplomacy::pair,
    hash::StateHasher,
    history::{Civ, History, pair_key, trace},
    rng::Rng,
};

/// At most this many heirs wait in exile at once, so the story is not crowded with them.
const MOST_EXILES: usize = 6;
/// Years an heir waits before a host may march for them, and the most they will wait.
const FIRST_TRY: i32 = 5;
const GIVE_UP: i32 = 60;
/// How far from the lost seat a court may be and still take the heir in.
const HOST_REACH: f64 = 220.0;

pub struct Exile {
    pub person: u32,
    /// The fallen realm, its name and its house.
    pub from: u16,
    pub name: String,
    pub house: String,
    pub since: i32,
    /// Who holds the old seat, and where the seat was.
    pub holder: u16,
    pub seat: u16,
    /// The court that took the heir in.
    pub host: u16,
    pub fled: i32,
    pub fled_event: u32,
    /// Year the host marched, or 0.
    pub marched: i32,
    pub march_event: u32,
    /// Regions the host and the holder have taken from each other in the war of return.
    pub taken: [u32; 2],
}

#[derive(Default)]
pub struct ExileState {
    pub exiles: Vec<Exile>,
    /// Realms restored by returning heirs.
    pub restored: u32,
}

impl ExileState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        hasher.u32(self.exiles.len() as u32);
        for e in &self.exiles {
            hasher.u32(e.person);
            hasher.u16(e.from);
            hasher.str(&e.name);
            hasher.str(&e.house);
            hasher.i32(e.since);
            hasher.u16(e.holder);
            hasher.u16(e.seat);
            hasher.u16(e.host);
            hasher.i32(e.fled);
            hasher.u32(e.fled_event);
            hasher.i32(e.marched);
            hasher.u32(e.march_event);
            hasher.u32(e.taken[0]);
            hasher.u32(e.taken[1]);
        }
        hasher.u32(self.restored);
    }
}

fn pick<'a>(dice: &mut Rng, texts: &'a [String]) -> &'a str {
    let first = dice.below(texts.len() as u32) as usize;
    (0..texts.len())
        .map(|i| &texts[(first + i) % texts.len()])
        .find(|text| text.chars().count() <= 120)
        .unwrap_or(&texts[first])
}

impl History {
    /// Called when a fallen house's last kin are about to be forgotten. Returns the one who
    /// fled abroad, if anyone did; the rest are forgotten as before.
    pub(crate) fn send_into_exile(
        &mut self,
        kin: &[u32],
        fallen: u16,
        house: &str,
        since: i32,
    ) -> Option<u32> {
        if self.exiles.exiles.len() >= MOST_EXILES || kin.is_empty() {
            return None;
        }
        let year = self.year;
        let heir = kin
            .iter()
            .copied()
            .filter(|&k| {
                let p = self.person(k);
                p.died_year.is_none() && (16..=55).contains(&(year - p.born_year))
            })
            .min_by_key(|&k| (self.person(k).born_year, k))?;
        let seat = self.civ(fallen).home;
        let holder = self.owner[seat as usize];
        if holder == 0 || !self.is_alive(holder) || self.civ(holder).stage == stage::TRIBE {
            return None;
        }
        let host = self
            .realms()
            .into_iter()
            .filter(|&c| {
                c != holder
                    && c != fallen
                    && self.distance(self.civ(c).home, seat) <= HOST_REACH
                    && self
                        .pacts
                        .get(&pair(c, holder))
                        .is_some_and(|p| p.status != status::ALLIED)
            })
            .max_by(|&a, &b| {
                self.strength(a)
                    .total_cmp(&self.strength(b))
                    .then(b.cmp(&a))
            })?;
        if !self.dice.exiles.chance(0.5) {
            return None;
        }
        let name = self.civ(fallen).name.clone();
        let host_home = self.civ(host).home;
        let person = self.person_mut(heir);
        person.civ = host;
        person.region = host_home;
        person.note = format!("heir of fallen {name}");
        let (p, h) = (self.full_name(heir), self.civ(host).name.clone());
        let texts = [
            format!("*{p}*, heir of fallen *{name}*, fled to the court of *{h}*."),
            format!("The last heir of *{name}*, *{p}*, found shelter in *{h}*."),
            format!("*{h}* took in *{p}*, the exiled heir of *{name}*."),
        ];
        let text = pick(&mut self.dice.exiles, &texts).to_owned();
        let cause = self.trace_of(trace::FALL, u32::from(fallen), 10);
        let event = self.log_why(
            event::POLITICS,
            &[host, holder],
            host_home,
            false,
            text,
            cause,
            "the realm of their house had fallen",
        );
        self.exiles.exiles.push(Exile {
            person: heir,
            from: fallen,
            name,
            house: house.to_owned(),
            since,
            holder,
            seat,
            host,
            fled: year,
            fled_event: event,
            marched: 0,
            march_event: 0,
            taken: [0, 0],
        });
        Some(heir)
    }

    /// Runs every year: heirs wait, hosts march, and some realms rise again.
    pub fn follow_exiles(&mut self) {
        let exiles = std::mem::take(&mut self.exiles.exiles);
        for exile in exiles {
            if let Some(exile) = self.wait_in_exile(exile) {
                self.exiles.exiles.push(exile);
            }
        }
    }

    /// One year of one exile. Returns it if the story goes on.
    fn wait_in_exile(&mut self, e: Exile) -> Option<Exile> {
        let year = self.year;
        let (p, place) = (
            self.full_name(e.person),
            self.region_name(e.seat).to_owned(),
        );
        if self.person(e.person).died_year.is_some() {
            if e.marched == 0 && year - e.fled >= 8 && self.is_alive(e.host) {
                let h = self.civ(e.host).name.clone();
                let texts = [
                    format!("*{p}* died in exile at the court of *{h}*, far from {place}."),
                    format!("The exiled *{p}* died in *{h}* and never saw {place} again."),
                ];
                let text = pick(&mut self.dice.exiles, &texts).to_owned();
                let home = self.civ(e.host).home;
                self.log_why(
                    event::POLITICS,
                    &[e.host],
                    home,
                    false,
                    text,
                    e.fled_event,
                    "a life spent waiting to go home",
                );
            }
            return None;
        }
        if !self.is_alive(e.host) {
            return None;
        }
        if e.marched == 0 {
            self.plan_return(e)
        } else {
            self.end_return(e, &p, &place)
        }
    }

    fn plan_return(&mut self, mut e: Exile) -> Option<Exile> {
        let year = self.year;
        let holder = self.owner[e.seat as usize];
        if holder == 0 || holder == e.host || !self.is_alive(holder) {
            return None;
        }
        e.holder = holder;
        if year - e.fled > GIVE_UP {
            return None;
        }
        if year - e.fled < FIRST_TRY {
            return Some(e);
        }
        let host_at_war = self
            .pacts
            .iter()
            .any(|(&(a, b), pact)| (a == e.host || b == e.host) && pact.status == status::WAR);
        let ready = self.pacts.get(&pair(e.host, holder)).is_some_and(|pact| {
            pact.border > 0
                && pact.truce <= year
                && !matches!(pact.status, status::WAR | status::ALLIED)
        });
        // A host busy with another war still marches if it is much the stronger.
        let (ours, theirs) = (self.strength(e.host), self.strength(holder));
        if (host_at_war && ours < 1.3 * theirs)
            || !ready
            || ours < 0.8 * theirs
            || !self.dice.exiles.chance(0.08)
        {
            return Some(e);
        }
        let (p, place) = (
            self.full_name(e.person),
            self.region_name(e.seat).to_owned(),
        );
        let (h, t, old) = (
            self.civ(e.host).name.clone(),
            self.civ(holder).name.clone(),
            e.name.clone(),
        );
        let war = crate::war::fit("War for the Throne of ", &old);
        self.begin_war(e.host, holder, war);
        let texts = [
            format!("*{h}* marched on *{t}* to put *{p}* back on the throne of *{old}*."),
            format!(
                "With the armies of *{h}* behind them, the exiled *{p}* came back to claim {place}."
            ),
            format!("*{p}*, heir of fallen *{old}*, returned at the head of a host from *{h}*."),
        ];
        let text = pick(&mut self.dice.exiles, &texts).to_owned();
        let major = self.civ(e.host).stage.min(self.civ(holder).stage) >= stage::KINGDOM;
        let event = self.log_why(
            event::WAR,
            &[e.host, holder],
            e.seat,
            major,
            text,
            e.fled_event,
            "to put the exiled heir back on the throne",
        );
        self.trace_set(trace::WAR, pair_key(e.host, holder), event);
        e.marched = year;
        e.march_event = event;
        Some(e)
    }

    fn end_return(&mut self, mut e: Exile, p: &str, place: &str) -> Option<Exile> {
        let year = self.year;
        let key = pair(e.host, e.holder);
        if let Some(war) = self.pacts.get(&key).and_then(|pact| pact.war.as_ref()) {
            // The war of return is still on: keep count of who is winning it.
            let host_first = key.0 == e.host;
            e.taken = if host_first {
                war.taken
            } else {
                [war.taken[1], war.taken[0]]
            };
            return (year - e.marched <= 40).then_some(e);
        }
        let h = self.civ(e.host).name.clone();
        let town = self.settled[e.seat as usize];
        let room = self.realms().len() + 1 < self.most_civs();
        let owner = self.owner[e.seat as usize];
        let holder_seat = self.settlements[self.civ(e.holder).capital as usize].region;
        let holder_keeps =
            owner != e.holder || (self.civ(e.holder).regions >= 3 && holder_seat != e.seat);
        let won = e.taken[0] > e.taken[1] || owner == e.host;
        if won && town != 0 && room && holder_keeps && (owner == e.host || owner == e.holder) {
            self.restore(&e, town);
            return None;
        }
        let texts = [
            format!("The war to restore *{p}* failed, and *{h}* gave up the claim to {place}."),
            format!("*{h}* could not win back {place} for *{p}*, and the exile went on."),
        ];
        let text = pick(&mut self.dice.exiles, &texts).to_owned();
        let home = self.civ(e.host).home;
        self.log_why(
            event::WAR,
            &[e.host],
            home,
            false,
            text,
            e.march_event,
            "the armies of the return were beaten",
        );
        None
    }

    /// The heir is crowned at the old seat, and the realm rises again under its protector.
    fn restore(&mut self, e: &Exile, town: u16) {
        let host = e.host;
        let capital_of = |h: &Self, c: u16| h.settlements[h.civ(c).capital as usize].region;
        let capitals = [capital_of(self, host), capital_of(self, e.holder)];
        let mut land = vec![e.seat];
        for &n in &self.world.regions[e.seat as usize].neighbors {
            if self.owner[n as usize] == host && !capitals.contains(&n) && land.len() < 6 {
                land.push(n);
            }
        }
        let culture = self.world.regions[e.seat as usize].culture;
        let taken = self.alive.iter().any(|&c| self.civ(c).name == e.name);
        let name = if taken {
            self.namer.people(culture)
        } else {
            e.name.clone()
        };
        let mut civ = Civ::new_tribe(name, culture, e.seat, self.year, &mut self.dice.exiles);
        let old = self.civ(host);
        civ.knowledge = old.knowledge * 0.95;
        civ.stage = if land.len() >= 4 {
            stage::KINGDOM
        } else {
            stage::CHIEFDOM
        };
        civ.faith = old.faith;
        civ.folk = self.folk_of[e.seat as usize];
        civ.path = old.path;
        civ.wealth = old.wealth * 0.5;
        civ.capital = town;
        civ.stability = 0.6;
        // The protector holds the new crown, or its own lord does: overlords never form chains.
        let lord = match self.civ(host).overlord {
            0 => host,
            above => above,
        };
        civ.overlord = lord;
        civ.color = self.choose_color(e.seat);
        let child = self.add_civ(civ);
        // Kept with the other puppets, so the bond ends on time or when the lord falls.
        let until = self.year + self.dice.exiles.between(30, 60);
        self.blocs.puppets.push(crate::blocs::Puppet {
            civ: child,
            lord,
            until,
        });
        self.skip_known_discoveries(child);
        for &region in &land {
            self.give(region, child);
        }
        let person = self.person_mut(e.person);
        person.civ = child;
        person.region = e.seat;
        self.promise_throne(child, e.person, &e.house, e.since);
        self.exiles.restored += 1;
        let (p, h, new) = (
            self.full_name(e.person),
            self.civ(host).name.clone(),
            self.civ(child).name.clone(),
        );
        let place = self.settlements[town as usize].name.clone();
        let texts = [
            format!(
                "*{p}* was crowned at *{place}*, and *{new}* rose again under the shield of *{h}*."
            ),
            format!("The exile was over: *{p}* ruled *{new}* from *{place}*, a friend of *{h}*."),
            format!("*{new}* lived again, with *{p}* on its throne and *{h}* behind it."),
        ];
        let text = pick(&mut self.dice.exiles, &texts).to_owned();
        let event = self.log_why(
            event::FOUNDING,
            &[child, host],
            e.seat,
            true,
            text,
            e.march_event,
            "the war of return was won",
        );
        self.mark_key(child, event);
    }
}
