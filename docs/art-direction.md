# Art direction

Status: **approved 2026-12-16**

A crisp pixel-art world under quiet, modern panels. The land is muted on purpose, so the civ colors stand out.

Base colors and type come from the "Style sheet" page of the Figma file. The terrain shades and dark civ colors were worked out for this document and are not in Figma. Where Figma and `CLAUDE.md` disagree, `CLAUDE.md` wins. The differences are listed at the end.

Use only the colors below. To add one, add it here first.

## Terrain

Each biome has three shades. Base is the Figma color.

| Biome | Low | Base | High |
|---|---|---|---|
| Ocean deep | `#2B4553` | `#2F4B5A` | `#4E656F` |
| Ocean shallow | `#476773` | `#4D707D` | `#68848C` |
| Grassland | `#A0A773` | `#AEB57D` | `#B9BE8C` |
| Steppe | `#B6AB79` | `#C6BA84` | `#CDC292` |
| Forest | `#6A8255` | `#738D5C` | `#879C71` |
| Jungle | `#4E6E53` | `#55785A` | `#6E8B6F` |
| Desert | `#CAB787` | `#DCC793` | `#E0CD9F` |
| Tundra | `#B3B7AD` | `#C3C7BC` | `#CBCDC1` |
| Snow | `#DBDAD4` | `#EEEDE6` | `#EFEDE5` |
| Mountain | `#83796D` | `#8E8476` | `#9E9586` |

- **Land:** light comes from the top left. Compare a cell's elevation with the cell up and to the left. Clearly higher uses High, clearly lower uses Low, otherwise Base.
- **Snow** is already near white, so its High barely differs from Base.
- **Water:** use Base only. Low and High are for later detail such as waves.
- **Coast foam** `#8FAAB0`: the one-cell line of water touching land.
- **Rivers:** Ocean shallow, Base.

## Civ colors

| No. | Name | Color | Dark |
|---|---|---|---|
| 1 | Crimson | `#B8453A` | `#813029` |
| 2 | Rust | `#C46A2E` | `#894A20` |
| 3 | Ochre | `#D4A02F` | `#947021` |
| 4 | Olive | `#8A8F2E` | `#616420` |
| 5 | Jade | `#3E9A6E` | `#2B6C4D` |
| 6 | Teal | `#2C8C98` | `#1F626A` |
| 7 | Sky | `#5EA1D0` | `#427192` |
| 8 | Cobalt | `#3B5FAE` | `#29427A` |
| 9 | Violet | `#7457A8` | `#513D76` |
| 10 | Rose | `#C05A8C` | `#863F62` |
| 11 | Burgundy | `#7A2C3C` | `#551F2A` |
| 12 | Slate | `#56637A` | `#3C4555` |

- **Territory:** the civ color at 28% over the biome, plus a solid border one map pixel wide, drawn inside the civ's own land. The blended result is the one exception to the fixed palette.
- **Selected civ:** the tint goes up to 45%.
- **Choosing a color:** the core gives each new civ a color that no neighbor uses. If none is free, it takes the one used least nearby. A civ keeps its color for life.
- More than 12 civs can exist, so color alone never identifies one. Always show the name or emblem as well.
- Tribes have no color. Their sprites use Stone `#8E8476` in place of the civ color, and Dark stone `#635C53` in place of the dark one.

## Colors of the later ages

| Name | Color | Use |
|---|---|---|
| Brick | `#9A4F3C` | Factories, chimneys, city houses |
| Steel | `#7E8C99` | Trains, ships, towers, rockets |
| Glass | `#9CC4D6` | Windows, tall buildings |
| City light | `#FFD98A` | Lit windows, cities at night |
| Smog | `#6B6459` | Smoke and dirty air |
| Fallout | `#A8B84A` | Land after a nuclear strike |
| Night | `#0E1626` | Nightfall over the map |
| Space | `#0B0E18` | Behind the sky panel |
| Mars | `#B5583A` | Mars |
| Moon | `#C9C6BD` | The Moon |

On the map, frost uses the Snow shades, floods use Ocean shallow, ash uses Dark stone, revolts use War, droughts use the Desert shades, and plague uses Violet. Faiths and peoples use the 12 civ colors. Overlays are painted cell by cell, with flat alpha and no blur.

Event colors: Religion is Violet, Disaster is Rust, Culture is Rose, Economy is Ochre, Politics is Teal, Exploration is Cobalt.

## Interface

| Token | Color | Use |
|---|---|---|
| Canvas | `#11100E` | Behind the map, text on brass |
| Surface | `#1B1A17` | Panels, at 88% opacity |
| Surface raised | `#26241F` | Cards, selected rows |
| Border | `#3A3730` | Panel edges, dividers |
| Text primary | `#F3EEE4` | Main text |
| Text secondary | `#B3AC9F` | Supporting text |
| Text muted | `#7D776C` | Hints and inactive items only |
| Accent brass | `#D4A85A` | Active speed, current age, selected filter |

- Panels have a 20 px background blur and a shadow of `0 12px 32px` black at 35%.
- Brass is the only accent. If everything is brass, nothing is.
- Text on brass is Canvas, not Text primary. Primary on brass has a contrast of only 1.9 to 1, against 8.7 to 1 for Canvas.
- Text muted has a contrast of 3.9 to 1 on Surface, below the usual 4.5 to 1 minimum for small text. Use Text secondary for anything the user needs to read, including years in the log.

### Map ink and status

| Token | Color | Use |
|---|---|---|
| Label ink | `#2A2620` | Names on land, sprite outlines |
| Paper | `#F3ECDD` | Sprite walls, emblems |
| War | `#D2573F` | War events, "At war" |
| Allied | `#5FAE7B` | Diplomacy events, "Allied" |
| Trade | `#D4A85A` | Founding events, "Trade" |
| Neutral | `#8A857A` | Collapse events, "Neutral" |
| Sky (civ 7) | `#5EA1D0` | Discovery events |
| Burgundy (civ 11) | `#7A2C3C` | "Rival" |

Relation badges use the status color at 25% over Surface, with a solid dot and Text primary. The solid badges in the Figma civ panel are too light behind their text: "Allied" reaches only 2.3 to 1.

## Type

Instrument Sans for the interface. EB Garamond for names of places and civs, and for headings.

| Style | Font | Size / line | Letter spacing |
|---|---|---|---|
| UI/Year | Instrument Sans SemiBold | 28 / 32 | -1% |
| UI/Stat | Instrument Sans SemiBold | 20 / 24 | -0.5% |
| UI/Title | Instrument Sans SemiBold | 18 / 24 | -0.5% |
| UI/Body | Instrument Sans Regular | 14 / 20 | 0 |
| UI/Body strong | Instrument Sans SemiBold | 14 / 20 | 0 |
| UI/Caption | Instrument Sans Regular | 12 / 16 | 0 |
| UI/Label | Instrument Sans Medium, capitals | 11 / 14 | 8% |
| Serif/Civ name | EB Garamond Medium | 34 / 38 | -0.5% |
| Serif/Heading | EB Garamond Medium | 22 / 28 | 0 |
| Map/Realm | EB Garamond SemiBold, capitals | 20 / 24 | 22% |
| Map/Region | EB Garamond Italic | 17 / 20 | 4% |
| Map/City | EB Garamond Medium | 14 / 16 | 2% |

Map labels keep their size at every zoom level and are drawn smoothly. The no-blur rule covers the map and sprites, not text. Labels on water use Coast foam, because Label ink on deep ocean is unreadable at 1.6 to 1.

## Pixels and zoom

- One cell is one map pixel. The flat map is shown at 1x and 2x, and at 4x and 8x when 3D is switched off, with nearest-neighbor scaling.
- The default is 2x, which fills a 1920 x 1080 window exactly. Windows narrower than 1,248 pixels start at 1x.
- Zoom counts real screen pixels. On a display scaled to 125% or 150%, size the canvas in device pixels, or the pixels come out uneven.
- Round the camera position to whole screen pixels.
- Sprites are part of the map and scale with it.

## The land in 3D

Asked for by the user on 2026-12-17: the flat map from far away, and real land up close, like the map in Crusader Kings 3 but in the style of the first PlayStation. The code is in `web/src/map/deep/`.

- **When:** zooming past 2x tips the view over and raises the hills. Levels are 4x, 8x, 16x, 32x and 64x. The view glides between them, and the spot under the pointer stays in place. A switch above the zoom buttons turns 3D off.
- **Small, then enlarged:** the picture is drawn about 400 lines high and blown up with hard pixels. Never smooth it.
- **The flat map lies on top:** everything on the `land` and `ground` layers is painted onto the hills, and `air` and `sky` hang over them. So every map mode works in 3D without extra code.
- **Shapes:** low-poly, flat faces, at most a few hundred corners each, in `models.ts`. Site sprites are carved into solids by `carve` in `mesh.ts`.
- **Colors:** only the palette above. Light, haze and the dither pattern may change the result, as the civ tint does. Light comes from the left and slightly from the front.
- **Outlines:** one small pixel, on the edge of things that stand out from what is behind them. Softer on trees.
- **Shadows** repaint the ground in a darker shade, so two shadows never add up.
- **Realm tint** fades from full at 8x to 40% at 64x, so the land shows. Woods take on a little of it.
- **Night:** windows light up one by one in City light, and lit land becomes a scatter of lamps.
- **Towns** are laid out from their id, size, age and color, so the same town always looks the same. Below 6 pixels per cell they use fewer, larger buildings.
- **Names** get a pale edge in 3D, because hills and roofs are busy.

## Building traditions

Asked for by the user on 2026-12-17: at least 10,000 kinds of buildings, and not everyone builds like Europe.

- A people's style is a set of 13 choices (`GENES` in `map/deep/styles.ts`): roof, cover, floor plan, walls, ornament and so on. A faith has 5 for its temples.
- Every culture has a tradition in `map/deep/traditions.ts`: the choices its builders pick from. A choice listed twice is twice as likely. Daughter peoples change a few habits within it, and a faith that moves to another culture takes up the ways of that culture.
- The land has a say too. Walls and thatch come from what grows there, flat roofs turn steep in the snow, and steep ones go flat in the desert.
- The poor, the common and the rich build three versions of the same style.
- `kit.ts` turns choices into solids, and `sprites/draw.ts` into flat sprites. A new choice needs both.
- Show a tradition by its buildings. Never copy a real flag, a real holy symbol or one real building.

## Seasons and life

- A round of the seasons takes 96 seconds. It is only for the eye: the simulation knows whole years. North and south are half a round apart, and the tropics have none.
- `map/season.ts` and `seasonAt` in `deep/shaders.ts` hold the same numbers. Change both together.
- People, cars, farmers, herds, birds and whales in `deep/life.ts` follow the clock and their town. They change nothing.
- With `prefers-reduced-motion` it is always a calm summer in the north.

## The globe

- The flat map is the picture on the globe, so every map mode works on it. `map/globe.ts` draws it in blocks of two pixels, with light in five steps and the same dither pattern as the 3D land.
- The sun stays at the upper left, and the globe turns. Towns from the Industrial age on are lit on the night side.
- Drag to spin. It turns by itself when left alone. One step in lands on the spot under the pointer.
- The map goes once around from left to right, with poles at the top and bottom. Land, borders, roads and ships cross the left and right edge like any other place.
- The flat map and the 3D land repeat without end to the east and west. Anything drawn near the edge has to look the same on both sides, so noise, waves and clouds close up after one width (`web/src/map/round.ts`).
- Names stay off volcanoes and monuments. A town's name stands below it, or else above it or to a side. Where nothing is free it gets a pale edge.

## Sprites

Stored in `web/src/sprites/` as rows of text. Each character is one pixel.

| Character | Color |
|---|---|
| `.` | Transparent |
| `1` | Label ink `#2A2620` |
| `2` | Paper `#F3ECDD` |
| `3` | Stone `#8E8476` |
| `4` | Thatch, the Desert base `#DCC793` |
| `5` | Civ color |
| `6` | Civ dark |
| `7` | Leaf, the Forest base `#738D5C` |
| `8` | Dark stone `#635C53` |
| `9` | Brick `#9A4F3C` |
| `a` | Steel `#7E8C99` |
| `b` | Glass `#9CC4D6` |
| `c` | City light `#FFD98A` |
| `d` | War `#D2573F` |
| `e` | Water, the Ocean shallow base `#4D707D` |
| `f` | Mars `#B5583A` |
| `g` | Moon `#C9C6BD` |

Example, a camp:

```
................
.......1.1......
........1.......
.......141......
.......141......
......14441.....
......14441.....
.....1441441....
.....1441441....
....144111441...
....144111441...
...14411111441..
...15511111551..
..1555111115551.
..1111111111111.
................
```

### Settlements, 16 x 16

| Size | Shape | Seen from |
|---|---|---|
| Camp | One tent | Tribal |
| Village | Two or three thatched huts | Tribal |
| Town | Cluster of paper-colored houses with civ roofs | Ancient |
| Walled town | Town inside a low stone wall with a gate | Ancient |
| Castle | Stone keep with two towers | Medieval |
| City | Dense houses around a domed hall | Sail |
| Factory city | Brick halls with smoking chimneys | Industrial |
| Metropolis | Steel and glass towers | Modern |

- Outline every sprite in Label ink, so it reads on any biome.
- Show the civ color in at least 8 pixels.
- Leave the outer row and column empty where possible, so neighbors do not merge.
- The sprite's bottom center sits on the settlement's cell.
- The core decides the size. The page only draws it.
- At most one settlement in about 27 cells, set by the core, so sprites do not pile up.

### Markers, 8 x 8

Capital flag, battle, ruin, and the new event callout. A capital also gets its flag above the sprite.

Where sprites would overlap, draw in this order: capitals first, then larger sizes, then older ones. Age never changes the order back and forth, so sprites do not flicker. A town under a realm name is left out at that zoom, unless it is a capital.

Names follow the same order and are hidden when they would overlap: realms first, then capitals, larger and older settlements, and last mountains and deserts. At 1x only realms and capitals are named. Each realm name looks for the spot near the middle of its land that covers the fewest towns.

Markers show for 4 seconds where a major event happened: crossed swords for war, a ruin for a collapse, and the callout for everything else.

## Screen layout

Positions are from the 1920 x 1080 Figma screens, with a 24 px margin.

| Panel | Place | Size |
|---|---|---|
| World badge | Top left | 219 x 64 |
| Year and age track | Top center | 730 x 74 |
| Speed control | Top right | 309 x 50 |
| Chronicle ticker | Bottom left | 480 x 140 |
| Map mode and zoom | Bottom right | 214 x 40 and 46 x 122 |
| Civ panel | Right, opens on click | 440 x 927 |
| Chronicle drawer | Left, replaces the ticker | 540 x 968 |

When the civ panel opens, the map mode and zoom controls move left to stay visible.

## Where we differ from Figma

| Figma shows | Version 1 does | Why |
|---|---|---|
| Smooth coastlines and soft shading | Pixel map with three flat shades | `CLAUDE.md` art rules |
| 32 px settlement icons, one per age and rank | 16 x 16 sprites in five sizes, plus a capital flag | `CLAUDE.md` art rules |
| Six ages in the track | Eight, up to Space | `VISION.md` |
| Solid relation badges in the civ panel | Tinted badges, as on the style sheet | Contrast |
| Light text on brass filter chips | Canvas-colored text | Contrast |
