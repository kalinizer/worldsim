//! Names made from word parts. Each culture has its own parts, so places that
//! share a culture sound alike.

use std::collections::BTreeSet;

use crate::rng::Rng;

struct Culture {
    starts: &'static [&'static str],
    middles: &'static [&'static str],
    place_ends: &'static [&'static str],
    people_ends: &'static [&'static str],
}

/// How many cultures there are. A world is home to `PER_WORLD` of them.
pub const CULTURES: u8 = 18;
pub const PER_WORLD: usize = 8;

const TABLE: [Culture; CULTURES as usize] = [
    // Broad and Slavic-like.
    Culture {
        starts: &[
            "Ostr", "Vael", "Bor", "Drav", "Kov", "Mil", "Rad", "Stav", "Vol", "Zor", "Tver",
            "Lub", "Gor", "Bel", "Pol", "Dorn",
        ],
        middles: &["", "", "a", "o", "en", "in"],
        place_ends: &["ava", "grad", "ice", "ov", "itsa", "na", "sk", "in"],
        people_ends: &["or", "an", "ia", "eni", "ov", "ar"],
    },
    // Soft and southern.
    Culture {
        starts: &[
            "Sef", "Cal", "Ar", "Cor", "Lir", "Mar", "Sol", "Tal", "Vel", "Ner", "Os", "Pal",
            "Sun", "Tir", "Leth", "Am",
        ],
        middles: &["", "a", "e", "i", "an", "er"],
        place_ends: &["a", "ona", "entum", "ia", "ora", "os", "essa", "ium"],
        people_ends: &["ia", "ene", "ara", "eth", "ine", "oria"],
    },
    // Steppe and desert.
    Culture {
        starts: &[
            "Khar", "Tam", "Ul", "Ash", "Sar", "Qar", "Bas", "Nur", "Tem", "Dar", "Kaz", "Jal",
            "Oz", "Har", "Zin", "Tash",
        ],
        middles: &["", "a", "u", "ab", "im", "ar"],
        place_ends: &["kar", "mar", "abad", "kand", "ur", "esh", "tal", "an"],
        people_ends: &["un", "aru", "id", "ai", "ush", "an"],
    },
    // Short and northern.
    Culture {
        starts: &[
            "Bren", "Hesk", "Skar", "Thor", "Ulf", "Grim", "Hal", "Sten", "Var", "Eld", "Frost",
            "Hol", "Ran", "Sig", "Torv", "Vin",
        ],
        middles: &["", "", "", "e", "a", "er"],
        place_ends: &["hold", "vik", "stad", "fell", "by", "heim", "dal", "gard"],
        people_ends: &["nic", "mark", "ing", "lund", "ur", "and"],
    },
    // Flowing and forested.
    Culture {
        starts: &[
            "Nym", "Idr", "Ael", "Bryn", "Caer", "Elan", "Fion", "Gwen", "Lys", "Myr", "Rhos",
            "Syl", "Tal", "Wyn", "Ith", "Avel",
        ],
        middles: &["", "a", "i", "ol", "er", "y"],
        place_ends: &["wen", "dor", "is", "veth", "lin", "mor", "eth", "ryn"],
        people_ends: &["isa", "eth", "yr", "ian", "wen", "or"],
    },
    // Open and island-like.
    Culture {
        starts: &[
            "Or", "Tan", "Mak", "Lo", "Hani", "Kai", "Pel", "Ra", "Tuma", "Wai", "Nalu", "Keo",
            "Mano", "Sefa", "Ano", "Tiki",
        ],
        middles: &["", "la", "na", "ra", "u", "ko"],
        place_ends: &["tal", "nui", "loa", "hani", "mea", "pu", "rua", "ti"],
        people_ends: &["u", "ani", "oa", "ala", "ui", "eru"],
    },
    // Rivers and terraces, in the manner of China.
    Culture {
        starts: &[
            "Lian", "Shuo", "Qing", "Wei", "Bai", "Jun", "Ling", "Hua", "Zhen", "Yun", "Tian",
            "Rong", "Shen", "Fei", "Min", "Xun",
        ],
        middles: &["", "", "jia", "an", "he", "xi"],
        place_ends: &["zhou", "tang", "jing", "shan", "kou", "dong", "nan", "hai"],
        people_ends: &["shu", "yan", "lin", "wei", "zhao", "min"],
    },
    // Islands and cedar woods, in the manner of Japan.
    Culture {
        starts: &[
            "Aki", "Haru", "Kuro", "Mori", "Taka", "Yama", "Hoshi", "Kaze", "Natsu", "Shira",
            "Toma", "Fuyu", "Iwa", "Kiri", "Sawa", "Mizu",
        ],
        middles: &["", "", "no", "ga", "mi", "ka"],
        place_ends: &[
            "saka", "hama", "shima", "mura", "gawa", "zaki", "moto", "hara",
        ],
        people_ends: &["mori", "shiro", "nari", "sato", "zumi", "to"],
    },
    // Monsoon plains, in the manner of India.
    Culture {
        starts: &[
            "Vira", "Chandra", "Indu", "Kali", "Raja", "Surya", "Padma", "Deva", "Amra", "Nila",
            "Gaja", "Hema", "Jaya", "Megha", "Ratna", "Tara",
        ],
        middles: &["", "", "na", "va", "ma", "li"],
        place_ends: &[
            "pura", "nagar", "garh", "patnam", "kota", "giri", "vati", "tala",
        ],
        people_ends: &["van", "desh", "yana", "kula", "thra", "ndra"],
    },
    // Oases and caravans, in the manner of Arabia.
    Culture {
        starts: &[
            "Zahr", "Qasim", "Rash", "Naj", "Wadi", "Safir", "Hadr", "Yath", "Mawd", "Faris",
            "Jabr", "Khal", "Sahl", "Tariq", "Bahr", "Dhar",
        ],
        middles: &["", "", "al", "iy", "a", "un"],
        place_ends: &["iyah", "bah", "mah", "rah", "oun", "iq", "sif", "dan"],
        people_ends: &["ari", "id", "ami", "un", "iyun", "ab"],
    },
    // River savanna, in the manner of West Africa.
    Culture {
        starts: &[
            "Oyan", "Dama", "Kanu", "Segu", "Bama", "Ifan", "Tombo", "Kuma", "Ada", "Nuru", "Jolo",
            "Sanga", "Wolo", "Zama", "Eko", "Mandu",
        ],
        middles: &["", "", "ba", "ko", "ni", "du"],
        place_ends: &["gou", "bara", "kro", "koro", "bougou", "ro", "dje", "wa"],
        people_ends: &["nke", "mba", "ra", "lo", "ri", "nde"],
    },
    // Stone hills and warm coasts, in the manner of southern Africa.
    Culture {
        starts: &[
            "Zima", "Kilu", "Mba", "Tanda", "Nya", "Chi", "Moro", "Lumba", "Sofa", "Zuka", "Kazi",
            "Mapu", "Tengo", "Ndola", "Shoma", "Bula",
        ],
        middles: &["", "", "ba", "mu", "ngo", "li"],
        place_ends: &["bwe", "nza", "kwa", "ngoro", "mbe", "wani", "toro", "ndi"],
        people_ends: &["mbo", "ngwe", "ani", "ndi", "tswa", "za"],
    },
    // Temple cities of the rain forest, in the manner of the Maya.
    Culture {
        starts: &[
            "Tik", "Chak", "Ixil", "Kaan", "Yax", "Pakal", "Tepe", "Xoch", "Balam", "Koba", "Uxma",
            "Itzel", "Mixt", "Akbal", "Naab", "Zama",
        ],
        middles: &["", "", "a", "il", "u", "tla"],
        place_ends: &["tlan", "al", "mul", "pan", "ha", "calco", "ilco", "nal"],
        people_ends: &["ek", "tek", "oma", "che", "ab", "lan"],
    },
    // Mountain terraces, in the manner of the Andes.
    Culture {
        starts: &[
            "Kusi", "Anta", "Inti", "Waman", "Pacha", "Sinchi", "Illa", "Wari", "Chan", "Moch",
            "Tupa", "Rumi", "Urqu", "Sacha", "Quri", "Yana",
        ],
        middles: &["", "", "ma", "lla", "ka", "ri"],
        place_ends: &[
            "marka", "pampa", "bamba", "cocha", "tambo", "llacta", "suyu", "wasi",
        ],
        people_ends: &["qa", "ya", "cha", "ri", "nka", "mara"],
    },
    // Warm rivers and rice, in the manner of southeast Asia.
    Culture {
        starts: &[
            "Suko", "Ayu", "Lava", "Chai", "Phra", "Nakho", "Sri", "Sima", "Vien", "Kanda",
            "Batta", "Mala", "Bagu", "Thani", "Ubo", "Champi",
        ],
        middles: &["", "", "tha", "ra", "ni", "va"],
        place_ends: &[
            "thaya", "buri", "thani", "kham", "chai", "phum", "wat", "rang",
        ],
        people_ends: &["mer", "yam", "lay", "mon", "thane", "lo"],
    },
    // Grass without end, in the manner of the Mongols.
    Culture {
        starts: &[
            "Bator", "Temu", "Ogo", "Altan", "Khul", "Bur", "Orkho", "Dalan", "Sukh", "Togho",
            "Chag", "Erde", "Gan", "Jarg", "Khent", "Uyan",
        ],
        middles: &["", "", "a", "u", "gu", "ta"],
        place_ends: &[
            "khot", "gol", "nuur", "tau", "khan", "orda", "tolgoi", "dai",
        ],
        people_ends: &["gol", "jin", "rait", "guz", "gai", "dur"],
    },
    // The long river in the desert, in the manner of Egypt and Nubia.
    Culture {
        starts: &[
            "Ankh", "Nefer", "Meroe", "Kher", "Seti", "Amen", "Thut", "Hapi", "Nub", "Taha",
            "Khem", "Userk", "Wase", "Djed", "Sakka", "Meri",
        ],
        middles: &["", "", "a", "e", "u", "ra"],
        place_ends: &[
            "opolu", "hotep", "netra", "para", "sut", "khet", "ris", "mose",
        ],
        people_ends: &["ite", "emi", "ush", "at", "ra", "khem"],
    },
    // Mesas and long houses, in the manner of North America.
    Culture {
        starts: &[
            "Tawa", "Chaco", "Holata", "Wicha", "Oneka", "Kiona", "Dakla", "Mesa", "Chenoa",
            "Sika", "Aneko", "Mohana", "Tusko", "Pawa", "Shano", "Yula",
        ],
        middles: &["", "", "ni", "wa", "ko", "ho"],
        place_ends: &[
            "tah", "wee", "poka", "nokee", "hanna", "chee", "quah", "loosa",
        ],
        people_ends: &["wan", "konta", "nee", "homa", "pa", "ki"],
    },
];

const WORLD_STARTS: &[&str] = &[
    "As", "Bel", "Cor", "Dra", "El", "Fen", "Gal", "Hal", "Il", "Kar", "Lor", "Mar", "Nor", "Or",
    "Per", "Sel", "Tal", "Ul", "Var", "Yr",
];
const WORLD_MIDDLES: &[&str] = &["a", "e", "i", "o", "an", "en", "ir", "or"];
const WORLD_ENDS: &[&str] = &[
    "dor", "lia", "mar", "nia", "ra", "ris", "ster", "than", "ther", "via",
];

const SEA_WORDS: &[&str] = &[
    "Ashes", "Glass", "Storms", "Reeds", "Salt", "Whispers", "Gulls", "Amber", "Mists", "Kings",
    "Lanterns", "Sorrow",
];
const OCEAN_WORDS: &[&str] = &[
    "Pale", "Eastern", "Western", "Silent", "Grey", "Long", "Outer", "Cold", "Endless", "Deep",
];
const RANGE_STARTS: &[&str] = &[
    "Grey", "Iron", "Storm", "Wolf", "Stone", "Cloud", "Raven", "Frost", "Red", "Thunder", "Elder",
    "Broken",
];
const RANGE_ENDS: &[&str] = &[
    "spine", "teeth", "crest", "horns", "back", "wall", "peaks", "crown",
];
const DESERT_STARTS: &[&str] = &[
    "Amber", "Burning", "Hollow", "Bone", "Golden", "Red", "Silent", "Shifting", "White", "Thirsty",
];
const DESERT_ENDS: &[&str] = &["Waste", "Sands", "Expanse", "Reach", "Barrens", "Dunes"];

/// Makes names and never gives the same one twice.
pub struct Namer {
    rng: Rng,
    used: BTreeSet<String>,
    /// Each culture's name for its rivers, made once and kept.
    rivers: Vec<Option<String>>,
}

impl Namer {
    pub fn new(rng: Rng) -> Self {
        Self {
            rng,
            rivers: vec![None; CULTURES as usize],
            // Ordinary words that the word parts happen to spell.
            used: [
                "Area",
                "Arena",
                "Maria",
                "Solar",
                "Corona",
                "Qingyang",
                "Weihai",
                "Weinan",
                "Baishan",
                "Baiyang",
                "Huashan",
                "Takasaki",
                "Moriyama",
                "Takamatsu",
                "Rajkot",
                "Jayapura",
                "Jaipur",
                "Chennai",
                "Segou",
                "Yutah",
                "Zimbabwe",
            ]
            .map(str::to_owned)
            .into(),
        }
    }

    pub fn position(&self) -> u128 {
        self.rng.position()
    }

    fn unique(&mut self, make: impl Fn(&mut Rng) -> String) -> String {
        self.unique_where(make, |_| true)
    }

    fn unique_clean(&mut self, make: impl Fn(&mut Rng) -> String) -> String {
        self.unique_where(make, is_pronounceable)
    }

    fn unique_where(
        &mut self,
        make: impl Fn(&mut Rng) -> String,
        accept: impl Fn(&str) -> bool,
    ) -> String {
        for _ in 0..40 {
            let name = make(&mut self.rng);
            if accept(&name) && self.used.insert(name.clone()) {
                return name;
            }
        }
        // Every easy name is taken or hard to say, so number a clear one.
        let base = loop {
            let name = make(&mut self.rng);
            if accept(&name) {
                break name;
            }
        };
        let name = (2u32..)
            .map(|number| format!("{base} {}", roman(number)))
            .find(|name| !self.used.contains(name))
            .expect("there is always a higher number");
        self.used.insert(name.clone());
        name
    }

    fn clean(&mut self, make: impl Fn(&mut Rng) -> String) -> String {
        loop {
            let name = make(&mut self.rng);
            if is_pronounceable(&name) {
                return name;
            }
        }
    }

    pub fn world(&mut self) -> String {
        self.unique_clean(|rng| {
            let start = rng.pick(WORLD_STARTS);
            let middle = if rng.below(2) == 0 {
                ""
            } else {
                rng.pick(WORLD_MIDDLES)
            };
            let end = rng.pick(WORLD_ENDS);
            format!("{start}{middle}{end}")
        })
    }

    pub fn place(&mut self, culture: u8) -> String {
        let parts = &TABLE[culture as usize];
        self.unique_clean(|rng| {
            join(
                rng.pick(parts.starts),
                rng.pick(parts.middles),
                rng.pick(parts.place_ends),
            )
        })
    }

    pub fn sea(&mut self, large: bool) -> String {
        self.unique(|rng| {
            if large {
                format!("The {} Ocean", rng.pick(OCEAN_WORDS))
            } else {
                format!("Sea of {}", rng.pick(SEA_WORDS))
            }
        })
    }

    pub fn mountains(&mut self) -> String {
        self.unique(|rng| format!("{}{}", rng.pick(RANGE_STARTS), rng.pick(RANGE_ENDS)))
    }

    pub fn desert(&mut self) -> String {
        self.unique(|rng| format!("{} {}", rng.pick(DESERT_STARTS), rng.pick(DESERT_ENDS)))
    }

    pub fn people(&mut self, culture: u8) -> String {
        let parts = &TABLE[culture as usize];
        self.unique_clean(|rng| {
            join(
                rng.pick(parts.starts),
                rng.pick(parts.middles),
                rng.pick(parts.people_ends),
            )
        })
    }

    /// A culture's name for its rivers, in its own words. Made once and kept:
    /// the first settlement of a people chooses it, and later rivers bear it.
    ///
    /// The words are walked in a fixed order rather than rolled. A people's
    /// word for water belongs to its tongue, not to the year it is born, and
    /// this leaves every name the world already had exactly as it was.
    pub fn river(&mut self, culture: u8) -> String {
        let slot = culture as usize;
        if let Some(name) = &self.rivers[slot] {
            return name.clone();
        }
        let (starts, middles, ends) = (TABLE[slot].starts, TABLE[slot].middles, RIVER_ENDS[slot]);
        let mut base = String::new();
        for end in ends {
            for middle in middles {
                for start in starts {
                    let name = join_keeping_end(&join(start, middle, ""), end);
                    if !is_pronounceable(&name) {
                        continue;
                    }
                    if base.is_empty() {
                        base = name.clone();
                    }
                    // Rivers keep their own names, apart from the pool the
                    // rest of the world draws on, so naming them takes no
                    // name away from anyone and changes no later roll.
                    let other_river = self.rivers.iter().flatten().any(|other| other == &name);
                    if !self.used.contains(&name) && !other_river {
                        self.rivers[slot] = Some(name.clone());
                        return name;
                    }
                }
            }
        }
        // Every word is taken, so number the first clear one.
        let name = (2u32..)
            .map(|number| format!("{base} {}", roman(number)))
            .find(|name| {
                !self.used.contains(name)
                    && !self.rivers.iter().flatten().any(|other| other == name)
            })
            .expect("there is always a higher number");
        self.rivers[slot] = Some(name.clone());
        name
    }
}

const PERSON_ENDS: [&[&str]; CULTURES as usize] = [
    &["an", "ka", "mir", "ena", "oslav", "ila"],
    &["io", "ia", "us", "elle", "ano", "ina"],
    &["im", "a", "ir", "ara", "id", "een"],
    &["a", "ulf", "i", "hild", "var", "un"],
    &["wyn", "en", "iel", "a", "oc", "eth"],
    &["o", "ani", "oa", "ina", "eki", "ua"],
    &["hua", "ming", "lan", "feng", "jun", "yi"],
    &["ko", "maru", "ro", "mi", "yuki", "to"],
    &["vati", "dev", "ni", "jit", "mala", "ndra"],
    &["ah", "im", "id", "iya", "een", "un"],
    &["ye", "tunde", "bola", "ma", "kou", "ba"],
    &["isa", "weli", "andi", "ndo", "zwa", "ika"],
    &["tl", "nik", "bal", "al", "itza", "oc"],
    &["llu", "ka", "sisa", "ma", "wari", "pa"],
    &["rak", "chai", "wan", "thip", "da", "porn"],
    &["bat", "jin", "gerel", "dei", "sukh", "tai"],
    &["is", "hotep", "mose", "ankh", "et", "ra"],
    &["wa", "yan", "ha", "kah", "lo", "nita"],
];

/// The river word at the end of each culture's river names, in the same order
/// as `TABLE`. Every one begins with a consonant, so it survives the seam.
const RIVER_ENDS: [&[&str]; CULTURES as usize] = [
    &["va", "ka", "nica", "slava", "dava"],
    &["ra", "na", "lia", "tora", "vina"],
    &["darya", "rud", "su", "kar", "tal"],
    &["fors", "strom", "bekk", "dal", "vik"],
    &["wen", "dwr", "nant", "mor", "wyn"],
    &["wai", "vai", "kai", "mota", "lani"],
    &["he", "jiang", "shui", "chuan", "xi"],
    &["gawa", "kawa", "sawa", "mizu", "se"],
    &["nadi", "ganga", "sindhu", "vati", "kulya"],
    &["nahr", "wadi", "bahr", "sabil", "seil"],
    &["ba", "gol", "kuru", "dji", "nya"],
    &["zi", "nzi", "mbwa", "kwa", "toro"],
    &["ha", "ja", "nab", "cal", "mul"],
    &["mayu", "yaku", "pampa", "cocha", "ri"],
    &["khong", "nam", "menam", "chan", "thip"],
    &["gol", "muren", "kher", "nuur", "tos"],
    &["hapi", "mer", "khet", "set", "neter"],
    &["wakpa", "hanna", "sipu", "tah", "pa"],
];

/// The lands each culture feels at home in, as biome codes.
pub const HOMELANDS: [&[u8]; CULTURES as usize] = {
    use crate::contract::biome::*;
    [
        &[FOREST, GRASSLAND, TUNDRA],
        &[GRASSLAND, STEPPE],
        &[DESERT, STEPPE],
        &[TUNDRA, SNOW, FOREST],
        &[FOREST, GRASSLAND],
        &[JUNGLE, GRASSLAND],
        &[GRASSLAND, FOREST],
        &[FOREST, MOUNTAIN],
        &[GRASSLAND, JUNGLE, STEPPE],
        &[DESERT],
        &[STEPPE, JUNGLE, DESERT],
        &[STEPPE, JUNGLE, GRASSLAND],
        &[JUNGLE],
        &[MOUNTAIN, STEPPE, TUNDRA],
        &[JUNGLE, GRASSLAND],
        &[STEPPE, TUNDRA, GRASSLAND],
        &[DESERT, STEPPE],
        &[STEPPE, FOREST, DESERT],
    ]
};

impl Namer {
    /// A first name. Unlike places and peoples, two persons may share one.
    pub fn person(&mut self, culture: u8) -> String {
        let starts = TABLE[culture as usize].starts;
        let ends = PERSON_ENDS[culture as usize];
        self.clean(|rng| join(rng.pick(starts), "", rng.pick(ends)))
    }

    /// Any other name that must never repeat, such as a faith or a language.
    pub fn special(&mut self, make: impl Fn(&mut Rng) -> String) -> String {
        self.unique(make)
    }

    /// A family name. Two families may share one, though seldom.
    pub fn house(&mut self, culture: u8) -> String {
        let parts = &TABLE[culture as usize];
        self.clean(|rng| {
            join(
                rng.pick(parts.starts),
                rng.pick(parts.middles),
                rng.pick(parts.place_ends),
            )
        })
    }
}

/// Joins word parts without doubling a vowel or tripling a letter at the seams.
fn join(start: &str, middle: &str, end: &str) -> String {
    let mut name = start.to_owned();
    for part in [middle, end] {
        let (Some(last), Some(next)) = (name.chars().last(), part.chars().next()) else {
            continue;
        };
        let skip = last == next || (is_vowel(last) && is_vowel(next) && part.len() > 1);
        name.push_str(if skip { &part[1..] } else { part });
    }
    name
}

/// Joins a stem and an ending, shortening the stem rather than the ending at
/// the seam, so a river name always ends in its culture's river word.
fn join_keeping_end(stem: &str, end: &str) -> String {
    let mut name = stem.to_owned();
    if let (Some(last), Some(next)) = (name.chars().last(), end.chars().next())
        && (last == next || (is_vowel(last) && is_vowel(next)))
    {
        name.pop();
    }
    name.push_str(end);
    name
}

fn is_vowel(letter: char) -> bool {
    matches!(letter, 'a' | 'e' | 'i' | 'o' | 'u' | 'y')
}

/// A generated word is easy to say when it has a vowel and no run of more
/// than three consonants.
fn is_pronounceable(name: &str) -> bool {
    let mut has_vowel = false;
    let mut consonants = 0u8;
    for letter in name.chars().map(|letter| letter.to_ascii_lowercase()) {
        if is_vowel(letter) {
            has_vowel = true;
            consonants = 0;
        } else {
            consonants += 1;
            if consonants > 3 {
                return false;
            }
        }
    }
    has_vowel
}

pub fn roman(mut number: u32) -> String {
    const STEPS: [(u32, &str); 9] = [
        (100, "C"),
        (90, "XC"),
        (50, "L"),
        (40, "XL"),
        (10, "X"),
        (9, "IX"),
        (5, "V"),
        (4, "IV"),
        (1, "I"),
    ];
    let mut text = String::new();
    for (value, letters) in STEPS {
        while number >= value {
            text.push_str(letters);
            number -= value;
        }
    }
    text
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rng::Stream;

    #[test]
    fn names_are_unique_and_clean() {
        let mut namer = Namer::new(Rng::new(42, Stream::Names));
        let mut seen = BTreeSet::new();
        for i in 0..6_000u32 {
            let culture = (i % u32::from(CULTURES)) as u8;
            let name = if i % 2 == 0 {
                namer.place(culture)
            } else {
                namer.people(culture)
            };
            assert!(name.len() >= 3, "{name}");
            assert!(name.starts_with(|c: char| c.is_ascii_uppercase()), "{name}");
            assert!(!name.contains('*'), "{name}");
            assert!(seen.insert(name.clone()), "{name} came up twice");
        }
    }

    #[test]
    fn river_names_are_one_per_culture() {
        let mut namer = Namer::new(Rng::new(42, Stream::Names));
        let mut seen = BTreeSet::new();
        let mut first = String::new();
        for culture in 0..CULTURES {
            let name = namer.river(culture);
            if culture == 0 {
                first = name.clone();
            }
            assert!(name.len() >= 3, "{name}");
            assert!(name.starts_with(|c: char| c.is_ascii_uppercase()), "{name}");
            assert!(
                name.chars().skip(1).all(|c| c.is_ascii_lowercase()),
                "{name}"
            );
            assert!(is_pronounceable(&name), "{name}");
            assert!(
                RIVER_ENDS[culture as usize]
                    .iter()
                    .any(|end| name.ends_with(end)),
                "{name} has no river word of culture {culture}"
            );
            assert_eq!(
                name,
                namer.river(culture),
                "culture {culture} changed its river name"
            );
            assert!(seen.insert(name), "culture {culture} reused a river name");
        }
        assert_eq!(namer.river(0), first);
    }

    /// `cargo test names_to_read -- --ignored --nocapture` prints some of every culture.
    #[test]
    #[ignore]
    fn names_to_read() {
        let mut namer = Namer::new(Rng::new(7, Stream::Names));
        for culture in 0..CULTURES {
            let places: Vec<String> = (0..14).map(|_| namer.place(culture)).collect();
            let peoples: Vec<String> = (0..8).map(|_| namer.people(culture)).collect();
            let persons: Vec<String> = (0..8).map(|_| namer.person(culture)).collect();
            println!("{culture}: {places:?}\n   {peoples:?}\n   {persons:?}");
        }
    }

    #[test]
    fn roman_numbers() {
        assert_eq!(roman(2), "II");
        assert_eq!(roman(49), "XLIX");
    }
}
