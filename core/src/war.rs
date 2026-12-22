//! Wars start, move borders and end.

use std::collections::BTreeMap;

use crate::{
    blocs::Puppet,
    contract::{age, biome, event, size, stage, status},
    diplomacy::{War, pair},
    history::{History, pair_key, trace},
    warfare::{Fields, Line},
};

/// What an ultimatum asks of the defender.
#[derive(Clone, Copy)]
enum Demand {
    Tribute,
    Region(u16),
    Vassalage,
}

impl Demand {
    /// How readily a court gives this up, as a share of the odds.
    fn yield_weight(self) -> f64 {
        match self {
            Demand::Tribute => 1.0,
            Demand::Region(_) => 0.6,
            Demand::Vassalage => 0.28,
        }
    }
}

impl History {
    pub fn fight_wars(&mut self) {
        self.lead_the_war();
        self.keep_capitals();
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
        if self.dice.war.chance(odds)
            && !self.envoys_talk_down(attacker, defender)
            && !self.offer_ultimatum(attacker, defender, edge)
        {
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
        // The web of alliance blocs may widen a small war into a bigger one.
        self.alliance_web(attacker, defender, &name);
        // Those who promised to keep the defender independent may take up its war.
        self.call_guarantors(attacker, defender, focus, &name);
    }

    /// Offers the defender a last choice before war: give in, or fight.
    /// True when the demand was accepted, so the war is called off.
    fn offer_ultimatum(&mut self, attacker: u16, defender: u16, edge: f64) -> bool {
        let realm = |id: u16| self.civ(id).stage > stage::TRIBE;
        if edge < 1.05 || !realm(attacker) || !realm(defender) || !self.dice.war.chance(0.5) {
            return false;
        }
        let demand = self.pick_demand(attacker, defender, edge);
        self.send_demand(attacker, defender, demand);
        if self
            .dice
            .war
            .chance(self.yield_odds(attacker, defender, edge, demand))
        {
            self.accept_ultimatum(attacker, defender, demand, edge);
            true
        } else {
            self.refuse_ultimatum(attacker, defender, demand);
            false
        }
    }

    /// What a stronger attacker asks for. Heavier demands need a wider gap.
    fn pick_demand(&mut self, attacker: u16, defender: u16, edge: f64) -> Demand {
        let mut choices = vec![Demand::Tribute, Demand::Tribute];
        if self.civ(defender).regions > 3
            && let Some(region) = self.border_region(defender, attacker)
        {
            choices.push(Demand::Region(region));
        }
        let free = self.civ(attacker).overlord == 0
            && self.civ(defender).overlord == 0
            && !self
                .blocs
                .puppets
                .iter()
                .any(|puppet| puppet.lord == defender);
        if edge >= 1.7 && free && self.civ(attacker).stage >= stage::KINGDOM {
            choices.push(Demand::Vassalage);
        }
        *self.dice.war.pick(&choices)
    }

    /// The defender's border region the attacker wants: one without a town first, and never
    /// the defender's seat, which would leave the court without a capital.
    fn border_region(&self, defender: u16, attacker: u16) -> Option<u16> {
        let civ = self.civ(defender);
        let seat = if civ.capital == 0 {
            0
        } else {
            self.settlements[civ.capital as usize].region
        };
        let home = civ.home;
        let mut town = None;
        for region in self.regions_of(defender) {
            if region == seat || region == home {
                continue;
            }
            let touching = self.world.regions[region as usize]
                .neighbors
                .iter()
                .any(|&n| self.owner[n as usize] == attacker);
            if !touching {
                continue;
            }
            if self.settled[region as usize] == 0 {
                return Some(region);
            }
            town.get_or_insert(region);
        }
        town
    }

    /// How likely the defender is to give in. A wider gap and a lighter demand help.
    fn yield_odds(&self, attacker: u16, defender: u16, edge: f64, demand: Demand) -> f64 {
        let base = (0.08 + 0.42 * (edge - 1.0)).clamp(0.05, 0.75);
        let pride = 1.1 - 0.5 * self.civ(defender).temper;
        let rival = if self.status_between(attacker, defender) == status::RIVAL {
            0.8
        } else {
            1.0
        };
        // A war-weary court is quicker to give in.
        let weary = 1.0 + 0.4 * self.civ(defender).weariness.min(0.8);
        (base * demand.yield_weight() * pride * rival * weary).clamp(0.02, 0.85)
    }

    fn send_demand(&mut self, attacker: u16, defender: u16, demand: Demand) {
        let focus = self.pacts[&pair(attacker, defender)].focus;
        let (a, d) = (
            self.civ(attacker).name.clone(),
            self.civ(defender).name.clone(),
        );
        let region = match demand {
            Demand::Region(region) => region,
            _ => focus,
        };
        let place = self.region_name(region).to_owned();
        let text = match (demand, self.dice.war.below(3)) {
            (Demand::Tribute, 0) => format!("*{a}* demanded tribute from *{d}*."),
            (Demand::Tribute, 1) => {
                format!("*{a}* sent envoys to *{d}* with a demand for tribute.")
            }
            (Demand::Tribute, _) => {
                format!("Envoys of *{a}* told the court of *{d}* to pay tribute or face war.")
            }
            (Demand::Region(_), 0) => format!("*{a}* demanded that *{d}* give up {place}."),
            (Demand::Region(_), 1) => {
                format!("*{a}* claimed {place} and told *{d}* to hand it over.")
            }
            (Demand::Region(_), _) => format!("Envoys of *{a}* demanded {place} from *{d}*."),
            (Demand::Vassalage, 0) => format!("*{a}* demanded that *{d}* accept it as overlord."),
            (Demand::Vassalage, 1) => format!("*{a}* told *{d}* to kneel or fight."),
            (Demand::Vassalage, _) => format!("Envoys of *{a}* required *{d}* to swear loyalty."),
        };
        self.log_why(
            event::DIPLOMACY,
            &[attacker, defender],
            region,
            false,
            text,
            0,
            "a stronger neighbour at the border",
        );
    }

    fn accept_ultimatum(&mut self, attacker: u16, defender: u16, demand: Demand, edge: f64) {
        let key = pair(attacker, defender);
        let focus = self.pacts[&key].focus;
        let (a, d) = (
            self.civ(attacker).name.clone(),
            self.civ(defender).name.clone(),
        );
        let year = self.year;
        // A vassal is bound for longer than a court that only paid.
        let rest = match demand {
            Demand::Vassalage => self.dice.war.between(30, 50),
            _ => self.dice.war.between(10, 25),
        };
        let region = match demand {
            Demand::Tribute => {
                let paid = (0.5 + 0.5 * (edge - 1.0).clamp(0.0, 2.0)).min(1.5);
                let left = (self.civ(defender).treasury - paid).clamp(-3.0, 6.0);
                self.civ_mut(defender).treasury = left;
                let kept = (self.civ(attacker).treasury + paid).clamp(-3.0, 6.0);
                self.civ_mut(attacker).treasury = kept;
                focus
            }
            Demand::Region(region) => {
                self.give(region, attacker);
                region
            }
            Demand::Vassalage => {
                self.civ_mut(defender).overlord = attacker;
                let until = year + self.dice.war.between(20, 50);
                self.blocs.puppets.push(Puppet {
                    civ: defender,
                    lord: attacker,
                    until,
                });
                focus
            }
        };
        if let Some(pact) = self.pacts.get_mut(&key) {
            pact.truce = pact.truce.max(year + rest);
            pact.warmth = (pact.warmth - 0.05).clamp(-1.0, 1.0);
        }
        let place = self.region_name(region).to_owned();
        let text = match (demand, self.dice.war.below(3)) {
            (Demand::Tribute, 0) => format!("*{d}* paid tribute to *{a}* and kept the peace."),
            (Demand::Tribute, 1) => format!("*{d}* chose tribute over war with *{a}*."),
            (Demand::Tribute, _) => format!("Rather than fight, *{d}* sent treasure to *{a}*."),
            (Demand::Region(_), 0) => {
                format!("*{d}* gave up {place} to *{a}* rather than fight.")
            }
            (Demand::Region(_), 1) => {
                format!("*{a}* took {place} without a battle, as *{d}* yielded.")
            }
            (Demand::Region(_), _) => format!("*{d}* ceded {place} to *{a}* under the ultimatum."),
            (Demand::Vassalage, 0) => {
                format!("*{d}* bent the knee to *{a}* rather than go to war.")
            }
            (Demand::Vassalage, 1) => format!("*{d}* accepted the overlordship of *{a}*."),
            (Demand::Vassalage, _) => {
                format!("*{d}* swore loyalty to *{a}*, and the war was called off.")
            }
        };
        self.log_why(
            event::DIPLOMACY,
            &[attacker, defender],
            region,
            false,
            text,
            0,
            "the price was cheaper than war",
        );
    }

    fn refuse_ultimatum(&mut self, attacker: u16, defender: u16, demand: Demand) {
        let key = pair(attacker, defender);
        let focus = self.pacts[&key].focus;
        let (a, d) = (
            self.civ(attacker).name.clone(),
            self.civ(defender).name.clone(),
        );
        // Defiance rallies the court behind its ruler.
        let civ = self.civ_mut(defender);
        civ.stability = (civ.stability + 0.08).min(1.0);
        if let Some(pact) = self.pacts.get_mut(&key) {
            pact.warmth = (pact.warmth - 0.12).clamp(-1.0, 1.0);
        }
        let region = match demand {
            Demand::Region(region) => region,
            _ => focus,
        };
        let place = self.region_name(region).to_owned();
        let text = match (demand, self.dice.war.below(3)) {
            (Demand::Tribute, 0) => format!("*{d}* refused to pay tribute to *{a}*."),
            (Demand::Tribute, 1) => format!("*{d}* answered the demand of *{a}* with defiance."),
            (Demand::Tribute, _) => format!("The court of *{d}* would not pay what *{a}* asked."),
            (Demand::Region(_), 0) => format!("*{d}* refused to give up {place} to *{a}*."),
            (Demand::Region(_), 1) => format!("*{d}* would not hand {place} to *{a}*."),
            (Demand::Region(_), _) => format!("*{d}* rejected the claim of *{a}* to {place}."),
            (Demand::Vassalage, 0) => format!("*{d}* refused to bow to *{a}*."),
            (Demand::Vassalage, 1) => format!("*{d}* would not accept *{a}* as its overlord."),
            (Demand::Vassalage, _) => {
                format!("*{d}* answered the demand for submission with a call to arms.")
            }
        };
        self.log_why(
            event::DIPLOMACY,
            &[attacker, defender],
            region,
            false,
            text,
            0,
            "pride outweighed the odds",
        );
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
                self.set_last_why(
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
        if years >= 4 {
            self.start_boom(winner, 15);
            self.start_boom(loser, 15);
        }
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
