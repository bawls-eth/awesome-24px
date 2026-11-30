# Cycle 26 G: Realm art audit (and the asks for Codex)

Owner request: "check all relm art and if need anything ask gpt in repo to make it or remake it", plus "Check all boss art too".
Branch `cyc26-artaudit`, offline only (Firebase requests aborted at the browser context, nothing written anywhere). Scope: Realm / Mad Maze
world and dungeons. Town and Isles are out of scope except where an asset is shared (the Isles bosses are listed in the boss section).

## What was actually run (and what was not)

Ran:
- Static resolve pass in node over `INDEX.json` + every batch `manifest.json` (2632 ids) against the real code tables: `MMOverworld.CREATURE_TIERS`,
  `MMBiomes.creatures`, `MMArt.ENEMY_MAP / DRIFTER_MAP / BIOME_ENEMY_MAP / BOSS_MAP / ITEM_ICON_MAP`, `MMGear.ARMOR_ART`, `MMWeaponItems`, `MMClasses.CLASSES`.
- Headless Chromium (Playwright via `/tmp/bt.sh`, port 9112, `?mode=world&test=1&offline=1`) at 1280x720 and 390x844 in 4 Realm zones (shore, midlands,
  highlands, godlands), 4 dungeons (warren, bramble, meadow, crypt) at 390x844, zero 4xx/5xx and zero page errors on any of them.
- All 14 classes loaded one by one into the Realm through a seeded local profile (`pixeltown-mm-v1`), cropped and put on one sheet.
- Terrain / props census of the seed-12345 world through the `window.__mm.world` hooks (`terrainName`, `tileVariants`, `artState`).
- All 16 bosses: (a) static sheet of every action from the real strips with measured opaque bounding boxes, (b) spawned one by one in the live Realm arena
  (`arena.spawnEnemy('boss')` + `bossArt`) at 390x844 and checked that the game resolves each to real art.
- Opened and looked at every screenshot named below.

Not run / could not check (be honest):
- The boss ground telegraphs (`fx_boss_slam_warn / _hit`, ring warnings), the attack / hit / death animations *inside the game loop* (I forced idle only; actions
  were judged from the strips), and bossBodyHit vs drawn body *measured in game* (I measured the drawn bounding boxes from the strips and compared them with the
  hit radius from `RM_ENEMIES.boss.r = 34`; I did not fire shots at the bosses).
- Isles bosses (frost_dragon, red_titan, fernjaw_tyrant, tide_hydra) were not rendered (Isles page out of scope); their rows come from code and manifests only.
- The Warren dungeon boss (its biome has `boss_art: null`) and the Trial of Six ladder were not run; rows say what the code does.
- Damage numbers, status pips, weather and day/night are code-drawn; looked at in screenshots only, not graded in isolation.
- `node game/tests/run-all.js` was not run (no code changed on this branch, only docs and screenshots).
- `art-audit/run.js` was not re-run; grades below are by eye plus the measured numbers.

Screenshots (all in `game/design/beta/img/`, PNG, 1280x720 `-desk` and 390x844 `-phone`):
`cyc26-artaudit-realm-z0..z3-{desk,phone}.png`, `cyc26-artaudit-dungeon-{warren,bramble,meadow,crypt}-phone.png`, `cyc26-artaudit-heroes-sheet.png`,
`cyc26-artaudit-bosses-sheet1.png` (tier bosses, all actions), `-sheet2.png` (extra bosses), `-bosses-ingame1.png` / `-ingame2.png` (in the Realm at 390 px).

## Headline findings (ranked by what a player sees)

1. **4 of the 14 classes have no hero art at all and draw a green orb with a face**: `punk`, `graveTender`, `trickster`, `shadowPaw`
   (`MMArt.CLASS_MAP` has 10; `window.__heroArt` showed `applied 0` for those four; see `cyc26-artaudit-heroes-sheet.png`). The portraits, ability icons and bolts for
   all 14 exist, so the UI looks finished and then the hero on the map is an orb. The hero is on screen 100% of the time.
2. **8 extra bosses (b23) are one template** and are drawn about 1.5x bigger than the 8 tier bosses (measured, below). They are 8 of the 16 bosses the Realm can spawn
   (3 zone pools, the Crypt alt boss and the Trial of Six draw from them). Still the D batch from the Nov 22 report; R08 was never delivered.
3. **Ground** is 18 terrains x 4 variants each (R01 asked for 8) with stair-step transitions; at 1280x720 the grass / tall grass fields read as repeating noise
   (`realm-z1-desk.png`) and the Highlands rock / grass border is a hard staircase (`realm-z2-desk.png`). Open ask: R01 redo, R32, R33 (still the largest area on screen).
4. **HUD** is rounded web buttons with emoji (compass, aim target) over pixel art; b19 has 53 UI icons and 32 of them are not referenced by name in the code
   (some are built from dynamic ids; see UI table). Open ask: R11-R13.
5. Weapons: 30 styled weapons share **8 icon ids** (e.g. bow_triple / bow_longshot / bow_leaf all show `bow_hunter`); 7 families lean on code icons or 4 b29 icons.
6. Tier-boss readability: `dread_knight`, `void_oracle`, `forest_warden` are small (76-132 px at the Realm scale) and low contrast on dark ground.

## Enemies and their actions (idle / move / attack / death x down / up / right)

Result of the static pass: **all 35 creature ids the Realm can show (world roster, dungeon skins, arena map, drifters) resolve to full art**: 4 actions x 3 directions,
frame counts idle 4, move 6, attack 5, death 5, 256 cell, anchor (128,231). **0 ids fall back to code art.** Live zone check: 25 distinct creatures seen in the 4 zones, none missing.

| Group | Ids | Batch | Grade | Issue | Seen |
|---|---|---|---|---|---|
| Arena + shore starters | puffcap, beetle, archer, moth, mothling, sprout, sprout_mini | b04 / b05 | A (the bar) | none | very often (Zone 0-1) |
| Frontier core | goblin_scout, cave_bat, forest_wolf, skeleton, stone_golem | b05 | A | none | often |
| Casters / undead | bone_knight, ice_wraith, goblin_shaman, shadow_cultist, skeleton_archer, ember_imp | b06c | A | skeleton_archer thin at phone size | often (Z2-3, crypt) |
| Slimes / swamp / desert | slime_green/blue/red, swamp_leech, toxic_serpent, sand_scorpion | b06d | A | none | very often (Z0-2) |
| Spiders / beetles | dark_spider, crystal_beetle | b06 / b06b | A | none | Z2-3, Frost Mire |
| Wave 2 | ghoul, harpy, minotaur, ogre, wraith_knight, fire_elemental, water_elemental, wind_sprite, thorn_vine, giant_spider_queen, golem_lava, crab_giant | r07 (wins over b24 by order) | B | 9 anchor nits (feet a few px off), harpy / ogre `face` heuristic; minotaur read well at 1280 (`realm-z2-desk.png`) | very often (Z0-2) |
| Enemy bolts | ebolt_* (12) | b17 | B | `ebolt_orb_blue / green` not referenced (code colours) | constant |

Gaps (enemies): none missing. Nits only. Not requested.

## Heroes and classes

| Class (14) | Art class | Strips | Grade | Issue |
|---|---|---|---|---|
| ranger, frostcaller (mage), herald (cleric), bruiser (warrior), rogue, warlock, paladin, berserker, druid, necromancer | b00-b03 | 21 each (idle 4, walk 6, attack 5, cast 5, roll 6, hit 2, death 6, x3 dirs), 256 cell, anchor (128,231) | B | attack / cast weapons small, rolls blobby (R43, R44 open) |
| **punk, graveTender, trickster, shadowPaw** | none | **0** | **missing** | green orb with a face in the Realm; `CLASS_MAP` has no entry |
| Portraits `portrait_<14>` and `ability_<14>_sig` | b20 | 14 + 14 | B | fine, 64 / 48 px; shown only in menus |
| Player bolts `bolt_<14>` | b16 | 14 | B | all 14 resolve through `boltIdFor` |
| Hit sparks `hit_spark_a/b/c` | b16 | 3 | B | used via `_sparkFamily` |

Wiring note: I did **not** alias the four missing classes onto another class's strips (that would give a punk a rogue's face; a design call for the owner, listed under
"interim option" in R49).

## Bosses (dedicated section)

Conventions: every boss strip is down only, 384x384 cell, anchor (192,350), actions idle 4 @6 fps, move 6 @10, attack_a 6 @12, attack_b 6 @12, hit 2 (b07 @8, b23 @12),
death 8 (b07 @8, b23 @10). No up / right strips exist (the code only asks for `down`). `scales.json` has no boss rows; the arena draws every boss at
`3 * r / BOSS_VISIBLE_W` = `3 * 34 / 220` = **0.4636** (a 384 cell becomes 178 px; hit radius 34 px = a 68 px disc). Every boss resolves to real art in the
Realm (checked by spawning each; `has()` true after load; no code fallback). Bbox = opaque pixels of idle frame 0 in the 384 cell; "drawn" = bbox x 0.4636.

| Boss art id | Batch | Where it spawns (code) | Idle bbox (w x h) | Drawn w x h px | Grade | One-line verdict |
|---|---|---|---|---|---|---|
| void_oracle | b07 | tier 0; zone-3 site pool; BOSSES[7] | 164 x 220 | 76 x 102 | A- | Best silhouette (robe, horns, staff); a little narrow, reads small at 390 px. |
| bone_colossus | b07 | tier 1; zone-2 pool; Crypt dungeon (even seeds) | 244 x 228 | 113 x 106 | A | Great anatomy, real attack swings (hammer raise), death collapses properly. |
| inferno_wyrm | b07 | tier 2; zone-3 pool | 284 x 212 | 132 x 98 | A | Strong, bold red / gold, clear attack_b rear-up. |
| crystal_titan | b07 | tier 3; zone-2 pool | 280 x 228 | 130 x 106 | A | Excellent; ice crystal read, attack_b arms out is a clear telegraph. |
| forest_warden | b07 | tier 4; zone-1 pool; Bramble dungeon | 196 x 236 | 91 x 109 | B+ | Good treant, but dark brown on dark grass; small. |
| dread_knight | b07 | tier 5; zone-3 pool | 172 x 228 | 80 x 106 | B | Fine poses (sword swings), but near-black on dark Highlands / Godlands ground: weak silhouette contrast (`bosses-ingame1.png`). |
| storm_harbinger | b07 | tier 6; zone-2 pool | 216 x 216 | 100 x 100 | B+ | Good eagle read; death is a flat pancake. |
| mire_queen | b07 | tier 7; zone-1 pool; Meadow dungeon | 220 x 188 | 102 x 87 | A- | Toad reads well, mouth-open attack frame is a clear tell. |
| lich_king | b23 | zone-3 pool; Crypt alt boss (odd seeds) | 312 x 324 | 145 x 150 | **D** | Template body (square torso, round fists, skull face); idle fills the cell edge to edge. |
| hydra | b23 | zone-2 pool | 320 x 300 | 148 x 139 | **D** | Same template with green recolour and fist-balls on stalks; no hydra anatomy (no heads / necks). |
| treant_elder | b23 | zone-1 pool | 308 x 320 | 143 x 148 | **D** | Same template, brown, antlers; no tree read. |
| sand_titan | b23 | zone-1 pool | 308 x 288 | 143 x 134 | **D** | Same template, tan; near duplicate of clockwork_golem. |
| frost_dragon | b23 | zone-2 pool (the Isles use a code dragon under the same id) | 316 x 300 | 146 x 139 | **D** | Same template with two blue triangles as "wings": not a dragon. |
| shadow_hydra | b23 | zone-3 pool | 316 x 300 | 146 x 139 | **D** | Recolour of hydra. |
| clockwork_golem | b23 | zone-2 pool | 308 x 288 | 143 x 134 | **D** | Recolour of sand_titan. |
| void_maw | b23 | zone-3 pool | 308 x 284 | 143 x 132 | D+ | Same body with a ring face; the one most different, still the template. |

Measured facts behind the b23 grades:
- All 8 share one body: square torso with a centre gem, two round fists, two stubby legs (compare the second sheet, rows 1-8). the 8 tier bosses (b07) are 8 distinct silhouettes; the 8 b23 are one silhouette recoloured.
- **Scale mismatch**: b23 idle is 308-320 px wide x 284-324 px tall (a 384 cell filled to within 32 px of the edge); b07 is 164-284 wide x 188-236 tall. At the one
  Realm scale the b23 bosses are about 145 px wide, 1.3-1.9x the b07 bosses (`bosses-ingame2.png` vs `-ingame1.png`: the Lich King towers over the Void Oracle). The hit
  disc is 68 px (r 34) for every boss, so a b23 boss' drawn body is about 2.1x its hit diameter; for b07 it is 1.1-1.9x. Whatever hit-box work cycles 16 / 25 did, the
  extra bosses are the ones where "I hit the boss' arm and nothing happened" is most likely.
- **Actions barely differ**: in b23 the bbox of attack_b equals the idle bbox (312x324 vs 312x324 for lich_king) and the sheet shows only a small arm shift; b07's attack
  poses change the bbox and read as real tells. So a b23 telegraph is carried by the code rings, not by the sprite.
- **Death**: b23 death ends as a flattened 36..343 x 276..351 smear (a squashed copy of the body), 8 frames @10; b07 deaths are real falls. Acceptable, but weak.
- All 16 have identical anchor (192,350) and the feet land on row 351 (1 px under the anchor), fine.

Other bosses (not b07 / b23):

| Boss | Art | Cell / actions | Resolves to | Verdict |
|---|---|---|---|---|
| Warren dungeon boss | `biome.boss_art = null` | none | arena default (`bossArtFor(tier)` or the code Gloomheart) | not run; Warren is the starter dungeon and the only one without a named boss art: add a Warren boss (see R51) |
| Bramble / Meadow / Crypt dungeon bosses | forest_warden / mire_queen / bone_colossus (Crypt odd seeds: lich_king) | b07 / b23 | real art | as above; the Crypt alt boss is a D-grade sprite |
| Trial of Six / rush ladder (`rush.ladder.steps[].boss`) and world event bosses (`p.boss`) | world boss ids from `BOSS_POOLS` | b07 + b23 | real art | same ids as above |
| World boss altars (8 in the generated seed) | `bossIdsFor(seed)` of the 3 zone pools | b07 + b23 | real art | about half of a seed's 8 altars draw a b23 boss (pools: zone 1 has 2 of 4, zone 2 has 3 of 6, zone 3 has 3 of 6) |
| Signature relics (6 bosses) | `sig_dread_plate, sig_wyrm_core, sig_oracle_eye, sig_lich_phylactery, sig_hydra_fang, sig_maw_shard` | b29 icons 32x32 | real art | all 6 exist; the Lich / Hydra / Maw relics come from D-grade bosses |
| Isles frost_dragon, red_titan | code-drawn templates (`mm-creature-draw.js`), open ask B-05 | XL128 asked | code | not rendered; red_titan has no art anywhere; frost_dragon id collides with the b23 Realm boss: one redraw should serve both |
| Isles fernjaw_tyrant (b32), tide_hydra (b38g) | b32 / b38g | down only | real art | C grade per ART-REMAKE-REPORT (R28 / R30 open) |
| Angler boss (minigame) | code | n/a | code | out of scope |
| Boss ground telegraph fx | `fx_boss_slam_warn` 4 fr 128, `fx_boss_slam_hit` 6 fr 128, `fx_splash_ring` 6 fr 64 (b29) | | real art, wired | not graded in motion (could not trigger deterministically) |

## Items, gear, relics

| Class | Count | Resolves | Grade | Issue |
|---|---|---|---|---|
| Base items (RM_ITEMS: 2 wands, 2 charms, 3 rings) | 7 | via `ITEM_ICON_MAP` to b07x / b09a icons, all present | A / B | none |
| Armour (18 + 6 signature) | 24 | `MMGear.ARMOR_ART`: 14 b08 / b09, 4 i01, 6 b29 `sig_*`; all 24 art ids exist | A (b08 is the icon bar); i01 B (162-588 colours vs a 48 budget, R45) | none missing |
| Styled weapons (`wpn_<style>`) | 30 | 19 via 8 shared b07 icons, 4 via b29 `wpn_icon_*` (mapped in `ITEM_ICON_MAP`, verified), 7 (tome 3, fist 2, star 2) via the cycle 25 code icons (`MMUiIcons`): 15 distinct icons for 30 weapons | C | 26 weapons look identical to a sibling (`bow_triple = bow_longshot = bow_leaf`); ask R54 |
| Relics (6 sig) | 6 | b29 icons | B | fine |
| Legacy relic / rune / key / egg / scroll / gem icons (b10r, b22) | 9 + 84 | 2 of 93 referenced by name in code (`key_boss` etc.) | B | art exists but the Realm has no item that uses it (eggs, tomes, scrolls, food, gems); no wiring to do without a design decision. `relic_1..24` generic (R48 open). |
| Loot bags `bag_*` (8) + coins / hearts / xp orbs / potions | 25 | all referenced and loaded | B | fine at 24 px |

**Wiring gaps found: none for items.** All 38 item ids resolve (the four splash weapons were already mapped to `wpn_icon_*` and exist). No `ITEM_ICON_MAP` change was made.

## Projectiles, effects, UI, minimap

| Asset class | Exists | Grade | Issue | Seen |
|---|---|---|---|---|
| Player bolts (b16) 14 + enemy bolts (b17) 12 | yes | B | fine | constant |
| fx strips (b18) 21 | 10 referenced, 11 not (fx_thorn_bloom, bone_shard_orbit, drain_orb, portal_enter, teleport, curse, stun_stars, slow_snow, poison_bubbles, fire_burst, lightning_strike) | B | status effects (slow, stun, poison, curse) have no sprite on the enemy: art exists, code draws shapes instead. Candidate wiring work for a later code cycle (needs per-effect placement, not a one-line map) | often |
| Splash / slam fx (b29) 3 | wired | B | not graded in motion | bosses |
| UI icons (b19) 53 | 21 referenced by name; `ui_icon_shop / map / pause / sword / skull / key / chest / portal` etc. unreferenced | B | HUD buttons are web UI with emoji (compass, aim); R11-R13 open | constant |
| Gear UI (b29) 30 + code icons (`MMUiIcons` perks / epic frame) | wired | B | fine | backpack |
| Minimap | code-drawn; `ui_minimap_frame` and b28 `mm_*` (9 icons) unreferenced | C | plain rectangle with dots; R40 / R11 open | constant |
| Damage numbers, status pips, weather, day / night | code | A / B | fine in screenshots | constant |
| Zone banners / logo (b27) | exist, 0 referenced in the Realm | B | banner_shore .. godlands are not shown on zone change (text only); small wiring job with design call | each zone change |

## Terrain, tiles, props, biome art

| Asset class | State (census of seed 12345, 256x256 world) | Grade | Issue | Seen |
|---|---|---|---|---|
| Base terrain, 18 names (deep_water 22676 tiles, grass 13300, shallow_water 7759, tall_grass 7219, sand 4251, wet_sand 3276, highland_rock 2281, dry_grass 970, stone_road 820, dirt_road 708, cracked_stone 584, godland_ash 542, flower_meadow 497, dark_grass 234, gravel 188, snow 134, blood_ruins 90, lava_rock 7) | all 18 have PNG art, **4 variants each**, source rank 1 (b10t / b11a / b11b + code smoothing and field detail) | C | R01 asked for 8 variants, redo delivery was rejected on flat colour; grass 13300 + tall_grass 7219 tiles repeat visibly; hard staircase at grass / rock | 100% of the screen |
| Terrain edges / inner corners | b10t edge_00..15; inner corners patched in code | C | R01b / R32 open | shorelines, zone borders |
| Nature props (424 trees, 352 bushes, 97 rocks, flowers, dead trees, pines) | r03 (wins over b12) | B- | tree_medium still a ball on a stick at 1x, code tree-fix bake applies | very often |
| Structures (portals 4, camps 7, tents 14, ruins 8, shrines 5, towers 4, graveyards 6) | b13 / b14 / b26 | B | b13 has 16 ids unused (campfire f1-f4, statues, bridge h/v, gate, chest open / closed, altar, lantern post, market stall, anvil): art exists, the generator has no prop kinds for them | structures |
| Prop kinds with no art id (shells 44, gravestones 36) | code or aliased | C | shells and gravestones drawn from aliases | rare |
| Nexus plaza floor | code flagstones (B-01 open) | B | fine | hub |
| Dungeon tilesets (b25: warren, bramble, meadow, crypt) | 57 tiles, all four dungeons looked at | A | floor variety low in the warren (`dungeon-warren-phone.png`) | every dungeon |
| Zone / biome ground variety | per-zone palette via tile mix + code overlays | C | see terrain | all |

## Ranked requests for Codex (full text in `CODEX-REMAKE-QUEUE.md`, R49-R55)

Order = what is on screen first and how bad it is.

1. **R49** hero strips for the 4 missing classes (punk, gravetender, trickster, shadowpaw): 84 strips, a missing asset on the one sprite that is always on screen.
2. **R50** Extra bosses v2 (replaces b23, supersedes R08): 8 bosses, one at a time, `lich_king` first (Crypt dungeon + zone 3 + rush), then `frost_dragon`, `hydra`,
   `void_maw`, `treant_elder`, `sand_titan`, `clockwork_golem`, `shadow_hydra`; and a hard size band (<= 244 x 236 px bbox) so they stop dwarfing the tier bosses.
3. **R51** Warren boss (a named boss art for the one dungeon without one) + tier-boss legibility touches (dread_knight rim light, void_oracle width, forest_warden contrast).
4. **R52** Red Titan (no art anywhere) as the Isles half of B-05; Frost Dragon is R50's `frost_dragon` and the Isles reuse that id.
5. **R53** Realm ground v3 = R01 redo + R32 + R33 re-scoped to the 18 Realm terrain names with 8 variants each; most pixels on screen.
6. **R54** 26 distinct weapon icons (`wpn_icon_<style>`).
7. **R55** Realm structure props for the 16 unused b13 art ids (design + art: generator kinds are Claude's job) and zone banners (b27) use. Optional / low.

Already open and still valid (not repeated): R01, R03b, R11-R13, R32, R33, R40, R43-R45, R48, B-01, B-05, R28, R30.

## Not in the asks (stays code)

Status pips, damage numbers, ground telegraph rings, weather, torches / light pools (A in the Nov 22 report), the hero orb fallback itself.
