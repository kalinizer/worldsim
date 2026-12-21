//! Wars start, move borders and end.

use crate::{
    contract::{biome, event, size, stage, status},
    diplomacy::{War, pair},
    history::{History, pair_key, trace},
    warfare::{Fields, Line},
};

impl History {
    pub fn fight_wars(&mut self) {
        self.lead_the_war();
        self.keep_capitals();
        for id in self.realms() {
            let civ = self.civ_mut(id);
            civ.weariness = (civ.weariness - 0.025).max(0.0);
        }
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
        // A promise to keep the defender independent weighs on the attacker as well.
        let edge = edge * self.guarantee_deterrence(defender, attacker);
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
            * (1.0 + 1.5 * self.rivalry_heat(attacker, defender))
            * self.envoys_war_odds(attacker, defender);
        if self.dice.war.chance(odds) && !self.envoys_talk_down(attacker, defender) {
            self.declare_war(attacker, defender);
        }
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
        // The web of alliance blocs may widen a small war into a bigger one.
        self.alliance_web(attacker, defender, &name);
        // Those who promised to keep the defender independent may take up its war.
        self.call_guarantors(attacker, defender, focus, &name);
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
        // A general's name, once he has won battles, is worth a little more than his skill.
        let side_a = a * tide * edge_a * self.captain_edge(key.0);
        let side_b = b * edge_b * self.captain_edge(key.1);
        let odds = side_a / (side_a + side_b);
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
            if self.dice.war.chance(chance) {
                if let Some(war) = self.pacts.get_mut(&key).and_then(|pact| pact.war.as_mut()) {
                    war.taken[side] += 1;
                }
                self.civ_mut(loser).weariness += 0.05;
                self.on_capture(region, winner, loser);
                self.capture(region, winner, loser, None);
                self.after_capture(region, winner);
                self.lead_battle(winner, loser, region, true);
            } else {
                self.repulsed(region, winner, loser);
                self.landscape_repulsed(region, winner, loser);
                self.lead_battle(winner, loser, region, false);
            }
        }
        if !self.is_alive(key.0) || !self.is_alive(key.1) {
            return;
        }
        for id in [key.0, key.1] {
            self.civ_mut(id).weariness += 0.065 * pace;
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
        self.people[slot] *= self.war_survival(winner);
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
                self.log(event::WAR, &[winner, loser], region, false, text);
            }
        }
        // With no town left, or only scraps of land, the realm is finished.
        let left = self.regions_of(loser).len();
        if self.settlements_of(loser).is_empty() || left <= 2 {
            self.conquer(winner, loser, region);
        }
    }

    /// Moves the court of any realm whose capital town now belongs to someone else.
    /// A town can leave a realm by a lease or a bought tract, not only by war, and the
    /// court must not sit in a foreign town.
    fn keep_capitals(&mut self) {
        for id in self.alive.clone() {
            let capital = self.civ(id).capital;
            if capital == 0 || self.settlements[capital as usize].civ == id {
                continue;
            }
            self.move_capital(id);
        }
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
        let named = if self.captain_renown(winner) >= 8 {
            self.captain_name(winner)
        } else {
            None
        };
        let named = named.and_then(|general| {
            [
                format!("*{general}* took the last seat of *{l}*, and *{w}* ended its realm."),
                format!("*{l}* fell to *{w}*, and *{general}* led the last campaign."),
                format!(
                    "The last army of *{l}* broke, and *{general}* took its capital for *{w}*."
                ),
            ]
            .into_iter()
            .find(|text| text.chars().count() <= 120)
        });
        let text = if let Some(text) = named {
            text
        } else if let Some(text) = self.war_line(Line::Conquest, winner, &fields) {
            text
        } else {
            match self.dice.war.below(3) {
                0 => format!("*{w}* conquered *{l}* and took all its land."),
                1 => format!("*{l}* fell to *{w}* after {age} years."),
                _ => format!("The last ruler of *{l}* surrendered the crown to *{w}*."),
            }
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
        self.guarantees_after_peace(loser);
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
            let named = if self.captain_renown(winner) >= 8 && roll == 0 {
                self.captain_name(winner)
            } else {
                None
            };
            let named = named.and_then(|general| {
                [
                    format!(
                        "*{w}* won the {name}, and *{general}* brought its armies home in triumph."
                    ),
                    format!("*{general}* won the {name} for *{w}*, and *{l}* sued for peace."),
                    format!("The {name} ended with *{general}* holding the field for *{w}*."),
                ]
                .into_iter()
                .find(|text| text.chars().count() <= 120)
            });
            match (named, era) {
                (Some(text), _) => text,
                (None, Some(text)) => text,
                (None, None) if roll == 0 => format!("*{w}* won the {name} against *{l}*."),
                (None, None) => format!("*{l}* sued for peace, and *{w}* kept what it had taken."),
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
        self.envoys_after_peace(winner, loser, gained, years, peace);
        self.guarantees_after_peace(loser);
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
