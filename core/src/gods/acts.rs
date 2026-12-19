//! What a god can do, what it costs, and what comes of it.

use serde::Serialize;

use super::{Boon, Deed, Gods, PLAYER, Push, laws, legacy, soul};
use crate::{
    contract::{event, land_state, site_kind, stage, status},
    diplomacy::pair,
    history::History,
    learning::DISCOVERIES,
    minds::plan,
};

/// Bits of the mode a game was started in.
pub mod mode {
    /// No other gods.
    pub const ALONE: u8 = 1;
    /// Less favor, and the odds stay hidden.
    pub const HARD: u8 = 2;
    /// A year of trial for all peoples waits in the future.
    pub const TRIAL: u8 = 4;
}

/// Numbers are part of saved games: never change or reuse one.
pub mod act {
    pub const ASCEND: u8 = 0;
    pub const DREAM: u8 = 1;
    pub const NIGHTMARE: u8 = 2;
    pub const SIGN: u8 = 3;
    pub const TEACH: u8 = 4;
    pub const HARVEST: u8 = 5;
    pub const CHILDREN: u8 = 6;
    pub const HEAL: u8 = 7;
    pub const CALM: u8 = 8;
    pub const SHIELD: u8 = 9;
    pub const CHOSEN: u8 = 10;
    pub const HOLY: u8 = 11;
    pub const LAW: u8 = 12;
    pub const CLEAR: u8 = 13;
    pub const UNSAY: u8 = 14;
    pub const DROUGHT: u8 = 15;
    pub const PLAGUE: u8 = 16;
    pub const FLOOD: u8 = 17;
    pub const QUAKE: u8 = 18;
    pub const CURSE: u8 = 19;
    pub const STORM: u8 = 20;
    pub const SPRING: u8 = 21;
    pub const KINDNESS: u8 = 22;
    pub const ANSWER: u8 = 23;
    pub const FOLLOW: u8 = 24;
    pub const FORESEE: u8 = 25;
    pub const WARN: u8 = 26;
    pub const ACCEPT: u8 = 27;
    pub const GIFT: u8 = 28;
    pub const WISH: u8 = 29;
    pub const MERCY: u8 = 30;
    pub const SPEAK: u8 = 31;
    pub const LIVE: u8 = 32;
    pub const COURAGE: u8 = 33;
    pub const APOSTLE: u8 = 34;
    pub const RELIC: u8 = 35;
    pub const REMEMBER: u8 = 36;
    pub const BRING_RAIN: u8 = 37;
}

/// Name, acts that cost it less.
pub const DOMAINS: [(&str, &[u8]); 8] = [
    (
        "the harvest",
        &[act::HARVEST, act::SPRING, act::DROUGHT, act::BRING_RAIN],
    ),
    ("the hearth", &[act::CHILDREN, act::CALM, act::HEAL]),
    ("war", &[act::COURAGE, act::NIGHTMARE, act::SHIELD]),
    ("the sea and storms", &[act::STORM, act::FLOOD, act::SIGN]),
    ("knowledge", &[act::TEACH, act::CHOSEN, act::FORESEE]),
    ("law", &[act::LAW, act::CLEAR, act::MERCY]),
    ("dreams", &[act::DREAM, act::NIGHTMARE, act::HOLY]),
    ("death", &[act::PLAGUE, act::CURSE, act::WARN]),
];

const N: Push = Push::NONE;

/// Name, what it means, what it does.
pub const GIFTS: [(&str, &str, Push); 8] = [
    (
        "Long memory",
        "They learn from everything, and forgive nothing.",
        Push {
            learning: 0.06,
            wars: 0.10,
            ..N
        },
    ),
    (
        "Green hands",
        "Whatever they plant grows.",
        Push { food: 0.10, ..N },
    ),
    (
        "Born sailors",
        "Trade comes easily to them.",
        Push { wealth: 0.10, ..N },
    ),
    (
        "Many children",
        "Their villages are loud and full.",
        Push {
            births: 0.0012,
            stability: -0.01,
            ..N
        },
    ),
    (
        "Curious",
        "They take everything apart.",
        Push {
            learning: 0.09,
            stability: -0.01,
            ..N
        },
    ),
    (
        "Stout hearts",
        "They stand when others run.",
        Push { arms: 0.09, ..N },
    ),
    (
        "Good company",
        "They settle quarrels at the table.",
        Push {
            stability: 0.03,
            ..N
        },
    ),
    (
        "Born rulers",
        "They keep large lands in order.",
        Push { governs: 0.12, ..N },
    ),
];

pub const FLAWS: [(&str, &str, Push); 8] = [
    (
        "Proud",
        "They cannot let an insult go.",
        Push {
            wars: 0.25,
            stability: -0.01,
            ..N
        },
    ),
    (
        "Wary of strangers",
        "Their markets are small.",
        Push { wealth: -0.09, ..N },
    ),
    (
        "Quarrelsome",
        "Every family has its own plan.",
        Push {
            stability: -0.03,
            ..N
        },
    ),
    (
        "Few children",
        "Every cradle counts.",
        Push {
            births: -0.0008,
            ..N
        },
    ),
    (
        "Superstitious",
        "New ideas must wait.",
        Push {
            learning: -0.07,
            ..N
        },
    ),
    (
        "Gentle",
        "They make poor soldiers.",
        Push { arms: -0.09, ..N },
    ),
    (
        "Poor farmers",
        "They would rather do anything else.",
        Push { food: -0.07, ..N },
    ),
    (
        "Homebodies",
        "Far lands slip from their hands.",
        Push {
            governs: -0.10,
            ..N
        },
    ),
];

/// What an act is aimed at.
#[derive(Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Aim {
    Own,
    Realm,
    Foreign,
    Region,
    Law,
    God,
    /// Chosen from a list of its own: a prayer, an offer.
    Item,
}

pub struct ActKind {
    pub id: u8,
    pub name: &'static str,
    pub group: &'static str,
    pub aim: Aim,
    pub cost: f64,
    pub odds: f64,
    pub note: &'static str,
    pub choices: &'static [&'static str],
}

pub const DREAMS: [&str; 7] = [
    "Settle free land",
    "Take a neighbor's land",
    "Make peace",
    "Guard the border",
    "Open the markets",
    "Build schools",
    "Put the house in order",
];
pub const SIGNS: [&str; 7] = [
    "A comet",
    "A dark sun",
    "A white stag",
    "A tree that blooms in winter",
    "A bell that rings by itself",
    "Two moons",
    "A silence of all birds",
];
pub const KINDNESSES: [&str; 8] = [
    "Lead a lost child home",
    "Give a sad ruler a good dog",
    "Let a late letter arrive",
    "Make one soldier miss",
    "Help a singer find the last line",
    "Wake a night guard in time",
    "Sit two old enemies on one bench",
    "Sit with someone for a night",
];
const WISHES: [&str; 4] = [
    "No standing wish",
    "Heal them when they fall sick",
    "Feed them in bad years",
    "Calm them when they quarrel",
];
pub const BODIES: [&str; 8] = [
    "farmer",
    "sailor",
    "thief",
    "child of the ruler's house",
    "monk",
    "soldier",
    "healer",
    "wandering stranger",
];

#[allow(clippy::too_many_arguments)]
const fn kind(
    id: u8,
    name: &'static str,
    group: &'static str,
    aim: Aim,
    cost: f64,
    odds: f64,
    note: &'static str,
    choices: &'static [&'static str],
) -> ActKind {
    ActKind {
        id,
        name,
        group,
        aim,
        cost,
        odds,
        note,
        choices,
    }
}

/// Choices for TEACH and LAW depend on the world and are made in `view.rs`.
pub const ACTS: [ActKind; 37] = [
    kind(
        act::DREAM,
        "Send a dream",
        "Whisper",
        Aim::Realm,
        9.0,
        0.50,
        "Puts a plan into a ruler's head. They read it in their own way.",
        &DREAMS,
    ),
    kind(
        act::SIGN,
        "Show a sign",
        "Whisper",
        Aim::Own,
        12.0,
        0.72,
        "Wakes their faith. Use one too often and nobody looks up.",
        &SIGNS,
    ),
    kind(
        act::TEACH,
        "Teach",
        "Give",
        Aim::Own,
        22.0,
        0.80,
        "A craft comes early. Too early, and they use it wrong.",
        &[],
    ),
    kind(
        act::HARVEST,
        "Bless the harvest",
        "Give",
        Aim::Realm,
        14.0,
        0.92,
        "Good harvests for 25 years.",
        &[],
    ),
    kind(
        act::CHILDREN,
        "Bless the cradles",
        "Give",
        Aim::Realm,
        14.0,
        0.90,
        "More children for 25 years.",
        &[],
    ),
    kind(
        act::HEAL,
        "Heal the sick",
        "Give",
        Aim::Realm,
        18.0,
        0.82,
        "Ends a plague in their land.",
        &[],
    ),
    kind(
        act::CALM,
        "Calm their hearts",
        "Give",
        Aim::Realm,
        16.0,
        0.82,
        "Less unrest for 20 years.",
        &[],
    ),
    kind(
        act::COURAGE,
        "Give courage",
        "Give",
        Aim::Realm,
        15.0,
        0.85,
        "Their soldiers stand firm for 12 years.",
        &[],
    ),
    kind(
        act::SHIELD,
        "Guard a place",
        "Give",
        Aim::Region,
        20.0,
        0.95,
        "No flood, fire or plague stays there for a century.",
        &[],
    ),
    kind(
        act::CHOSEN,
        "Choose a child",
        "Give",
        Aim::Own,
        26.0,
        1.0,
        "Someone is born who will matter. Nobody knows how.",
        &[],
    ),
    kind(
        act::APOSTLE,
        "Call an apostle",
        "Whisper",
        Aim::Own,
        12.0,
        1.0,
        "One person hears you clearly, and answers back. Dreams work better while they live.",
        &[],
    ),
    kind(
        act::RELIC,
        "Leave a relic",
        "Shape",
        Aim::Own,
        14.0,
        1.0,
        "An ordinary thing that grows stronger with every century it is remembered.",
        &legacy::RELICS,
    ),
    kind(
        act::HOLY,
        "Make a place holy",
        "Shape",
        Aim::Region,
        24.0,
        0.95,
        "People travel there, and faith grows around it.",
        &[],
    ),
    kind(
        act::SPRING,
        "Open a spring",
        "Shape",
        Aim::Region,
        22.0,
        0.95,
        "The land around it stays more fertile for good.",
        &[],
    ),
    kind(
        act::LAW,
        "Give a commandment",
        "Law",
        Aim::Own,
        30.0,
        0.85,
        "Works for centuries through everyone who keeps it. Words shift.",
        &[],
    ),
    kind(
        act::CLEAR,
        "Explain a law",
        "Law",
        Aim::Law,
        14.0,
        0.80,
        "Brings back the first wording, and upsets who lived by the new one.",
        &[],
    ),
    kind(
        act::UNSAY,
        "Take back a law",
        "Law",
        Aim::Law,
        10.0,
        0.75,
        "Frees them from it, at the price of some trust.",
        &[],
    ),
    kind(
        act::NIGHTMARE,
        "Send nightmares",
        "Wrath",
        Aim::Foreign,
        12.0,
        0.60,
        "A ruler abroad loses sleep, and then their nerve.",
        &[],
    ),
    kind(
        act::DROUGHT,
        "Hold back the rain",
        "Wrath",
        Aim::Realm,
        24.0,
        0.88,
        "Nine dry years. Clouds do not stop at borders.",
        &[],
    ),
    kind(
        act::FLOOD,
        "Send a flood",
        "Wrath",
        Aim::Region,
        24.0,
        0.90,
        "Drowns fields around one place.",
        &[],
    ),
    kind(
        act::QUAKE,
        "Shake the ground",
        "Wrath",
        Aim::Region,
        30.0,
        0.90,
        "Breaks a town and the land near it.",
        &[],
    ),
    kind(
        act::STORM,
        "Wreck their ships",
        "Wrath",
        Aim::Foreign,
        18.0,
        0.85,
        "Trade suffers for 12 years.",
        &[],
    ),
    kind(
        act::PLAGUE,
        "Send a plague",
        "Wrath",
        Aim::Realm,
        40.0,
        0.85,
        "It spreads along roads and may come home.",
        &[],
    ),
    kind(
        act::CURSE,
        "Curse a ruling house",
        "Wrath",
        Aim::Realm,
        26.0,
        0.80,
        "Seven unlucky generations, shortened to fifty years.",
        &[],
    ),
    kind(
        act::MERCY,
        "Lift a curse",
        "Wrath",
        Aim::Realm,
        6.0,
        1.0,
        "Takes back what you did to them. Mercy is remembered.",
        &[],
    ),
    kind(
        act::REMEMBER,
        "Carry a memory",
        "See",
        Aim::Item,
        10.0,
        1.0,
        "Take in the last day of a people that is gone, so something of it stays.",
        &[],
    ),
    kind(
        act::FORESEE,
        "Look ahead",
        "See",
        Aim::Own,
        20.0,
        1.0,
        "Shows what comes if you do nothing, and the next great disaster.",
        &[],
    ),
    kind(
        act::WARN,
        "Warn them",
        "See",
        Aim::Own,
        12.0,
        0.70,
        "They prepare for the disaster you have seen. If they listen.",
        &[],
    ),
    kind(
        act::WISH,
        "Leave a wish",
        "See",
        Aim::Own,
        4.0,
        1.0,
        "A servant acts for you while you sleep, at a higher price.",
        &WISHES,
    ),
    kind(
        act::GIFT,
        "Send a gift to a god",
        "Gods",
        Aim::God,
        15.0,
        1.0,
        "Another god gets your favor, and may remember it.",
        &[],
    ),
    kind(
        act::KINDNESS,
        "A small kindness",
        "Small",
        Aim::Own,
        0.0,
        1.0,
        "Free, once every ten years. Almost nobody notices.",
        &KINDNESSES,
    ),
    kind(
        act::FOLLOW,
        "Follow a family",
        "Small",
        Aim::Own,
        0.0,
        1.0,
        "One ordinary family, from now to the end.",
        &[],
    ),
    kind(
        act::LIVE,
        "Live one life",
        "Small",
        Aim::Own,
        30.0,
        1.0,
        "Be born among them and forget who you are, until you die.",
        &BODIES,
    ),
    kind(
        act::SPEAK,
        "Speak plainly",
        "Small",
        Aim::Own,
        60.0,
        0.60,
        "Once in all of history. Everyone will hear it.",
        &[],
    ),
    kind(
        act::ANSWER,
        "Answer a prayer",
        "Prayer",
        Aim::Item,
        0.0,
        1.0,
        "",
        &[],
    ),
    kind(
        act::ACCEPT,
        "Accept an offer",
        "Offer",
        Aim::Item,
        0.0,
        1.0,
        "",
        &[],
    ),
    kind(
        act::BRING_RAIN,
        "Bring rain",
        "Give",
        Aim::Realm,
        16.0,
        0.92,
        "Ends a drought in their land. Even in wet years it waters the fields.",
        &[],
    ),
];

pub fn kind_of(id: u8) -> Option<&'static ActKind> {
    ACTS.iter().find(|act| act.id == id)
}

/// What the player gets back for a request.
#[derive(Clone, Debug, Default, Serialize)]
pub struct Outcome {
    /// Whether it was done at all. If not, nothing changed and nothing was paid.
    pub done: bool,
    /// Whether it worked.
    pub took: bool,
    pub text: String,
}

impl Outcome {
    fn no(text: impl Into<String>) -> Outcome {
        Outcome {
            done: false,
            took: false,
            text: text.into(),
        }
    }
}

/// Price and odds before the player commits.
#[derive(Clone, Debug, Serialize)]
pub struct Quote {
    pub cost: u32,
    /// 0 to 100, or none when the odds stay hidden.
    pub odds: Option<u32>,
    /// Why it cannot be done, or empty.
    pub blocked: String,
    /// What helps and what hurts.
    pub why: Vec<String>,
}

/// Which news counts as coming from a deed, by event type and years passed.
pub fn leads_to(act: u8, choice: u32, news: u8, age: i32) -> bool {
    match (act, choice) {
        (act::DREAM, 0) => news == event::FOUNDING && age < 40,
        (act::DREAM, 1) => news == event::WAR && age < 35,
        (act::DREAM, 2 | 4) => news == event::DIPLOMACY && age < 40,
        (act::DREAM, 3) => matches!(news, event::WAR | event::DIPLOMACY) && age < 30,
        (act::DREAM, 5) => news == event::DISCOVERY && age < 60,
        (act::DREAM, _) => news == event::POLITICS && age < 30,
        (act::TEACH, _) => news == event::DISCOVERY && age < 120,
        (act::COURAGE | act::NIGHTMARE, _) => news == event::WAR && age < 20,
        (act::CURSE, _) => matches!(news, event::POLITICS | event::COLLAPSE) && age < 55,
        (act::STORM, _) => news == event::ECONOMY && age < 15,
        (act::DROUGHT | act::PLAGUE | act::FLOOD | act::QUAKE, _) => {
            matches!(news, event::COLLAPSE | event::DISASTER) && age < 25
        }
        (act::HOLY, _) => matches!(news, event::RELIGION | event::CULTURE) && age < 160,
        (act::HARVEST | act::CHILDREN | act::SPRING | act::BRING_RAIN, _) => {
            news == event::FOUNDING && age < 40
        }
        (act::CALM, _) => news == event::CULTURE && age < 40,
        _ => false,
    }
}

impl History {
    /// What an act would cost and how likely it is to work.
    pub fn quote(&self, kind: u8, target: u32, choice: u32) -> Quote {
        let mut quote = Quote {
            cost: 0,
            odds: None,
            blocked: String::new(),
            why: Vec::new(),
        };
        let Some(gods) = self.gods.as_ref() else {
            quote.blocked = "You are nobody's god yet.".into();
            return quote;
        };
        let (cost, odds, blocked) = self.weigh(gods, PLAYER, kind, target, choice, &mut quote.why);
        quote.cost = libm::ceil(cost) as u32;
        quote.blocked = blocked;
        if gods.mode & mode::HARD == 0 {
            quote.odds = Some(libm::round(odds * 100.0) as u32);
        }
        quote
    }

    /// The price, the odds and what stands in the way.
    fn weigh(
        &self,
        gods: &Gods,
        index: usize,
        id: u8,
        target: u32,
        choice: u32,
        why: &mut Vec<String>,
    ) -> (f64, f64, String) {
        let Some(kind) = kind_of(id) else {
            return (0.0, 0.0, "No god can do that.".into());
        };
        let god = &gods.gods[index];
        let flock = god.civ;
        let player = index == PLAYER;
        let (civ, region) = self.target_of(flock, kind.aim, target);
        let mut cost = kind.cost;
        let mut odds = kind.odds;
        let no = |text: &str| (kind.cost, 0.0, text.to_owned());
        if player && gods.life.is_some() {
            return no("You are living a mortal life and have forgotten your powers.");
        }
        if god.ended.is_some() {
            return no("Nobody is left who would hear you.");
        }
        if flock == 0 && !matches!(kind.aim, Aim::God | Aim::Item | Aim::Region) {
            return no("You have no people at the moment.");
        }
        match kind.aim {
            Aim::Realm | Aim::Foreign if civ == 0 => return no("Choose a people first."),
            Aim::Foreign if civ == flock => return no("That would hit your own people."),
            Aim::Region if region == 0 => return no("Choose a place on land first."),
            _ => {}
        }
        match id {
            act::ANSWER => {
                let Some(prayer) = gods.prayers.iter().find(|p| p.id == target) else {
                    return no("Nobody is asking for that any more.");
                };
                if prayer.act == act::KINDNESS {
                    return (2.0, 1.0, String::new());
                }
                let (cost, odds, blocked) = self.weigh(
                    gods,
                    index,
                    prayer.act,
                    prayer.target,
                    prayer.choice,
                    &mut Vec::new(),
                );
                why.push("They asked for it, so it costs less and works better.".into());
                return (cost * 0.65, (odds + 0.12).min(0.98), blocked);
            }
            act::ACCEPT => {
                return match gods.offers.iter().find(|o| o.id == target && !o.taken) {
                    Some(offer) => (offer.cost, 1.0, String::new()),
                    None => no("That offer is gone."),
                };
            }
            act::KINDNESS if self.year - gods.last_kindness < 10 => {
                return no("One small kindness every ten years.");
            }
            act::FOLLOW if gods.family.as_ref().is_some_and(|f| f.ended.is_none()) => {
                return no("You already follow a family.");
            }
            act::SPEAK if gods.spoke => return no("You have said what you had to say."),
            act::SPEAK if self.furthest < 6 => {
                return no(
                    "Only once people can hear each other everywhere, in the Information Age.",
                );
            }
            act::WARN if gods.omen.is_none() => {
                return no("You have not seen anything coming. Look ahead first.");
            }
            act::WARN if gods.omen.is_some_and(|o| o.2) => {
                return no("They have been warned already.");
            }
            act::LAW if choice as usize >= laws::LAWS.len() => return no("Choose a commandment."),
            act::LAW
                if gods
                    .laws
                    .iter()
                    .any(|l| l.ended.is_none() && u32::from(l.kind) == choice) =>
            {
                return no("That is already a law.");
            }
            act::CLEAR | act::UNSAY => {
                let Some(law) = gods
                    .laws
                    .iter()
                    .find(|l| l.id == target && l.ended.is_none())
                else {
                    return no("Choose one of your laws.");
                };
                if id == act::CLEAR && law.reading == 0 {
                    return no("It still means what you said.");
                }
            }
            act::TEACH => {
                let known = self.civ(flock).knowledge;
                let Some(&(level, _)) = DISCOVERIES.get(choice as usize) else {
                    return no("Choose something to teach.");
                };
                if level <= known {
                    return no("They know that already.");
                }
                let gap = level - known;
                odds -= 0.75 * (gap - 0.15).max(0.0);
                cost += 26.0 * gap;
                if gap > 0.45 {
                    why.push("Far ahead of their time: it will probably go wrong.".into());
                } else if gap > 0.2 {
                    why.push("A little ahead of their time.".into());
                } else {
                    why.push("They are almost there by themselves.".into());
                }
            }
            act::APOSTLE if gods.apostle.is_some() => return no("Someone hears you already."),
            act::RELIC if gods.relics.len() >= 5 => {
                return no("Five relics are enough for one world.");
            }
            act::REMEMBER if !self.the_gone(gods).contains(&(target as u16)) => {
                return no("Choose a people that is gone.");
            }
            act::GIFT
                if target == 0
                    || gods
                        .gods
                        .get(target as usize)
                        .is_none_or(|g| g.ended.is_some()) =>
            {
                return no("Choose another god.");
            }
            act::HEAL if !self.sick(civ) => return no("Nobody is sick there."),
            act::MERCY => {
                if !gods
                    .boons
                    .iter()
                    .any(|b| b.god == index && b.civ == civ && harmful(&b.push))
                {
                    return no("Nothing of yours weighs on them.");
                }
            }
            act::DREAM if self.civ(civ).stage == stage::TRIBE && choice != 6 && choice != 5 => {
                return no("A tribe only understands dreams about itself: schools or order.");
            }
            act::DREAM if choice == 1 && self.prey_of(civ).is_none() => {
                return no("There is no one to take land from.");
            }
            act::DREAM if choice == 2 && self.wars_of(civ).is_empty() => {
                return no("They are not at war.");
            }
            _ => {}
        }
        if !player {
            return (cost, odds, String::new());
        }
        if DOMAINS[god.nature as usize % DOMAINS.len()].1.contains(&id) {
            cost *= 0.7;
            odds += 0.08;
            why.push("This is your own field.".into());
        }
        let abroad = kind.aim != Aim::Own && kind.aim != Aim::Law && civ != 0 && civ != flock;
        if abroad && !matches!(kind.aim, Aim::God | Aim::Item) {
            let belief = self.belief_in(god, civ);
            cost *= 1.4 - 0.4 * belief;
            odds -= 0.15 * (1.0 - belief);
            why.push("Your voice is fainter among strangers.".into());
        }
        // More listeners give more favor, but a crowd is also harder to move.
        if abroad_or_own(kind.aim) {
            cost *= 1.0 + 0.16 * (libm::log10(1.0 + god.believers) - 3.0).max(0.0);
        }
        // The same thing twice is worth less.
        let again = gods
            .deeds
            .iter()
            .rev()
            .take_while(|d| self.year - d.year < 120)
            .filter(|d| d.god == PLAYER && d.act == id)
            .count();
        if again > 0 && cost > 0.0 && !matches!(id, act::LAW | act::GIFT) {
            cost *= 1.0 + 0.3 * again as f64;
            why.push("You did this not long ago.".into());
        }
        if gods.apostle.is_some()
            && matches!(
                id,
                act::DREAM | act::SIGN | act::WARN | act::LAW | act::CLEAR
            )
        {
            odds += 0.10;
            why.push("Your apostle explains it to them.".into());
        }
        if gods.image > 0.5 && matches!(id, act::DREAM | act::LAW | act::CLEAR | act::WARN) {
            odds -= 0.25 * (gods.image - 0.5);
            why.push("They listen to the statue more than to you.".into());
        }
        if gods.usurper.is_some() && id != act::LIVE && abroad_or_own(kind.aim) {
            cost *= 1.3;
            why.push("Someone speaks in your voice and drowns you out.".into());
        }
        if matches!(
            id,
            act::DREAM | act::SIGN | act::CLEAR | act::WARN | act::SPEAK
        ) {
            let belief = self.belief_in(god, if civ == 0 { flock } else { civ });
            odds += 0.38 * (belief - 0.45);
            if belief > 0.6 {
                why.push("They believe in you deeply.".into());
            } else if belief < 0.3 {
                why.push("Few of them believe in you.".into());
            }
        }
        if matches!(id, act::SIGN | act::HEAL | act::HOLY) && self.civ(flock).knowledge > 3.5 {
            cost *= 1.0 + 0.16 * (self.civ(flock).knowledge - 3.5);
            why.push("Their scholars look for other explanations.".into());
        }
        if god.spoiled > 0.35 && matches!(kind.group, "Give") {
            why.push("They have come to expect miracles. Too many make them weak.".into());
        }
        if flock != 0 && matches!(id, act::LAW) {
            let (which, way) = laws::LAWS[choice as usize].soul;
            let fit = gods.soul[which] * way;
            odds += 0.25 * fit;
            if fit > 0.25 {
                why.push("It suits their character.".into());
            } else if fit < -0.25 {
                why.push("It goes against their character.".into());
            }
            let many = gods.laws.iter().filter(|l| l.ended.is_none()).count();
            cost += 7.0 * many as f64;
        }
        odds = odds.clamp(0.03, 1.0);
        let blocked = if libm::ceil(cost) > god.favor {
            "You do not have enough favor.".to_owned()
        } else {
            String::new()
        };
        (cost, odds, blocked)
    }

    /// The civ and region an act is about.
    fn target_of(&self, flock: u16, aim: Aim, target: u32) -> (u16, u16) {
        match aim {
            Aim::Realm | Aim::Foreign => {
                let civ = target as u16;
                let fine = civ != 0 && (civ as usize) < self.civs.len() && self.is_alive(civ);
                if fine {
                    (civ, self.civ(civ).home)
                } else {
                    (0, 0)
                }
            }
            Aim::Region => {
                let region = target as usize;
                if region == 0 || region >= self.owner.len() {
                    (0, 0)
                } else {
                    (self.folk_at(region), region as u16)
                }
            }
            _ if flock != 0 => (flock, self.civ(flock).home),
            _ => (0, 0),
        }
    }

    pub(super) fn sick(&self, civ: u16) -> bool {
        self.lands_of(civ)
            .into_iter()
            .any(|r| self.has_state(r, land_state::PLAGUE))
    }

    /// The weakest neighbor that is not a friend.
    pub(super) fn prey_of(&self, civ: u16) -> Option<u16> {
        self.contacts_of(civ)
            .into_iter()
            .filter(|&n| self.civ(n).stage > stage::TRIBE)
            .filter(|&n| !matches!(self.status_between(civ, n), status::ALLIED | status::WAR))
            .min_by(|&a, &b| {
                self.strength(a)
                    .total_cmp(&self.strength(b))
                    .then(a.cmp(&b))
            })
    }

    /// A request from the player. Called between two years.
    pub fn divine(&mut self, kind: u8, target: u32, choice: u32) -> Outcome {
        if kind == act::ASCEND {
            let done = self.wake_gods(target as u16, choice);
            return Outcome {
                done,
                took: done,
                text: if done {
                    "They looked up.".into()
                } else {
                    "Those people cannot be chosen.".into()
                },
            };
        }
        let Some(mut gods) = self.gods.take() else {
            return Outcome::no("You are nobody's god yet.");
        };
        gods.asking = Some(gods.asked);
        let outcome = self.perform(&mut gods, PLAYER, kind, target, choice);
        gods.asking = None;
        gods.asked += u32::from(outcome.done);
        self.gods = Some(gods);
        outcome
    }

    /// One act by one god: pay, roll, and let the world deal with it.
    pub(super) fn perform(
        &mut self,
        gods: &mut Gods,
        index: usize,
        id: u8,
        target: u32,
        choice: u32,
    ) -> Outcome {
        let (cost, odds, blocked) = self.weigh(gods, index, id, target, choice, &mut Vec::new());
        if !blocked.is_empty() {
            return Outcome::no(blocked);
        }
        let Some(kind) = kind_of(id) else {
            return Outcome::no("No god can do that.");
        };
        if !kind.choices.is_empty() && choice as usize >= kind.choices.len() {
            return Outcome::no("Choose what exactly first.");
        }
        gods.gods[index].favor -= libm::ceil(cost);
        if id == act::ANSWER {
            return self.answer(gods, target, odds);
        }
        if id == act::ACCEPT {
            return self.accept(gods, target);
        }
        let took = gods.dice.chance(odds);
        self.carry_out(gods, index, kind, target, choice, took)
    }

    pub(super) fn carry_out(
        &mut self,
        gods: &mut Gods,
        index: usize,
        kind: &ActKind,
        target: u32,
        choice: u32,
        took: bool,
    ) -> Outcome {
        let flock = gods.gods[index].civ;
        let (civ, region) = self.target_of(flock, kind.aim, target);
        let deed = gods.deeds.len() as u32 + 1;
        let nth = gods.asking;
        // The deed is listed first, so that what it sets off can point to it.
        gods.deeds.push(Deed {
            id: deed,
            god: index,
            year: self.year,
            act: kind.id,
            choice,
            civ,
            region,
            took,
            text: String::new(),
            echoes: Vec::new(),
            nth,
        });
        let mut text = self.effect_of(
            gods, index, kind.id, target, choice, took, deed, civ, region,
        );
        if index == PLAYER {
            if took && civ == flock {
                text.push_str(self.shake_usurper(gods, kind.id));
            }
            if kind.id != act::APOSTLE {
                text.push_str(&self.apostle_says(gods, kind, took));
            }
        }
        gods.deeds[deed as usize - 1].text = text.clone();
        let cruel = kind.group == "Wrath" && kind.id != act::MERCY;
        let helps = matches!(kind.group, "Give")
            || matches!(kind.id, act::MERCY | act::KINDNESS | act::WARN);
        let god = &mut gods.gods[index];
        if cruel {
            god.cruel += 1;
        }
        if helps {
            god.kind += 1;
        }
        if took && civ == flock && matches!(kind.group, "Give") {
            god.spoiled = (god.spoiled + 0.07).min(1.0);
            god.fervor = (god.fervor + 0.05).min(1.0);
        }
        if index == PLAYER && cruel && civ != flock {
            // Their god takes it personally.
            for other in &mut gods.gods[1..] {
                if other.civ == civ && civ != 0 {
                    other.feeling = (other.feeling - 0.35).max(-1.0);
                    if other.pact > self.year {
                        other.pact = 0;
                        other.feeling = -1.0;
                        gods.broken_pacts += 1;
                    }
                }
            }
            gods.nudge(soul::MERCY, -0.05);
        }
        Outcome {
            done: true,
            took,
            text,
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn boon(
        &self,
        gods: &mut Gods,
        god: usize,
        deed: u32,
        name: &'static str,
        civ: u16,
        region: u16,
        years: i32,
        push: Push,
    ) {
        gods.boons.push(Boon {
            god,
            deed,
            name,
            civ,
            region,
            until: self.year + years,
            push,
        });
    }

    #[allow(clippy::too_many_arguments)]
    fn effect_of(
        &mut self,
        gods: &mut Gods,
        index: usize,
        id: u8,
        target: u32,
        choice: u32,
        took: bool,
        deed: u32,
        civ: u16,
        region: u16,
    ) -> String {
        let people = if civ == 0 {
            "Nobody".to_owned()
        } else {
            self.civ(civ).name.clone()
        };
        let place = if region == 0 {
            String::new()
        } else {
            self.region_name(region).to_owned()
        };
        let year = self.year;
        match id {
            act::DREAM => self.dream(gods, index, civ, choice, took, deed),
            act::SIGN => {
                let sign = SIGNS[choice as usize];
                let seen = gods
                    .deeds
                    .iter()
                    .filter(|d| d.god == index && d.act == act::SIGN && d.choice == choice)
                    .count();
                let god = &mut gods.gods[index];
                if !took {
                    god.fervor = (god.fervor - 0.04).max(0.0);
                    return match gods.dice.below(3) {
                        0 => format!(
                            "{sign} over {people}. The priests read it wrong and went home worried."
                        ),
                        1 => format!(
                            "{sign} over {people}. It was cloudy, and only a goatherd saw it."
                        ),
                        _ => format!(
                            "{sign} over {people}. They agreed it must mean something, and forgot it."
                        ),
                    };
                }
                god.fervor = (god.fervor + 0.22 / seen.max(1) as f64).min(1.0);
                match choice {
                    0 | 1 => self.boon(
                        gods,
                        index,
                        deed,
                        "The sign of war",
                        civ,
                        0,
                        8,
                        Push {
                            arms: 0.10,
                            wars: 0.2,
                            ..N
                        },
                    ),
                    2 | 3 => self.boon(
                        gods,
                        index,
                        deed,
                        "The gentle sign",
                        civ,
                        0,
                        15,
                        Push {
                            stability: 0.05,
                            wars: -0.2,
                            ..N
                        },
                    ),
                    4 => self.boon(
                        gods,
                        index,
                        deed,
                        "The bell",
                        civ,
                        0,
                        15,
                        Push {
                            governs: 0.08,
                            stability: 0.02,
                            ..N
                        },
                    ),
                    _ => self.boon(
                        gods,
                        index,
                        deed,
                        "The riddle",
                        civ,
                        0,
                        20,
                        Push {
                            learning: 0.06,
                            ..N
                        },
                    ),
                }
                let home = self.civ(civ).home;
                let what = sign.to_lowercase();
                let text = match seen {
                    0 | 1 => {
                        format!("The *{people}* saw {what}, and will speak of it for generations.")
                    }
                    2 | 3 => format!("Again the *{people}* saw {what}. It became a feast day."),
                    _ => format!("The *{people}* saw {what} once more. Children yawned."),
                };
                self.log(
                    event::RELIGION,
                    &[civ],
                    home,
                    seen <= 1 && index == PLAYER,
                    text.clone(),
                );
                plain(&text)
            }
            act::TEACH => self.teach(gods, index, civ, choice, took, deed),
            act::HARVEST => {
                let push = if took {
                    Push { food: 0.16, ..N }
                } else {
                    Push { food: 0.04, ..N }
                };
                self.boon(gods, index, deed, "Blessed harvest", civ, 0, 25, push);
                if took {
                    format!("The fields of {people} stood high. It will last a generation.")
                } else {
                    format!("Rain fell on {people}, but at the wrong time. It helped a little.")
                }
            }
            act::CHILDREN => {
                let push = if took {
                    Push { births: 0.005, ..N }
                } else {
                    Push { births: 0.001, ..N }
                };
                self.boon(gods, index, deed, "Full cradles", civ, 0, 25, push);
                if took {
                    format!("Every second house in {people} had twins.")
                } else {
                    format!("A few more cradles rocked in {people}, no more.")
                }
            }
            act::HEAL => {
                if !took {
                    return format!(
                        "The sick of {people} drank from the holy well. It did not help."
                    );
                }
                for r in self.lands_of(civ) {
                    self.cure(r);
                }
                let god = &mut gods.gods[index];
                god.fervor = (god.fervor + 0.12).min(1.0);
                format!("The fever broke in {people} within a week.")
            }
            act::CALM => {
                let push = if took {
                    Push {
                        stability: 0.12,
                        wars: -0.2,
                        ..N
                    }
                } else {
                    Push {
                        stability: 0.02,
                        ..N
                    }
                };
                self.boon(gods, index, deed, "Calm hearts", civ, 0, 20, push);
                if took {
                    format!("Quarrels in {people} ended at the table instead of in the street.")
                } else {
                    format!("{people} slept better for a while. Then it was morning.")
                }
            }
            act::COURAGE => {
                let push = if took {
                    Push { arms: 0.20, ..N }
                } else {
                    Push { arms: 0.04, ..N }
                };
                self.boon(gods, index, deed, "Courage", civ, 0, 12, push);
                if took {
                    format!("The soldiers of {people} walked forward singing.")
                } else {
                    format!("The soldiers of {people} sang, though not very loudly.")
                }
            }
            act::SHIELD => {
                if !took {
                    return format!(
                        "Your hand slipped over {place}. It is as safe as any other place."
                    );
                }
                gods.shields.push((region, year + 100));
                format!("{place} is under your hand for a hundred years.")
            }
            act::CHOSEN => {
                self.choose_child(gods, deed, civ);
                format!(
                    "A child was born in {people} with a strange mark. The midwife said nothing."
                )
            }
            act::HOLY => {
                if !took {
                    return format!("People slept on the hill of {place} and dreamed of food.");
                }
                let god_name = gods.gods[index].name.clone();
                self.add_site(
                    site_kind::TEMPLE,
                    // In the wild it belongs to those who walk there.
                    if civ == 0 { flock_of(gods, index) } else { civ },
                    region,
                    format!("Shrine of {god_name}"),
                );
                for r in self.near(region, 2) {
                    let belief = &mut gods.gods[index].belief[r as usize];
                    *belief = (*belief + 0.35).min(1.0);
                }
                self.boon(
                    gods,
                    index,
                    deed,
                    "Pilgrim roads",
                    civ.max(flock_of(gods, index)),
                    0,
                    150,
                    Push {
                        wealth: 0.05,
                        stability: 0.02,
                        ..N
                    },
                );
                let civs: Vec<u16> = (civ != 0).then_some(civ).into_iter().collect();
                let text =
                    format!("Pilgrims began to walk to {place}, where *{god_name}* had spoken.");
                self.log(event::RELIGION, &civs, region, true, text);
                format!("{place} is holy now. The first pilgrim sold bread to the second.")
            }
            act::SPRING => {
                if !took {
                    return format!("You struck the rock at {place}. It was just a rock.");
                }
                for r in self.near(region, 1) {
                    gods.springs
                        .push((r, if r == region { 0.35 } else { 0.15 }));
                }
                format!("Water rose at {place}, and the land around it will stay green.")
            }
            act::BRING_RAIN => self.bring_rain(gods, index, deed, civ, took),
            act::LAW => self.give_law(gods, index, choice, took, deed, civ),
            act::CLEAR => {
                let Some(law) = gods.laws.iter_mut().find(|l| l.id == target) else {
                    return String::new();
                };
                if !took {
                    return format!("They listened, nodded, and kept saying \"{}\".", law.text());
                }
                law.reading = 0;
                law.past.push((year, 0));
                gods.image = (gods.image - 0.10).max(0.0);
                let words = law.text();
                let stability = &mut self.civ_mut(civ).stability;
                *stability = (*stability - 0.08).max(0.0);
                format!("You said it again: \"{words}\". Some wept, and some lost their jobs.")
            }
            act::UNSAY => {
                let Some(law) = gods.laws.iter_mut().find(|l| l.id == target) else {
                    return String::new();
                };
                let words = law.text();
                if !took {
                    return format!("You took back \"{words}\". They kept it anyway.");
                }
                law.ended = Some(year);
                law.keepers.clear();
                let god = &mut gods.gods[index];
                god.fervor = (god.fervor - 0.15).max(0.0);
                format!("\"{words}\" is no longer a law. The stone it stood on is a bench now.")
            }
            act::NIGHTMARE => {
                if !took {
                    return format!("The ruler of {people} slept well and dreamed of fish.");
                }
                let civ_ref = self.civ_mut(civ);
                civ_ref.stability = (civ_ref.stability - 0.10).max(0.0);
                self.boon(
                    gods,
                    index,
                    deed,
                    "Nightmares",
                    civ,
                    0,
                    10,
                    Push {
                        arms: -0.10,
                        stability: -0.05,
                        ..N
                    },
                );
                self.plant_plan(civ, plan::MEND, 0, 12);
                format!("The ruler of {people} has not slept for a month, and it shows.")
            }
            act::DROUGHT => {
                let years = if took { 9 } else { 2 };
                let land = self.lands_of(civ);
                for &r in &land {
                    self.drought[r as usize] = self.drought[r as usize].max(years);
                }
                if took && civ != 0 {
                    let home = self.civ(civ).home;
                    let text = format!("The rain stayed away from *{people}*, year after year.");
                    self.log(event::DISASTER, &[civ], home, index == PLAYER, text);
                    // Clouds do not stop at borders.
                    for r in land {
                        for n in self.world.regions[r as usize].neighbors.clone() {
                            if gods.dice.chance(0.3) {
                                self.drought[n as usize] = self.drought[n as usize].max(3);
                            }
                        }
                    }
                    format!("No rain over {people}. Their neighbors are looking up as well.")
                } else {
                    format!("You held the clouds back from {people}, but they slipped through.")
                }
            }
            act::FLOOD => self.hurt(gods, index, deed, region, took, 0.30, "flood"),
            act::QUAKE => self.hurt(gods, index, deed, region, took, 0.38, "quake"),
            act::STORM => {
                let push = if took {
                    Push { wealth: -0.22, ..N }
                } else {
                    Push { wealth: -0.04, ..N }
                };
                self.boon(gods, index, deed, "Storms", civ, 0, 12, push);
                if took {
                    format!("The harbors of {people} are full of broken masts.")
                } else {
                    format!(
                        "The storm passed {people} and sank three fishing boats, two of them empty."
                    )
                }
            }
            act::PLAGUE => {
                if !took || !self.send_plague(civ) {
                    return format!(
                        "The sickness did not take hold in {people}. They had begun to wash."
                    );
                }
                format!("A fever began in {people}. It will not ask whose people it meets next.")
            }
            act::CURSE => {
                if !took {
                    return format!("You cursed the house that rules {people}. The cat died.");
                }
                self.boon(
                    gods,
                    index,
                    deed,
                    "A cursed house",
                    civ,
                    0,
                    50,
                    Push {
                        stability: -0.11,
                        governs: -0.08,
                        ..N
                    },
                );
                format!(
                    "Nothing will go right for the house that rules {people}. Not for fifty years."
                )
            }
            act::MERCY => {
                gods.boons
                    .retain(|b| !(b.god == index && b.civ == civ && harmful(&b.push)));
                for r in self.lands_of(civ) {
                    self.drought[r as usize] = self.drought[r as usize].min(1);
                    let belief = &mut gods.gods[index].belief[r as usize];
                    *belief = (*belief + 0.12).min(1.0);
                }
                let god = &mut gods.gods[index];
                god.fervor = (god.fervor + 0.10).min(1.0);
                gods.nudge(soul::MERCY, 0.10);
                format!("It stopped. {people} will tell their children that you can be moved.")
            }
            act::FORESEE => self.foresee(gods, civ),
            act::WARN => {
                let Some(omen) = gods.omen.as_mut() else {
                    return String::new();
                };
                if !took {
                    return format!("{people} made a festival out of your warning. There is cake.");
                }
                omen.2 = true;
                format!("{people} began to dig cellars and store grain. Their neighbors laugh.")
            }
            act::WISH => {
                gods.wish = choice as u8;
                match choice {
                    0 => "Your servant may rest.".to_owned(),
                    _ => format!(
                        "Your servant wrote it down: \"{}\".",
                        WISHES[choice as usize]
                    ),
                }
            }
            act::GIFT => {
                let god = &mut gods.gods[target as usize];
                god.favor += 12.0;
                god.feeling = (god.feeling + 0.30).min(1.0);
                format!(
                    "{} accepted your gift and looked at it for a long time.",
                    god.name
                )
            }
            act::KINDNESS => self.be_kind(gods, deed, choice, civ),
            act::FOLLOW => self.begin_family(gods, civ),
            act::SPEAK => {
                gods.spoke = true;
                let home = self.civ(civ).home;
                let name = gods.gods[index].name.clone();
                if took {
                    gods.gods[index].fervor = 1.0;
                    for value in &mut gods.gods[index].belief {
                        *value = (*value + 0.15).min(1.0);
                    }
                    let text = format!(
                        "One morning everyone heard *{name}* speak, in their own language."
                    );
                    let event = self.log(event::RELIGION, &[civ], home, true, text);
                    self.mark_epoch(event);
                    "You spoke, and for one day nobody argued. They are still deciding what you meant.".to_owned()
                } else {
                    gods.gods[index].fervor *= 0.6;
                    let text = format!(
                        "A voice spoke to everyone. Experts in *{people}* called it a malfunction."
                    );
                    self.log(event::RELIGION, &[civ], home, true, text);
                    "You spoke to everyone at once. By evening it was an advertising stunt."
                        .to_owned()
                }
            }
            act::APOSTLE => self.call_apostle(gods, civ),
            act::RELIC => self.leave_relic(gods, choice, civ, deed),
            act::REMEMBER => self.carry_memory(gods, target as u16, deed),
            act::LIVE => self.begin_life(gods, civ, choice, deed),
            _ => String::new(),
        }
    }

    /// Regions within some steps over land, the middle one first.
    pub(super) fn near(&self, region: u16, steps: usize) -> Vec<u16> {
        let mut near = vec![region];
        let mut start = 0;
        for _ in 0..steps {
            let end = near.len();
            for at in start..end {
                for &n in &self.world.regions[near[at] as usize].neighbors {
                    if !near.contains(&n) {
                        near.push(n);
                    }
                }
            }
            start = end;
        }
        near
    }

    /// What a ruler makes of a dream depends on the ruler.
    fn dream(
        &mut self,
        gods: &mut Gods,
        index: usize,
        civ: u16,
        choice: u32,
        took: bool,
        deed: u32,
    ) -> String {
        let people = self.civ(civ).name.clone();
        let ruler = match self.civ(civ).ruler {
            0 => format!("the chief of {people}"),
            id => format!("{} of {people}", self.person(id).name),
        };
        let wanted = match choice {
            0 => plan::SETTLE,
            1 => plan::CONQUER,
            2 => plan::NONE,
            3 => plan::GUARD,
            4 => plan::TRADE,
            5 => plan::LEARN,
            _ => plan::MEND,
        };
        let temper = self.civ(civ).temper;
        if !took {
            // A bold ruler sees war in everything, a fearful one sees walls.
            let misread = gods.dice.chance(0.5);
            return match (misread, self.prey_of(civ)) {
                (true, Some(prey)) if temper > 0.55 && wanted != plan::CONQUER => {
                    self.plant_plan(civ, plan::CONQUER, prey, 15);
                    let other = self.civ(prey).name.clone();
                    gods.echo(
                        deed,
                        self.year,
                        0,
                        format!("The dream was read as a call to arms against {other}."),
                    );
                    format!("{ruler} dreamed of it, and woke up thinking of war with {other}.")
                }
                (true, _) if wanted != plan::GUARD => {
                    self.plant_plan(civ, plan::GUARD, 0, 12);
                    format!("{ruler} dreamed of it, woke up afraid, and ordered a wall.")
                }
                _ => format!("{ruler} dreamed of it, and blamed the cheese."),
            };
        }
        match choice {
            1 => {
                let Some(prey) = self.prey_of(civ) else {
                    return format!("{ruler} woke up angry at nobody.");
                };
                self.plant_plan(civ, plan::CONQUER, prey, 25);
                let key = pair(civ, prey);
                if let Some(pact) = self.pacts.get_mut(&key) {
                    pact.warmth = (pact.warmth - 0.25).max(-1.0);
                }
                let other = self.civ(prey).name.clone();
                format!("{ruler} woke up and asked for a map of {other}.")
            }
            2 => {
                for other in self.wars_of(civ) {
                    let key = pair(civ, other);
                    self.make_peace(key);
                    if let Some(pact) = self.pacts.get_mut(&key) {
                        pact.warmth = (pact.warmth + 0.25).min(1.0);
                    }
                }
                self.plant_plan(civ, plan::MEND, 0, 15);
                format!("{ruler} woke up and sent for a white flag and a good cook.")
            }
            _ => {
                let about = if wanted == plan::GUARD {
                    self.mind(civ).fears
                } else {
                    0
                };
                self.plant_plan(civ, wanted, about, 25);
                let push = match wanted {
                    plan::SETTLE => Push {
                        governs: 0.08,
                        births: 0.001,
                        ..N
                    },
                    plan::GUARD => Push { arms: 0.08, ..N },
                    plan::TRADE => Push { wealth: 0.08, ..N },
                    plan::LEARN => Push {
                        learning: 0.09,
                        ..N
                    },
                    _ => Push {
                        stability: 0.05,
                        ..N
                    },
                };
                self.boon(gods, index, deed, "A dream come true", civ, 0, 25, push);
                let what = match wanted {
                    plan::SETTLE => "asked who lives beyond the hills",
                    plan::GUARD => "walked along the border for three days",
                    plan::TRADE => "invited every merchant in the city to breakfast",
                    plan::LEARN => "gave the old stables to the teachers",
                    _ => "began to read the complaints",
                };
                format!("{ruler} woke up and {what}.")
            }
        }
    }

    fn teach(
        &mut self,
        gods: &mut Gods,
        index: usize,
        civ: u16,
        choice: u32,
        took: bool,
        deed: u32,
    ) -> String {
        let (level, what) = DISCOVERIES[choice as usize];
        let people = self.civ(civ).name.clone();
        let home = self.civ(civ).home as usize;
        let gap = (level - self.civ(civ).knowledge).max(0.0);
        if took {
            let gain = (gap + 0.02).min(0.28);
            self.civ_mut(civ).knowledge += gain;
            self.knowledge[home] += gain;
            self.boon(
                gods,
                index,
                deed,
                "New teachers",
                civ,
                0,
                30,
                Push {
                    learning: 0.08,
                    ..N
                },
            );
            gods.nudge(soul::CURIOSITY, 0.08);
            return if gap <= 0.28 {
                format!("{people} learned to {what}. They think they found it themselves.")
            } else {
                format!("{people} understood half of it. One day they will {what}.")
            };
        }
        // Too early: used wrong, or lost again.
        let civ_ref = self.civ_mut(civ);
        civ_ref.stability = (civ_ref.stability - 0.06 - 0.12 * gap.min(0.8)).max(0.0);
        self.boon(
            gods,
            index,
            deed,
            "A gift used wrong",
            civ,
            0,
            20,
            Push {
                stability: -0.05,
                learning: -0.04,
                ..N
            },
        );
        match gods.dice.below(4) {
            0 => format!(
                "You showed {people} how to {what}. They used it wrong, and a village burned."
            ),
            1 => format!(
                "You showed {people} how to {what}. Only one man understood, and he told no one."
            ),
            2 => format!(
                "You showed {people} how to {what}. They sold the idea to a neighbor for three cows."
            ),
            _ => format!("You showed {people} how to {what}. The priests locked it in a cellar."),
        }
    }

    fn give_law(
        &mut self,
        gods: &mut Gods,
        index: usize,
        choice: u32,
        took: bool,
        deed: u32,
        civ: u16,
    ) -> String {
        let people = self.civ(civ).name.clone();
        let words = laws::LAWS[choice as usize].text;
        if !took {
            return match gods.dice.below(3) {
                0 => format!(
                    "\"{words}\", you said. {people} had it carved on a stone and left it in the rain."
                ),
                1 => format!(
                    "\"{words}\", you said. The priests of {people} agreed, and nobody else did."
                ),
                _ => format!("\"{words}\", you said. {people} thought you meant somebody else."),
            };
        }
        let id = gods.laws.len() as u32 + 1;
        let next = self.year + gods.dice.between(50, 120);
        gods.laws.push(laws::Law {
            id,
            deed,
            kind: choice as u8,
            year: self.year,
            reading: 0,
            past: vec![(self.year, 0)],
            keepers: vec![(civ, 0.5)],
            next,
            split: None,
            ended: None,
        });
        let name = gods.gods[index].name.clone();
        let home = self.civ(civ).home;
        self.log(
            event::RELIGION,
            &[civ],
            home,
            true,
            format!("*{name}* gave the *{people}* a law: \"{words}\"."),
        );
        format!("\"{words}\". {people} carved it into stone, with only one mistake.")
    }

    /// Rain on a realm: ends its drought, and waters the fields for a time.
    fn bring_rain(
        &mut self,
        gods: &mut Gods,
        index: usize,
        deed: u32,
        civ: u16,
        took: bool,
    ) -> String {
        let people = self.civ(civ).name.clone();
        if !took {
            return match gods.dice.below(3) {
                0 => format!("You called the rain over {people}. The clouds broke up before noon."),
                1 => format!("The sky over {people} darkened, then cleared. Not a drop fell."),
                _ => format!("The people of {people} watched the horizon all day. No rain came."),
            };
        }
        let land = self.lands_of(civ);
        let dry = land
            .iter()
            .any(|&r| self.drought[r as usize] > 0 || self.has_state(r, land_state::DROUGHT));
        for &r in &land {
            self.drought[r as usize] = 0;
            self.set_state(r, land_state::DROUGHT, false);
        }
        self.boon(
            gods,
            index,
            deed,
            "Rain",
            civ,
            0,
            15,
            Push { food: 0.10, ..N },
        );
        if dry {
            let home = self.civ(civ).home;
            let text = format!("Rain returned to *{people}*, and the drought ended.");
            self.log(event::DISASTER, &[civ], home, index == PLAYER, text);
            match gods.dice.below(3) {
                0 => format!("The rain came back to {people}, and the dry years ended."),
                1 => format!("Water filled the wells of {people} again, and the drought broke."),
                _ => format!("A long rain fell on {people}. The dry spell was over."),
            }
        } else {
            match gods.dice.below(3) {
                0 => format!("Gentle rain fell on {people}, and the fields drank it in."),
                1 => format!("Rain crossed the land of {people}, and the wells rose."),
                _ => format!("Rain came to {people} before the dry years could begin."),
            }
        }
    }

    /// A blow to one place and, weaker, to what lies around it.
    #[allow(clippy::too_many_arguments)]
    fn hurt(
        &mut self,
        gods: &mut Gods,
        index: usize,
        deed: u32,
        region: u16,
        took: bool,
        harm: f64,
        what: &str,
    ) -> String {
        let place = self.region_name(region).to_owned();
        if gods.shields.iter().any(|s| s.0 == region) {
            return format!("Something stands over {place} and would not let you pass.");
        }
        if !took {
            return format!("The {what} at {place} was a small one. People came to watch.");
        }
        let civ = self.folk_at(region as usize);
        for r in self.near(region, 1) {
            let slot = r as usize;
            let share = if r == region { harm } else { harm * 0.35 };
            self.people[slot] *= 1.0 - share;
            self.ruin[slot] = (self.ruin[slot] + share).min(0.8);
            let belief = &mut gods.gods[index].belief[slot];
            *belief = (*belief * 0.8).min(1.0);
        }
        if civ != 0 {
            let civ_ref = self.civ_mut(civ);
            civ_ref.stability = (civ_ref.stability - 0.06).max(0.0);
            let name = self.civ(civ).name.clone();
            let text = match what {
                "flood" => {
                    format!("Water came over {place} in *{name}* and took whole streets with it.")
                }
                _ => format!("The ground shook under {place} in *{name}*, and towers fell."),
            };
            let event = self.log(event::DISASTER, &[civ], region, true, text.clone());
            gods.echo(deed, self.year, event, text);
        }
        match gods.dice.below(3) {
            0 => format!("{place} lies in ruins. They blame the baker, who was new in town."),
            1 => format!("{place} lies in ruins. Someone will build there again, and higher."),
            _ => format!("{place} lies in ruins. A temple is the only thing left standing."),
        }
    }
}

fn abroad_or_own(aim: Aim) -> bool {
    !matches!(aim, Aim::God | Aim::Item)
}

fn flock_of(gods: &Gods, index: usize) -> u16 {
    gods.gods[index].civ
}

pub(super) fn harmful(push: &Push) -> bool {
    push.stability < -0.01 || push.arms < -0.01 || push.wealth < -0.01 || push.food < -0.01
}

/// Without the stars that mark names.
pub(super) fn plain(text: &str) -> String {
    text.replace('*', "")
}
