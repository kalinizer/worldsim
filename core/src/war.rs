//! Wars start, move borders and end.

use std::collections::BTreeMap;

use crate::{
    contract::{age, biome, event, size, stage, status},
    diplomacy::{War, pair},
    history::{History, pair_key, trace},
    warfare::{Fields, Line},
};

impl History {
    pub fn fight_wars(&mut self) {
        for id in self.realms() {
            let civ = self.civ_mut(id);
            civ.weariness = (civ.weariness - 0.025).max(0.0);
        }
        self.fronts.clear();
        let pairs: Vec<(u16, u16)> = self.pacts.keys().copied().collect();
        for key in pairs {
            // Either side may have fallen to someone else earlier this year.
            let Some(pact) = self.pacts.get(&key) else {
                continue;
            };
            if pact.status == status::WAR {
                self.campaign(key);
            } else {
                self.consider_war(key);
            }
        }
        // Realms that fell this year leave their blocs at once.
        self.prune_blocs();
    }

    /// Fighting strength of a whole realm.
    pub fn strength(&self, id: u16) -> f64 {
        let civ = self.civ(id);
        let arms = (1.0 + 0.75 * civ.knowledge) * self.effect(id).arms;
        // Bigger realms field more men, but cannot bring them all to one border.
        libm::pow(civ.population.max(1.0), 0.75) * arms * (0.45 + 0.75 * civ.stability) * civ.vigor
            / (1.0 + civ.weariness)
    }

    fn consider_war(&mut self, key: (u16, u16)) {
        let pact = &self.pacts[&key];
        if pact.ceasefire && self.year >= pact.truce {
            // The ceasefire held long enough to become a peace.
            self.pacts.get_mut(&key).unwrap().ceasefire = false;
        } else if pact.ceasefire && pact.border > 0 && pact.status == status::RIVAL {
            // 0663: between rivals a ceasefire can break before the truce is out.
            if self.dice.war.chance(0.02) {
                self.break_ceasefire(key);
            }
            return;
        }
        let pact = &self.pacts[&key];
        if pact.border == 0
            || self.year < pact.truce
            || matches!(pact.status, status::ALLIED | status::TRADE)
        {
            return;
        }
        let rival = pact.status == status::RIVAL;
        let (a, b) = (self.strength(key.0), self.strength(key.1));
        let (attacker, defender, edge) = if a * self.civ(key.0).temper > b * self.civ(key.1).temper
        {
            (key.0, key.1, a / b)
        } else {
            (key.1, key.0, b / a)
        };
        // Friends of the defender count too.
        let theirs = self.strength(defender);
        let edge = edge * theirs / (theirs + self.help_for(defender, attacker));
        let civ = self.civ(attacker);
        if edge < 0.9 || civ.stability < 0.4 || civ.weariness > 0.5 {
            return;
        }
        let temper = (civ.temper + self.effect(attacker).temper).clamp(0.02, 1.2);
        let odds = 0.0042
            * temper
            * edge.min(2.5)
            * if rival { 2.6 } else { 0.5 }
            * self.will_to_fight(attacker, defender)
            * self.envoys_war_odds(attacker, defender);
        if self.dice.war.chance(odds) && !self.envoys_talk_down(attacker, defender) {
            self.declare_war(attacker, defender);
        }
    }

    /// 0663: a ceasefire between rivals breaks: the stronger side takes up the war again.
    fn break_ceasefire(&mut self, key: (u16, u16)) {
        let (attacker, defender) = if self.strength(key.0) >= self.strength(key.1) {
            (key.0, key.1)
        } else {
            (key.1, key.0)
        };
        if let Some(pact) = self.pacts.get_mut(&key) {
            pact.ceasefire = false;
            pact.truce = self.year;
        }
        let (a, d) = (
            self.civ(attacker).name.clone(),
            self.civ(defender).name.clone(),
        );
        let place = self.region_name(self.pacts[&key].focus).to_owned();
        let text = if place.is_empty() {
            format!("The ceasefire between *{a}* and *{d}* broke.")
        } else {
            format!("The ceasefire between *{a}* and *{d}* broke at *{place}*.")
        };
        let focus = self.pacts[&key].focus;
        let cause = self.trace_of(trace::WAR, pair_key(attacker, defender), 60);
        self.log_why(
            event::WAR,
            &[attacker, defender],
            focus,
            false,
            text,
            cause,
            "the old war had never been settled",
        );
        self.declare_war(attacker, defender);
    }

    fn declare_war(&mut self, attacker: u16, defender: u16) {
        let key = pair(attacker, defender);
        let focus = self.pacts[&key].focus;
        let name = self.name_war(attacker, defender, focus);
        self.begin_war(attacker, defender, name.clone());
        let (a, d) = (
            self.civ(attacker).name.clone(),
            self.civ(defender).name.clone(),
        );
        let place = self.region_name(focus).to_owned();
        let fields = Fields {
            a: &a,
            d: &d,
            place: &place,
            war: &name,
            years: 0,
        };
        let goal = self.note_war(attacker, defender, focus);
        let era = self.war_line(Line::Declare, attacker, &fields);
        let text = match era {
            Some(text) if goal == crate::campaigns::goal::BORDER => text,
            _ => self.goal_line(goal, attacker, defender, focus, &name),
        };
        let major = self.civ(attacker).stage.min(self.civ(defender).stage) >= stage::KINGDOM;
        let (cause, why) = self.war_cause(goal, attacker);
        let (cause, why) = self
            .envoys_cause(attacker, defender)
            .unwrap_or((cause, why.to_owned()));
        let declared = self.log_why(
            event::WAR,
            &[attacker, defender],
            focus,
            major,
            text,
            cause,
            &why,
        );
        self.envoys_war_declared(attacker, defender, declared);
        self.trace_set(trace::WAR, pair_key(attacker, defender), declared);

        // Friends of the defender may step in.
        for ally in self.contacts_of(defender) {
            let bound = self.status_between(defender, ally) == status::ALLIED;
            let free = self.pacts.get(&pair(ally, attacker)).is_some_and(|pact| {
                pact.border > 0 && !matches!(pact.status, status::WAR | status::ALLIED)
            });
            // Those who fear the attacker themselves come sooner.
            let odds = if self.mind(ally).fears == attacker {
                0.75
            } else {
                0.45
            };
            if ally != attacker && bound && free && self.dice.war.chance(odds) {
                self.begin_war(ally, attacker, name.clone());
                let helper = self.civ(ally).name.clone();
                let text = format!("*{helper}* honored its oath and joined *{d}* against *{a}*.");
                let oath = "an oath to defend its ally";
                let declared = self.trace_of(trace::WAR, pair_key(attacker, defender), 1);
                self.log_why(
                    event::WAR,
                    &[ally, defender, attacker],
                    focus,
                    false,
                    text,
                    declared,
                    oath,
                );
            }
        }
    }

    pub fn begin_war(&mut self, attacker: u16, defender: u16, name: String) {
        let key = pair(attacker, defender);
        let year = self.year;
        self.set_status(key, status::WAR);
        if let Some(pact) = self.pacts.get_mut(&key) {
            pact.war = Some(War {
                name,
                attacker,
                started: year,
                taken: [0, 0],
            });
        }
    }

    fn name_war(&mut self, attacker: u16, defender: u16, focus: u16) -> String {
        let place = self.region_name(focus).to_owned();
        let side = if self.dice.war.chance(0.5) {
            attacker
        } else {
            defender
        };
        match self.dice.war.below(3) {
            0 => format!("War of {place}"),
            1 => format!("{} War", self.civ(side).name),
            _ => {
                let count = self
                    .dice
                    .war
                    .pick(&["Two", "Three", "Four", "Five", "Seven", "Nine"]);
                let thing = self
                    .dice
                    .war
                    .pick(&["Banners", "Crowns", "Rivers", "Winters", "Oaths"]);
                format!("War of {count} {thing}")
            }
        }
    }

    /// One year of fighting: a few border regions are contested.
    fn campaign(&mut self, key: (u16, u16)) {
        let pact = &self.pacts[&key];
        let border = pact.border;
        let started = pact.war.as_ref().map_or(self.year, |war| war.started);
        let (a, b) = (self.strength(key.0), self.strength(key.1));
        // One side can have a good year.
        let tide = self.dice.war.range(0.65, 1.5);
        let (edge_a, edge_b) = (self.general_edge(key.0), self.general_edge(key.1));
        let odds = a * tide * edge_a / (a * tide * edge_a + b * edge_b);
        // Modern wars move faster and wear both sides out sooner.
        let pace = self.war_pace(key);
        let battles = (f64::from(1 + (border / 9).min(8)) * pace).round() as u32;
        for _ in 0..battles {
            if !self.is_alive(key.0) || !self.is_alive(key.1) {
                return;
            }
            let (winner, loser, side) = if self.dice.war.chance(odds) {
                (key.0, key.1, 0)
            } else {
                (key.1, key.0, 1)
            };
            let Some(region) = self.pick_target(winner, loser) else {
                continue;
            };
            let chance = 0.82
                * self.ease_of_attack(region, winner)
                * self.reach_to(winner, region)
                * self.campaign_odds(winner, loser, region);
            let taken = self.dice.war.chance(chance);
            self.fronts.push((winner, loser, region, taken));
            if taken {
                if let Some(war) = self.pacts.get_mut(&key).and_then(|pact| pact.war.as_mut()) {
                    war.taken[side] += 1;
                }
                self.civ_mut(loser).weariness += 0.05;
                self.on_capture(region, winner, loser);
                self.capture(region, winner, loser, None);
                self.after_capture(region, winner);
            } else {
                self.repulsed(region, winner, loser);
                self.landscape_repulsed(region, winner, loser);
            }
        }
        if !self.is_alive(key.0) || !self.is_alive(key.1) {
            return;
        }
        // 0511: a war for the faith asks more of both sides: no quarter, no ransom, no truce of
        // the harvest, so it wears them down faster.
        let holy = if self.holy_war(key) { 0.03 } else { 0.0 };
        for id in [key.0, key.1] {
            self.civ_mut(id).weariness += (0.065 + holy) * pace;
        }
        let tired = self.civ(key.0).weariness.max(self.civ(key.1).weariness);
        let years = self.year - started;
        // A third neighbor that looms, or a war plainly lost, makes peace look better.
        let looming = [(key.0, key.1), (key.1, key.0)].iter().any(|&(us, them)| {
            let mind = self.mind(us);
            mind.fears != 0 && mind.fears != them && mind.fear > 1.2
        });
        let lost = a.min(b) / a.max(b) < 0.4;
        let wish = if looming { 0.05 } else { 0.0 } + if lost { 0.04 } else { 0.0 };
        let out_of_reach = self.pacts[&key].border == 0;
        let longest = (55.0 / pace) as i32;
        if out_of_reach
            || years >= longest
            || (years >= 2 && self.dice.war.chance((tired - 0.25) * 0.55 * pace + wish))
        {
            self.make_peace(key);
            self.settle_terms();
            self.hold_conference();
        }
    }

    /// 0622: the armies in the field this year, one per side that attacked in a war, standing
    /// where it last struck. Built from this year's fronts after the fact: reporting only,
    /// no dice and nothing hashed.
    pub fn armies_now(&mut self) -> Vec<crate::contract::Army> {
        let mut last: BTreeMap<(u16, u16), (u16, bool)> = BTreeMap::new();
        for &(civ, enemy, region, taken) in &self.fronts {
            if self.is_alive(civ) && self.is_alive(enemy) {
                last.insert((civ, enemy), (region, taken));
            }
        }
        // A side keeps its army id for the whole war; a new war raises a new army.
        let at_war = |h: &History, (a, b): (u16, u16)| {
            h.pacts
                .get(&pair(a, b))
                .is_some_and(|pact| pact.status == status::WAR)
        };
        let keep: Vec<(u16, u16)> = self
            .army_ids
            .keys()
            .copied()
            .filter(|&key| at_war(self, key) || last.contains_key(&key))
            .collect();
        self.army_ids.retain(|key, _| keep.contains(key));
        let strongest = last
            .keys()
            .map(|&(civ, _)| self.strength(civ))
            .fold(0.0_f64, f64::max);
        let mut out = Vec::new();
        for (&(civ, enemy), &(target, taken)) in &last {
            let id = match self.army_ids.get(&(civ, enemy)) {
                Some(&id) => id,
                None => {
                    self.army_count += 1;
                    self.army_ids.insert((civ, enemy), self.army_count);
                    self.army_count
                }
            };
            let land = &self.world.regions[target as usize];
            let beside = land
                .neighbors
                .iter()
                .copied()
                .find(|&n| self.owner[n as usize] == civ);
            let overseas = !taken && beside.is_none();
            let region = if taken {
                target
            } else {
                beside.unwrap_or(target)
            };
            let besieging = if taken {
                0
            } else {
                self.settlements_of(enemy)
                    .into_iter()
                    .find(|&town| self.settlements[town as usize].region == target)
                    .unwrap_or(0)
            };
            let age = self.civ(civ).age;
            let kind = if overseas {
                3
            } else if age >= age::INFORMATION {
                5
            } else if age >= age::INDUSTRIAL {
                4
            } else if besieging != 0 {
                2
            } else if age >= age::MEDIEVAL {
                1
            } else {
                0
            };
            let strength = if strongest > 0.0 {
                (self.strength(civ) / strongest) as f32
            } else {
                1.0
            };
            out.push(crate::contract::Army {
                id,
                civ,
                enemy,
                region,
                toward: target,
                strength,
                kind,
                general: self.general_of(civ),
                besieging,
            });
        }
        out.sort_by_key(|army| army.id);
        out
    }

    /// Picks a region to fight over. Ones already half surrounded are likelier, so fronts stay tidy.
    fn pick_target(&mut self, winner: u16, loser: u16) -> Option<u16> {
        let mut targets: Vec<(u16, u32)> = Vec::new();
        let overseas = self.civ(winner).knowledge >= 3.0;
        for region in self.regions_of(loser) {
            let land = &self.world.regions[region as usize];
            let touching = |list: &[u16]| {
                let held = list.iter().filter(|&&n| self.owner[n as usize] == winner);
                held.count() as u32
            };
            let pull = 3 * touching(&land.neighbors) + touching(&land.sea_links).min(1);
            if pull > 0 {
                targets.push((region, pull * pull * self.prize(region, loser)));
            } else if overseas && land.coast {
                // Fleets can reach colonies across wide water, at long odds.
                targets.push((region, 4));
            }
        }
        let total: u32 = targets.iter().map(|target| target.1).sum();
        if total == 0 {
            return None;
        }
        let mut roll = self.dice.war.below(total);
        for (region, weight) in targets {
            if roll < weight {
                return Some(region);
            }
            roll -= weight;
        }
        None
    }

    /// Single regions cut off inside the other side's land change hands when the war ends.
    fn tidy_border(&mut self, key: (u16, u16)) {
        for (from, to) in [key, (key.1, key.0)] {
            for region in self.regions_of(from) {
                let land = &self.world.regions[region as usize];
                let alone = land
                    .neighbors
                    .iter()
                    .all(|&n| self.owner[n as usize] != from);
                let inside = land.neighbors.iter().any(|&n| self.owner[n as usize] == to);
                if alone && inside && self.settled[region as usize] == 0 {
                    self.give(region, to);
                }
            }
        }
    }

    fn ease_of_attack(&self, region: u16, attacker: u16) -> f64 {
        let mut ease = 1.0;
        if self.world.regions[region as usize].biome == biome::MOUNTAIN {
            ease *= 0.6;
        }
        let settlement = self.settled[region as usize];
        if settlement != 0 {
            // Guns and artillery take away what walls and castles give.
            let keeps = self.wall_keeps(attacker);
            ease *= match self.settlements[settlement as usize].size {
                size::WALLED_TOWN => 1.0 - 0.5 * keeps,
                size::CASTLE => 1.0 - 0.64 * keeps,
                size::CITY..=size::METROPOLIS => 0.6,
                _ => 0.8,
            };
            if self.civ(self.settlements[settlement as usize].civ).capital == settlement {
                ease *= 0.6;
            }
        }
        ease
    }

    /// Armies weaken far from home.
    fn reach_to(&self, id: u16, region: u16) -> f64 {
        let civ = self.civ(id);
        let comfort = 60.0 + 70.0 * civ.knowledge;
        comfort / (comfort + self.distance(civ.home, region))
            * if civ.regions as f64 > 260.0 { 0.6 } else { 1.0 }
            * 1.35
    }

    /// `how` is a text for the fall of a town that is not the capital, if the caller has one.
    pub fn capture(&mut self, region: u16, winner: u16, loser: u16, how: Option<String>) {
        let slot = region as usize;
        let before = self.people[slot];
        self.people[slot] *= self.war_survival(winner);
        let fallen = (before - self.people[slot]).max(0.0) as u32;
        self.ruin[slot] = (self.ruin[slot] + 0.35).min(0.8);
        self.give(region, winner);
        let settlement = self.settled[slot];
        if settlement != 0 {
            let was_capital = self.civ(loser).capital == settlement;
            let town = &mut self.settlements[settlement as usize];
            let (place, walled) = (town.name.clone(), town.size >= size::WALLED_TOWN);
            if walled {
                town.size -= 1;
            }
            let (w, l) = (self.civ(winner).name.clone(), self.civ(loser).name.clone());
            if was_capital {
                let civ = self.civ_mut(loser);
                civ.stability = (civ.stability - 0.3).max(0.0);
                let moved = self.move_capital(loser);
                self.note_lost_capital(loser, winner, &place);
                if moved {
                    let fields = Fields {
                        a: &w,
                        d: &l,
                        place: &place,
                        war: "",
                        years: 0,
                    };
                    let text = match how.or_else(|| self.war_line(Line::Capital, winner, &fields)) {
                        Some(text) => text,
                        None => match self.dice.war.below(2) {
                            0 => format!("*{place}*, capital of *{l}*, fell to *{w}*."),
                            _ => format!("*{w}* sacked *{place}*, and the court of *{l}* fled."),
                        },
                    };
                    let war = self.trace_of(trace::WAR, pair_key(winner, loser), 400);
                    let why = fit("lost the war with ", &w);
                    let event =
                        self.log_why(event::WAR, &[winner, loser], region, true, text, war, &why);
                    self.mark_key(loser, event);
                    self.trace_set(trace::LOST_CAPITAL, u32::from(loser), event);
                    self.name_battle(
                        region,
                        winner,
                        loser,
                        format!("The Fall of {place}"),
                        fallen,
                        event,
                    );
                }
            } else if walled || self.dice.war.chance(0.4) {
                let fields = Fields {
                    a: &w,
                    d: &l,
                    place: &place,
                    war: "",
                    years: 0,
                };
                let line = if walled { Line::Siege } else { Line::Capture };
                let text = match how.or_else(|| self.war_line(line, winner, &fields)) {
                    Some(text) => text,
                    None => match self.dice.war.below(3) {
                        0 => format!("*{w}* took *{place}* from *{l}*."),
                        1 => format!("*{place}* opened its gates to *{w}* after a long siege."),
                        _ => format!("*{l}* lost *{place}* to *{w}*."),
                    },
                };
                let event = self.log(event::WAR, &[winner, loser], region, false, text);
                self.set_why(
                    self.trace_of(trace::WAR, pair_key(winner, loser), 400),
                    if walled {
                        "a long siege in a war"
                    } else {
                        "the war swept over the town"
                    },
                );
                let name = if walled {
                    format!("The Siege of {place}")
                } else {
                    format!("The Battle of {place}")
                };
                self.name_battle(region, winner, loser, name, fallen, event);
            }
        }
        // With no town left, or only scraps of land, the realm is finished.
        let left = self.regions_of(loser).len();
        if self.settlements_of(loser).is_empty() || left <= 2 {
            self.conquer(winner, loser, region);
        }
    }

    /// Keeps a named fight for the page and the story. Changes nothing else.
    fn name_battle(
        &mut self,
        region: u16,
        winner: u16,
        loser: u16,
        name: String,
        fallen: u32,
        event: u32,
    ) {
        self.battle_count += 1;
        self.battles_out.push(crate::contract::Battle {
            id: self.battle_count,
            year: self.year,
            region,
            winner,
            loser,
            name,
            fallen,
            event,
        });
    }

    /// Moves the court to the most crowded town left. False if there is none.
    pub fn move_capital(&mut self, id: u16) -> bool {
        let mut best: Option<(u32, u16)> = None;
        for town in self.settlements_of(id) {
            let people = self.people[self.settlements[town as usize].region as usize] as u32;
            if best.is_none_or(|(most, _)| people > most) {
                best = Some((people, town));
            }
        }
        let Some((_, town)) = best else { return false };
        let region = self.settlements[town as usize].region;
        let civ = self.civ_mut(id);
        civ.capital = town;
        civ.home = region;
        true
    }

    fn conquer(&mut self, winner: u16, loser: u16, region: u16) {
        for land in self.regions_of(loser) {
            self.give(land, winner);
        }
        for town in self.settlements_of(loser) {
            self.settlements[town as usize].civ = winner;
        }
        let (w, l) = (self.civ(winner).name.clone(), self.civ(loser).name.clone());
        let age = self.year - self.civ(loser).founded;
        let fields = Fields {
            a: &w,
            d: &l,
            place: "",
            war: "",
            years: age,
        };
        let text = match self.war_line(Line::Conquest, winner, &fields) {
            Some(text) => text,
            None => match self.dice.war.below(3) {
                0 => format!("*{w}* conquered *{l}* and took all its land."),
                1 => format!("*{l}* fell to *{w}* after {age} years."),
                _ => format!("The last ruler of *{l}* surrendered the crown to *{w}*."),
            },
        };
        // A lost capital is the nearer cause, if there was one.
        let lost = self.trace_of(trace::LOST_CAPITAL, u32::from(loser), 60);
        let war = self.trace_of(trace::WAR, pair_key(winner, loser), 400);
        let cause = if lost != 0 { lost } else { war };
        let why = fit("lost the war with ", &w);
        let event = self.log_why(
            event::WAR,
            &[winner, loser],
            region,
            true,
            text,
            cause,
            &why,
        );
        self.mark_key(loser, event);
        self.trace_set(trace::FALL, u32::from(loser), event);
        // What the conquered knew is not lost.
        let gain = 0.25 * (self.civ(loser).knowledge - self.civ(winner).knowledge).max(0.0);
        self.civ_mut(winner).knowledge += gain;
        self.end_civ(loser);
    }

    pub fn make_peace(&mut self, key: (u16, u16)) {
        let rest = self.dice.war.between(14, 40);
        let year = self.year;
        let Some(pact) = self.pacts.get_mut(&key) else {
            return;
        };
        let Some(war) = pact.war.take() else { return };
        pact.status = status::NEUTRAL;
        pact.since = year;
        pact.truce = year + rest;
        pact.warmth = pact.warmth.max(-0.3);
        let focus = pact.focus;
        // 0663: a war nobody won ends in a ceasefire, not a settled peace.
        let [a_took, b_took] = war.taken;
        pact.ceasefire = a_took.abs_diff(b_took) < 3;
        self.tidy_border(key);
        let [a, b] = war.taken;
        let (winner, loser, gained) = if a >= b {
            (key.0, key.1, a - b)
        } else {
            (key.1, key.0, b - a)
        };
        let (w, l) = (self.civ(winner).name.clone(), self.civ(loser).name.clone());
        let name = war.name;
        let years = (year - war.started).max(1);
        let roll = self.dice.war.below(2);
        let fields = Fields {
            a: &w,
            d: &l,
            place: "",
            war: &name,
            years,
        };
        let line = if gained >= 3 { Line::Win } else { Line::Draw };
        let era = self.war_line(line, winner, &fields);
        let text = if gained >= 3 {
            self.civ_mut(loser).stability -= 0.08;
            self.civ_mut(winner).fortune += 0.05;
            match (era, roll) {
                (Some(text), _) => text,
                (None, 0) => format!("*{w}* won the {name} against *{l}*."),
                (None, _) => format!("*{l}* sued for peace, and *{w}* kept what it had taken."),
            }
        } else {
            match (era, roll) {
                (Some(text), _) => text,
                (None, 0) => {
                    format!("The {name} between *{w}* and *{l}* ended with no clear winner.")
                }
                (None, _) => format!("After {years} years of war, *{w}* and *{l}* made peace."),
            }
        };
        let war = self.trace_of(trace::WAR, pair_key(winner, loser), 400);
        let why = if gained >= 3 {
            format!("the victor kept {gained} border lands")
        } else {
            "neither side could win".to_owned()
        };
        let peace = self.log_why(
            event::WAR,
            &[winner, loser],
            focus,
            gained >= 3,
            text,
            war,
            &why,
        );
        self.trace_set(trace::DEFEAT, u32::from(loser), peace);
        self.note_peace(winner, loser, gained, years);
        if years >= 4 {
            self.start_boom(winner, 15);
            self.start_boom(loser, 15);
        }
        self.envoys_after_peace(winner, loser, gained, years, peace);
    }

    /// Ends every war of a civ, for example before it splits apart.
    pub fn end_wars_of(&mut self, id: u16) {
        let wars: Vec<(u16, u16)> = self
            .pacts
            .iter()
            .filter(|(key, pact)| pact.war.is_some() && (key.0 == id || key.1 == id))
            .map(|(&key, _)| key)
            .collect();
        for key in wars {
            self.make_peace(key);
        }
        debug_assert!(self.civ(id).stage > stage::TRIBE);
    }
}

/// `lead` followed by a name, or `lead` alone when the two would not fit in a why.
pub fn fit(lead: &str, name: &str) -> String {
    let text = format!("{lead}{name}");
    if text.chars().count() <= 60 {
        text
    } else {
        lead.trim_end().to_owned()
    }
}
