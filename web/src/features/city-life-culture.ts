/** What each culture eats, wears, keeps and celebrates. One row per culture, in the order of TRADITIONS. */

/** Bread or porridge, a side, a drink. */
export const FOOD: readonly (readonly [string, string, string])[] = [
  ["rye bread", "cabbage and beet soup", "a sour malt drink"],
  ["wheat bread", "olives and hard cheese", "watered wine"],
  ["flatbread", "dried curd and mutton", "salted milk tea"],
  ["dark barley bread", "smoked fish", "sour ale"],
  ["oat cakes", "stewed greens and eel", "mead"],
  ["baked taro", "fish in coconut cream", "coconut water"],
  ["steamed millet", "pickled greens", "hot tea"],
  ["rice", "pickled radish and fish", "green tea"],
  ["lentils and flatbread", "spiced vegetables", "buttermilk"],
  ["flatbread and dates", "lamb with rice", "spiced coffee"],
  ["millet porridge", "peanut and fish stew", "palm wine"],
  ["maize porridge", "greens and beans", "soured milk"],
  ["maize cakes", "beans and squash", "a frothy chocolate drink"],
  ["boiled potatoes", "grain soup", "maize beer"],
  ["sticky rice", "river fish and herbs", "coconut milk"],
  ["boiled mutton", "dumplings", "fermented mare's milk"],
  ["barley bread", "onions and beans", "date beer"],
  ["corn mush", "beans and squash", "pine needle tea"],
];

/** Everyday cloth, something for the cold, something for the head. */
export const DRESS: readonly (readonly [string, string, string])[] = [
  ["linen shirts embroidered at the cuffs", "sheepskin coats", "felt caps"],
  ["light linen tunics", "wool cloaks", "straw hats"],
  ["layered robes with sashes", "felt coats", "wrapped headcloths"],
  ["wool tunics", "fur cloaks pinned at the shoulder", "knitted caps"],
  ["checked wool", "hooded cloaks", "plain linen coifs"],
  ["bark cloth wraps", "woven rain mats", "leaf crowns on feast days"],
  ["wide-sleeved hemp robes", "padded jackets", "black gauze caps"],
  ["wrapped robes tied with a sash", "straw rain capes", "wide straw hats"],
  ["wrapped cotton cloth", "shawls", "turbans and head veils"],
  ["long cotton robes", "goat hair cloaks", "headcloths held with a cord"],
  ["wrapped and dyed cotton", "woven wool wraps", "tied headwraps"],
  ["wraps of hide and cotton", "blankets worn like cloaks", "beaded bands"],
  ["woven cotton tunics", "feather capes for feasts", "painted headbands"],
  ["alpaca wool ponchos", "thick woven blankets", "hats with ear flaps"],
  ["wrapped cotton skirts", "light jackets", "conical hats"],
  ["long belted coats", "fur-lined boots", "pointed felt hats"],
  ["white linen kilts and shifts", "wool shawls for cold nights", "linen headcloths"],
  ["buckskin and woven cotton", "painted blankets", "feather bands"],
];

/** Animals kept at home. */
export const PETS: readonly (readonly [string, string, string])[] = [
  ["a yard dog", "a barn cat", "a pair of doves"],
  ["a house cat", "a songbird in a wicker cage", "a donkey with a name"],
  ["a hunting hawk", "a sheepdog", "a favorite foal"],
  ["a gray hound", "a ratting cat", "a tame raven"],
  ["a spotted herding dog", "a one-eyed cat", "a goose that guards the door"],
  ["a small pig raised like a child", "a green parrot", "a dog that fishes"],
  ["a cricket in a gourd cage", "a lap dog", "a goldfish in a jar"],
  ["a bell-collared cat", "a singing cricket", "a carp in the garden pond"],
  ["a parrot", "a small dog under the cart", "a calf with flowers on its horns"],
  ["a falcon", "a desert cat", "a camel foal"],
  ["a talking gray parrot", "a village dog", "a goat with a bell"],
  ["a cattle dog", "a hornbill chick", "a calf kept like kin"],
  ["a turkey", "a little hairless dog", "a jaguar cub, never for long"],
  ["a guinea pig under the stove", "a llama calf", "a sheepdog"],
  ["a fighting cock", "a macaque on a rope", "a cat with a bent tail"],
  ["a horse trained from a foal", "a herd dog", "an eagle on a perch"],
  ["a long-legged cat", "a gazelle fawn", "a house snake that eats mice"],
  ["a turkey", "a coyote-colored dog", "a parrot with bright feathers"],
];

/** What the town does at a wedding. */
export const WEDDING: readonly string[] = [
  "The pair are bound at the wrists with an embroidered cloth, and a loaf is broken over their heads.",
  "Both families walk to the well together, and the couple drink from one cup.",
  "Horsemen race to the bride's tent, and the groom has to pay a gift to enter.",
  "The couple jump over a drawn sword, and the guests pound the tables for a day.",
  "Vows are said in a ring of oaks, and bread and mistletoe are shared.",
  "The couple are painted with white clay and carried to the shore on a mat.",
  "The bride is carried in a red chair, and the groom bows to both sets of parents.",
  "The couple share three cups of rice wine, small, then middle, then large.",
  "The pair walk seven times around a fire, tied together by their robes.",
  "The groom's family brings dates and coffee, and the bride's family gives the answer after three visits.",
  "Drummers lead the couple through the town, and the elders name the new household.",
  "The groom's kin drive cattle to the bride's home, and the whole village sings.",
  "The couple burn incense before the old ones, then eat from one dish of maize cakes.",
  "The couple trade woven belts, and the village feeds them from a shared pot.",
  "The couple's wrists are tied with white thread, and the monks chant over them.",
  "The couple ride out at dawn, and the guests circle them three times with milk.",
  "Rings of reed are traded, and the couple are led home with songs and sistrums.",
  "The bride grinds corn at dawn and the groom brings wood, and the two clans eat together.",
];

/** What the town does when someone dies. */
export const FUNERAL: readonly string[] = [
  "The dead are washed, dressed in white, and carried out feet first, with bells on the road.",
  "The family keeps vigil through the night, and a coin is left for the road.",
  "The dead are laid facing the sky, and the felt tent is struck and burned.",
  "A mound is raised on the ridge, and a boat of stones is set around it.",
  "A cairn is built, and each mourner adds one stone and one memory.",
  "The body is wrapped in bark cloth and given to the sea at slack tide.",
  "Paper money is burned, and the family wears white hemp for a hundred days.",
  "Incense is lit, a new name is given to the dead, and the family visits at each season.",
  "The dead are burned by the river, and the ashes are given to the water.",
  "The dead are buried within a day, wrapped in plain cloth, and mourners pass the earth by hand.",
  "Drums sound for three days, and a kinsman wears the dead one's cloth for a year.",
  "The dead are buried inside the home's cattle pen, and the herd is walked past the grave.",
  "The dead are laid in a seated bundle under the floor, with jade and maize.",
  "The dead are kept in a cave with cloth and food, and the family visits each year to change their clothes.",
  "The monks chant for seven days before the fire, and the family feeds them.",
  "The body is left to the open grass with no marker, and the family does not speak the name for a year.",
  "The body is wrapped in linen with small figures to serve in the next life, and a feast is held at the tomb.",
  "The dead are buried in the pueblo's burial ground, and a bowl of food is left for four days.",
];

/** What marks the day a young person becomes an adult. */
export const COMING: readonly string[] = [
  "At fourteen the youth cut their first sheaf and are given a belt of their own.",
  "At fifteen the young must speak for their family at the council once, with no one to prompt them.",
  "At fourteen a boy rides alone to a far well, and a girl leads the first milking of the herd.",
  "At fifteen the young sail with the fishers for the first time and bring back a catch to the feast.",
  "At fifteen the young spend a night alone in the grove and bring back a branch.",
  "At thirteen the young are marked with the family pattern and swim out past the reef.",
  "At fifteen girls pin up their hair, and boys are given a style name by their elders.",
  "At twelve and fifteen the young are given adult robes, and a feast follows.",
  "At fourteen the young are given a sacred thread and take a first lesson from a teacher.",
  "At fifteen the young are asked to recite from memory before the elders.",
  "At fifteen the young leave the village for a month and return with a new name.",
  "At fourteen the young are sent to the veld in a group and return with a story to tell.",
  "At fifteen the young bleed a little for the old ones and are given adult names.",
  "At thirteen the young are given their first haircut, and their kin give gifts.",
  "At fifteen the young spend a season in a temple as novices before they decide.",
  "At twelve the young are given their first horse of their own to ride in the spring games.",
  "At fourteen the young are taken to the temple and presented to the town.",
  "At sixteen the young go on a fast and vision walk, and come home to a feast.",
];

/** One line for each age to add to a custom, so the custom changes with the times. */
export const WEDDING_AGE = [
  "Bands meet in summer so that the match can be made between them.",
  "Families agree terms before the day, and the town hears them.",
  "A priest or an elder blesses it, and the register is a page in a book.",
  "The contract is witnessed and the banns are read, or their like.",
  "A paper is signed too, and a photograph taken if one can pay.",
  "The town office keeps the record, and a party follows the paperwork.",
  "A photograph goes round the family at once, and far kin join by screen.",
  "Guests in orbit join by link, and the toast comes a second late.",
] as const;

export const FUNERAL_AGE = [
  "The band moves on, and the place is not named for a season.",
  "A grave goods list is kept by the family, and the town helps dig.",
  "The parish or temple rings, and the name goes into a book.",
  "A stone is cut with the name, and the dates, if the family can pay.",
  "Burial societies pay for the coffin, and the mill lets out for an hour.",
  "A notice is printed, and the undertaker handles the rest.",
  "The announcement goes out online, and a memorial page is kept.",
  "A recording of the voice is kept in the town archive.",
] as const;

export const COMING_AGE = [
  "The elders watch, and no one writes anything down.",
  "The family gives a gift of tools to mark it.",
  "The priest or the guild takes note, and a trade is chosen.",
  "A master takes the youth on for a term of years.",
  "School ends for most at this age, and a first wage begins.",
  "A first vote or a first license waits a few years more.",
  "A phone and a first account come at about this time.",
  "A first shift in the greenhouse or on the dock begins.",
] as const;
