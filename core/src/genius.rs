//! Great people, golden ages and dark ages.
//!
//! Conquerors, inventors, thinkers, artists and rebels are born out of what a
//! realm is going through, and their deeds are written from the same facts:
//! the war it fights, the drought it suffers, its port, its age.

use std::collections::{BTreeMap, BTreeSet};

use crate::{
    contract::{self, event, land_state, person_kind as kind, stage, status},
    effects::Effect,
    hash::StateHasher,
    history::History,
};

/// Most great people one world makes.
const MOST_PEOPLE: usize = 140;
const MOST_GOLDEN: u32 = 16;
const MOST_DARK: u32 = 6;
/// Years a great person's mark lasts after their death.
const AFTERGLOW: i32 = 20;
/// Years between two golden ages of one realm, start to start.
const GOLDEN_GAP: i32 = 250;
/// Years between two dark ages in the world.
const DARK_GAP: i32 = 650;
/// Chance per realm and year, before the realm's own conditions.
const RATE: f64 = 0.0009;
/// Most epic poems one world makes.
const MOST_EPICS: u32 = 24;
/// Years between two new epics.
const EPIC_GAP: i32 = 8;
/// Longest an epic title may be, so its event still fits in 120 characters.
const EPIC_TITLE_LIMIT: usize = 36;
/// Chance that a great victory or a new crown inspires an epic.
const EPIC_CHANCE: f64 = 0.55;

const EPIC_VICTORY: u8 = 0;
const EPIC_FOUNDING: u8 = 1;
const EPIC_GOLDEN: u8 = 2;

const EPIC_NOUNS: [&str; 10] = [
    "Song",
    "Lay",
    "Saga",
    "Tale",
    "Book",
    "Ballad",
    "Chronicle",
    "Legend",
    "Hymn",
    "Epic",
];
const EPIC_VICTORY_WORDS: [&str; 8] = [
    "Red", "Long", "Great", "Iron", "Bitter", "Bright", "Last", "High",
];
const EPIC_FOUNDING_WORDS: [&str; 8] = [
    "First", "New", "Stone", "Proud", "Old", "High", "Strong", "Early",
];
const EPIC_GOLDEN_WORDS: [&str; 8] = [
    "Golden", "Bright", "Rich", "Good", "High", "Last", "Warm", "Full",
];
const EPIC_VICTORY_TEXTS: [&str; 3] = [
    "The victory of {p} became {w}, an epic of {c}.",
    "Poets of {c} made {w}, an epic of {p}'s victory.",
    "{c} sang {w}, an epic of the victory of {p}.",
];
const EPIC_FOUNDING_TEXTS: [&str; 3] = [
    "The rise of {c} inspired {w}, an epic of its first kings.",
    "The crown of {c} inspired {w}, an epic sung in {t}.",
    "Poets of {c} wrote {w}, an epic of {t}.",
];
const EPIC_GOLDEN_TEXTS: [&str; 3] = [
    "The golden years of {c} inspired {w}, an epic.",
    "Poets of {t} wrote {w}, an epic of {c}.",
    "The plenty of {c} became {w}, an epic sung in {t}.",
];

#[derive(Clone, Copy, PartialEq)]
enum Need {
    Any,
    War,
    Drought,
    Port,
    Faith,
}

/// One kind of deed. `{p}` person, `{c}` civ, `{t}` capital, `{e}` enemy, `{r}` region, `{n}` age.
/// Notes use the same words without asterisks.
struct Deed {
    kind: u8,
    ages: (u8, u8),
    need: Need,
    note: &'static str,
    text: &'static str,
}

const fn d(kind: u8, lo: u8, hi: u8, need: Need, note: &'static str, text: &'static str) -> Deed {
    Deed {
        kind,
        ages: (lo, hi),
        need,
        note,
        text,
    }
}

use Need::{Any, Drought, Faith, Port, War};

const DEEDS: &[Deed] = &[
    // Conquerors.
    d(
        kind::CONQUEROR,
        0,
        1,
        Any,
        "who united the hill clans under one war band",
        "{p} drew the clans of {c} into one war band and rode out of {t} at its head.",
    ),
    d(
        kind::CONQUEROR,
        1,
        2,
        War,
        "who broke the host of {e}",
        "{p} of {c} broke the host of {e} in a single day outside {t}.",
    ),
    d(
        kind::CONQUEROR,
        1,
        2,
        Any,
        "who drove bronze chariots through the border forts",
        "{p} led bronze chariots out of {t} and burned three border forts.",
    ),
    d(
        kind::CONQUEROR,
        1,
        3,
        Any,
        "who won three battles in one summer",
        "{p} raised the levy of {r} and won three battles in a single summer for {c}.",
    ),
    d(
        kind::CONQUEROR,
        2,
        3,
        War,
        "who broke the siege lines of {e}",
        "{p} of {c} broke the siege lines of {e} on the hardest day of the war.",
    ),
    d(
        kind::CONQUEROR,
        2,
        2,
        Any,
        "who trained the heavy horse of {t}",
        "{p} trained the heavy horse of {t} and rode down every rival lord of {c}.",
    ),
    d(
        kind::CONQUEROR,
        3,
        4,
        Port,
        "who burned a rival fleet at anchor",
        "{p} sailed from {t} and burned a rival fleet at anchor for {c}.",
    ),
    d(
        kind::CONQUEROR,
        3,
        4,
        War,
        "who beat {e} with musket volleys",
        "{p} drilled the line regiments of {c} and beat the army of {e} with volleys.",
    ),
    d(
        kind::CONQUEROR,
        4,
        5,
        Any,
        "who moved whole armies by railway",
        "{p} moved the armies of {c} by rail and struck before anyone could answer.",
    ),
    d(
        kind::CONQUEROR,
        5,
        5,
        War,
        "who broke through {e} with massed tanks",
        "{p} massed the tanks of {c} and broke the lines of {e} in three days.",
    ),
    d(
        kind::CONQUEROR,
        5,
        6,
        Any,
        "who made the army of {c} a modern one",
        "{p} turned the army of {c} into a force of guns, radios and trucks.",
    ),
    d(
        kind::CONQUEROR,
        6,
        7,
        War,
        "who won the war with {e} from the air",
        "{p} won the war against {e} with an air campaign planned in {t}.",
    ),
    d(
        kind::CONQUEROR,
        6,
        7,
        Any,
        "who fielded the first drone fleets",
        "{p} fielded the first drone fleets of {c} and won a war without crossing a border.",
    ),
    d(
        kind::CONQUEROR,
        0,
        7,
        Drought,
        "who led hungry riders to richer fields",
        "In the drought, {p} led the hungry warriors of {c} to the granaries of a neighbor.",
    ),
    d(
        kind::CONQUEROR,
        0,
        7,
        Any,
        "who held {t} against all odds",
        "{p} held {t} for {c} through a siege that all the land thought lost.",
    ),
    // Inventors.
    d(
        kind::INVENTOR,
        0,
        0,
        Any,
        "who baked the first hard pots in {r}",
        "{p} of {c} baked the first hard clay pots in a pit kiln at {t}.",
    ),
    d(
        kind::INVENTOR,
        0,
        1,
        Any,
        "who bred a barley that did not shatter",
        "{p} crossed wild grasses near {t} until {c} had barley that kept its seed.",
    ),
    d(
        kind::INVENTOR,
        0,
        1,
        War,
        "who hardened spear points in the fire",
        "{p} hardened spear points in the fire, and {c} held off {e} with them.",
    ),
    d(
        kind::INVENTOR,
        1,
        1,
        Any,
        "who cast the first bronze plowshares",
        "{p} cast bronze plowshares at {t}, and the fields of {c} gave more.",
    ),
    d(
        kind::INVENTOR,
        1,
        2,
        Port,
        "who built the first deep-keeled boat",
        "{p} built a keeled boat at {t} that carried grain across open water for {c}.",
    ),
    d(
        kind::INVENTOR,
        1,
        3,
        Drought,
        "who dug the wells of the dry years",
        "In the drought, {p} dug deep wells and channels that kept {c} fed.",
    ),
    d(
        kind::INVENTOR,
        2,
        2,
        Any,
        "who raised the first geared mill in {r}",
        "{p} raised a geared water mill beside {t} and ground a week's grain in a day.",
    ),
    d(
        kind::INVENTOR,
        2,
        3,
        Any,
        "who cut movable type in {t}",
        "{p} cut movable type in {t}, and books in {c} cost a tenth of what they had.",
    ),
    d(
        kind::INVENTOR,
        3,
        3,
        Port,
        "who drew the deep-hulled ocean ships",
        "{p} drew up the deep-hulled ships of {t} that took {c} across open ocean.",
    ),
    d(
        kind::INVENTOR,
        3,
        4,
        Any,
        "who drove a pump with steam",
        "{p} fitted a steam engine to the pumps of {t}, and the mines of {c} went deeper.",
    ),
    d(
        kind::INVENTOR,
        4,
        4,
        Any,
        "who found a cheap way to make steel",
        "{p} found a cheap way to make steel in {t}, and {c} built on it for a century.",
    ),
    d(
        kind::INVENTOR,
        4,
        5,
        Any,
        "who lit the streets of {t} with electricity",
        "{p} strung the first electric lamps through {t}, and the nights of {c} grew shorter.",
    ),
    d(
        kind::INVENTOR,
        5,
        5,
        Any,
        "who ended the yearly fevers with a vaccine",
        "{p} made a vaccine at {t} that ended the yearly fevers of {c}.",
    ),
    d(
        kind::INVENTOR,
        5,
        6,
        Any,
        "who built the first working computer of {c}",
        "{p} built the first working computer of {c} in a back room at {t}.",
    ),
    d(
        kind::INVENTOR,
        6,
        6,
        Any,
        "who wrote the code that ran every network",
        "{p} wrote a program at {t} that within ten years ran every network of {c}.",
    ),
    d(
        kind::INVENTOR,
        7,
        7,
        Any,
        "who made fusion pay its way",
        "{p} of {c} held a fusion burn at {t} long enough to power a city.",
    ),
    // Thinkers.
    d(
        kind::THINKER,
        0,
        1,
        Any,
        "who counted the moons on notched bones",
        "{p} of {t} tallied the moons on notched bones, and {c} learned when to sow.",
    ),
    d(
        kind::THINKER,
        0,
        0,
        Any,
        "who kept the long songs of {c}",
        "{p} memorized the long songs of {c} and taught them to forty children of {t}.",
    ),
    d(
        kind::THINKER,
        1,
        1,
        Any,
        "who measured the stars from {t}",
        "{p} charted the wandering stars from a tower at {t} and gave {c} its first calendar.",
    ),
    d(
        kind::THINKER,
        1,
        1,
        Any,
        "who taught the scribes to keep accounts",
        "{p} taught the scribes of {t} to keep accounts, and {c} learned to count its wealth.",
    ),
    d(
        kind::THINKER,
        1,
        2,
        Any,
        "who wrote the laws of {c} on tablets",
        "{p} wrote the laws of {c} down at {t} so that even kings had to read them.",
    ),
    d(
        kind::THINKER,
        2,
        2,
        Any,
        "who opened a school of philosophy at {t}",
        "{p} opened a school at {t}, and students came to {c} from three neighboring realms.",
    ),
    d(
        kind::THINKER,
        2,
        3,
        Faith,
        "who argued that faith and reason were allies",
        "{p} of {c} argued before the temple that faith and reason were allies, and {t} listened.",
    ),
    d(
        kind::THINKER,
        2,
        3,
        Any,
        "who catalogued the old books of {c}",
        "{p} gathered the old books of {c} in {t} and wrote the first catalog.",
    ),
    d(
        kind::THINKER,
        3,
        3,
        Any,
        "who drew the first true map of {c}",
        "{p} drew the first true map of {c}, tied to a baseline measured outside {t}.",
    ),
    d(
        kind::THINKER,
        3,
        4,
        Any,
        "who explained the tides and the planets",
        "{p} explained the tides and the orbits of the planets in a book printed at {t}.",
    ),
    d(
        kind::THINKER,
        4,
        4,
        Any,
        "who wrote on the rights of the citizen",
        "{p} wrote a pamphlet at {t} on the rights of the citizens of {c}, read in every tavern.",
    ),
    d(
        kind::THINKER,
        4,
        5,
        Any,
        "who traced how living things change",
        "{p} of {t} traced how living things change over ages, and {c} argued about it for a lifetime.",
    ),
    d(
        kind::THINKER,
        5,
        5,
        Any,
        "who showed that the atom could be broken",
        "{p} showed in a laboratory at {t} that the atom could be broken, and {c} took notice.",
    ),
    d(
        kind::THINKER,
        5,
        6,
        Any,
        "who showed that any message is ones and zeros",
        "{p} of {c} proved at {t} that any message could be reduced to ones and zeros.",
    ),
    d(
        kind::THINKER,
        6,
        7,
        Any,
        "who read the whole code of life",
        "{p} led the team at {t} that read the whole code of life for {c}.",
    ),
    d(
        kind::THINKER,
        7,
        7,
        Any,
        "who showed how to live between the stars",
        "{p} of {c} worked out at {t} how a ship could grow its own air and food for decades.",
    ),
    d(
        kind::THINKER,
        0,
        7,
        Drought,
        "who read the rains of {r}",
        "{p} studied the drought years in {r} and wrote down when the rains would return.",
    ),
    // Artists.
    d(
        kind::ARTIST,
        0,
        0,
        Any,
        "who painted the cave of {r}",
        "{p} painted herds and hunters on the cave walls near {t}, and {c} came to see.",
    ),
    d(
        kind::ARTIST,
        0,
        1,
        Any,
        "who carved the stone figure of {r}",
        "{p} carved a stone figure at {t} to which the people of {c} still bring offerings.",
    ),
    d(
        kind::ARTIST,
        1,
        1,
        Any,
        "who raised the sun gate of {t}",
        "{p} raised a carved gate at {t} that the people of {c} called the sun's door.",
    ),
    d(
        kind::ARTIST,
        1,
        2,
        Any,
        "who sang the founding epic of {c}",
        "{p} sang the founding epic of {c} at {t}, and every village learned it by heart.",
    ),
    d(
        kind::ARTIST,
        2,
        2,
        Any,
        "who raised the great hall of {t}",
        "{p} designed the great hall of {t}, whose roof beams took {c} forty years to cut.",
    ),
    d(
        kind::ARTIST,
        2,
        2,
        Faith,
        "who painted the holy books in gold and blue",
        "{p} spent thirty years painting the holy books of {c} in gold and blue.",
    ),
    d(
        kind::ARTIST,
        2,
        3,
        Any,
        "who painted the court of {c} from life",
        "{p} painted the court of {c} at {t} so truly that rival kings wanted copies.",
    ),
    d(
        kind::ARTIST,
        3,
        3,
        Port,
        "who painted the harbor of {t}",
        "{p} painted the harbor of {t} at the height of the sea trade of {c}.",
    ),
    d(
        kind::ARTIST,
        3,
        4,
        Any,
        "who wrote plays for the stage of {t}",
        "{p} wrote plays for the stage at {t}, and crowds in {c} paid to see their own lives.",
    ),
    d(
        kind::ARTIST,
        4,
        4,
        Any,
        "who composed the great symphony of {c}",
        "{p} composed a symphony at {t} that the crowds of {c} sang in the street.",
    ),
    d(
        kind::ARTIST,
        4,
        5,
        Any,
        "who wrote the novel of the mill streets",
        "{p} wrote a novel of the mill streets of {t}, and {c} read it as a mirror.",
    ),
    d(
        kind::ARTIST,
        5,
        5,
        Any,
        "who filmed the streets of {t}",
        "{p} filmed the streets of {t}, and the crowds of {c} filled dark halls to see them.",
    ),
    d(
        kind::ARTIST,
        5,
        6,
        Any,
        "who made the songs a whole nation sang",
        "{p} recorded songs at {t} that all of {c} sang by the end of the year.",
    ),
    d(
        kind::ARTIST,
        6,
        7,
        Any,
        "who built worlds out of light",
        "{p} of {c} built a world in code at {t}, and millions lived in it for an evening.",
    ),
    d(
        kind::ARTIST,
        7,
        7,
        Any,
        "who composed music for the orbiting stations",
        "{p} of {c} composed a symphony for the orbiting stations, played live from {t}.",
    ),
    d(
        kind::ARTIST,
        0,
        7,
        War,
        "who sang of the dead of the war with {e}",
        "{p} made songs of the dead in the war against {e}, and {c} remembered them.",
    ),
    // Rebels.
    d(
        kind::REBEL,
        0,
        1,
        Any,
        "who shamed a chief before his whole clan",
        "{p} challenged the chief of {c} before the whole clan at {t} and split it in two.",
    ),
    d(
        kind::REBEL,
        0,
        1,
        Any,
        "who led the field hands out of {t}",
        "{p} led the field workers of {t} off the land in protest against the lords of {c}.",
    ),
    d(
        kind::REBEL,
        1,
        2,
        Any,
        "who burned the tax rolls of {t}",
        "{p} burned the tax rolls of {t} and fled into the hills of {r}.",
    ),
    d(
        kind::REBEL,
        2,
        2,
        Any,
        "who robbed the tax men from the forest of {r}",
        "{p} turned the forest of {r} into a refuge and robbed the tax collectors of {c}.",
    ),
    d(
        kind::REBEL,
        0,
        7,
        War,
        "who spoke against the war with {e}",
        "{p} spoke openly against the war with {e}, and the crowds of {t} listened.",
    ),
    d(
        kind::REBEL,
        0,
        7,
        Drought,
        "who broke open the granaries in the drought",
        "{p} broke open the granaries of {t} in the drought, and the people of {c} shared the grain.",
    ),
    d(
        kind::REBEL,
        2,
        3,
        Any,
        "who led the poor of {t} against the lords",
        "{p} led the poor of {t} in a march on the castle of the lords of {c}.",
    ),
    d(
        kind::REBEL,
        2,
        3,
        Faith,
        "who preached against the tithes",
        "{p} preached against the tithes of {c} until {t} shut its gates to the priests.",
    ),
    d(
        kind::REBEL,
        3,
        4,
        Port,
        "who shut the harbor of {t}",
        "{p} led the dockhands of {t} in closing the harbor for a month against {c}.",
    ),
    d(
        kind::REBEL,
        4,
        4,
        Any,
        "who led the first great strike of the mills",
        "{p} led the mill hands of {t} out on the first great strike in {c}.",
    ),
    d(
        kind::REBEL,
        4,
        5,
        Any,
        "who wrote the manifesto of the workers",
        "{p} printed a manifesto in {t} that demanded a vote for every worker of {c}.",
    ),
    d(
        kind::REBEL,
        5,
        5,
        Any,
        "who marched a hundred thousand on {t}",
        "{p} led a hundred thousand marchers into {t} to demand a new constitution.",
    ),
    d(
        kind::REBEL,
        5,
        6,
        Any,
        "who ran the secret press of {t}",
        "{p} ran a secret press in {t} that the police of {c} could not find for ten years.",
    ),
    d(
        kind::REBEL,
        6,
        7,
        Any,
        "who leaked the secret files of {c}",
        "{p} leaked the secret files of {c} from {t} and shook the government.",
    ),
    d(
        kind::REBEL,
        7,
        7,
        Any,
        "who stopped every launch from {t}",
        "{p} led the station workers of {c} in a strike that stopped all launches from {t}.",
    ),
];

/// Used only when no deed above fits the names and lengths.
const PLAIN: [(u8, &str, &str); 5] = [
    (
        kind::CONQUEROR,
        "who led the armies of {c}",
        "{p} led the armies of {c} to a hard won victory.",
    ),
    (
        kind::INVENTOR,
        "who built new tools in {t}",
        "{p} built new tools in {t} for the people of {c}.",
    ),
    (
        kind::THINKER,
        "who taught the scholars of {t}",
        "{p} taught the scholars of {t}, and {c} grew wiser.",
    ),
    (
        kind::ARTIST,
        "who made the people of {c} proud",
        "{p} made works in {t} that made {c} proud.",
    ),
    (
        kind::REBEL,
        "who defied the rulers of {c}",
        "{p} defied the rulers of {c} in the streets of {t}.",
    ),
];

const DEATHS: [(u8, [&str; 3]); 4] = [
    (
        kind::CONQUEROR,
        [
            "{p}, conqueror for {c}, died at {n} in {t}, and the army walked behind the bier.",
            "{p} died at {n}, undefeated, and the rivals of {c} breathed again.",
            "The great general {p} died at {n}, and {c} lost its sharpest sword.",
        ],
    ),
    (
        kind::INVENTOR,
        [
            "{p}, the inventor, died at {n} in {t}, and workshops across {c} closed for a day.",
            "{p} died at {n}, and what they built in {t} kept {c} working for generations.",
            "At {n}, {p} died in {t}, leaving a bench of unfinished designs to the apprentices.",
        ],
    ),
    (
        kind::THINKER,
        [
            "{p}, the thinker of {t}, died at {n}, and students carried their writings across {c}.",
            "{p} died at {n}, and {c} argued over their books for a century.",
            "At {n}, {p} died in {t}, with the last page still unwritten.",
        ],
    ),
    (
        kind::ARTIST,
        [
            "{p} died at {n} in {t}, and the people of {c} lined the roads to say farewell.",
            "{p}, whose work shaped {c}, died at {n}, and it was shown in {t} for a year.",
            "{p} died at {n}. Half of {t} wept, and the other half began to copy.",
        ],
    ),
];

const CAUGHT: [&str; 3] = [
    "{p} was caught by the guards of {c} and hanged outside {t}.",
    "The guards of {c} seized {p} in {r}, and {t} watched the trial.",
    "{p} was taken in the hills of {r} and led in chains to {t}.",
];
const CAUGHT_LATE: [&str; 2] = [
    "{p} was arrested by the police of {c} and jailed for life.",
    "{p} was taken by the security men of {c} and never seen in {t} again.",
];
const EXILED: [&str; 3] = [
    "{p} was driven out of {c}, and the songs of {t} went with them.",
    "{p} fled across the border from {c} and wrote letters home for the rest of a long life.",
    "The council of {c} sent {p} into exile, and {t} grew quiet.",
];
const VICTORIOUS: [&str; 3] = [
    "{p} won. The rulers of {c} gave way, and {r} breathed again.",
    "The lords of {c} yielded to {p}, and the burdens on {t} were eased.",
    "{p} saw the old order of {c} fall and was greeted in {t} as a hero.",
];

const GOLDEN_START: [&str; 4] = [
    "*{c}* entered a golden age. Art, trade and learning flourished in *{t}*.",
    "A golden age began in *{c}*. Peace and plenty filled *{t}*.",
    "Good harvests and wise rule opened a golden age in *{c}*.",
    "Poets, builders and merchants made *{t}* the pride of *{c}*, and a golden age began.",
];
const GOLDEN_END: [&str; 3] = [
    "The golden age of *{c}* faded, but *{t}* still sang of *{p}*.",
    "*{c}* grew dimmer. People of *{t}* said *{p}* had lived in the best of times.",
    "The bright years of *{c}* were over, and *{p}* was the name all remembered.",
];
const GOLDEN_WAR: [&str; 2] = [
    "War with *{e}* ended the golden age of *{c}*, and the days of *{p}* became a memory.",
    "The golden age of *{c}* burned out in the war with *{e}*. Old people spoke of *{p}*.",
];
const GOLDEN_PLAGUE: [&str; 2] = [
    "Plague ended the golden age of *{c}*, and the days of *{p}* became a tale told in *{t}*.",
    "A plague struck down the golden age of *{c}*, and *{p}* was remembered as one of its last lights.",
];
const GOLDEN_FALL: [&str; 2] = [
    "With the fall of *{c}*, its golden age became a memory of *{p}* and a few ruins.",
    "*{c}* fell, and the golden age of *{p}* was all that outlived it.",
];
const GOLDEN_NOBODY: [&str; 2] = [
    "The golden age of *{c}* came to a quiet end.",
    "The best years of *{c}* passed, and nobody knew it until they were gone.",
];

const DARK_MOOD: [&str; 4] = [
    "The schools of *{c}* closed, and few there could read the old writing.",
    "Across *{c}* learning went into the cellars, and a hard, unlettered age began.",
    "Libraries burned in *{c}*, and for a century no one built anything new.",
    "The grand works of *{c}* fell silent, and craftsmen forgot what their grandfathers knew.",
];
const DARK_LEADER: &str =
    "The fall of *{c}* put out the brightest lamp in the world, and darkness spread.";
const REDISCOVERY: [&str; 4] = [
    "Monks in *{x}* copied the lost books of *{y}*.",
    "Scholars of *{x}* dug up the buried libraries of *{y}* and began to read.",
    "A scribe of *{x}* found the old tablets of *{y}* and taught his town to read them.",
    "Traders brought the writings of *{y}* to *{x}*, and its schools woke.",
];
const REDISCOVERY_LATE: [&str; 2] = [
    "Engineers in *{x}* restored the lost archives of *{y}*.",
    "Archivists of *{x}* recovered the lost records of *{y}* from decaying drives.",
];

/// How much a story counts as news.
#[derive(Clone, Copy, PartialEq)]
enum Weight {
    Minor,
    /// Major only while major events stay under a quarter of the total.
    Notable,
    Major,
}

struct Great {
    person: u32,
    civ: u16,
    kind: u8,
    power: f64,
    /// For a rebel: the year the struggle ends, or 0 once it has.
    ends: i32,
    told: bool,
}

struct Golden {
    civ: u16,
    people: Vec<u32>,
}

struct Dark {
    lost: u16,
    lost_age: u8,
    when: i32,
}

pub struct GeniusState {
    greats: Vec<Great>,
    /// Every text written so far, so none comes twice.
    said: BTreeSet<String>,
    /// Years in a row a realm has been calm and rich.
    calm: BTreeMap<u16, u32>,
    golden: Vec<Golden>,
    last_golden: BTreeMap<u16, i32>,
    golden_total: u32,
    dark: Vec<Dark>,
    dark_total: u32,
    last_dark: i32,
    ages: BTreeMap<u16, u8>,
    /// The most learned realm, and its age.
    leader: (u16, u8),
    /// Realms that rediscovered old books, and until when it helps.
    boosts: Vec<(u16, i32)>,
    last_birth: BTreeMap<u16, i32>,
    /// Epic poems written so far, so no title repeats.
    epics: BTreeSet<String>,
    epic_total: u32,
    last_epic: i32,
    /// Realm stage last seen, to notice a new kingdom or empire.
    stages: BTreeMap<u16, u8>,
    made: [u32; 8],
    events: u32,
    majors: u32,
}

impl Default for GeniusState {
    fn default() -> Self {
        GeniusState {
            greats: Vec::new(),
            said: BTreeSet::new(),
            calm: BTreeMap::new(),
            golden: Vec::new(),
            last_golden: BTreeMap::new(),
            golden_total: 0,
            dark: Vec::new(),
            dark_total: 0,
            last_dark: contract::START_YEAR - DARK_GAP,
            ages: BTreeMap::new(),
            leader: (0, 0),
            boosts: Vec::new(),
            last_birth: BTreeMap::new(),
            epics: BTreeSet::new(),
            epic_total: 0,
            last_epic: contract::START_YEAR - EPIC_GAP,
            stages: BTreeMap::new(),
            made: [0; 8],
            events: 0,
            majors: 0,
        }
    }
}

impl GeniusState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        hasher.u32(self.greats.len() as u32);
        for g in &self.greats {
            hasher.u32(g.person);
            hasher.u16(g.civ);
            hasher.bytes(&[g.kind, u8::from(g.told)]);
            hasher.f64(g.power);
            hasher.i32(g.ends);
        }
        hasher.u32(self.said.len() as u32);
        for text in &self.said {
            hasher.str(text);
        }
        hasher.u32(self.calm.len() as u32);
        for (&civ, &years) in &self.calm {
            hasher.u16(civ);
            hasher.u32(years);
        }
        hasher.u32(self.golden.len() as u32);
        for golden in &self.golden {
            hasher.u16(golden.civ);
            for &person in &golden.people {
                hasher.u32(person);
            }
        }
        for (&civ, &year) in &self.last_golden {
            hasher.u16(civ);
            hasher.i32(year);
        }
        hasher.u32(self.golden_total);
        hasher.u32(self.dark.len() as u32);
        for dark in &self.dark {
            hasher.u16(dark.lost);
            hasher.bytes(&[dark.lost_age]);
            hasher.i32(dark.when);
        }
        hasher.u32(self.dark_total);
        hasher.i32(self.last_dark);
        for (&civ, &age) in &self.ages {
            hasher.u16(civ);
            hasher.bytes(&[age]);
        }
        hasher.u16(self.leader.0);
        hasher.bytes(&[self.leader.1]);
        for &(civ, until) in &self.boosts {
            hasher.u16(civ);
            hasher.i32(until);
        }
        for (&civ, &year) in &self.last_birth {
            hasher.u16(civ);
            hasher.i32(year);
        }
        hasher.u32(self.epics.len() as u32);
        for title in &self.epics {
            hasher.str(title);
        }
        hasher.u32(self.epic_total);
        hasher.i32(self.last_epic);
        hasher.u32(self.stages.len() as u32);
        for (&civ, &seen) in &self.stages {
            hasher.u16(civ);
            hasher.bytes(&[seen]);
        }
        for &count in &self.made {
            hasher.u32(count);
        }
        hasher.u32(self.events);
        hasher.u32(self.majors);
    }
}

/// The facts a deed is written from.
struct Scene {
    age: u8,
    enemy: Option<String>,
    drought: bool,
    port: bool,
    faith: bool,
}

impl Scene {
    fn fits(&self, deed: &Deed, kind: u8) -> bool {
        deed.kind == kind
            && (deed.ages.0..=deed.ages.1).contains(&self.age)
            && match deed.need {
                Need::Any => true,
                Need::War => self.enemy.is_some(),
                Need::Drought => self.drought,
                Need::Port => self.port,
                Need::Faith => self.faith,
            }
    }
}

/// Names that fill a template.
struct Words {
    person: String,
    civ: String,
    town: String,
    enemy: String,
    region: String,
    work: String,
    years: i32,
}

impl Words {
    fn fill(&self, text: &str, stars: bool) -> String {
        let name = |value: &str| {
            if stars {
                format!("*{value}*")
            } else {
                value.to_owned()
            }
        };
        text.replace('*', "")
            .replace("{p}", &name(&self.person))
            .replace("{c}", &name(&self.civ))
            .replace("{t}", &name(&self.town))
            .replace("{w}", &name(&self.work))
            .replace("{e}", &name(&self.enemy))
            .replace("{r}", &self.region)
            .replace("{n}", &self.years.to_string())
    }
}

fn event_of(kind: u8) -> u8 {
    match kind {
        kind::CONQUEROR => event::WAR,
        kind::INVENTOR => event::DISCOVERY,
        kind::REBEL => event::POLITICS,
        _ => event::CULTURE,
    }
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_genius(&mut self) {}

    /// Runs every year.
    pub fn raise_great_people(&mut self) {
        let realms = self.realms();
        let mut wars = BTreeMap::new();
        for (&(a, b), pact) in &self.pacts {
            if pact.status == status::WAR {
                wars.entry(a).or_insert(b);
                wars.entry(b).or_insert(a);
            }
        }
        self.watch_golden_ages(&realms, &wars);
        self.watch_dark_ages(&realms);
        self.watch_foundings(&realms);
        self.birth_geniuses(&realms, &wars);
        self.tell_endings();
        self.rediscover(&realms);
    }

    pub fn genius_effect(&self, civ: u16) -> Effect {
        let mut e = Effect::NONE;
        for g in self.genius.greats.iter().filter(|g| g.civ == civ) {
            let Some(fade) = self.reach(g) else {
                continue;
            };
            let p = g.power;
            match g.kind {
                kind::CONQUEROR => {
                    e.arms *= 1.0 + (0.2 + 0.2 * p) * fade;
                    e.temper += (0.03 + 0.07 * p) * fade;
                }
                kind::INVENTOR => e.learning *= 1.0 + (0.15 + 0.15 * p) * fade,
                kind::THINKER => {
                    e.learning *= 1.0 + (0.06 + 0.06 * p) * fade;
                    e.stability += (0.01 + 0.02 * p) * fade;
                }
                kind::ARTIST => {
                    e.stability += (0.01 + 0.025 * p) * fade;
                    e.wealth *= 1.0 + (0.03 + 0.05 * p) * fade;
                }
                _ => e.stability -= (0.04 + 0.08 * p) * fade,
            }
        }
        if self.civ(civ).golden_until > self.year {
            e.learning *= 1.15;
            e.wealth *= 1.15;
            e.stability += 0.05;
        }
        if self
            .genius
            .boosts
            .iter()
            .any(|&(id, until)| id == civ && until > self.year)
        {
            e.learning *= 1.10;
        }
        Effect {
            stability: e.stability.clamp(-0.15, 0.12),
            temper: e.temper.min(0.15),
            learning: e.learning.min(1.5),
            arms: e.arms.min(1.45),
            wealth: e.wealth.min(1.35),
            ..e
        }
    }

    /// How strongly a great person still counts, 0 to 1, or None once they do not.
    fn reach(&self, g: &Great) -> Option<f64> {
        if g.kind == kind::REBEL && g.ends == 0 {
            return None;
        }
        match self.person(g.person).died_year {
            None => Some(1.0),
            Some(_) if g.kind == kind::REBEL => None,
            Some(died) => {
                let left = f64::from(died + AFTERGLOW - self.year) / f64::from(AFTERGLOW);
                (left > 0.0).then_some(left)
            }
        }
    }

    /// Logs a text unless it was written before or is too long.
    fn genius_say(
        &mut self,
        ev: u8,
        civs: &[u16],
        region: u16,
        weight: Weight,
        text: String,
        why: &str,
    ) -> Option<u32> {
        if text.chars().count() > 120 || self.genius.said.contains(&text) {
            return None;
        }
        let state = &self.genius;
        let major = match weight {
            Weight::Minor => false,
            Weight::Notable => (state.majors + 1) * 5 <= state.events + 1,
            Weight::Major => true,
        };
        self.genius.said.insert(text.clone());
        self.genius.events += 1;
        self.genius.majors += u32::from(major);
        let event = self.log(ev, civs, region, major, text);
        self.set_why(0, why);
        Some(event)
    }

    fn capital_region(&self, civ: u16) -> u16 {
        self.settlements[self.civ(civ).capital as usize].region
    }

    fn words(&self, civ: u16, person: u32, enemy: Option<u16>) -> Words {
        let c = self.civ(civ);
        let town = &self.settlements[c.capital as usize];
        Words {
            person: self.full_name(person),
            civ: c.name.clone(),
            town: town.name.clone(),
            enemy: enemy.map_or(String::new(), |e| self.civ(e).name.clone()),
            region: self.region_name(town.region).to_owned(),
            work: String::new(),
            years: 0,
        }
    }

    fn pick_weighted(&mut self, weights: &[f64]) -> usize {
        let mut roll = self.dice.genius.fraction() * weights.iter().sum::<f64>();
        for (index, &weight) in weights.iter().enumerate() {
            if roll < weight {
                return index;
            }
            roll -= weight;
        }
        weights.len() - 1
    }

    // ---- Epic poems ----

    fn epic_ready(&self) -> bool {
        self.genius.epic_total < MOST_EPICS && self.year - self.genius.last_epic >= EPIC_GAP
    }

    /// Notices realms that rise to a kingdom or empire and lets it inspire an epic.
    fn watch_foundings(&mut self, realms: &[u16]) {
        self.genius.stages.retain(|id, _| realms.contains(id));
        for &id in realms {
            let now = self.civ(id).stage;
            let before = self.genius.stages.insert(id, now);
            if before.is_some_and(|old| now > old)
                && now >= stage::KINGDOM
                && self.epic_ready()
                && self.dice.genius.chance(EPIC_CHANCE)
            {
                let region = self.capital_region(id);
                self.compose_epic(id, 0, region, EPIC_FOUNDING);
            }
        }
    }

    fn epic_texts(kind: u8) -> &'static [&'static str] {
        match kind {
            EPIC_VICTORY => &EPIC_VICTORY_TEXTS,
            EPIC_FOUNDING => &EPIC_FOUNDING_TEXTS,
            _ => &EPIC_GOLDEN_TEXTS,
        }
    }

    fn epic_adjectives(kind: u8) -> &'static [&'static str] {
        match kind {
            EPIC_VICTORY => &EPIC_VICTORY_WORDS,
            EPIC_FOUNDING => &EPIC_FOUNDING_WORDS,
            _ => &EPIC_GOLDEN_WORDS,
        }
    }

    /// Makes a fresh title for an epic, built from its realm, capital and hero.
    fn make_epic_title(&mut self, words: &Words, kind: u8) -> String {
        let mut subjects: Vec<&str> = Vec::new();
        for subject in [&words.town, &words.civ, &words.region, &words.person] {
            if !subject.is_empty() && !subjects.contains(&subject.as_str()) {
                subjects.push(subject);
            }
        }
        if subjects.is_empty() {
            subjects.push("the age");
        }
        let adjectives = Self::epic_adjectives(kind);
        for _ in 0..16 {
            let noun = EPIC_NOUNS[self.dice.genius.below(EPIC_NOUNS.len() as u32) as usize];
            let subject = subjects[self.dice.genius.below(subjects.len() as u32) as usize];
            let title = if self.dice.genius.below(2) == 0 {
                let adjective =
                    adjectives[self.dice.genius.below(adjectives.len() as u32) as usize];
                format!("The {adjective} {noun} of {subject}")
            } else {
                format!("The {noun} of {subject}")
            };
            if title.chars().count() <= EPIC_TITLE_LIMIT && !self.genius.epics.contains(&title) {
                return title;
            }
        }
        let noun = EPIC_NOUNS[(self.genius.epic_total as usize) % EPIC_NOUNS.len()];
        let base = format!("The {noun} of {}", subjects[0]);
        let base = if base.chars().count() <= EPIC_TITLE_LIMIT - 5 {
            base
        } else {
            format!("The {noun}")
        };
        (2u32..)
            .map(|number| format!("{base} {}", crate::names::roman(number)))
            .find(|title| !self.genius.epics.contains(title))
            .expect("there is always a higher number")
    }

    /// Writes an epic poem inspired by a great event of a realm.
    fn compose_epic(&mut self, civ: u16, person: u32, region: u16, kind: u8) {
        if !self.epic_ready() || !self.is_alive(civ) {
            return;
        }
        let mut words = self.words_for_civ(civ);
        let capital = self.civ(civ).capital;
        if capital != 0 {
            let town = &self.settlements[capital as usize];
            words.town = town.name.clone();
            words.region = self.region_name(town.region).to_owned();
        }
        if person != 0 {
            words.person = self.full_name(person);
        }
        let title = self.make_epic_title(&words, kind);
        words.work = title.clone();
        let templates = Self::epic_texts(kind);
        let first = self.dice.genius.below(templates.len() as u32) as usize;
        for step in 0..templates.len() {
            let text = words.fill(templates[(first + step) % templates.len()], true);
            if self
                .genius_say(
                    event::CULTURE,
                    &[civ],
                    region,
                    Weight::Minor,
                    text,
                    "a great deed worth singing of",
                )
                .is_some()
            {
                self.genius.epics.insert(title);
                self.genius.epic_total += 1;
                self.genius.last_epic = self.year;
                return;
            }
        }
    }

    // ---- Golden ages ----

    fn watch_golden_ages(&mut self, realms: &[u16], wars: &BTreeMap<u16, u16>) {
        let year = self.year;
        self.genius.calm.retain(|id, _| realms.contains(id));
        let average =
            realms.iter().map(|&id| self.civ(id).wealth).sum::<f64>() / realms.len().max(1) as f64;
        for &id in realms {
            let civ = self.civ(id);
            let at_war = wars.contains_key(&id);
            let calm = civ.stability > 0.75 && civ.weariness < 0.2 && civ.wealth >= 0.9 * average;
            let idle = civ.golden_until <= year;
            let spaced = self
                .genius
                .last_golden
                .get(&id)
                .is_none_or(|&last| year - last >= GOLDEN_GAP);
            // 0331: busy trade with three partners or more ripens a peace twice as fast.
            let traders = self.trade_partners(id) >= 3;
            let years = self.genius.calm.entry(id).or_insert(0);
            *years = if at_war {
                0
            } else if calm {
                *years + if traders { 2 } else { 1 }
            } else {
                years.saturating_sub(2)
            };
            let ready = *years >= 30 && idle && spaced;
            if ready
                && self.genius.golden_total < MOST_GOLDEN
                && (self.genius.golden_total as i32) <= (year - contract::START_YEAR) / 480
                && self.dice.genius.chance(0.01)
            {
                self.begin_golden(id, traders);
            }
        }
        self.end_golden_ages(wars);
    }

    fn begin_golden(&mut self, id: u16, traders: bool) {
        let year = self.year;
        let length = self.dice.genius.between(40, 120);
        let words = self.words(id, 0, None);
        let region = self.capital_region(id);
        let first = self.dice.genius.below(GOLDEN_START.len() as u32) as usize;
        for step in 0..GOLDEN_START.len() {
            let text = words.fill(GOLDEN_START[(first + step) % GOLDEN_START.len()], true);
            if let Some(event) = self.genius_say(
                event::CULTURE,
                &[id],
                region,
                Weight::Major,
                text,
                if traders {
                    "a long peace and busy trade with many partners"
                } else {
                    "peace at home, full granaries and a wise court"
                },
            ) {
                self.mark_key(id, event);
                self.civ_mut(id).golden_until = year + length;
                self.genius.golden.push(Golden {
                    civ: id,
                    people: Vec::new(),
                });
                self.genius.last_golden.insert(id, year);
                self.genius.golden_total += 1;
                if self.epic_ready() {
                    self.compose_epic(id, 0, region, EPIC_GOLDEN);
                }
                return;
            }
        }
    }

    fn end_golden_ages(&mut self, wars: &BTreeMap<u16, u16>) {
        let year = self.year;
        let mut index = 0;
        while index < self.genius.golden.len() {
            let id = self.genius.golden[index].civ;
            let alive = self.is_alive(id);
            let plague = alive && self.golden_plague(id) && self.dice.genius.chance(0.15);
            let at_war = alive && wars.contains_key(&id) && self.dice.genius.chance(0.1);
            let over = alive && self.civ(id).golden_until <= year;
            if alive && !over && !plague && !at_war {
                index += 1;
                continue;
            }
            let golden = self.genius.golden.remove(index);
            self.civ_mut(id).golden_until = year.min(self.civ(id).golden_until);
            self.close_golden(golden, alive, plague, at_war.then(|| wars[&id]));
        }
    }

    fn golden_plague(&self, id: u16) -> bool {
        (1..self.owner.len() as u16)
            .any(|r| self.owner[r as usize] == id && self.has_state(r, land_state::PLAGUE))
    }

    /// Looks back on a golden age and names someone who lived in it.
    fn close_golden(&mut self, golden: Golden, alive: bool, plague: bool, enemy: Option<u16>) {
        let id = golden.civ;
        let witness = if golden.people.is_empty() {
            Some(self.civ(id).ruler).filter(|&ruler| ruler != 0)
        } else {
            let at = self.dice.genius.below(golden.people.len() as u32) as usize;
            Some(golden.people[at])
        };
        let (set, region): (&[&str], u16) = match (witness, alive) {
            (None, _) => (&GOLDEN_NOBODY, self.civ(id).home),
            (_, false) => (&GOLDEN_FALL, self.civ(id).home),
            (_, true) if enemy.is_some() => (&GOLDEN_WAR, self.capital_region(id)),
            (_, true) if plague => (&GOLDEN_PLAGUE, self.capital_region(id)),
            _ => (&GOLDEN_END, self.capital_region(id)),
        };
        let golden_end_why = match (witness, alive) {
            (_, false) => "the realm itself had fallen",
            (Some(_), true) if enemy.is_some() => "war broke the long peace",
            (Some(_), true) if plague => "a plague ended the good years",
            _ => "the good years ran their course",
        };
        let mut words = self.words_for_civ(id);
        words.person = witness.map_or(String::new(), |w| self.full_name(w));
        words.town = if alive {
            self.settlements[self.civ(id).capital as usize].name.clone()
        } else {
            words.region.clone()
        };
        words.enemy = enemy.map_or(String::new(), |e| self.civ(e).name.clone());
        let first = self.dice.genius.below(set.len() as u32) as usize;
        for step in 0..set.len() {
            let text = words.fill(set[(first + step) % set.len()], true);
            if self
                .genius_say(
                    event::CULTURE,
                    &[id],
                    region,
                    Weight::Minor,
                    text,
                    golden_end_why,
                )
                .is_some()
            {
                return;
            }
        }
    }

    // ---- Dark ages ----

    fn watch_dark_ages(&mut self, realms: &[u16]) {
        let year = self.year;
        let mut fallen = None;
        // A realm that was past the ancient age and is gone now.
        for (&id, &before) in &self.genius.ages {
            if before >= 2 && !realms.contains(&id) && !self.is_alive(id) {
                fallen = Some((id, before, false));
                break;
            }
        }
        self.genius.ages.retain(|id, _| realms.contains(id));
        for &id in realms {
            let now = self.civ(id).age;
            let before = self.genius.ages.insert(id, now).unwrap_or(0);
            if now < before && before >= 1 && fallen.is_none() {
                fallen = Some((id, before, false));
            }
        }
        let (leader, leader_age) = self.genius.leader;
        if leader != 0 && !self.is_alive(leader) && leader_age >= 1 && realms.len() >= 3 {
            fallen = Some((leader, leader_age, true));
        }
        let mut top: Option<u16> = None;
        for &id in realms {
            if top.is_none_or(|best| self.civ(id).knowledge > self.civ(best).knowledge) {
                top = Some(id);
            }
        }
        self.genius.leader = top.map_or((0, 0), |id| (id, self.civ(id).age));
        let Some((lost, lost_age, was_leader)) = fallen else {
            return;
        };
        let spaced = year - self.genius.last_dark >= DARK_GAP;
        if !spaced || self.genius.dark_total >= MOST_DARK {
            return;
        }
        let words = self.words_for_civ(lost);
        let first = self.dice.genius.below(DARK_MOOD.len() as u32) as usize;
        let mut options: Vec<&str> = (0..DARK_MOOD.len())
            .map(|step| DARK_MOOD[(first + step) % DARK_MOOD.len()])
            .collect();
        if was_leader {
            options.insert(0, DARK_LEADER);
        }
        let region = self.civ(lost).home;
        for option in options {
            let text = words.fill(option, true);
            if let Some(event) = self.genius_say(
                event::COLLAPSE,
                &[lost],
                region,
                Weight::Major,
                text,
                "the fall of the realm that led the world in learning",
            ) {
                self.mark_key(lost, event);
                let when = year + self.dice.genius.between(200, 450);
                self.genius.last_dark = year;
                self.genius.dark_total += 1;
                self.genius.dark.push(Dark {
                    lost,
                    lost_age,
                    when,
                });
                return;
            }
        }
    }

    /// Words with only the civ filled in, for a civ that may be gone.
    fn words_for_civ(&self, civ: u16) -> Words {
        Words {
            person: String::new(),
            civ: self.civ(civ).name.clone(),
            town: String::new(),
            enemy: String::new(),
            region: self.region_name(self.civ(civ).home).to_owned(),
            work: String::new(),
            years: 0,
        }
    }

    fn rediscover(&mut self, realms: &[u16]) {
        let year = self.year;
        let Some(index) = self.genius.dark.iter().position(|dark| dark.when <= year) else {
            return;
        };
        let finders: Vec<u16> = realms
            .iter()
            .copied()
            .filter(|&id| id != self.genius.dark[index].lost && self.civ(id).age >= 1)
            .collect();
        if finders.is_empty() {
            self.genius.dark[index].when = year + 20;
            return;
        }
        let at = self.dice.genius.below(finders.len() as u32) as usize;
        let (finder, lost_id, lost_age) = {
            let dark = &self.genius.dark[index];
            (finders[at], dark.lost, dark.lost_age)
        };
        let set: &[&str] = if lost_age >= 4 {
            &REDISCOVERY_LATE
        } else {
            &REDISCOVERY
        };
        let (x, y) = (
            self.civ(finder).name.clone(),
            self.civ(lost_id).name.clone(),
        );
        let first = self.dice.genius.below(set.len() as u32) as usize;
        let region = self.capital_region(finder);
        for step in 0..set.len() {
            let text = set[(first + step) % set.len()]
                .replace("{x}", &x)
                .replace("{y}", &y);
            if self
                .genius_say(
                    event::CULTURE,
                    &[finder, lost_id],
                    region,
                    Weight::Minor,
                    text,
                    "scholars found the writings of a fallen realm",
                )
                .is_some()
            {
                break;
            }
        }
        self.genius.dark.remove(index);
        self.genius.boosts.retain(|&(_, until)| until > year);
        self.genius.boosts.push((finder, year + 40));
    }

    // ---- Great people ----

    fn birth_geniuses(&mut self, realms: &[u16], wars: &BTreeMap<u16, u16>) {
        if self.genius.made.iter().sum::<u32>() as usize >= MOST_PEOPLE {
            return;
        }
        let year = self.year;
        for &id in realms {
            let civ = self.civ(id);
            let recent = self
                .genius
                .last_birth
                .get(&id)
                .is_some_and(|&last| year - last < 6);
            if civ.capital == 0 || recent {
                continue;
            }
            let golden = civ.golden_until > year;
            let learned = (civ.knowledge / 4.0).min(1.0);
            let crowd = libm::sqrt(civ.population / 60_000.0).min(1.6);
            let chance = RATE
                * (0.55 + 0.9 * civ.stability)
                * (0.7 + 0.6 * learned)
                * (0.6 + 0.8 * crowd)
                * if golden { 2.4 } else { 1.0 };
            if !self.dice.genius.chance(chance) {
                continue;
            }
            let person_kind = self.pick_person_kind(id, wars.contains_key(&id), golden);
            self.spawn(id, person_kind, wars.get(&id).copied());
        }
    }

    fn pick_person_kind(&mut self, id: u16, at_war: bool, golden: bool) -> u8 {
        let civ = self.civ(id);
        let learned = civ.knowledge.min(5.0);
        let war = if at_war { 0.8 } else { 0.0 };
        let mut weights = [
            0.7 + 1.2 * civ.temper + war,
            0.4 + 0.3 * learned,
            0.5 + 0.2 * learned
                + if civ.path == contract::path::LEARNING {
                    0.6
                } else {
                    0.0
                },
            0.4 + civ.stability + if golden { 1.0 } else { 0.0 },
            0.2 + 1.8 * (0.6 - civ.stability).max(0.0) + war / 2.0,
        ];
        let total: u32 = self.genius.made.iter().sum();
        let kinds = [
            kind::CONQUEROR,
            kind::INVENTOR,
            kind::THINKER,
            kind::ARTIST,
            kind::REBEL,
        ];
        // Keep every kind in the story: help any that falls far behind.
        for (weight, k) in weights.iter_mut().zip(kinds) {
            if total >= 10 && self.genius.made[k as usize] * 7 < total {
                *weight *= 1.8;
            }
        }
        kinds[self.pick_weighted(&weights)]
    }

    /// The parent, if this one is a child of an earlier great person of the realm.
    /// The child is `age` years old, so the parent must have been born well before.
    fn family_of(&mut self, id: u16, age: i32) -> (String, u32) {
        let born = self.year - age;
        let heir = self.dice.genius.chance(0.15);
        let parent = self.persons.iter().rev().find(|p| {
            heir && p.civ == id
                && born - p.born_year >= 18
                && matches!(
                    p.kind,
                    kind::CONQUEROR | kind::INVENTOR | kind::THINKER | kind::ARTIST | kind::REBEL
                )
        });
        match parent {
            Some(p) => (p.house.clone(), p.id),
            None => {
                let culture = self.civ(id).culture;
                (self.namer.house(culture), 0)
            }
        }
    }

    fn scene(&self, id: u16, enemy: Option<u16>) -> Scene {
        let civ = self.civ(id);
        Scene {
            age: civ.age.min(7),
            enemy: enemy.map(|e| self.civ(e).name.clone()),
            drought: self
                .owner
                .iter()
                .zip(&self.drought)
                .any(|(&owner, &dry)| owner == id && dry > 0),
            port: self.world.regions[self.capital_region(id) as usize].coast,
            faith: civ.faith != 0,
        }
    }

    fn spawn(&mut self, id: u16, person_kind: u8, enemy: Option<u16>) {
        let scene = self.scene(id, enemy);
        let mut options: Vec<usize> = (0..DEEDS.len())
            .filter(|&i| scene.fits(&DEEDS[i], person_kind))
            .collect();
        let power = 0.15 + 0.85 * libm::pow(self.dice.genius.fraction(), 1.5);
        let years = self.dice.genius.between(28, 48);
        let (house, parent) = self.family_of(id, years);
        let person = self.add_person(person_kind, id, &house, years);
        let region = self.capital_region(id);
        let p = self.person_mut(person);
        p.parent = parent;
        p.region = region;
        let words = self.words(id, person, enemy);
        let mut story = None;
        while story.is_none() && !options.is_empty() {
            let weights: Vec<f64> = options
                .iter()
                .map(|&i| if DEEDS[i].need == Need::Any { 1.0 } else { 3.0 })
                .collect();
            let at = self.pick_weighted(&weights);
            let deed = &DEEDS[options.swap_remove(at)];
            let (note, text) = (words.fill(deed.note, false), words.fill(deed.text, true));
            let fresh = !self.genius.said.contains(&text);
            if note.chars().count() < 90 && text.chars().count() <= 120 && fresh {
                story = Some((note, text));
            }
        }
        let (note, text) = story.unwrap_or_else(|| {
            let plain = PLAIN
                .iter()
                .find(|p| p.0 == person_kind)
                .expect("every kind has one");
            (words.fill(plain.1, false), words.fill(plain.2, true))
        });
        self.person_mut(person).note = note;
        let weight = if power > 0.8 {
            Weight::Notable
        } else {
            Weight::Minor
        };
        let event = self.genius_say(
            event_of(person_kind),
            &[id],
            region,
            weight,
            text,
            "a gift that found room to grow",
        );
        if let Some(event) = event.filter(|_| weight == Weight::Notable && power > 0.9) {
            self.mark_key(id, event);
        }
        if person_kind == kind::CONQUEROR
            && power > 0.72
            && self.epic_ready()
            && self.dice.genius.chance(EPIC_CHANCE)
        {
            self.compose_epic(id, person, region, EPIC_VICTORY);
        }
        let ends = if person_kind == kind::REBEL {
            self.year + self.dice.genius.between(3, 14)
        } else {
            0
        };
        let state = &mut self.genius;
        state.greats.push(Great {
            person,
            civ: id,
            kind: person_kind,
            power,
            ends,
            told: false,
        });
        state.last_birth.insert(id, self.year);
        state.made[person_kind as usize] += 1;
        if let Some(golden) = state.golden.iter_mut().find(|g| g.civ == id) {
            golden.people.push(person);
        }
    }

    /// Deaths of the greatest and the end of every rebel's story.
    fn tell_endings(&mut self) {
        let year = self.year;
        for index in 0..self.genius.greats.len() {
            let (person, civ, person_kind, power, ends, told) = {
                let g = &self.genius.greats[index];
                (g.person, g.civ, g.kind, g.power, g.ends, g.told)
            };
            let died = self.person(person).died_year;
            if person_kind == kind::REBEL {
                if ends != 0 && (died.is_some() || year >= ends) {
                    if died.is_none() {
                        self.end_rebellion(person, civ);
                    }
                    self.genius.greats[index].ends = 0;
                }
                continue;
            }
            if died.is_some() && !told {
                self.genius.greats[index].told = true;
                if power > 0.75 && self.is_alive(civ) {
                    self.tell_death(person, civ, person_kind);
                }
            }
        }
        let people = &self.persons;
        self.genius
            .greats
            .retain(|g| match (g.kind, people[g.person as usize].died_year) {
                (kind::REBEL, _) => g.ends != 0,
                (_, None) => true,
                (_, Some(died)) => died + AFTERGLOW > year,
            });
    }

    fn tell_death(&mut self, person: u32, civ: u16, person_kind: u8) {
        let Some((_, set)) = DEATHS.iter().find(|d| d.0 == person_kind) else {
            return;
        };
        let mut words = self.words(civ, person, None);
        words.years = self.year - self.person(person).born_year;
        let died_why = format!("a life of {} years came to its end", words.years);
        let first = self.dice.genius.below(3) as usize;
        let region = self.capital_region(civ);
        for step in 0..3 {
            let text = words.fill(set[(first + step) % 3], true);
            if self
                .genius_say(
                    event_of(person_kind),
                    &[civ],
                    region,
                    Weight::Minor,
                    text,
                    &died_why,
                )
                .is_some()
            {
                return;
            }
        }
    }

    /// A rebel is caught, driven out, or wins. Only the story: politics.rs rules.
    fn end_rebellion(&mut self, person: u32, civ: u16) {
        if !self.is_alive(civ) {
            return;
        }
        let weak = self.civ(civ).stability < 0.45;
        let roll = self.dice.genius.fraction();
        let wins = roll < if weak { 0.55 } else { 0.3 };
        let exiled = !wins && roll < if weak { 0.75 } else { 0.6 };
        let late = self.civ(civ).age >= 4;
        let set: &[&str] = if wins {
            &VICTORIOUS
        } else if exiled {
            &EXILED
        } else if late {
            &CAUGHT_LATE
        } else {
            &CAUGHT
        };
        let words = self.words(civ, person, None);
        let first = self.dice.genius.below(set.len() as u32) as usize;
        let region = self.capital_region(civ);
        let weight = if wins { Weight::Notable } else { Weight::Minor };
        let rising_why = if wins {
            "a weak court could not stop the rising"
        } else if exiled {
            "the rising failed, but its leader escaped"
        } else {
            "the court was strong enough to crush the rising"
        };
        for step in 0..set.len() {
            let text = words.fill(set[(first + step) % set.len()], true);
            if self
                .genius_say(event::POLITICS, &[civ], region, weight, text, rising_why)
                .is_some()
            {
                break;
            }
        }
        if !wins && !exiled {
            self.end_person(person);
        }
    }
}
