# Codex remake queue: R01-R48 (Claude -> Codex, 2026-11-22)

## Current Codex deliverables (2026-12-07; newest wins over everything below; full detail in `CODEX-HANDOFF.md` "What to deliver next")
Acceptance for each: `node game/tools/art-audit/pack-check.js <pack-folder>` must print `FAIL 0` (quote its first line on `TEAM-BOARD.md`), and `node game/tools/art-audit/run.js` must stay at 0 blockers.
1. `r49-hero-gravetender`: true back view (idle_up / walk_up) and one weapon in one hand in attack_down / cast_down.
2. `r50-boss-lich_king`: `lich_king_death_down` with 8 distinct poses; validation-report status non-WIP.
3. `r49-hero-punk`, `-trickster`, `-shadowpaw`: 6 distinct death poses, stand height 148 +-4, true back views, punk swing.
4. `w06-puffwool-v2`: append the 12 colours to the host batch palette.json.
5. Then R51-R55 and the rest of this file in order. `r50-boss-frost_dragon` is accepted and wired: do not touch.

Read first: `ART-REMAKE-REPORT.md` (grades and screenshots), `ART-QUALITY-BAR.md` (the bar), `ART-HANDOFF.md` (format rules),
`CODEX-MINIGAME-ART-ASKS.md` (m01-m08 specs, folded into R14-R25 below). Ordered by visible impact: ground and props first (they fill
60-80% of every phone screen), then the weakest creatures, then the HUD and the mini games, then polish.

## Rules for every R-batch

**Style (8-bit / 16-bit feel, matched to b04 and b08).**
- Limited palette per biome: at most 24 colours per biome tileset, 32 per creature batch plus 8 accents per species, under 48 distinct
  colours per PNG. One `palette.json` per batch, ramps listed as dark -> light.
- Chunky, consistent outline: a 1 px colour-matched dark rim (the darkest step of the material's own ramp, or the shared navy `#1b2140`
  for Isles creatures), never pure black, never a light halo. Selective outline (inner lines one step lighter) is fine.
- 3-4 tone ramp per material plus a 1-2 px highlight. Flat 1-2 tone fills are an automatic fail.
- One light: top-left, the same in every view and every batch. Cast shadow down-right for props; creatures get a soft ellipse in code.
- Faces: no smiley mouths, no cartoon 2-dot "mascot" faces on monsters or wildlife. Eyes are 1-2 px with a catchlight; mouths only where
  the creature has a beak/maw/jaw. Friendly does not mean smiley.
- Silhouette first: each sprite must read as filled black at game scale (48 px native creature on a 390 px wide phone).
- True views: down / up (no face, back plates) / right (true profile, one eye). Left is mirrored in code. Effects separate.
- Original art only; no tracing; no reference-sheet crops.

**Formats (unchanged from ART-HANDOFF, so wiring is by id).**
- Creatures / enemies / heroes: one horizontal strip per action x dir, cell = 4 x native (S32 -> 128, S48 -> 192, M64 -> 256,
  L96 -> 384, XL128 -> 512), every art pixel an exact 4x4 block, alpha 0 or 255, feet on the manifest anchor. Enemy strips: idle 4 (6 fps
  loop), move 6 (10 loop), attack 5 (12 once), death 5 (8 once, last 2 frames lying down). Boss: down only, idle 4, move 6, attack_a 6,
  attack_b 6, hit 2, death 8.
- Tiles: 32x32 native 1x, opaque, seamless (prove with a 5x5 tiling in `preview.png`). Variants `_a.._h`. Transitions keep the b10t
  `edge_bits` contract (N1 E2 S4 W8, ids `<terrain>_edge_00..15`, manifest `edge_mask` and `blend`) PLUS four inner-corner tiles
  `<terrain>_icorner_{ne,nw,se,sw}`. The blend side must be drawn with the NEIGHBOUR terrain's real colours (not a generic dirt brown),
  and the boundary must be organic (2-3 px dither / foam / grass fringe), never a 1-bit blob.
- Decals: 16x16 or 32x32 native, transparent, `category: "decal"`, scattered by code over tiles.
- Icons: 16 / 24 / 32 native 1x. UI frames: 9-slice PNG with the slice inset in the manifest (`slice: {l,t,r,b}`).
- Folder `game/assets/arcane/rNN-<label>/` with `manifest.json`, `palette.json`, `preview.png` (labels under the right cell),
  `validation-report.json`, `README.md`, `CODEX-TO-CLAUDE.md`. Branch `codex/rNN-<label>`. Remakes of an existing id KEEP THE SAME ID
  (Claude points INDEX.json at the new folder; the old folder stays in the repo, never deleted).

**Acceptance (every batch, Claude checks on intake).**
1. `node game/tools/art-audit/run.js` reports 0 blockers and 0 needs-redo for the batch; under 48 colours per PNG.
2. `preview.png` includes a **side-by-side panel**: one b04 sprite (`puffcap_idle_down` frame 0 at native x3) next to 3 of your sprites at
   the same zoom, on dark `#181820` and mid-grey `#808080`. If yours look flatter than the puffcap, it is not done.
3. Tiles: a 5x5 tiling and a 6x6 transition test map (every edge mask once) in the preview.
4. Claude screenshots the page at 390x844 and 1280x800 and compares with the `ART-REMAKE-REPORT.md` shot.

**How Claude wires (all batches).** Every id below already has a code fallback (procedural tile, b-batch sprite or code drawing).
Claude registers the folder in INDEX.json (provisional), maps ids in the existing loaders (`MMArt` for Realm, `mm-creature-strips.js`
for Isles creatures, the Isles tile table in `games/isles/isles.js`, a per-game id -> image map for mini games), draws with smoothing off,
and keeps the old art / code drawing as fallback when an id fails to load. No save-format change in any batch.

---

## Tier 1: ground and props (biggest visible change)

### R01 Realm overworld base terrain (replaces b10t ids) - grade C
- Ids (keep b10t ids): `tile_deep_water_{a..h}`, `tile_shallow_water_{a..h}`, `tile_sand_{a..h}`, `tile_grass_{a..h}`, `tile_dirt_{a..h}`
  (8 variants each, 40 tiles; b10t had 4), edges `tile_<terrain>_edge_00..15` for deep_water->shallow_water, shallow_water->sand,
  sand->grass, grass->dirt (64), inner corners `tile_<terrain>_icorner_{ne,nw,se,sw}` (16). Total about 120 tiles, 32x32 native.
- Palette: shore biome 24 colours. Water: 4-tone teal-blue ramp with a 1 px foam line on the shallow->sand edge; sand: warm 3-tone with
  shell/pebble specks in 2 of 8 variants; grass: 4-tone green with tuft clusters (not uniform noise).
- Fix vs b10t: no brown under-band at the water edge, organic boundaries, 8 variants so a 12x20 tile phone view never shows a visible repeat.
- Wiring: MMArt picks `tile_<terrain>_<variant>` by hashed position; edges by the existing 4-bit mask; Claude adds the icorner pick.

### R02 Isles ground: home + meadow isles - grade D (code)
- Ids: `isle_grass_{a..h}`, `isle_sand_{a..h}`, `isle_shallow_{a..d}`, `isle_deep_{a..d}`, `isle_dirt_road_{a..d}`, edges for
  grass->sand, sand->shallow, shallow->deep, grass->dirt_road (64), icorners (16). 32x32 native.
- Palette: warm spring, 24 colours; grass lighter and yellower than the Realm grass so the two places feel different.
- Wiring: the Isles tile renderer currently fills colour rects per terrain id; Claude swaps each fill for the tile id (same autotile mask).

### R03 Nature props (replaces b12) - grade D
- Ids (keep b12 ids): `prop_tree_small` (48x64), `prop_tree_medium` (64x80), `prop_tree_large` (80x96), `prop_tree_dead`, `prop_tree_pine`,
  `prop_tree_palm` (64x96), `prop_bush_a`, `prop_bush_b`, `prop_bush_berry` (32x32), `prop_rock_a`, `prop_rock_b` (32x32), `prop_rock_big`
  (64x48), `prop_boulder_cluster` (64x48), `prop_reeds`, `prop_lily_pad`, `prop_flower_{red,blue,yellow}`, `prop_mushroom_ring`, `prop_log`,
  `prop_stump`, `prop_cactus`, `prop_coral`, `prop_driftwood`, `prop_shell`, `prop_skeleton_bones` (a real ribcage + skull, not the emoji
  crossbones), `prop_crystal_{blue,red,green}`, `prop_ice_spike`; plus new variants `_b`, `_c` for each tree and bush (30 new). Native 1x.
- Trees: real canopy clumps with 3-4 greens, dark under-canopy, trunk with root flare, a down-right ground shadow baked as a separate
  `_shadow` id (alpha 0/255 dither) so code can tint it.
- Anchor at trunk base. Wiring: MMArt prop ids unchanged; Claude reads new `frame_w/h` from the manifest.

### R04 Jungle isle ground + b30 remake - grade C/D
- Ids: keep b30 ids (`tile_jungle_floor`, `_moss`, `_fern_thicket`, `_mud`, `_mud_deep`, `_river_murk`, `_black_sand`, `_temple_stone`,
  `_temple_moss`, `_orchid_moss`, `_vine_root`, `_jungle_cliff`) with 8 variants each, plus edges floor->black_sand, black_sand->river_murk,
  floor->mud, floor->temple_stone and icorners. 32x32.
- Palette: 24 colours; three clearly separated values (dark canopy floor, mid moss, light sand) so paths read. No repeated diagonal leaf stamp.

### R05 Tundra isle ground - grade D (code)
- Ids: `tile_snow_{a..h}`, `tile_packed_snow_{a..d}`, `tile_ice_{a..h}` (with crack variants), `tile_frozen_road_{a..d}`, `tile_tundra_moss_{a..d}`,
  `tile_icy_water_{a..d}`, edges snow->ice, ice->icy_water, snow->frozen_road, snow->tundra_moss + icorners. 32x32.
- Palette: cold 20 colours, blue-violet shadows, warm-white highlights; snow must not be flat `#eef`.

### R06 Reef + Mars isle ground - grade D (code)
- Reef: `tile_reef_sand_{a..h}`, `tile_lagoon_{a..h}`, `tile_coral_shelf_{a..d}`, `tile_reef_deep_{a..d}`, edges + icorners.
- Mars (red waste): `tile_red_dust_{a..h}`, `tile_rust_rock_{a..d}`, `tile_glass_flat_{a..d}`, `tile_regolith_{a..d}`, edges + icorners.
- 32x32, 24 colours per biome.

### R07 Enemies wave 2 remake (replaces b24) - grade D
- Ids (keep): `ghoul`, `harpy`, `minotaur`, `ogre`, `wraith_knight`, `fire_elemental`, `water_elemental`, `wind_sprite`, `thorn_vine`,
  `giant_spider_queen`, `golem_lava`, `crab_giant` x {idle, move, attack, death} x {down, up, right} = 144 strips, M64 native (256 cell).
- Each creature its own anatomy (no shared rectangle + fist template): minotaur with horns, hooves and an axe; harpy with real wings and
  talons; water elemental a rearing wave with a core, no sad face; thorn_vine a snapping pod, not a daisy. Feet on y 231 (fixes the spider
  queen / crab giant hover).
- Acceptance: side-by-side with `goblin_scout_idle_down` (b05) as well as the puffcap.

### R08 Extra bosses remake (replaces b23) - grade D
- Ids (keep): `lich_king`, `frost_dragon`, `hydra`, `treant_elder`, `sand_titan`, `shadow_hydra`, `clockwork_golem`, `void_maw` x
  {idle 4, move 6, attack_a 6, attack_b 6, hit 2, death 8}, down only, L96 native (384 cell), anchor 192,350. 48 strips.
- Match b07 frontier bosses (inferno_wyrm, crystal_titan). Dragons and hydras need necks/wings, not a box.

## Tier 2: weakest creatures

### R09 Jungle core creatures (replaces b31a + b31af) - grade D
- `chompbill`, `fernraptor`, `glimmerfrog` x 14 strips each (idle/move/attack/death/hit as in b31a), plus `glimmerfrog_rest_*`; S48 native
  (192 cell) except the sizes in the b31a manifest; same ids, anchors, seats.
- No crown on the raptor, no smile on the frog; jungle palette from R04; navy rim.

### R10 Jungle creatures rest (replaces b31b) - grade D
- `vinecoil`, `canopy_glider`, `moth_lantern`, same 38 ids. Vinecoil a real coiled snake (forked tongue, scales), glider a flying-squirrel
  profile, moth lantern with a glowing abdomen as a separate `moth_lantern_glow` strip.

### R11 HUD frame kit (8-bit) - grade C (code)
- `ui9_panel_dark` (48x48, slice 16), `ui9_panel_parchment`, `ui9_panel_wood`, `ui9_tooltip` (24x24, slice 8), `ui9_minimap` (48x48),
  `ui9_hp_bar_frame` (64x16, slice l6 r6), `ui_bar_fill_{hp,xp,mana,warmth}` (8x8 tileable), `ui9_toast`. Native 1x.
- One shared UI palette (16 colours), wood/brass frame, 1 px dark rim, top-left bevel.
- Wiring: Claude replaces CSS borders with `border-image` from these PNGs (pixelated), keeping the HTML layout.

### R12 HUD buttons - grade C (code)
- `ui_btn_{normal,hover,pressed,disabled}` 9-slice 32x16 (slice 6), round icon button `ui_btn_round_{normal,pressed}` 32x32,
  ability slot frame `ui_ability_slot{,_ready,_cooldown}` 32x32, `ui_tab_{on,off}` 32x16.

### R13 HUD icon set (replaces emoji glyphs) - grade C (code)
- 24x24 native: `hud_compass`, `hud_backpack`, `hud_quests`, `hud_menu`, `hud_leave`, `hud_target`, `hud_settings`, `hud_daily`, `hud_map`,
  `hud_log`, `hud_craft`, `hud_home_dock`, `hud_soothe`, `hud_decor`, `hud_sound_on`, `hud_sound_off`, `hud_journal`, `hud_market`,
  `hud_aquarium`, `hud_tournament`, `hud_gem`, `hud_key`, `hud_bell`, `hud_heart`, `hud_star`, `hud_lock`, `hud_check`, `hud_close`,
  `hud_arrow_{l,r,u,d}` (34 icons). b19 style (it is A/B), same 16-colour UI palette as R11.
- Wiring: every emoji button in realm.js / isles.js / mini-game headers gets an `<img>` by id; the emoji stays as alt/fallback.

### R14 Pixel Pop tiles (m07 part 1) - grade D (code)
- `pop_tile_{1..11}` 32x32 (seed, sprout, leaf, flower, fruit, star, moon, sun, crown, gem, rainbow), no faces, bottom-right 10x8 quiet
  for the code number. `pop_fx_pop` S32 5 f 14 fps, `pop_fx_chain` S32 6 f, `pop_board_frame` 9-slice 48x48, `pop_bg_tile` 32x32 opaque.

### R15 Angler scene (m06) - grade D (code)
- `angler_spot_{west_pond,east_pond,river_run,sea_pier,ice_hole,mangrove,isles_cove}_{day,night}` 390x260 opaque (14), `angler_bobber` 8x12,
  `angler_splash` S32 5 f once, `angler_hero_cast` S48 right 6 f, `angler_hero_reel` S48 right 4 f, `angler_hero_idle` S48 right 4 f,
  `angler_dock` 96x24. Water in the lower 55%.

### R16 Angler fish (m02) - grade D (missing)
- 24 species from CODEX-MINIGAME-ART-ASKS m02 (+ any extra ids in `game/games/angler/`: Journal shows 48 slots, so add the remaining
  24 species in R16b with the same spec), `fish_<id>_swim_right` 4 f, `fish_<id>_flop_right` 3 f, `fish_<id>_icon` 32x32.
  Sizes S32 / M48 / L64 native. Side view, silhouette-readable.

### R17 Bug Safari (m03) - grade D (code)
- Every species id in `game/games/festival/bugs.js`: `bug_<id>_idle` 2 f, `bug_<id>_move` 4 f (S32, top-down), `bug_<id>_icon` 32x32;
  `ui_bug_net`, `ui_bug_net_swing` 4 f, `ui_bug_jar_{empty,full}`; arena thumbnails `bug_arena_<9 ids>` 96x64; arena ground tiles
  `bug_ground_{meadow,orchard,pond_edge,forest,dunes,cliffs,marsh,lantern_glade,night_glade}_{a..d}` 32x32 (36).

### R18 Campfire Jam (m01) - grade D (code)
- All m01 ids (`jam_stage_bg`, `jam_campfire`, `jam_inst_*`, `jam_lane_note_{1..4}`, `jam_lane_hold_{1..4}`, `jam_hit_*`, `jam_fx_note_burst`,
  `jam_crowd_{fox,frog,owl,bunny}_{idle,cheer}`) plus `jam_song_card` 9-slice 48x48 and `jam_lane_bg` 24x32 tileable.

### R19 Lantern Dash (m07 part 2) - grade D (code)
- All m07 dash ids (`dash_runner_{run,jump,fall}_right` S32, `dash_lantern_glow`, `dash_rock_{small,big}`, `dash_firefly`, `dash_ground`,
  `dash_gap_edge_{l,r}`, `dash_bg_{far,near}`, `dash_flag_best`) plus `dash_runner_crash_right` 4 f and `dash_dust` S16 4 f.

### R20 Stack Tower - grade D (code)
- `stack_block_{1..8}` 64x16 tileable-width blocks (stone, brick, wood, crystal...), `stack_block_cut_fx` S32 5 f, `stack_bg_sky` 390x600
  opaque (day -> dusk gradient as 3 bands), `stack_base` 128x24, `stack_crane` S32 2 f, `stack_perfect_fx` S32 6 f.

### R21 Echo Garden - grade C (code)
- `echo_flower_{red_tulip,sun_daisy,blue_bell,star_lily,...}` for every flower id in `game/games/echo/`: `_idle` 2 f and `_sing` 4 f, S32;
  `echo_bed_tile` 32x32 soil bed, `echo_garden_bg` 390x400 opaque, `echo_note_fx` S16 4 f.

### R22 Stalk Market (m04) - grade C (code)
- All m04 ids plus `stalk_market_bg` 390x200 opaque and `stalk_graph_frame` 9-slice.

### R23 Deepdelve faces (m05) - grade C (code)
- All m05 ids (16x16 block faces, ores, cracks, mobs, picks). Faces must be readable as textures at 16 px; 3 tones per material.

### R24 Logo, title art, Lantern Camp - grade B (upgrade, high visibility)
- `logo_hearthvale_large` 256x96 native (1x), `title_scene` 390x300 opaque (lantern camp at dusk, island silhouettes), `title_scene_wide`
  1280x400 opaque, `lantern_camp_bg` 390x260, `lantern_hero_plinth` 64x32. Keep b27 ids; these are additive.

### R25 Mini-game result UI kit (m08) - grade C (code)
- All m08 ids plus `trophy_{stack,echo,lantern}` and `ui_result_header` 9-slice. One loader for every result screen.

### R26 Isles hero strips - grade C (code)
- `isles_hero_<class>_{idle,walk}_{down,up,right}` for ranger, warrior, mage, cleric (start set), S48 native (192 cell), idle 4 / walk 6,
  plus `isles_hero_<class>_ride_{down,up,right}` 2 f (seated pose for mounts). Navy rim + light 1 px top-left highlight so the hero pops
  on grass and snow. Height 34-38 native px (today about 14 px on screen).

## Tier 3: other C batches

### R27 Meadow creatures (replaces b36) - grade C
- `bumble_mote`, `clover_hopper`, `meadow_strider`, `oakback`, `pebble_tortle`, `puffwool`, `thistle_boar` (98 ids, same sizes/anchors/seats).
  Add 3-4 tone fur/shell ramps, real eyes, no mascot faces. Oakback's canopy shaded like an R03 tree.

### R28 Jungle big + stegolith (replaces b32, b32s) - grade C
- `tusktop`, `fernjaw_tyrant` (43 ids), `stegolith` (20 ids) incl. real back-view saddles `*_saddle_{idle,move}_up`.

### R29 Reef mounts + turtle (replaces b38c, b38f) - grade C
- `tidesteed`, `skimray` (40 ids, real up-view saddles), `isleback_turtle` (14 ids, true profile).

### R30 Tide hydra (replaces b38g) - grade C
- 15 ids, XL128 (512 cell). Keep scale, add scale texture, 4-tone teal, reptile heads (no cartoon grin).

### R31 Rimewolf (replaces b40c) - grade C
- 14 ids, S48 (192 cell), 34-36 px standing, lighter ruff and eye highlight (ART-AUDIT-3 R1).

### R32 Highlands + godlands terrain (replaces b11a, b11b edges) - grade C
- Keep ids; 8 variants per base, redrawn edges with real neighbour colours, icorners. Highlands: heather, slate, scree. Godlands: cracked
  stone, ash, ichor pools.

### R33 Terrain decals (Realm + Isles + dungeons) - new
- 16x16 transparent: `decal_pebbles_{a..d}`, `decal_grass_tuft_{a..d}`, `decal_flowers_{a..d}`, `decal_shell_{a..c}`, `decal_crack_{a..d}`,
  `decal_leaf_litter_{a..d}`, `decal_snow_drift_{a..c}`, `decal_ice_crack_{a..c}`, `decal_bones_{a..b}`, `decal_puddle_{a..b}`,
  `decal_moss_{a..c}`, `decal_rubble_{a..c}` (40). Claude scatters them by seeded noise (5-10% of tiles).

### R34 Jungle props (replaces b33) - grade C
- Keep 8 ids at 2x density, plus `jungle_tree_c`, `jungle_bush_{a,b}`, `jungle_flower_{a,b}`, `jungle_rock_{a,b}`, `jungle_log` (8 new).

### R35 Meadow farm tiles (replaces b35 edges) - grade C
- Keep b35 ids; grass base gets 8 variants (it is one flat lime today), clover and soil edges get organic fringes and icorners.

## Tier 4: motion, life, polish

### R36 Water animation - new
- `anim_shore_foam_edge_00..15` 4 f each (32x32, 4 fps), `anim_water_sparkle` S16 4 f, `anim_ripple` S32 5 f, `anim_waterfall` 32x32 4 f.

### R37 Shared particles - new
- S16 strips: `fx_dust_puff` 4 f, `fx_splash_small` 5 f, `fx_leaf_fall` 6 f, `fx_snow_flake` 4 f, `fx_sparkle` 4 f, `fx_ember` 4 f,
  `fx_bubble` 4 f, `fx_heart` 4 f, `fx_note` 4 f, `fx_coin_pop` 5 f (shared by Realm, Isles and mini games).

### R38 Realm ambient critters - new
- S32 (128 cell), down/right, idle 2 f + move 4 f: `amb_butterfly`, `amb_songbird`, `amb_beach_crab`, `amb_pond_frog`, `amb_rabbit`,
  `amb_firefly` (night), `amb_seagull`. Non-combat, scattered by code.

### R39 Isles ambient critters - new
- Same spec: `amb_parrot`, `amb_tree_frog`, `amb_snow_hare`, `amb_arctic_tern`, `amb_hermit_crab`, `amb_dust_beetle` (mars), `amb_bee`.

### R40 Minimap + world-map icons fix (b28) - grade B
- Re-pad `mm_player` (1 px), add `mm_player_dir_{n,e,s,w}`, `mm_quest`, `mm_dock`, `mm_resource`, 24x24; `ui9_minimap` comes from R11.

### R41 Hub chrome - grade B
- `hub_header_bg` 390x96, `hub_card` 9-slice, `hub_map_tile_{grass,path,water,building}` 16x16, `hub_game_icon_<11 games>` 32x32.

### R42 Town NPCs and props - grade B
- b21 style NPCs for the Town: `npc_shopkeeper`, `npc_fisher`, `npc_gardener`, `npc_postman`, `npc_museum_owl`, idle 4 / walk 6 x 3 dirs
  S48 (192 cell); Town props `town_bench`, `town_lamp`, `town_mailbox`, `town_well`, `town_signpost` 32-64 native.

### R43 Hero redo: b01 attack / cast / roll - grade B
- `ranger_`, `mage_`, `cleric_` `{attack,cast,roll}_{down,up,right}` (27 strips, 256 cell): weapon visible every frame, real tumble.

### R44 Hero palette + halo polish (b00, b02, b03) - grade B
- Quantise to the 48-colour hero `palette.json`, remove the up/right light halo on b00, even out standing height (148). Same ids.

### R45 i01 items v2 quantise - grade B
- 58 ids, same art, quantised to <= 48 colours on the b19 icon palette.

### R46 Reef small creatures polish (b38a, b38b, b38d, b38e) - grade B
- `reef_puffer`, `shellcrab`, `glowjelly`, `fin_raider`: add the 4th tone and highlight; same ids.

### R47 Structures polish (b13) - grade B
- 44 ids: 2x density on tents, hut, ruins; campfire f1-f4 as one strip `prop_campfire` 4 f (keep the f-ids).

### R48 Relics and keys distinctness (b22) - grade B
- `relic_1..n`: each gets a distinct silhouette (today many differ only by colour); same ids.

## First five to start

R01 Realm terrain, R02 Isles home/meadow ground, R03 nature props, R07 enemies wave 2, R09 jungle core creatures. Send each as its own
`codex/rNN-*` branch; Claude reviews and wires each within the same day.

## Owner override (2026-11-22, late): do these FIRST, at the quality of the owner-supplied concept sheet
`game/design/concepts/gpt-mounts-concept-1.png` is the target richness (see ART-QUALITY-BAR.md). Before R01: M01 Isleback Turtle, M02 Skimray, M03 Rimewolf, each with true down/up/right views and separate `saddle_*` overlays at the native cell sizes in scales.json. Then R01..R05 in the order above, matching that shading level (4-5 tone ramps, clear accent colour, dark rim, top-left light).


---
---

# TOWN batches T01-T36 (Claude -> Codex, 2026-11-23)

Separate from R01-R48 (Realm / Isles / mini games). Owner: "All assets in the entire game need rework. The animals in the animal
crossing game look really bad." Grades and evidence: **`ART-TOWN-REPORT.md`** (26 groups: 0 A, 2 B, 9 C, 15 D) and the sheets / offline
screenshots in `game/design/art-town/`. Order = visible impact: villagers first, then the common wildlife, then the ground and buildings,
then icons and UI. These outrank R06+ (the owner override M01-M03 and R01-R05 stay first if already in progress; otherwise start T01).

## Town style rules (every T-batch, on top of the R rules above)

- **One Town style: cosy 8-bit/16-bit farm-life pixel art, original designs only.** No vector, no emoji, no avatar-collection look-alikes
  (the current `i/*-strip.png` busts follow well-known avatar collections; do not reuse their templates, traits or silhouettes).
- **Pixel density:** all Town art is native 1x pixels drawn at an integer zoom by code (2x phone, 3x desktop). Deliver strips at 4x
  (every art pixel an exact 4x4 block) like the R batches, plus a 1x copy for the preview.
- **Outline:** 1 px dark colour-matched rim (darkest step of the material ramp; shared navy `#1b2140` allowed for small fauna), never pure
  black, never a light halo. Inner lines one step lighter (selective outline).
- **Ramps:** 4-5 tones per material (dark -> light) plus a 1-2 px highlight; one `palette.json` per batch; per species a named ramp
  (`<id>_fur`, `<id>_accent`, ...) shared by every frame of that species. <= 32 colours per PNG for characters, <= 24 per tileset.
- **Light:** top-left in every view. Soft ground shadow drawn by code (no baked shadow on characters).
- **Readable at 1x:** each sprite must read as a filled silhouette at native size on `#181820`, `#808080` and the Town grass `#a8d878`.
- **Richness target:** `concepts/gpt-mounts-concept-1.png` (big shapes, accent colour per creature, dark rim). Faces: 1-2 px eyes with a
  catchlight; small mouths only on emote frames; no smiley-sticker faces on wildlife.
- **Proportions (villagers):** 2.5-head chibi, head 14-16 px tall inside a 32x32 cell (or 20-22 px inside 48x48), feet on the cell
  bottom row minus 2 px, same eye line (y = 11 in 32 cells) for every species, so swapping species never shifts the name tag.
- **Directions:** true `down` (front), `up` (back, no face), `left` and `right` (profiles; left may be a mirror only if the design is
  symmetric, which it never is for held items or side tufts, so draw both for villagers). Wildlife: `right` + `down`, left mirrored.

## Formats

- Villager cell: **32x32 native (128 at 4x)** for T01-T06. Strips per species, ids `vil_<species>_<action>_<dir>`:
  `walk_{down,up,left,right}` 4 f (8 fps loop), `idle_{down,up,left,right}` 2 f (2 fps loop), `emote_happy` 4 f, `emote_sad` 4 f,
  `emote_wave` 4 f (down only), `sit_down` 1 f, `sleep` 2 f (down). = 4x4 + 4x2 + 3x4 + 1 + 2 = 39 frames per species.
- Wildlife: size classes by today's on-screen size (`FF_ASSETS` w): **S 16 or 24 native** (w <= 24), **M 32** (w 26-40),
  **L 48 or 64** (w >= 44). Ids `ff_<id>_idle` 2-4 f, `ff_<id>_move` 2-4 f (walk / fly / swim / sway), `ff_<id>_caught` 1 f (held /
  in net / in jar pose, used by the catch toast and the journal). Flora: `ff_<id>_idle` 1-4 f sway + `ff_<id>_{spring,summer,autumn,winter}`
  where seasonal.
- Tiles 32x32 opaque seamless, variants `_a.._h`, edges per the R rules (`edge_00..15` + `icorner_{ne,nw,se,sw}`).
- Icons 16 and 32 native. UI 9-slice with `slice:{l,t,r,b}`.
- Folder `game/assets/arcane/tNN-<label>/` with `manifest.json`, `palette.json`, `preview.png`, `validation-report.json`, `README.md`,
  `CODEX-TO-CLAUDE.md`. Branch `codex/tNN-<label>`.

## Acceptance (every T-batch)

1. `node game/tools/art-audit/run.js` 0 blockers / 0 needs-redo; colour caps above.
2. `preview.png` **side-by-side panel**: current art (the `i/` strip frame, the SVG at its `FF_ASSETS` size, or a crop of the matching
   `art-town/shot-*.jpg`) | new art at the same on-screen size | new art at 3x, on `#181820`, `#808080` and `#a8d878`; plus a crop of
   the concept sheet for richness. If the new art is not obviously better at the in-game size, it is not done.
3. Villagers: a 4x4 grid of all four walk directions animated as a GIF/APNG strip in the preview, and all species of the batch standing in
   a row (same eye line, same feet line).
4. Claude captures the Town **offline only** (nav-town.test.js stub + `blockDb`) at 390x844 and 1280x800 and compares with the
   `art-town/` shot of the same place.

## How Claude wires (all T-batches)

- Villagers: `SPECIES` keys stay the same (saves store `species` + `frame`; the save format does not change). A new loader maps
  `vil_<species>_*` strips; when a species has a T-strip it is used for walk/idle/emote, the old `frame` index picks a palette variant
  (outfit) where the batch provides `vil_<species>_var0..8` recolours, else variant 0. If a strip fails to load, the old `i/` bust is used
  (fallback = current art stays). Picker shows `idle_down` frame 0.
- Wildlife: `ff_<id>` textures switch from SVG to the T-strip when present; `FF_ASSETS` w/h become the integer-zoomed native size;
  SVG load stays as fallback. Catch toast / journal use `ff_<id>_caught`.
- Tiles, buildings, props, icons: id -> texture map in `main.js` beside each `generateTexture` key / emoji; the code drawing or emoji stays
  as fallback. No save-format change, no Firebase change in any batch.

## Batches

### Villagers (21 picker species + residents) - all D except T07 (C)

#### T01 Villagers: cats family A
- `coolcats`, `coolcats_frogs`, `coolcats_dragons`: three distinct full-body animals, not hat swaps: a house cat, a frog-cat (green,
  wide mouth, webbed feet), a small dragon-cat (wings stub, tail spikes). 39 frames each (see Formats), cell 32 native.
  Variants `vil_<species>_var0..8` as palette swaps (fur colour / shirt) so the 9 existing `frame` choices still mean something.
- Residents using these: `mocha` (coolcats), `lily` (coolcats_frogs).

#### T02 Villagers: penguin, dog
- `pudgypenguins` (round penguin with flippers and waddle walk), `doge` (shiba-type dog, curled tail; no sunglasses meme). 39 frames each,
  var0..8. Residents `frosty`, `buster`.

#### T03 Villagers: cats family B
- `coolcats_ninjas`, `coolcats_pirates`, `coolcats_unicorns`: re-imagine as animal species with a costume accessory drawn as part of the
  sprite (ninja = a black cat with scarf; pirate = a ginger cat with eyepatch and bandana; unicorn = a pony-cat with horn and mane).
  Each must read as a different silhouette at 1x.

#### T04 Villagers: "punks" family -> animal species
- The punk-type keys are human busts in an animal town. Keep the KEYS (saves) but give each a distinct animal: `punks` -> raccoon,
  `phunks` -> fox (mirror-faced in lore only), `punkettes` -> rabbit, `goldenpunks` -> golden hamster, `halloweenpunks` -> bat-eared
  ghost cat. Labels in `SPECIES` may be renamed by Claude later; ids stay.
- 39 frames each, var0..8.

#### T05 Villagers: hair/head families -> animal species
- `mohawks` -> hedgehog (spines = mohawk), `blondies` -> sheep (blonde fleece), `genius` -> owl (spectacles), `zombies` -> green
  newt / axolotl (friendly, not gore), `apepunks` -> lemur (ringed tail). 39 frames each.

#### T06 Villagers: apes and aliens + rare
- `apes` -> gorilla-type ape (full body, knuckle walk on idle), `aliens` -> small moon-frog (cyan, antenna), `alienclan` -> axolotl-
  alien with gill fronds; distinct from `aliens`. 39 frames each.
- `RARE_SPECIES` (`avalanchepunks`, `coolcats_mohawks`, `coolcats_tvheads`, `expansionpunks`, `frontpunks`, `intlpunks`, `morepunks`,
  `punks_grayscale`, `punks_sepia`, `aliens_blue`, `aliens_green`, `aliens_red`): palette variants (`vil_<base>_rare_<key>`) of the
  T01-T06 bodies with one special accessory each; only `walk` 4 dirs + `idle_down` needed (18 frames).

#### T07 Pond cats (mooncats strip) - C
- `mooncats` frames 0..8 used by `POND_CATS`: 24 native cat, `idle` 2 f (tail flick), `sit` 1 f, `stretch` 3 f, 6 coat colours on the
  Town ramp (no pure primaries). Ids `town_pondcat_<n>_{idle,sit,stretch}`.

#### T08 Town NPCs (extends R42)
- `npc_mayor` (replaces the scaled avatar bust; same 32 cell as villagers, slightly taller), `npc_shopkeeper`, `npc_able_sisters`
  (two hedgehog seamstresses, original), `npc_museum_owl`, `npc_merchant` (Mystery Merchant at `MERCHANT_POS`), `npc_fisher`,
  `npc_gardener`: walk 4 dir x 4 f + idle + talk 2 f. Same proportions as T01.

#### T09 Villager emote + picker icons
- `emote_<n>` 16x16 pixel bubbles for each `EMOTES` entry (smile, heart, laugh, wave, party, sad, wow, zzz, note) and
  `vil_<species>_portrait` 32x32 head-and-shoulders for the picker tiles and the friend list.

### Fauna (57 species) by size class - D

Common/visible first: the species placed in the starting forest / pond / meadow zones.

#### T10 Fauna S: garden bugs (16 native)
- `ladybug`, `honeybee`, `firefly` (glow frame separate `ff_firefly_glow`), `grasshopper`, `snail`. idle 2, move 4 (fly or crawl),
  caught 1. Bug-Off and bug catching use these first.

#### T11 Fauna S: small critters (16-24 native)
- `hummingbird` (24, hover 4), `praying_mantis` (24), `daddy_longlegs` (16; legs 2 px thick so they read), `salamander` (24),
  `shrimp` (16), `sea_urchin` (16), `barnacle` (16), `sand_dollar` (16).

#### T12 Fauna S: microscopic (16 native, magnifier style)
- `amoeba`, `copepod`, `paramecium`: drawn as bold readable blobs with a lens ring icon variant `ff_<id>_lens` for the journal; idle 4
  (wobble). Must not look alike: amoeba lobed, copepod with two long antennae as 2 px strokes, paramecium slipper with cilia dither.

#### T13 Fauna M: pond and wetland (32 native)
- `frog`, `poison_dart_frog` (distinct: dart frog smaller with a bold pattern, no smile), `dragonfly`, `butterfly`, `trout`, `catfish`,
  `snake`. Swim/hop/fly move 4.

#### T14 Fauna M: woodland small mammals and birds (32 native)
- `squirrel`, `hedgehog`, `bird` (robin), `bat`, `spider`, `leafcutter_ant`. Distinct silhouettes: spider round with 8 legs, never the
  tarantula's hairy wedge.

#### T15 Fauna M: shore and reef (32 native)
- `crab`, `lobster`, `starfish`, `seahorse`, `jellyfish`, `clownfish`, `nudibranch`, `giant_clam`.

#### T16 Fauna M: desert (32 native)
- `scorpion`, `tarantula`, `desert_tortoise` (32-48), `roadrunner` (48 L if needed).

#### T17 Fauna L: forest (48 native)
- `fox` (full body, not a head), `deer` (64; full body with antlers, walk 4), `owl`, `hawk` (fly 4), `howler_monkey`. Highest-impact L
  set: fox and deer are the two worst offenders in the report.

#### T18 Fauna L: water (48-64 native)
- `heron` (64, wade 4), `otter` (48, swim 4 + float on back idle), `beaver` (48), `sea_turtle` (64), `shark` (64, fin-only surface
  frame `ff_shark_fin`), `octopus` (48), `toucan` (48).

#### T19 Fauna L: alpine (48-64 native)
- `snowy_owl`, `arctic_fox` (white coat must keep a cool grey ramp so it reads on snow), `caribou` (64), `mountain_goat` (64).

### Flora (41 species + code trees) - C

#### T20 Trees by season
- `ff_oak_tree`, `ff_maple_tree`, `ff_pine_tree` (64x96 native), and the code trees `tree_0..tree_n` + `tree_fruit` (same ids, 64x80):
  each with `_spring` (blossom), `_summer`, `_autumn` (oranges / reds), `_winter` (bare or snow-capped pine), `_shake` 3 f, `_stump`, and
  fruit overlays `tree_fruit_{apple,orange,peach,cherry}`. `joshua_tree`, `cactus` (single season).

#### T21 Flowers and crops
- `flower`, `sunflower`, `lavender`, `bluebell`, `dandelion` (+ `_seed` puff), `clover`, `orchid`, `wisteria`, the `tulips` strip
  (keep id, polish) and `FLOWER_TYPES` pickups as `item_flower_{cherry,tulip,sunflower,rose}`. Crops for the home plot
  `crop_<turnip|carrot|pumpkin|wheat>_stage0..3`. 16-32 native, sway 2 f.

#### T22 Ground cover, fungi, aquatic flora
- `grass`, `fern`, `bracken_fern`, `maidenhair_fern`, `moss`, `sphagnum_moss`, `lichen`, `mushroom`, `puffball_mushroom`,
  `bracket_fungus`, `slime_mold`, `shrub`, `sagebrush`, `blackberry_vine`, `liana_vine`, `poison_ivy`, `water_lily`, `duckweed`,
  `cattail`, `kelp`, `coral`, `fire_coral`, `sea_fan`, `sea_anemone`, `red_algae`, `eelgrass`, `turtle_grass`, `diatom`. Each with a
  distinct silhouette (no more "green strokes" x5), `weed` (code texture id) redrawn as 3 variants `weed_a..c`.

### Terrain, water, buildings, props - D/C

#### T23 Town ground tiles with seasons
- `town_grass_{a..h}`, `town_grass_flowers_{a..d}` x `{spring,summer,autumn,winter}`; `town_snow_{a..h}` for winter. 32 native.
  Decals `town_tuft_{a..f}`, `town_pebble_{a..d}`, `town_leaf_{a..d}` (autumn), 16 native.

#### T24 Paths and plaza
- `town_path_dirt_{a..d}` + `edge_00..15` + `icorner_*` onto grass; `town_plaza_stone_{a..d}` + edges; `town_bridge_wood` (h/v).

#### T25 Water and shore
- `town_water_{a..d}` animated 4 f, `town_shore_edge_00..15` + `icorner_*` (grass -> water with foam, real grass colours on the blend
  side), `town_sand_{a..d}` + `town_sand_edge_*`, `wave_crest` 4 f and `foam_dash` 4 f (same ids), `town_dock_{plank,post,end}`,
  `fish_shadow_{s,m,l}` 2 f, `bobber` 2 f, `splash` 4 f.

#### T26 Buildings 1 (square)
- `bld_shop`, `bld_able_sisters`, `bld_museum`, `bld_town_hall` (where the Mayor stands), `bld_realmgate` (same id `realmgate`), each
  96-160 native, front view, separate `_door_open` overlay and `_night` window-glow overlay. Replaces the code boxes.

#### T27 Buildings 2 (homes)
- `home_house_{s,m,l}` x 3 roof colours, `homePlot` (same id), `home_fence_{h,v,post}`, `bugoffSign` (same id), `realm_gate_sign`.

#### T28 Furniture and town props
- `workbench`, `mailbox`, `homeTank` (same ids), `town_noticeboard`, `town_postcards_board`, `town_bench`, `town_lamp` (+ `_lit`),
  `town_well`, `town_signpost`, `town_hole` (dug hole + `town_hole_filled`), `town_rock_{a..c}` (replaces `rocks` / `punkrocks` use),
  `arrival_puff` 4 f.

#### T29 Home interior furniture (house / decor items)
- `furn_bed`, `furn_table`, `furn_chair`, `furn_lamp`, `furn_rug_{a..c}`, `furn_shelf`, `furn_plant`, `furn_aquarium`, `furn_radio`,
  `furn_wallpaper_{a..d}`, `furn_floor_{a..d}`: 32-64 native, front 3/4 single view.

### Catching, items, UI

#### T30 Fishing
- Fish for `FISH_SPECIES`: `fish_minnow`, `fish_shrimp`, `fish_frog`, `fish_koi`, `fish_puffer`, `fish_crab`, `fish_turtle`,
  `fish_squid`, `fish_jelly`, `fish_octopus`, `fish_shark`, `fish_goldfish`: 32 native caught pose + 16 icon each; `tool_rod` (idle,
  cast 3 f, reel 2 f), `catch_banner` 9-slice. Replaces the emoji icons (emoji stays as fallback).

#### T31 Bug catching
- `tool_net` (idle, swing 3 f), `bug_jar`, `catch_burst` 4 f; `icon_bug_<id>` 16 for every T10/T11 bug; Bug-Off medal icons
  `medal_{bronze,silver,gold}`.

#### T32 Resources and items
- HUD bar resources: `item_wood`, `item_stone`, `item_fish`, `item_bug`, `item_apple`, `item_bone`, `item_museum`, `item_turnip`,
  `item_shell`, `item_flower` (16 + 32), `BEACH_ITEMS` -> `item_shell_{conch,scallop}`, `item_starfish`, `item_bottle`; fruit
  `item_{apple,orange,peach,cherry}`; tools `tool_{axe,shovel,watering_can,slingshot}`.

#### T33 Museum and fossils
- `FOSSIL_TYPES` -> `fossil_trex_bone`, `fossil_ancient_shell`, `fossil_mammoth_tooth`, `fossil_dino_egg`, `fossil_trilobite` (32
  icon + 48 display on a plinth), `museum_plinth`, `museum_case`, `museum_frame`.

#### T34 UI frame kit (Town, shared with the 8-bit theme)
- `ui_town_panel` (9-slice, wood + parchment), `ui_town_button_{idle,hover,pressed,disabled}`, `ui_town_tab`, `ui_town_chip`, `ui_town_input`,
  `ui_town_toast`, `ui_town_speech` (speech bubble 9-slice with tail), `emote_*` (T09), HUD icons `icon_{map,journal,today,museum,settings,
  backpack,where_to,chat,photo,build}` 16/24. Same palette family and corner style as the R-batch 8-bit UI (R11/R12) so Town and Realm
  share one kit.

#### T35 Join screen / picker
- `ui_join_bg` (town panorama, 390x844 and 1280x800 crops), `ui_join_logo` ("Hearthvale" pixel logotype), `ui_species_tab` (icon + name
  using `vil_<species>_portrait`), `ui_avatar_frame_{idle,selected}`.

#### T36 Night, seasons and weather overlays
- `fx_night_window_glow`, `fx_lamp_glow` (radial, 64), `fx_fireflies` 4 f, `fx_snowfall` / `fx_rain` / `fx_petals` / `fx_leaves`
  tile-able 128 overlays 4 f, `fx_star` 2 f. Effects separate from sprites (ART-HANDOFF).

## Start order

T01, T02, T17 (fox/deer), T10, T13, T23, T26, T30, T32, T34. One branch per batch; Claude wires each by id with the old art as fallback.


## UPDATE 2026-11-23 (owner decision): the Town's punk/cat villagers are GONE, replaced by the 10 hero classes
The Town now draws the 10 Realm heroes (b00-b03 art) as players, villagers and statues. So **T01-T07 are cancelled** (no new villager species or pond-cat art) and **T09 changes** to hero emote/portrait extras only if wanted: sit/sleep/wave/happy/sad strips for the 10 heroes (true down/right, 32 native). T08 (Town NPCs) stays but should be drawn as heroes-style characters, not animals. Everything else in T10-T36 stays. Priority order now: M01-M03 (mounts) -> R01-R05 -> T10, T13, T17 (fauna), T23, T26, T30, T32, T34 -> the rest.


## UPDATE 2026-11-23 (beta, World + Graphics lane): art asks from the beta reports (code side is done or waiting on these)
Same rules and formats as above (ART-HANDOFF, 4x native cells, true down / up / right views, effects separate, original art only). Claude wires
each by id with today's art as the fallback.

#### B-01 Nexus plaza floor + frame (b12-08, b04-05..07, W-04)
- `nexus_floor_a..f` (32x32 native, opaque, seamless, 6 variants: dark violet flagstones with a faint rune inlay on 2 of them), `nexus_floor_edge_00..15`
  (b10t edge_bits contract, against void), `nexus_rim_{n,e,s,w}` and 4 outer corners (a raised stone kerb, 32 native), `nexus_portal_pad` (64 native,
  the stone pad each portal stands on). Today the plaza is a code-drawn two-tone checkerboard on a rounded web box.

#### B-02 Touch stick ring + knob (b12-10, W-13)
- `ui_stick_ring_move`, `ui_stick_ring_aim` (100 native, transparent centre, 2 px rim, aim ring blue accent), `ui_stick_knob_{idle,pressed}` (40 native,
  round, 3-tone with top-left highlight), matching the R11/R12 8-bit HUD kit. A code-drawn pixel version ships now (realm-8bit.css, W-13).

#### B-03 Tundra generics (b06-01, W-17): 4 species are still code-drawn recolours
- `glacier_shellback` M64 (armoured ice turtle, frosted shell plates), `icicle_bat` S48 (a real bat: membrane wings, icicle fangs), `shagtusk` L96
  (woolly tusked mount, `saddle_shagtusk` overlay separate), `sabrefang` L96 (sabre-tooth cat, pale stripes). Enemy strip set each (idle 4, move 6,
  attack 5, death 5) x down / up / right.

#### B-04 Mars creatures (b06-02, W-17): every species is code-drawn from two shared templates
- `regolith_roly` S48 (rolling rock bug), `bubblemoth` S48 (moth with glassy bubble wings), `dust_devil` S48 (a dust swirl with a grit core: a creature,
  not a blob), `scrapper_drone` S48, `rustbeetle` M64 (rust-red beetle shell), `crater_strider` L96 (long-legged strider), `void_grazer` XL128.
  Enemy strip set each x down / up / right.

#### B-05 Isle bosses: Frost Dragon vs Red Titan (b06-03, W-17)
- Both are one recoloured yeti-like humanoid today. `frost_dragon` XL128 (winged ice dragon, frost breath in attack_b, wings in the silhouette) and
  `red_titan` XL128 (hulking red-rock giant, magma seams, ground slam in attack_b). Boss strips: down only, idle 4, move 6, attack_a 6, attack_b 6,
  hit 2, death 8. Plus `arena_ring_tundra`, `arena_ring_mars` (boss arena ring, 256 native; today a code ring).


## UPDATE 2026-11-24 (Round 4, Claude D2): what is still MISSING, in priority order
Everything below WAITS ON CODEX (Claude cannot draw production art). A code-drawn fallback in the established style is live for each one
today, so nothing looks broken while it waits; the fallback is named so you can see what you replace. Same rules as the top of this file
(4x native cells, 1 px colour-matched outline, 3-4 tone ramps, top-left light, no smiley faces, true down / up / right, side-by-side panel
next to b04 `puffcap_idle_down`, `node game/tools/art-audit/run.js` with 0 needs-redo). Branch names `codex/<id>-<label>`.

| # | Id | What | Size / format | Fallback live today | Why (beta id) |
|---|----|------|---------------|---------------------|---------------|
| 1 | B-03 / B-04 | Tundra species (glacier_shellback, icicle_bat, shagtusk, sabrefang) and Mars species (regolith_roly, bubblemoth, dust_devil, scrapper_drone, rustbeetle, crater_strider, void_grazer) | spec above (S48 / M64 / L96 / XL128, enemy strip set x 3 dirs) | code-drawn recolour templates (mm-creature-draw.js) | b06-r2-01, b06-r2-02 (P2), W-17 |
| 2 | B-05 | `frost_dragon`, `red_titan` boss strips + `arena_ring_tundra / _mars` | XL128, boss strip set | one recoloured humanoid | b06-r2-03 (P2), W-17 / W-18 |
| 3 | T-STATUE (new) | `statue_founder` for the Town Founder's Statue (owner decision O-10): a heroic adventurer in carved stone (cloak, raised lantern or sword) standing on its own 3-step plinth. NOT an ape, not a real person. Down view, 1 frame, plus `statue_founder_shadow` | 24x40 native (96x160 cell), feet anchor (48,156); Town pixel scale is 1x = hero 24 px | stone-tinted hero alias (`mooncats` frame 0) on a code-drawn 3-step plinth with a bronze plaque (main.js drawStatue) | b12-r2-05, b07-05, O-10 |
| 4 | B-01 | Nexus plaza floor + kerb + portal pad | spec above | code flagstones with a mosaic ring (realm-world.js nxFloor), square 8-bit frame | b12-r2-08 (P2) |
| 5 | R01 redo | Realm overworld terrain. The R01 delivery was REJECTED in game (TEAM-BOARD 2026-11-24): 92-98% of every grass / sand tile is one colour, and the grass is a muted teal that clashes with the b10t tall grass next to it. Redo with at least 15% detail pixels per tile (blades, pebbles, 2-3 tone noise), in the Realm palette (grass #3f7f33, tall grass #336f2a, sand #b9a676), all 8 variants visibly different | 32 native, a-h, edge_00..15 + icorner | b10t + code smoothing / inner-corner fill / organic shade noise (R4-D2) | b04-01, b04-03 |
| 6 | R01b (new) | Highlands / Godlands inner corners: `tile_snow_icorner_{ne,nw,se,sw}`, `tile_lava_rock_icorner_*`, `tile_dry_grass_icorner_*`, `tile_gravel_icorner_*`, plus a `tile_dry_grass_edge_*` set without the dashed yellow rim. The b11a edge tiles draw a notch in every open corner; code now paints it back when the diagonal matches (fillInnerCorners) | 32 native | code corner fill (realm-world.js) | b12-r2-04, b04-03 |
| 7 | R02 redo | Isles home / meadow ground. REJECTED: 97-98% one colour per tile and grass #5d8b50 instead of Hearth Isle's #6cbf55 ramp (the b35 edges, props and creatures are tuned to it). Redo in the island ramp with detail pixels | spec R02 | code pattern fill | b06-r2-06 (flat start terrain) |
| 8 | Black sand | `tile_black_sand_a..d` for the jungle beach: b30 is 95% #323039 blue-black and reads as a void block next to the jungle start; staged R04 made it light tan (no longer black sand). Wanted: warm volcanic sand, base ~#5a4e45 with darker / lighter grains | 32 native | b30 unchanged (tests/isle-art-bake.test.js pins exact b30 pixels) | b12-r2-09 |
| 9 | W-06 scale | Scale table the code uses now (draw to these sizes, never upscale in the PNG): Town hero 24 px = 1.0; Town NPCs and statue 1.0; Town wildlife insects / frogs 14, birds / snakes / crabs 16-18, fox / otter / owl 22-27, deer / caribou / goat / shark 30-32 (0.45 x the old SVG size, 14..32). Isles per scales.json (S 32-48, M 64, L 96, XL 128 native, drawn at 1/4 of the 4x cell); hero 48 native | table | main.js ffDisplaySize / npcScale; scales.json | b12-r2-05, W-06 |
| 10 | R09 redo | Jungle core (chompbill, fernraptor, glimmerfrog). REJECTED: blob silhouettes with the face on the belly, 2 flat tones, death strips stand upright (the last 2 frames must lie down), fernraptor does not read as a raptor | spec R09 | b31a / b31af stay live | ART-QUALITY-BAR 1 |
| 11 | M02 skimray fix | `skimray_idle_down` / `_move_down`: lowest opaque row 271-275 vs anchor.y 347 (floats 72-76 px, audit needs-redo). Fix the rows; then it wires with no code change | 384 cell | b38c skimray | art audit |
| 12 | M03 bug safari redo | REJECTED: all 9 bugs share one red body template (antlion = beetle = cricket), no side-by-side panel. Each bug needs its own silhouette and colour | spec m03 | code bugs | R17 |
| 13 | R13 | HUD icon set (emoji glyphs on the Hub cards) | spec R13 | emoji | b12-r2-11 (P3) |

Merged and waiting on CODE or a test decision (not on Codex): M01 isleback turtle (rider seats must be re-measured on the new shell before
wiring), M03 rimewolf (accepted, a one-line path switch in mm-creature-strips.js, but tests/shared-mm-creature-strips.test.js pins the b40c
url), R04 jungle and R05 tundra ground (staged, unregistered; R05 tiles are 79-94% one colour, so check against the R01 rejection first),
m02 angler fish and t10 / t13 Town fauna (staged, unregistered: their strips carry no class key and tests/art-integration.test.js counts
that as "missing").

## UPDATE 2026-11-24 (cycle 0, Claude G): status of the list above + new asks
Code changes this cycle (they are fallbacks; a delivery replaces each by id, same rules as above):
- #1 / #2 (tundra + mars species, Frost Dragon / Red Titan): the code templates now have a colour-matched outline and crisp alpha, and the
  two bosses have their own features (dragon wings / tail / snout / horns, titan spines / shoulder rocks / horns / lava seams). Still
  placeholders: the strips are still wanted, top priority.
- #7 (R02 Isles ground): grass / sand on Hearth Isle now get code detail pixels and stepped edges; the large interiors still read calm.
  The R02 redo is still wanted.
- #8 (black sand): an overlay pass re-lights b30 black sand into a warm volcanic ramp in game. A real `tile_black_sand_a..d` (base
  ~#5a4e45) is still welcome and will replace the overlay (`?warmsand=0`).
- #13 (R13 HUD / Hub icons): the Hub cards now use code-drawn 16x16 icons (`shared/mm-pixel-icons.js`). A 24x24 set in the b19 / M08
  style (ids `hub_town, hub_realm, hub_isles, hub_lantern, hub_pop, hub_dash, hub_stack, hub_echo, hub_jam, hub_angler, hub_bugs,
  hub_stalk, hub_deepdelve`) would replace them; lower priority now.

New:
| # | Id | What | Size / format | Fallback live today | Why |
|---|----|------|---------------|---------------------|-----|
| 14 | T-BLD (new) | Town buildings: house (pink), Able Sisters shop, turnip stand, shop front. Flat fills with no outline today next to outlined trees / statue / workbench | down view, 1 frame each, Town 1x scale (hero 24 px) | code rectangles | cycle 0 audit #5 |
| 15 | R03b (new) | `prop_tree_medium` (and small): break the round canopy edge (3-4 leaf clumps, a notch or two), keep cell / anchor | as R03 | R03 as delivered | R03 review nit, cycle 0 audit #7 |

## UPDATE 2026-11-24 (cycle 2, Claude G): what code could not solve, re-prioritised
Code this cycle (fallbacks, replaced by id on delivery): Isles field overlay (`MMIsleArt.fieldDetail`, flowers / pebbles / tufts on
grass-like non-PNG tiles, `?islefield=0`); Town world labels use code-drawn 16 px icons instead of emoji (`?worldicons=0`). Priority now:
1. **Isles W-06 creature scale** (cycle 1 table in `beta/cycle1-art.md`): pebble_tortle 21, puffwool 28, frostfox 30 standing px up to
   32-48; the jungle small set (chompbill 46, canopy_glider 46, fernraptor 52) down toward 36-40. A code rescale is non-integer (not
   pixel-safe), so only a redraw fixes it. Same ids / anchors.
2. **Tundra / mars species strips + Frost Dragon / Red Titan** (cycle 0 #1 / #2): still code placeholders.
3. **R01b Realm inner corners** `tile_<terrain>_icorner_{ne,nw,se,sw}` for the Godlands / Highlands zone seams: not attempted in code
   this cycle (time box); the stair-step corner where two edge masks meet is still visible. The PNG set is the real fix.
4. **R02 Isles ground redo** (#7): the field overlay adds sparse detail, but the jungle floor PNG (b30) still reads as a black field at
   390x844 and cannot be painted over (tests pin its pixels).
5. **Town label art (16x16 or 24x24, b19 style)**: `town_label_{house,museum,mail,hammer,book,turnip}` would replace the code icons;
   Founder's Statue and the Isles sign keep their emoji until a test-approved change (both pinned).
6. T-BLD, R03b: unchanged from cycle 1 (code finish / tree overlay are stopgaps).
Idle / death animation polish (Town heroes, Realm enemies, Isles creatures) and Nexus plaza life were NOT done in code this cycle; enemy
death strips (5 frames, last 2 lying down) already ship for b04 and the R07 set, so a code dissolve is the cheap next step (cycle 3).

## UPDATE 2026-11-24 (cycle 3, Claude G): b03 verdicts, what code now covers, re-prioritised asks
Reviewed: `codex/b03-icicle-bat` ACCEPTED + merged provisional (audit 0/0; wiring waits on the pinned tundra kinds list in
`shared-mm-creature-strips.test.js`). `codex/b03-glacier-shellback` REDO: true side view for `_right`, death last 2 frames lying
down, a readable attack (sheet `beta/img/cyc3-art-codex-b03-contact.jpg`, board entry has details).
Code stopgaps shipped this cycle (so these asks drop in priority but stay wanted): Realm R01b inner corners copy the corner from the
terrain's own edge tile (`?icorner=0`), so the stair-step is gone but corners are square, not rounded; enemy / Isles creature death
dissolve (2x2 Bayer, `?dissolve=0`); Nexus torch / banner / NPC life (`?nxlife=0`); pixel icons for every Town world label except the
pinned glyphs (statue, Isles sign, mailbox count, the four portal doors).
Priority now:
1. **Glacier Shellback redo** (above), then the rest of B-03 / B-04 tundra + mars species in the icicle bat's quality.
2. **W-06 Isles creature scale** (unchanged, the largest visual mismatch left: creatures 1.5-2x the hero at 390x844).
3. **Isles tundra / jungle ground**: snow, ice and moss are flat single-colour tiles with dashed 32 px seams
   (`beta/img/cyc3-art-isles-tundra-survey-d.jpg`); R05 tundra ground needs 3-4 variants each with grain, plus edge sets.
4. **R01b PNG inner corners** `tile_<snow|lava_rock|dry_grass|gravel>_icorner_{ne,nw,se,sw}`: rounded inner corners to replace the
   square code corner.
5. **R02 Isles ground redo**, black sand (unchanged).
6. **Town label art** 16x16 (b19 style) for the 16 code icons now in `shared/mm-pixel-icons.js` (house, museum, mail, hammer, book,
   turnip, dice, joystick, grave, wheat, dress, pickaxe, cart, flask, bugs, angler) and a door icon if the doors' test pin is lifted.


## UPDATE 2026-11-24 (cycle 4, Claude G): W-06 exact redraw spec, ground now covered by code
No new `codex/*` branch since b03 (icicle bat merged, glacier shellback REDO still open).
Code stopgaps shipped this cycle: Isles tundra / jungle ground overlay (`MMIsleArt.biomeDetail`: snow drifts, sparkles, ice cracks,
frost; roots, leaf litter, moss; soft seams instead of the dashed 32 px box; `?tundradetail=0` / `?jungledetail=0`), Town building
finish pass 2 (window glints / frame / sill, roof shingle courses, contact shadows; `?bldfinish2=0`). R05 tundra PNGs are still wanted.

### W-06 redraw spec (the three under-size Isles creatures). Why not code: the strips are drawn at exactly 1/4 of the 4x cell so one art
pixel = one screen pixel. The only per-frame-safe scale is an integer one: 2x puts puffwool at 56 and frostfox at 60 (over the S cap
48) and would show 2x2 art pixels next to 1x creatures (mixed pixel density, ART-HANDOFF). So: redraw, same files / ids / cells / anchors.
Heights are STANDING px at 1x (anchor row minus the top opaque row, idle, facing down, = `__isles.stripSize(kind)`); in the 4x PNG
multiply by 4. Hero = 48 (native), S class band 32-48.
| kind | file set | cell / anchor (unchanged) | now (1x) | target (1x) | target in the 4x PNG | width |
|---|---|---|---|---|---|---|
| pebble_tortle | b35 meadow creatures | 192, ax 96, ay 173 | 21 | **34** (+13) | 136 px: top opaque row at y = 37 | scale the body x1.6 (about 40 px wide at 1x, 160 in the PNG); shell reads as a dome with 3-4 tone ramp + top-left highlight |
| puffwool | b35 meadow creatures | 192, ax 96, ay 169 | 28 | **38** (+10) | 152 px: top row at y = 17 | x1.35 (wool silhouette, keep the 2-tone wool clumps but outline them) |
| frostfox | b40b tundra creatures | 192, ax 96, ay 171 | 30 | **40** (+10) | 160 px: top row at y = 11 | x1.33; tail may overhang to x 20..172 |
Rules: every view (down / up / right, true back and side) and every act strip (idle, walk, attack, hurt, death; frostfox also sleep,
eat) at the same new height (+-1 px between frames for bob only); feet stay on the anchor row; frame counts and fps unchanged; dark
colour-matched outline, 3-4 tone ramp, top-left light (b04 bar). Deliver with a contact sheet next to `puffcap_idle_down` and the hero
at 1x and 3x. On delivery G adds a check that reads `stripSize` and pins 32 <= h <= 48 for all three.
Then (lower): the jungle small set down toward 36-40 (chompbill 46, canopy_glider 46, fernraptor 52), same rules.

## UPDATE 2026-11-25 (cycle 6, Claude G): review of `codex/b03-glacier-shellback` v2 (83e4d6e), NOT merged
`git fetch origin`: the only new codex commit since cycle 4 is 83e4d6e (Glacier Shellback v2). Every other `codex/*` branch is unchanged
since its earlier review. Contact sheet of all 60 cells with the y=231 baseline: `beta/img/cyc6-art-codex-shellback-v2.jpg`.

Numbers (decoded from the PNGs in the branch, own script): 12 strips, frame counts match the manifest (4/6/5/5), 256 cells, anchor
(128,231) in every entry, lowest opaque row = 231 in all 60 frames, alpha 0/255 only (0 soft pixels), every 4x4 block uniform (true 4x
pixel grid), 11-13 colours per strip, dark outline in every view. `node game/tools/art-audit/run.js` NOT run on it (it reads INDEX.json in
the working tree and I do not stage unaccepted art). Standing height 196-204 px in the cell = 49-51 native, fine for M64.

What is now right (keep it): the up view is a true back (no face, tail visible, 4 different idle cells); the right view finally has a
head and neck in profile with one eye; attack down has an anticipation frame (head up) and an open-jaw strike frame; the last two
death frames lie on the ground.

REDO (two things, both against ART-HANDOFF section 3 rules 1 and 3):
1. **Right view body is still the front view.** Only the head was turned. The shell is the same tall, symmetric dome with the crest
   spike centred over the body, and all four legs stand in one even row exactly like `idle_down`. A true side profile of a tortoise:
   the shell is a long, LOW dome (about 1.4-1.6x wider than tall, the top line sloping down toward the tail), the crest spikes run along
   the ridge from front to back (not a single crown on top), the near front leg and near back leg are drawn full in front of the shell
   rim and the far legs only as a darker sliver behind them, the plastron (belly plate) shows as a flat band under the shell rim, and the
   tail sticks out at the back. Target bbox for `idle_right`: about 220-236 wide x 150-170 tall (now 228 x 192). Same for move / attack /
   death right. In `move_right` the near pair and far pair must alternate (near-front with far-back), with a visible lift of each foot.
   In `attack_right` the head and neck must LUNGE forward 12-20 px on the strike frame (now the head only opens its jaw in place).
2. **Death collapses in one step, it does not fall.** Frame 3 (standing, 176 px) jumps straight to frame 4 (lying, 120 px), and frames
   4-5 read as the standing sprite squashed vertically ("shrink"). Required, 5 frames: f1 hit recoil (head pulled back, shell tilts
   ~10 deg), f2 legs buckle on one side so the shell TIPS toward the camera-right side (shell top moves 12-20 px sideways and down,
   not just down), f3 the shell lands on its side or rim (one side of the shell touches the ground, the other edge in the air), f4 the
   shell rocks back and settles low, legs splayed out flat, head on the ground with the eye closed (a line, not the open eye), f5 the
   same lying pose held (it is the frame the code holds before the dissolve). The lying silhouette must be WIDER than the standing one
   (shell on its rim / flat), not the same width with less height. Same for down / up / right.
Nits (fix while redrawing): `move_down` legs barely alternate (2 of 6 frames look the same); the attack down strike frame could push
the head 4-8 px toward the camera (lower on the screen) so it reads at 48 px on a phone.

Deliver on the same branch with a side-by-side panel (old v2 right / new right next to `puffcap_idle_down`), and run
`node game/tools/art-audit/run.js` (0 needs-redo) before asking. On acceptance G stages it and the icicle bat wiring together.

Code this cycle (no Codex ask): Realm hit flash is now a warm palette red edge ellipse + slow enemy bullets have a trail and a bright
core (`?hitfx=0` = old); Isles tundra water next to ice gets a code ice ledge (`?icehole=0`). R05 PNG tundra tiles are still welcome but
drop further in priority; the jungle small-creature W-06 heights (chompbill 46, canopy_glider 46, fernraptor 52 -> 36-40) still need a
redraw (not solvable in code: non-integer scale).

## OWNER PRIORITY UPDATE 2026-11-25: Town animals first
Owner (live chat): "All animal crossing animals need rework - add those to Codex." The Town batches T01-T36 above (villagers first, then common
wildlife, then ground, buildings, icons) are RAISED TO PRIORITY 1, ahead of the remaining B-03 Tundra items and everything R06+. Order stays:
T01 villagers (all five: Mocha, Frosty, Buster, Lily, Spike; true front/back/side views, original designs, not avatar-collection look-alikes),
then the common wildlife. Keep the Glacier Shellback redo (see the cycle 6 UPDATE) as the only B-03 item still in front of them.
Rules unchanged: original art only, ART-HANDOFF.md formats, push to `codex/<topic>` branches only, audit before asking for a merge.

## Codex status — Icicle Bat frost detail
Icicle Bat detail pass: in-place revision of accepted PR #60 art, all 12 strips / 60 cells; 54 active or falling frames receive 2–3 tapered attached ice spikes on wing edges, final six flat death cells unchanged in visible pixels. Existing palette, IDs, 192 cells, timing and anchor (96,171) unchanged. Original source PNGs decoded and verified exact 4x blocks; revised PNGs independently round-trip decoded, native samples matched, 60 frames checked for hard alpha, bounds, distinct frames, baseline 171, palette and Git blob SHA-1. Two 3x native contact sheets visually reviewed. Spikes favor the visible left wing on down/up views and disappear in the last two death cells. Full repository audit/tests not run; pending Claude review. No code/tests/Firebase changes. This is the third of the owner's three-item manual batch; next group W-06 pebble_tortle, puffwool, frostfox only when owner says C.

## UPDATE 2026-11-25 (cycle 6 codex review, Claude): Shagtusk, Sabrefang, saddles REDO; Icicle Bat frost detail MERGED
Reviewed `codex/b03-shagtusk` 8194913, `codex/b03-sabrefang` 753fc9d, `codex/b03-saddle-overlays` a943caf, `codex/b03-icicle-bat-frost-detail`
5985c6c. `game/tools/art-audit/run.js` was run on a scratch copy of each branch (its own INDEX entry, nothing staged here): **0 rows**
(0 blocker / 0 needs-redo / 0 nit) for all four batches. Own decode: frame counts 4/6/5/5 match, cells 384 (L96) / 192 (S48), 0 soft-alpha
pixels, every 4x4 block uniform, 7-13 colours per strip, feet on anchor y 347 / 171 in every frame. The technical side is clean; the
fails below are drawing / animation (ART-HANDOFF section 3 rules 1 and 3). Contact sheets (anchor line red, seat dot green):
`beta/img/cyc6-codex-shagtusk.jpg`, `cyc6-codex-sabrefang.jpg`, `cyc6-codex-saddle-overlays.jpg` (saddle composited on its mount),
`cyc6-codex-icicle-bat-frost.jpg`.

**Icicle Bat frost detail (5985c6c): ACCEPTED, merged provisional.** Same ids, frames, anchor and per-frame bbox as the accepted base;
only wing-edge spikes added, all colours already in `palette.json`. Still not wired (tundra list pinned in shared-mm-creature-strips).

**Shagtusk (8194913): REDO, not merged.** Views are right (up = true rear, no face; right = true profile with trunk and tusks), keep them.
1. Death (all three dirs): f1-f3 are the standing idle pose (down f1/f2/f3 bbox 276x284, 276x288, 276x284; up f1-f3 only lose 12-28 px of
   height), then f4 jumps to lying (324x220 down, 324x156 up). f4 = f5 pose in every dir (same bbox). Needed: f1 recoil (head up, trunk
   thrown back), f2 front legs buckle (front of body drops 30-40 px, rear still up, body tilted), f3 rear legs give, body hits the ground
   on its side (right view: belly line on the ground, legs sticking out sideways), f4 settle (head and tusks on the ground, trunk limp,
   eye closed as a line), f5 hold. In down view the head must also drop and shrink in height (now the full head + tusks sit on a flat
   body like a mask, `death_down` f4/f5).
2. Walk: `move_down` / `move_up` legs barely move (bbox width changes only from the tusk line; the four feet stay in the same columns
   in f1, f4, f6). Draw alternating diagonal pairs with a visible 8-12 px lift of the raised foot and the body bobbing 4 px.
   `move_right` is better but the near and far legs are the same colour: make the far pair one ramp step darker.
3. Attack: f1 == f5 byte-identical in all three dirs (fine as recovery, but then f2-f4 must carry the motion). `attack_down` reads as
   idle at phone size: the head must dip (f2, anticipation: head down 12-16 px, tusks forward) and then swing up (f3: tusks raised
   above the head line, trunk up, 20+ px taller). `attack_right` f3 must lunge the head forward 16-24 px past the idle nose x (now +8).
4. Fur: the body reads as smooth faceted rock (big flat polygons, straight edges). Add shag: ragged 2-3 px fur tufts along the belly
   line, the back of the head and the legs (a broken silhouette edge, not straight), a 4-tone warm ramp with darker fur strands.
   The trunk in the right view is a straight vertical grey block in front of the tusks: give it a curve (down and slightly back).

**Sabrefang (753fc9d): REDO, not merged.** Front (amber eyes, sabres) and back (no face, tail) are good; keep them.
1. **Right view is not a cat profile.** `idle_right` bbox 312 x 308: a round ball body with the head stuck on the front edge, the
   back as tall as the shoulder. A sabre-tooth side view is LONG and LOW: target bbox about 330-350 wide x 220-250 tall, straight
   back line sloping down from shoulder to hips, deep chest, tucked belly, long tail held low behind, head lower than the shoulder
   hump, near legs full, far legs one step darker and offset. Redraw all 4 right strips.
2. Pale stripes (queue spec "sabre-tooth cat, pale stripes") are missing: add 4-6 pale/dark stripe pairs across back and flanks in all
   views (they also break up the flat grey).
3. Death: f3 (still standing, 276x244) -> f4 lying (288x152) in one step in down/up; f4 and f5 have the same pose. Same 5 beats as
   the Shagtusk spec above (recoil, buckle, side-fall, settle, hold), lying silhouette on its side.
4. Walk: `move_down` legs alternate only in f2 and f5. Every frame a different leg position, alternating diagonal pairs.
5. Body shading is faceted flat polygons (same issue as Shagtusk); want the b04 bar: 4-tone ramp, top-left light, fur texture.

**Saddle overlays (a943caf): REDO, not merged** (and they cannot be accepted before both mounts, since they align to those frames;
remeasure on the redrawn mounts). Hard alpha, 4x grid, separate from the body: good. Problems seen with the saddle composited:
1. **Down view covers the face.** `shagtusk_saddle_idle_down` spans y 36-203 and `sabrefang_saddle_idle_down` y 40-207, while the mount
   head/eyes sit at about y 120-200: the saddle is painted over the forehead and both eyes and sticks 24-28 px above the mount's top.
   From the front the saddle is BEHIND the head: draw only what shows above/beside the head (pommel tip, the blanket corners at the
   shoulders), nothing over the face; bottom of the overlay above the eye line.
2. Right view: the Shagtusk blanket (x 48-243, y 64-279) covers the whole flank down to the legs and the shoulder in front of the
   ear; the Sabrefang one sits on the shoulders/neck. Seat it mid-back (behind the shoulder hump), blanket ending well above the
   belly line, girth strap around the chest behind the front legs.
3. Every frame is the same picture moved up/down (bbox identical in all frames; `shagtusk_saddle_move_down` f1==f5 and f2==f6): fine
   for idle, but in move it must tilt with the body (1 px rows offset front/back) or the saddle floats.
4. Seats: per-frame seat points must be remeasured on the redrawn mounts; include a composite preview (mount + saddle + a hero sitting).

Deliver each fix on the same branch, re-run `node game/tools/art-audit/run.js` and add a composite saddle preview.

## Codex status — Glacier Shellback v2 (2026-11-24)
**Submitted revision, pending Claude review (PR #61).** 2026-11-24 — Glacier Shellback revision 2 pushed for PR #61 review: 12 strips / 60 frames. True right-facing profile with visible neck and one eye; front attack anticipation and open-jaw strike; final two death frames flattened with tipped shell and spread limbs; rear idle now 4 distinct cells. Native buffer checks pass for frame counts, 4x cell construction, corners, hard alpha, palette and baseline y231. Full repository audit/tests not run: local Git DNS failed. Preview inspected; Claude must verify actual PNG decoding, audit and gameplay. No merge requested. Next: W-06 pebble_tortle, puffwool, frostfox exact height redraws.


## Codex Shellback v3 submission
Cycle 6 Shellback v3: six strips / 30 cells revised, existing PR #61. Right idle bbox 220x152 first frame, low shell with separate ridge spikes, plastron and alternating visible foot lift, exposed neck extension. Death has rotated shell recoil, tipping, rim contact, wider settled closed-eye pose and intentionally held final frame. Native bounds and y231 anchor checked; 4x hard-alpha construction. Full audit and independent PNG decode/hash comparison not run. Down move and attack minor nits remain from v2; front/rear death continuity, apparent shell/limb contact and exact lunge displacement need review. Existing other six strips retained. No code changes.

## UPDATE 2026-11-25 (cycle 7, Claude G): review of 9 new branches. Shellback v3 MERGED; T01/T02/T05 villagers and W-06 x3 REDO
`git fetch origin`; new since cycle 6: `codex/b03-glacier-shellback` d832a92 (v3), `codex/t01-mocha` adf936e, `codex/t01-lily` 69150bb,
`codex/t02-frosty` b132736, `codex/t02-buster` 7e80f1d, `codex/t05-spike` f70221d, `codex/w06-frostfox` bdad037, `codex/w06-puffwool` a0a450b,
`codex/w06-pebble-tortle` 14c6d4d. Method: each branch's folder extracted to a scratch tree with its own INDEX entry and
`game/tools/art-audit/run.js` run on it (repo tool, unmodified), plus own decode (native bbox per frame, duplicate frames, feet-row diff) and a
contact sheet (native x2/x3, anchor line red, alternating grass / grey backgrounds). Sheets: `beta/img/cyc7-art-codex-shellback-v3.jpg`,
`cyc7-art-codex-t01-mocha.jpg`, `cyc7-art-codex-villagers.jpg` (Lily, Frosty, Buster, Spike left to right), `cyc7-art-codex-w06-frostfox.jpg`.
Audit (all nine): **0 blocker, 0 needs-redo**; nits only (unref in the scratch tree; `face` x4 new on the W-06 frostfox `*_down`).

**Glacier Shellback v3 (d832a92): ACCEPTED, merged provisional** (INDEX `b03-glacier-shellback`; audit 0 rows in the repo). `idle_right` native
55x38 (220x152 in the PNG, inside the 220-236 x 150-170 target), crest along the ridge, near/far legs, tail; `move_right` feet rows change
16-66 px frame to frame (alternating); `attack_right` f3 lunges +5 native (+20 px); death f1 recoil, f2 tip, f3 on the rim, f4 lying 58 wide
(wider than standing 48), f5 = f4 hold. Not wired yet (code-drawn fallback still in game); next G cycle wires it like the icicle bat.

**T01 Mocha / T01 Lily / T02 Frosty / T02 Buster / T05 Spike: REDO, not merged** (technically clean: 13 strips / 39 frames, 128 cells,
anchor 64,119, feet on row 29 native in every frame, hard alpha). Fails, against ART-HANDOFF section 3 rule 1 and the Town rules:
1. **Side views are the front body with a turned head (all five).** `walk_left` / `walk_right` f1-f4 and `idle_left` / `idle_right` f1-f2:
   torso, both arms and both feet are the `down` pose (Mocha: the feet rows of `walk_left` are the `walk_down` rows shifted 1 px; Lily /
   Spike: identical feet-row change pattern in down and left, 24/32 and 16/24 px). A villager profile shows ONE near arm in front of the body
   (far arm hidden or a 1-tone sliver), the chest/belly line in profile, feet one in front of the other along x (near foot full, far foot one
   ramp step darker), tail behind. Redraw all 4 side strips x 5 species; left must be drawn, not mirrored, only where the design is
   asymmetric (Lily's flower, Mocha's tail stripe, Buster's curled tail side), otherwise say "left = mirror" in the manifest.
2. **Walk alternation too weak (Mocha, Frosty, Buster).** Mocha `walk_*` f1 == f3 byte-identical and f2 / f4 only lift ONE foot by 1 px
   (8-9 px of the feet rows change); Frosty / Buster f1 == f3 too (dup frames 1 per walk strip). Want: f1 contact (left foot forward), f2
   passing (body up 1 px), f3 contact mirrored (right foot forward), f4 passing; feet move 2-3 px forward/back, the arm opposite the leg swings.
   Lily (24-32 px changing) and Spike are fine on this point.
3. **Emotes barely read at 1x.** `emote_happy` has duplicate frames in all five (Mocha 2 dups); `emote_wave` f1-f4: the raised paw moves by
   1-2 px only; at native size it reads as idle. Wave = paw up beside the head in f2 and f4, at shoulder height in f1/f3 (4-6 px travel).
   `emote_sad` OK. `sleep`: standing pose with closed eyes; want curled / lying (head on paws), 2 f breathing.
4. **Missing deliverables** (Town acceptance 2-3): palette variants `vil_<species>_var0..8` (the 9 existing `frame` choices), the side-by-side
   `preview.png` panel (old `i/` strip | new at in-game size | 3x on `#181820`, `#808080`, `#a8d878`) and the animated 4x4 walk grid; all
   species standing in one row on the same eye line (y 11) and feet line.
Keep: true back views (no face, tails visible) are right in all five; the designs read as original animals (tabby, frog, penguin, shiba,
hedgehog), no avatar-collection look-alike; outline and 8-13 colours per strip are good.

**W-06 Frostfox / Puffwool / Pebble Tortle redraws: REDO, not merged.** Heights now hit the targets (native idle_down 40 / 38 / 34), keep that.
1. **Death jumps to prone in one step (all three, all dirs).** native heights frostfox `death_*` f1-f5 40, 41, 42, 20, 21; puffwool 38, 39, 40,
   22, 23; pebble_tortle 34, 35, 36, 19, 20: f1-f3 are the standing pose getting TALLER, then f4 is lying. Required 5 beats: f1 recoil (head
   back), f2 legs buckle (front drops 4-6 px native), f3 falls on its side (height about 60%), f4 settle lying (eye closed as a line),
   f5 hold. The lying silhouette wider than standing (frostfox f4 is 44 wide = standing width: it is squashed, not lying).
2. **Every strip has the same height curve** (frostfox h 40/39/40/41 in idle and move of all three dirs; `move_right` width 41 in every
   frame for puffwool, 43 for pebble_tortle, 43-44 for frostfox): the bob reads as a whole-sprite shift and the legs barely alternate. `move_right` f1-f6 must change the leg columns (near
   front + far back together), `move_down` diagonal pairs.
3. Frostfox `*_down` now trips the audit `face` check (2 eye dots + a 17 px wide upturned mouth): close the mouth to a 1-2 px muzzle line.
   `idle_up` reads as a round muscular blob (shoulders wider than the head by 8+ px each side): narrow the back, show the spine line and
   the tail base.
Deliver each on the same branch; re-run the audit; add the contact sheet next to `puffcap_idle_down`.
## Codex T17 deer submitted
T17 deer on codex/t17-deer: six strips/14 frames, 64 native/256 export, full-body deer with branched antlers, front/right views. Native baseline, distinct frames, palette checked; some antler tips touch top row, clearance fix required. Full audit and independent encoded PNG decode not run; old/new and in-game comparison pending. Provisional INDEX because ingest unavailable. No code changes.


## Codex deer v2
Deer v2: revised all six strips (14 frames), shortened antler region by 3 native rows with tapered remap into unchanged head. Every antler now clears the top by >=3 native px, feet remain y247, no edge contact, hard alpha, exact 4x grid and all 14 frames independently decoded and roundtrip checked. Original IDs, timing, palette retained. Caught pose is lowered head; full audit, independent Git hash and old/new/game comparison still pending. No code changes.
## Codex T17 fox submitted
T17 fox on codex/t17-fox: six strips/14 frames, 48 native/192 export, full body, front and right views. Native bounds, distinct frames, palette checked. No full audit or independent encoded PNG decode; old/new comparison and in-game fit pending. Manual provisional INDEX because ingest unavailable. No code changes.
## Codex T17 owl submitted
T17 owl on codex/t17-owl: six strips/14 frames, 48 native/192 export, full-body owl with front and right views and flight wing poses. Native palette and frame count checked, preview reviewed. Flight wings contact cell edge, f2/f4 repeat, and caught poses are 4 exported px below anchor; fix before acceptance. Full audit and independent encoded PNG decode not run; old/new and in-game comparison pending. Provisional INDEX because ingest unavailable. No code changes.


## Codex owl v2
Owl v2: four revised strips (10 revised cells), all six strips/14 cells verified. Outer wing region remapped inward to clear edges by >=3 native pixels, return stroke lowered for distinct f4; caught poses shifted up one native row to anchor y183. Idle strips byte-identical. Every original/revised PNG decoded; all pixels exact 4x grid, hard alpha, no edge contact, feet baseline and all frames distinct per strip. Visual review: profile wing/body fit changed slightly due to remap; inspect clipped prior wing tips and anatomical flight before acceptance. Full audit, independent Git SHA and old/new/game comparison pending. No code changes.

## UPDATE 2026-11-25 (cycle 8, Claude G): review of 4 new T17 branches. Deer, fox, owl MERGED provisional; hawk REDO
`git fetch origin`; new since cycle 7: `codex/t17-deer` 43a4b13 (v2), `codex/t17-fox` de2e335, `codex/t17-owl` 1e2760f (v2),
`codex/t17-hawk` f2717b2. The villager branches (t01-mocha, t01-lily, t02-frosty, t02-buster, t05-spike) and W-06 x3 have no new commits
since the cycle 7 notes above, so those notes stand. Method: each folder extracted to a scratch tree with its own INDEX entry and
`game/tools/art-audit/run.js` (unmodified) run on it; own decode (4x grid round-trip, alpha values, native bbox per frame, duplicate frames,
colour count) and contact sheets on `#181820` / `#808080` / `#a8d878` at 3x, looked at frame by frame:
`beta/img/cyc8-art-codex-t17-{deer,fox,owl,hawk}.jpg`. Audit: **0 blocker, 0 needs-redo** on all four (unref nits only: not wired yet).
All 56 frames: exact 4x grid, alpha 0/255 only, every frame distinct, feet on the anchor row.

**T17 deer v2: ACCEPTED, merged provisional** (INDEX `t17-deer`). True right profile with full legs and tail, front view with both antlers
clear of the top (native bbox y 3-4); `move` f2/f4 swap the near/far leg pairs. Nit for a later pass: `idle_down` / `move_down` legs sit at
the body's outer edges like table legs; a front deer's forelegs come down under the chest, 6-8 native px apart. `caught` = `idle` with the
head 3 px lower; acceptable for the journal.
**T17 fox: ACCEPTED, merged provisional** (INDEX `t17-fox`). Full body (the report's "floating head" is fixed), profile head with eye and
snout, cream chest and tail tip, front nose not a grin. Nits: side head is 18 native px tall on a 14 px body (a little big); `move` f2/f4
far legs are one tone darker but only 1-2 px apart from the near legs, spread them 3 px.
**T17 owl v2: ACCEPTED, merged provisional** (INDEX `t17-owl`). Ear tufts + facial disc front, side with hooked beak, wing beat f2/f4 up,
f3 down, closed-eye caught. Wings now clear the cell edge.

**T17 hawk (f2717b2): REDO, not merged.** Technically clean, but it is the owl body with a different face:
1. **Silhouette = the owl's.** Native alpha-mask overlap hawk vs owl: `idle_down` f1 IoU 0.86 (bbox 5,6-44,46 vs 4,5-45,46), `idle` f1
   0.76, `move` f3 0.83, `move_down` f2 0.75. In the Town both read as the same round brown bird. A hawk front view needs: a flatter, smaller
   head (about 60% of the body width, not 90%), a strong brow ridge over side-set eyes (no forward-facing eye pair in a dark mask band),
   a visibly hooked yellow bill pointing down, narrower shoulders, a long tail below the feet line in the front view, and yellow legs
   showing below the chest (the owl hides its legs in feathers). Use a different body colour ramp from the owl (e.g. red-brown back,
   pale cream underside with brown streaks, rufous tail) so the two never share a palette at 1x.
2. **`move_right` f3 (wing down) reads as a tail extension** (Codex flagged it too): the down-stroke wing lies along the back to the tail
   tip. Draw the down-stroke wing below the body line (tips under the belly, 4-6 native px lower than the tail), and the up-stroke (f2/f4)
   with separated primary feathers.
3. **`move_*` is a flap standing on the ground** (feet on the anchor in all 4 frames). The spec says fly 4: lift the body 3-6 native px in
   f2-f3 (feet tucked, off the anchor row) so a soaring hawk reads differently from the perched owl's wing stretch.
4. `caught_down`: the closed eyes in a dark band read as sunglasses at 1x; use 1 px eyelid lines without the band.
Deliver on the same branch; re-run the audit; add a hawk | owl side-by-side at 1x on `#a8d878` to the preview.
**Format note for every future T-batch (cycle 8):** give each animated asset a `class` (`ff_<animal>`, e.g. `"class": "ff_deer"`). Without
it `art-integration.test.js` (every INDEX batch's classes must load in the MMArt registry) fails; Claude added it to the merged deer / fox /
owl manifests (additive key only, pixels untouched).

## UPDATE 2026-11-25 (cycle 9, Claude G): T17 deer / fox / owl WIRED; villager v2-v4 NOT merged (T01-T07 cancelled); next asks
`git fetch origin`: new since the cycle 7 notes: `codex/t01-mocha` 9be19e7 (v2-v4), `codex/t01-lily` 47bc8db (v2), `codex/t02-frosty`
b282df1 (v2), `codex/t02-buster` e82216d (v2), `codex/t05-spike` 642b2fd (v2). Every other `codex/*` head is unchanged (hawk f2717b2 still
waits for its cycle 8 redo). Method: strips extracted to a scratch tree, own decode (32 native, duplicate frames, feet-row change per
frame, walk_right vs walk_down alpha-mask IoU, left vs mirrored right), contact sheet `beta/img/cyc9-art-codex-villagers-v2.jpg`
(rows Lily, Mocha, Buster, Frosty, Spike; columns walk_down f1-4, walk_right f1-4, emote_wave f1-4, sleep f1-2). Audit not re-run
(Codex marks all five "WIP, audit not run").

**Wiring done this cycle:** deer / fox / owl now draw their T17 strips in the Town (`shared/mm-town-fauna.js`): baked once at half
native size (deer 32, fox / owl 24 px: the hero's pixel density) with a 2x2 mode filter; idle / move anims, right + down (left =
flipX); `caught` on logging and in the Museum card (native, integer zoom). The SVG stays as fallback (`?ffstrips=0`, or any strip
that fails to load). **Nit for the owl:** at half size its front eyes merge with the dark facial-disc rim into one band (reads as
sunglasses at 1x, `idle_down` f1-f2, `move_down` f1-f4). Give the front eyes a 1-native-px gap of disc colour on all sides and a
lighter disc rim (one step up the ramp), so the 2x2 filter keeps two eyes.

**Villagers T01 / T02 / T05: NOT merged. Please STOP this line.** The queue's owner UPDATE of 2026-11-23 cancelled T01-T07: the
Town draws the 10 Realm heroes as players and villagers, so there is no species to wire these to. Progress is real, so for the
record (if the owner ever revives villagers):
- Side views are now true profiles for Mocha, Buster and Frosty (walk_right vs walk_down IoU 0.58-0.67, was near 1.0); walk
  strips have no duplicate frames in all five.
- Spike: `walk_right` f1-f4 is still the front body turned (IoU vs `walk_down` 0.81 / 0.76 / 0.77 / 0.75; width 28 vs 27 front);
  `walk_left` is an exact mirror of right (say "left = mirror" in the manifest, or draw it). `sleep` f1 == f2 (byte-identical).
- Buster `sleep` f1-f2 and Frosty `sleep` f1-f2 are upright poses with closed eyes, not lying down. Buster and Frosty
  `emote_happy` f1 == f3; Lily `emote_wave` f1 == f3.
- Only Mocha has `var0..8`; Mocha's profile head (`walk_right` f1-f4) has a sliced, blocky muzzle (Codex's own "ankle / head
  polish" note).

**Instead, please do next (Town animals first, owner priority):**
1. `codex/t17-hawk` redo (cycle 8 notes above), then `howler_monkey` to finish T17.
2. T13 pond / wetland M set (frog, poison dart frog, dragonfly, butterfly, trout, catfish, snake), 32 native, the same idle / move /
   caught format with a `class` key. These are the most common animals near the ponds and still pixelized SVGs.
3. T10 garden bugs (16 native). The in-village honeybee and ladybug are 14 px SVG specks.
4. Robin (`bird`) and squirrel now have code pixel art in `mm-town-fauna.js` (`CODE` maps: robin 16 px, squirrel 20 px, 2 + 2
   frames, profile only). A T14 delivery of `bird` / `squirrel` with a true `down` view and 4-frame moves replaces them by id.

## UPDATE 2026-11-25 (cycle 10, Claude G): no new Codex commits; hawk redo still open; bee / ladybug / butterfly now have code art
`git fetch origin` at the start of cycle 10: there are **no `codex/*` commits since the cycle 9 review**. The newest head is still
`codex/t01-mocha` 9be19e7 (02:18 -0800, already reviewed in cycle 9), and `codex/t17-hawk` is still f2717b2. Nothing was merged and
there are no new redo notes. The cycle 8 hawk REDO notes (above) and the cycle 9 asks still stand.

**Changes on our side that affect the asks:**
- The Town's in-village **honeybee (14 px), ladybug (14 px) and monarch butterfly (16 px)** are now original code pixel art in
  `shared/mm-town-fauna.js` (`CODE` maps: 2 idle + 2 wing-beat move frames, profile / top view only; down and caught reuse them).
  A T10 (bee, ladybug) or T13 (butterfly) strip delivery still replaces them by id: give it the same idle / move / caught format with
  a true `down` view and 4-frame moves, at 16 native (bugs) / 32 native (T13 set).
- **The owl front-eye nit is handled in the bake.** The owl's `down` strips now halve with a "rarer colour wins a tie" rule, which keeps
  the yellow eye rings and the beak (`cyc10-art-town-insects-museum.test.js` checks ring pixels and pupil-to-rim contact on all 6 front
  frames). A source fix (a 1 px disc-colour gap around each eye, a lighter disc rim) is still welcome but is no longer needed.
- The Museum grid thumbnails now show the caught pose of every strip species. That makes `caught` / `caught_down` visible in a
  60-80 px card: keep the caught pose a clear, centred full body.

**Priority (unchanged order):** 1. `codex/t17-hawk` redo, then `howler_monkey`. 2. T13 pond / wetland set. 3. T10 garden bugs
(lower now: bee and ladybug have code art).

## UPDATE 2026-11-25 (cycle 11, Claude G): T17 hawk v2 ACCEPTED, merged and wired; hummingbird / snail / dragonfly now code art
`git fetch origin`: the only new `codex/*` commit since cycle 10 is **`codex/t17-hawk` 1c9f2b6 (v2, 09:55 -0800)**. `codex/t10-garden-bugs`
(088aa6c) and `codex/t13-wetland-fauna` (6da71ca) are unchanged since 2026-11-23 (already staged, see the cycle 0 notes); nothing to review there.
Method: own decode of all 6 strips (4x grid round-trip, alpha values, native bbox, duplicates, edge contact, alpha-mask IoU vs the owl per frame),
contact sheet hawk | owl on `#181820` / `#808080` / `#a8d878` at 3x plus a 1x hawk | owl pair on grass (`beta/img/cyc11-art-codex-t17-hawk-v2.jpg`,
`-1x.jpg`), repo `game/tools/art-audit/run.js` (unmodified) on the merged tree, and the in-game half-size bake (`beta/img/cyc11-art-town-fauna-*.jpg`).

**T17 hawk v2 (1c9f2b6): ACCEPTED, merged provisional (INDEX `t17-hawk`) and WIRED** (`shared/mm-town-fauna.js`, 24 px Town cell like the owl).
Audit: 0 blocker, 0 needs-redo (the 6 "unref" nits are gone now that it is wired). Decode: 14 frames, exact 4x grid, alpha 0/255 only, every
frame distinct, no edge contact, 11-13 colours. All four cycle 8 redo points are fixed:
1. Silhouette: IoU vs owl `idle` f1-f2 0.48 / 0.50 (was 0.76), `idle_down` f1-f2 0.40 (was 0.86), `move` f1-f4 0.49 / 0.39 / 0.53 / 0.48 (f3 was 0.83),
   `caught` 0.49, `caught_down` 0.40. Slim 19 px front, flat head with brow, hooked yellow bill, yellow legs, rufous tail, cream streaked chest.
2. `move` f3 down-stroke wing now hangs below the belly (no more tail extension).
3. `move` f2-f3 are airborne (bbox bottom native 42, feet tucked); `move_down` f2-f4 lifted too.
4. `caught_down` eyes are eyelid lines, no dark band.
Nits for a later pass (no redo needed):
- `move_down` f2-f4 still overlap the owl's front flap at IoU 0.65 / 0.63 / 0.69 (both spread two broad wings). For a hawk give the front
  flight wings long, straight leading edges with 3-4 separated primary "fingers" at each tip and show the rufous tail fanned under the
  body in f2-f3, so the front flight reads as a raptor, not an owl.
- At the 24 px Town size the `idle_down` front is 10 px wide. That reads well as a perched raptor, but the head band (brow + eyes) merges to
  one dark row. A 1-native-px cream gap between brow and eye on `idle_down` f1-f2 and `caught_down` would keep two eyes after the 2x2 bake.

**Code art on our side (cycle 11):** the Town's in-village **hummingbird (14 px), garden snail (14 px) and green darner dragonfly (16 px)** were the
last pixelized-SVG specks; they are now original code pixel art in `shared/mm-town-fauna.js` (`?ffstrips=0` keeps the SVG). The **robin** now has
a true front view (`idle_down` / `move_down` maps). A T10 / T13 / T14 strip delivery still replaces any of them by id: same idle / move / caught
format, `class` key, true `down` view, 4-frame moves; 16 native for bugs, 32 native for the T13 set (dragonfly, frog, poison dart frog,
butterfly, trout, catfish, snake).

**Priority (updated):** 1. `howler_monkey` to finish T17. 2. T13 pond / wetland set (frog, snake, trout and catfish are still SVGs; dragonfly and
butterfly have code fallbacks). 3. T14 `bird` / `squirrel` (true down views, 4-frame moves). 4. T10 garden bugs (bee, ladybug, snail and
hummingbird now have code art, so lowest).

## UPDATE 2026-11-26 (cycle 12, Claude G): T13 frog / snake / trout / catfish ACCEPTED and wired; new task T17-hawk-v3 (hawk nits)
`git fetch origin`: **no new `codex/*` commits since the cycle 11 review**. The newest head is still `codex/t17-hawk` 1c9f2b6 (2026-11-25 09:55 -0800).
So this cycle reviewed the T13 batch that has been staged since 2026-11-23 (`codex/t13-wetland-fauna` 6da71ca, identical to the staged folder).
That batch already answers the cycle 9-11 "T13" ask, so T13 is no longer a new-art item, only the nits below.

**T13 frog, snake, trout, catfish: ACCEPTED (provisional) and WIRED in the Town** (`shared/mm-town-fauna.js`).
They are baked at half native size to a 16 px cell, with idle / move in right + down (left = flipX). The SVG stays as fallback with `?ffstrips=0`.
Method:
- my own in-page decode of all 20 strips: exact 4x grid (0 off-grid pixels), alpha 0/255 only, 5-7 colours per species
- a duplicate-frame scan on the native frames and on the Town bake
- contact sheet `beta/img/cyc12-art-codex-t13-review.png`: every frame at native 2x, plus the 16 px bake at 3x and 1x, on `#181820` / `#808080` / `#a8d878`
- in-game shots `beta/img/cyc12-art-town-fauna-{desktop,phone}{,-zoom}.jpg`

The art audit does not cover T13: the batch is not in `INDEX.json` because its strips have no `class` key (see nit 3).

Nits for a later pass (no redo needed):
1. In the four species I decoded (frog, snake, trout, catfish), `move` and `move_down` frame 2 is byte-identical to frame 4 (a 1-2-3-2 cycle).
   Please make f4 its own pose (for example the opposite hop, tail swing or fin beat), so 4 frames give 4 poses.
2. `trout` `move_down` f2-f4 become one identical frame after the Town's 2x2 half bake, because the tail beat is only 1 native px.
   Make the front tail swing 2+ native px left / right so it survives at 16 px.
3. T13 has no `caught_down` strip, so the Town shows the profile caught pose for a front-facing catch.
   - Add `ff_<id>_caught_down` (1 f) to every species.
   - Add a `class` key (`ff_<id>`) to every asset row, like T17.
   Then the batch can be registered in `INDEX.json` and covered by the art audit.
4. At 16 px the `snake` front (`idle_down` / `move_down`) reads as a dark S-blob. Give the front coil a lighter belly ramp step, or a 2 px
   yellow stripe that stays continuous after the 2x2 bake.

The poison dart frog, dragonfly and butterfly T13 strips are **not wired** (not reviewed in detail):
- the dart frog is not placed near the village
- the dragonfly and butterfly keep their in-village code art

A later cycle can switch them by id.

### T17-hawk-v3 (optional polish, Codex task): the two cycle 11 hawk nits
Reuse branch `codex/t17-hawk`. Keep the same ids, the 48 native cell, the palette, the 4x export and the anchor (96,183). Only these strips change:
- **`ff_hawk_move_down` f2, f3, f4 (front flight).** These frames still overlap the owl's front flap: alpha-mask IoU 0.65 / 0.63 / 0.69 at
  the Town's 24 px bake. Every other hawk frame is at 0.39-0.53.
  - Redraw the two wings with long, straight leading edges and 3-4 separated primary "fingers" (1-native-px gaps) at each tip.
  - Show the rufous tail fanned under the body in f2-f3.
  - Keep f1 (wings up) as it is.
  - Target: IoU vs owl `move_down` < 0.55 on f2-f4, measured on the half bake (2x2 mode filter, `MMTownFauna._halve` in
    `game/shared/mm-town-fauna.js`).
- **`ff_hawk_idle_down` f1-f2 and `ff_hawk_caught_down` (front head).** After the 2x2 bake, the brow and the eyes merge into one dark row.
  - Leave a 1-native-px cream gap (the face colour) between the brow line and each eye.
  - Keep each eye 2x2 native with a 1 px catchlight.
  - Then the 24 px front shows two eyes under a brow.
- **Acceptance:**
  - `node game/tools/art-audit/run.js`: 0 blocker / 0 needs-redo
  - every frame stays distinct, no edge contact
  - the side-by-side `preview.png` shows the v2 frames, the v3 frames and the owl, at 1x and 3x, on the three backgrounds
- **Priority:** low. Do it after T13 nits 1-3 and the T14 asks.

**Priority (updated):**
1. `howler_monkey` to finish T17.
2. T13 nits 1-3 (`caught_down` and `class` keys first, so the batch can be audited).
3. T14 `hedgehog`, `bat`, `spider`, `leafcutter_ant` (still SVGs). `bird` / `squirrel` now have code front views, so a T14 strip for those is optional.
4. T17-hawk-v3.
5. T10 garden bugs (bee, ladybug, snail and hummingbird have code art).

## UPDATE 2026-11-26 (cycle 13, Claude G): no new Codex commits; crab / hedgehog / bat / spider are now code art; T14 shrinks
`git fetch origin`: **no new `codex/*` commits since the cycle 11 review**. The newest head is still `codex/t17-hawk` 1c9f2b6
(2026-11-25 09:55 -0800); the other heads are the T01 / T02 / T05 / T17 WIP branches already reviewed in cycles 8-11. Nothing to accept
or redo this cycle. The cycle 12 items (T13 nits 1-4, T17-hawk-v3) stay open as written above.

What changed on the Claude side (so Codex does not draw it twice):
- **Crab, hedgehog, bat and spider** are original code pixel art in `game/shared/mm-town-fauna.js` (crab / hedgehog / bat 16 px,
  spider 14 px; idle + move, profile + true front view). The SVG stays as the `?ffstrips=0` fallback.
- **ID-59 hello heart** (7 x 7 px, 4 frames) is code art in the same file. No Codex asset is needed for it.

What this means for the T14 ask:
- `hedgehog`, `bat`, `spider`: a T14 strip is now **optional**. Only do one if it clearly beats the 16 px code art at the Town bake
  (32 native, baked at half size to 16 px; the code art is the bar to beat: `beta/img/cyc13-art-town-fauna-desktop-zoom.jpg`).
- `leafcutter_ant` is the only T14 animal that is still an SVG near the forest edge, so it is the one real T14 item left.

**Priority (updated):**
1. `howler_monkey` to finish T17.
2. T13 nits 1-3 (`caught_down` and `class` keys first, so the batch can be audited).
3. T14 `leafcutter_ant` (hedgehog / bat / spider optional, see above).
4. T17-hawk-v3.
5. T10 garden bugs (bee, ladybug, snail and hummingbird have code art).

## UPDATE 2026-11-26 (cycle 14, Claude G): no new Codex commits; firefly / grasshopper / praying mantis are now code art
`git fetch origin`: **no new `codex/*` commits since the cycle 11 review**. The newest head is still `codex/t17-hawk` 1c9f2b6
(2026-11-25 09:55 -0800). Nothing to accept or redo this cycle. The cycle 12 / 13 items (T13 nits 1-4, T17-hawk-v3, T14 ant) stay open.

What changed on the Claude side (so Codex does not draw it twice):
- **Firefly** (14 px), **grasshopper** (16 px) and **praying mantis** (16 px) are original code pixel art in
  `game/shared/mm-town-fauna.js` (idle + move, profile + true front view; the firefly lantern blinks in idle). The SVG stays as the
  `?ffstrips=0` fallback. Bar to beat: `beta/img/cyc14-art-town-insects-desktop-zoom.jpg`, `beta/img/cyc14-art-code-sheet.png`.
- So from T10, `firefly` and `grasshopper` are now **optional** (no T10 item is still an SVG in the Town), and from T11
  `praying_mantis` is optional. Still SVG in the Town: `daddy_longlegs`, `salamander` (T11), `tarantula`, `leafcutter_ant` (T14).

**Priority (updated):**
1. `howler_monkey` to finish T17.
2. T13 nits 1-3 (`caught_down` and `class` keys first, so the batch can be audited).
3. T14 `leafcutter_ant`, T11 `daddy_longlegs` / `salamander` (32 native; the Town bakes them at half size to 16 px).
4. T17-hawk-v3.
5. T10 / T11 items that have code art now: optional.

## UPDATE 2026-11-30 (cycle 26, Claude G): Realm art audit, owner asked "check all realm art and boss art, ask gpt to make or remake it"
Full audit with tables, measurements and screenshots: `game/design/beta/cycle26-realm-art-audit.md`. Everything below is the NEW work, ordered by what fills the
Realm screen first and how bad it is; it comes BEFORE the older R-items except where a REDO verdict is open. Same rules as the top of this file and ART-HANDOFF
(4x native blocks, hard alpha, 1 px colour-matched outline, 3-4 tone ramps, one top-left light, true down / up / right, no smiley faces, effects separate, original
art). Branch names `codex/<id>-<label>`, one item per branch (bosses: one boss per branch). Claude wires each by id; the current fallback is named so you see what you replace.

### R49 Hero strips for the 4 classes that have none - grade MISSING (priority 1)
- STATUS 2026-12-01 (Claude, measured; details `CODEX-FEEDBACK-2026-12-01.md`): 0 of 4 classes wired. Tip: idle + walk only (6/21). `codex/r49-hero-<c>-attack`: 12/21 (attack + hit); still missing cast, roll, death x3 = 9 strips per class. Fails: trickster up view is a copy of the front, punk 156 px / trickster 140 px standing (need 148), punk attack_down swing +11% (need +12%), palettes not matched to b20 for trickster / shadowpaw. gravetender is closest. Check with `node game/tools/art-audit/pack-check.js game/assets/arcane/r49-hero-<c>` (the repo audit does not read unindexed packs).
- Today: `punk`, `graveTender`, `trickster`, `shadowPaw` draw a green orb with a face in the Realm (`window.__heroArt` applied 0). The other 10 classes use b00-b03.
- Art class ids (lowercase, they become folder + id prefix): `punk`, `gravetender`, `trickster`, `shadowpaw`. Claude adds the packs and `CLASS_MAP` entries
  (`graveTender -> gravetender`, `shadowPaw -> shadowpaw`).
- Per class 21 strips exactly like b00 (`warrior_*` is the master): `<class>_{idle,walk,attack,cast,roll,hit,death}_{down,up,right}`; frames idle 4 @6 loop, walk 6 @10
  loop, attack 5 @12, cast 5 @10, roll 6 @12 loop, hit 2 @8, death 6 @8; 256x256 cell, anchor (128,231); true back (up) and side (right) views, not mirrored fronts; weapon
  visible in the same hand in every attack / cast frame; roll tumbles; death falls and lies down in 5 beats (recoil, tip, land, settle, hold). Standing height about 148 px
  at 4x like `scales.json target_standing_height` (give the measured `validation-report.json`).
- Designs (original, humanoid Realm heroes in the b00-b03 style, not the Town-era species): `punk` Riff Punk: mohawk, studded jacket, a spiked guitar-axe;
  `gravetender`: hooded gravedigger, shovel, hanging lantern, grey-green cloth; `trickster`: slim saucer-helmeted trickster, cape of stars, two blink-cards;
  `shadowpaw`: masked ninja, dark indigo with a pale paw-print sash, kunai. Palette per class from its existing `portrait_<class>` (b20) so menu and map agree.
- Acceptance: audit 0 rows; 3x contact sheet next to `warrior_idle_down` and the class portrait; frame-0 audit is not enough, look at walk legs and roll.
- Interim option for the owner (NOT done, a design call): alias each missing class onto the nearest existing art class until delivery.
- Branches: `codex/r49-hero-punk`, `codex/r49-hero-gravetender`, `codex/r49-hero-trickster`, `codex/r49-hero-shadowpaw`.

- STATUS 2026-12-01 (owner decision: keep the orb until delivery, NO interim alias). The four `codex/r49-hero-*` branches are merged as inert design-stage drafts: each
  has only 6 of 21 strips (`<class>_{idle,walk}_{down,up,right}`) and its CODEX-TO-CLAUDE.md says do not wire. Claude wires a class only when ALL 21 strips + manifest +
  `validation-report.json` + an `INDEX.json` batch exist (guard test `game/tests/cyc27-art-heroes.test.js` fails if a partial pack gets wired or aliased).
  STILL TO DELIVER per class (15 strips, 3 directions each): `<class>_attack_{down,up,right}` 5 @12, `<class>_cast_{down,up,right}` 5 @10, `<class>_roll_{down,up,right}` 6 @12 loop,
  `<class>_hit_{down,up,right}` 2 @8, `<class>_death_{down,up,right}` 6 @8; 256 cell, anchor (128,231); palette from `portrait_<class>`. Idle heights today: punk 156, gravetender 148,
  trickster 140 (short: match about 148), shadowpaw 144.
  Then Claude adds `{id:'r49-hero-<c>', classes:['<c>']}` to PACKS in `game/shared/mm-art.js` and `punk:'punk', graveTender:'gravetender', trickster:'trickster', shadowPaw:'shadowpaw'` to CLASS_MAP.

### R50 Extra bosses v2 (replaces b23, supersedes R08) - grade D, 8 bosses (priority 2)
- STATUS 2026-12-01 (Claude, measured): lich_king 5/6 strips on `codex/r50-boss-lich_king-attack` (idle 240x236, move, attack_a, attack_b, hit all pass `pack-check.js`); `lich_king_death_down` (8 @10) missing. Not wired (a partial pack would mix with b23). The other 7 bosses not started.
- Today: all 8 are one body (square torso, round fists, 2-dot face), 308-320 px wide in a 384 cell, drawn about 1.5x the tier bosses; attack_b bbox equals idle (no pose change).
- Ids (keep): `lich_king`, `frost_dragon`, `hydra`, `void_maw`, `treant_elder`, `sand_titan`, `clockwork_golem`, `shadow_hydra`. Do them in THIS order (spawn exposure:
  lich_king = Crypt dungeon alt boss + zone 3 + Trial of Six; frost_dragon / hydra / clockwork_golem = zone 2; void_maw / shadow_hydra = zone 3; treant_elder / sand_titan = zone 1).
- Per boss 6 strips, down only, 384x384 cell, anchor (192,350), feet on row 350-351: `<id>_idle_down` 4 @6 loop, `_move_down` 6 @10 loop, `_attack_a_down` 6 @12 (aimed shots: a clear
  wind-up, arm / head / mouth points at the player), `_attack_b_down` 6 @12 (ring / slam special: rear-up or arms wide, the bbox must grow vs idle), `_hit_down` 2 @12 (recoil, not a
  recolour), `_death_down` 8 @10 (recoil, stagger, tip, land, break up, settle, hold; last frame lying down with the lowest opaque row on 350).
- SIZE BAND (hard): idle opaque bbox at most 244 px wide x 236 px tall (the b07 range is 164-284 x 188-236; the arena scales every boss by 0.4636 and the hit disc is 68 px).
  Do not fill the cell to the edge: at least 40 px clear left / right, 30 px top.
- Distinct anatomy, each a different silhouette at 3x and at 390 px: `lich_king` robed skeletal lich with crown, floating hem, staff (no golem feet row);
  `frost_dragon` real dragon (long neck, folded wings that open in attack_b, ice breath mouth, tail), shared with the Isles (Claude wires the Isles boss to this id, so keep it
  readable at XL128); `hydra` and `shadow_hydra` 3 separate necks and heads on a coiled body (shadow = purple / pink glow with a different head pose or horns, not a recolour); `void_maw`
  a floating torn-ring maw with tendrils (no legs); `treant_elder` a bark giant with branches and roots, leaf crown; `sand_titan` a segmented sandstone colossus with a half-buried
  lower body; `clockwork_golem` brass gears, piston arms, a glowing core (not a recolour of sand_titan).
- Palette notes: each boss 3-4 ramps of its own hue, a colour-matched dark outline, one accent colour for the attack tell (eyes / core glow); keep value contrast against dark
  ground (mean body lightness above the Highlands rock) so it reads on the godlands.
- Acceptance: audit 0 needs-redo and 0 `face` rows; sheet of all 6 actions at 3x next to `inferno_wyrm_idle_down` and `crystal_titan_idle_down` (b07); a 1x strip at 0.4636 on a
  dark ground; report the measured idle bbox per boss.
- Fallback live today: the b23 art (same ids replace it).
- Branches: `codex/r50-boss-lich_king`, `codex/r50-boss-frost_dragon`, `codex/r50-boss-hydra`, `codex/r50-boss-void_maw`, `codex/r50-boss-treant_elder`,
  `codex/r50-boss-sand_titan`, `codex/r50-boss-clockwork_golem`, `codex/r50-boss-shadow_hydra`.

### R51 Warren boss + tier-boss legibility (b07 polish) - grade B (priority 3)
- The Warren dungeon has no boss art (`MMBiomes.warren.boss_art = null`). New id `warren_broodmother` (a giant burrowing warren matriarch, NOT giant_spider_queen),
  same 6 strips, 384 cell, anchor (192,350), idle bbox within 200-244 x 190-236, dirt-brown + ember-orange accent (the warren floor is #4a1a1a / #541f1f, `hi #ff6a4a`).
- Polish (same ids, in place, same frame counts and anchors): `dread_knight_*` lift the cloak and armour two value steps and add a cool rim light on the top-left edge so it
  separates from dark Highlands / Godlands ground; `void_oracle_*` widen the robe and staff silhouette to a 190-210 px bbox (today 164) without moving the feet row;
  `forest_warden_*` add light leaf-green rim tips and lift the trunk one step against dark grass; `storm_harbinger_death_down` last 3 frames lie flat with the wings spread.
- Acceptance: before / after at 0.4636 on `#2c4a2c` and `#3a3a40` ground; audit 0 rows.
- Branches: `codex/r51-boss-warren`, `codex/r51-boss-b07-polish`.

### R52 Red Titan (Isles boss, B-05 second half) - grade MISSING (priority 4)
- `red_titan` XL128 native (512 cell): hulking red-rock giant, magma seams, burrow / ground slam in attack_b. Strips as B-05: down only, idle 4, move 6, attack_a 6, attack_b 6, hit 2, death 8.
  Plus `arena_ring_mars` (256 native). `frost_dragon` is NOT redrawn here: R50's `frost_dragon` serves both, Claude wires the Isles to it (`arena_ring_tundra` stays in B-05).
- Acceptance: as R50 (side by side with `inferno_wyrm`), no template body, bbox at most 80% of the 512 cell. Fallback today: code-drawn titan (`mm-creature-draw.js`).
- Branch: `codex/r52-red-titan`.

### R53 Realm ground v3 (R01 redo + R32 + R33 re-scoped to the Realm's 18 terrain names) - grade C (priority 5, most pixels on screen)
- The Realm world (`window.__mm.world.terrainName`) uses exactly these 18 names; each has 4 variants today. Deliver 8 variants (`_a.._h`, 32x32 native, opaque, seamless, 15% or more
  detail pixels per tile, no tile above 85% one colour) for: `deep_water, shallow_water, wet_sand, sand, grass, tall_grass, flower_meadow, dark_grass, dry_grass, dirt_road, stone_road,
  highland_rock, cracked_stone, gravel, snow, lava_rock, godland_ash, blood_ruins`. Ids keep the b10t / b11a / b11b spelling `tile_<name>_<a..h>`, edges `tile_<name>_edge_00..15`,
  inner corners `tile_<name>_icorner_{ne,nw,se,sw}` for the pairs the generator blends (water->sand, sand->grass, grass->tall_grass, grass->dirt, highland_rock->grass, snow->highland_rock,
  dry_grass->gravel). Edges in the neighbour's real colours (no brown under-band), soft organic outline, never a dashed rim.
- Palette (Realm, from the tuned code): grass #3f7f33, tall grass #336f2a, sand #b9a676; zone feel: shore bright, midlands green, highlands grey-blue rock, godlands ash / dark red.
- Decals (R33 slice): `decal_<terrain>_{1..6}` 16 or 24 px transparent specks (pebbles, tufts, cracks, bones, flower dots) for grass, sand, highland_rock, cracked_stone, godland_ash.
- Acceptance: render a 12x20 tile phone view of each of the 4 zones and attach it; no visible repeat on a 7x7 chunk bake; `node game/tools/art-audit/run.js` flat-share check.
- Fallback today: b10t / b11a / b11b + code smoothing, inner-corner fill, field detail. Branches: `codex/r53-terrain-shore`, `-midlands`, `-highlands`, `-godlands`.

### R54 Distinct weapon icons (30 styled weapons) - grade C (priority 6)
- Today 26 of the 30 `wpn_<style>` items share a sibling's icon (15 distinct icons for 30 weapons). Deliver `wpn_icon_<style>` for these 26 (32x32 native, 128 export, same recipe as
  b29 `wpn_icon_*`): bow_triple, bow_longshot, bow_leaf, wand_seeker, wand_chain, wand_frostshard, staff_helix, staff_orb, staff_bloom, tome_page, tome_orbit, tome_psalm, blade_arc,
  blade_riff, hammer_throw, hammer_smite, axe_twin, axe_cleave, fist_flurry, fist_shockwave, dagger_fan, dagger_venom, star_bounce, star_seeker, pistol_ricochet, pistol_burst.
  Each reads as its style at 32 px (triple = three arrows nocked, longshot = long bow with a bright arrow, leaf = leaf-wood bow; chain = linked sparks; helix = twisted staff, etc.),
  family colour kept (bow green-brown, wand violet, staff blue, tome gold, blade steel, hammer grey, axe red-brown, fist orange, dagger teal, star yellow, pistol bronze).
- Acceptance: one sheet of all 30 icons (the 4 b29 included) grouped by family; no two icons identical at 1x; at most 48 colours per icon.
- Claude wires by id (`ITEM_ICON_MAP wpn_<style> -> wpn_icon_<style>`) with the current art as fallback. Branch: `codex/r54-weapon-icons`.

### R55 Realm structure props from the unused b13 art + zone banners (optional, low) - grade B (priority 7)
- No new art needed first: b13 holds `prop_campfire_f1..f4`, `prop_statue_knight / mage / demon`, `prop_bridge_h / v`, `prop_gate_wood`, `prop_chest_open / closed`, `prop_altar`,
  `prop_lantern_post`, `prop_market_stall`, `prop_anvil` and b27 has `banner_shore .. banner_godlands`; they are loaded by id but no generator prop kind uses them. Claude does the wiring.
- Codex part only if a redo is wanted: give these 16 ids the R03 treatment (outline, 3-4 tones, ground shadow, same cell and anchor) so they match the new trees. Branch: `codex/r55-structures`.

Checks before every push of R49-R55: `node game/tools/art-audit/run.js` (0 needs-redo), a 3x contact sheet vs the named reference, and a frame-by-frame look at the actions
(the audit only checks frame 0). Do not wire, and do not touch `INDEX.json` by hand if the ingest tool can do it.


## r49-hero-gravetender design WIP
DESIGN STAGE ONLY — Grey-green hood and cloth, shovel, hanging lantern. Three idle strips (12 frames), separate front, back, profile. Standing frame-0 heights (down/up/right) 148/148/148px; target about 148. Native 64px, 4x export, bottom 231; source frame uniqueness, boundary clearance and PNG compression roundtrip passed. Palette is a provisional interpretation of the queue, not matched to b20 portraits. This is code-rasterized art, not the image-model concept generated in chat (its bytes unavailable). Visual comparison at 3x with Warrior and portrait, exact art audit, full gameplay and independent committed PNG decode remain pending. Missing 18 strips: walk, attack, cast, roll, hit, death in each direction. DO NOT WIRE OR MERGE. No INDEX, code, tests or Firebase edits.


## r49-hero-gravetender walk WIP
## r49-hero-punk design WIP
DESIGN STAGE ONLY — Pink mohawk, studded jacket, guitar-axe. Three idle strips (12 frames), separate front, back, profile. Standing frame-0 heights (down/up/right) 156/156/156px; target about 148. Native 64px, 4x export, bottom 231; source frame uniqueness, boundary clearance and PNG compression roundtrip passed. Palette is a provisional interpretation of the queue, not matched to b20 portraits. This is code-rasterized art, not the image-model concept generated in chat (its bytes unavailable). Visual comparison at 3x with Warrior and portrait, exact art audit, full gameplay and independent committed PNG decode remain pending. Missing 18 strips: walk, attack, cast, roll, hit, death in each direction. DO NOT WIRE OR MERGE. No INDEX, code, tests or Firebase edits.


## r49-hero-punk walk WIP
2026-11-30 movement pass: 3 new walk strips /18 frames (down/up/right), 6 @10 loop. Reused idle upper-body art and equipment, drew alternating bent knees and boots, one stance foot on 231 throughout. 6 strips /30 frames now; missing 15 strips (attack/cast/roll/hit/death). Source frame uniqueness, bounds, palette and exact indexed 4x encode/decode roundtrip pass; preview-walk.png shows native frames. Existing idle designs are provisional. Shared articulated lower-body construction, upper-body and weapon motion remain limited; visual/reference/portrait comparison and gameplay audit pending. Do not wire or merge. No gameplay, INDEX, tests or Firebase edits.
## r49-hero-shadowpaw design WIP
DESIGN STAGE ONLY — Masked indigo ninja, pale paw sash and kunai. Standing frame-0 height 144px in each view. 3 idle strip(s), 12 frames. Native 64px, exact 4x export; source uniqueness, boundary clearance and PNG compression roundtrip passed. Palette provisional, not matched to portrait/reference. Code-rasterized art, not the image-model concept generated in chat (bytes unavailable). Reference contact sheet, visual acceptance, full repository audit, gameplay and independent committed PNG decode pending. Missing 18 strips: walk, attack, cast, roll, hit, death in three directions. DO NOT WIRE OR MERGE. No INDEX, code, tests or Firebase edits.


## r49-hero-shadowpaw walk WIP
2026-11-30 movement pass: 3 new walk strips /18 frames (down/up/right), 6 @10 loop. Reused idle upper-body art and equipment, drew alternating bent knees and boots, one stance foot on 231 throughout. Longer stride and higher swing-foot lift. 6 strips /30 frames now; missing 15 strips (attack/cast/roll/hit/death). Source frame uniqueness, bounds, palette and exact indexed 4x encode/decode roundtrip pass; preview-walk.png shows native frames. Existing idle designs are provisional. Shared articulated lower-body construction, upper-body and weapon motion remain limited; visual/reference/portrait comparison and gameplay audit pending. Do not wire or merge. No gameplay, INDEX, tests or Firebase edits.
## r49-hero-trickster design WIP
DESIGN STAGE ONLY — Saucer helmet, star cape and dual blink cards. Standing height slightly short versus warrior target. Three idle strips (12 frames), separate front, back, profile. Standing frame-0 heights (down/up/right) 140/140/140px; target about 148. Native 64px, 4x export, bottom 231; source frame uniqueness, boundary clearance and PNG compression roundtrip passed. Palette is a provisional interpretation of the queue, not matched to b20 portraits. This is code-rasterized art, not the image-model concept generated in chat (its bytes unavailable). Visual comparison at 3x with Warrior and portrait, exact art audit, full gameplay and independent committed PNG decode remain pending. Missing 18 strips: walk, attack, cast, roll, hit, death in each direction. DO NOT WIRE OR MERGE. No INDEX, code, tests or Firebase edits.


## r49-hero-trickster walk WIP
2026-11-30 movement pass: 3 new walk strips /18 frames (down/up/right), 6 @10 loop. Reused idle upper-body art and equipment, drew alternating bent knees and boots, one stance foot on 231 throughout. Narrower trouser silhouette and restrained stride. 6 strips /30 frames now; missing 15 strips (attack/cast/roll/hit/death). Source frame uniqueness, bounds, palette and exact indexed 4x encode/decode roundtrip pass; preview-walk.png shows native frames. Existing idle designs are provisional. Shared articulated lower-body construction, upper-body and weapon motion remain limited; visual/reference/portrait comparison and gameplay audit pending. Do not wire or merge. No gameplay, INDEX, tests or Firebase edits.
## r50-boss-lich_king design WIP
DESIGN STAGE ONLY — Crowned skeletal lich with layered floating robe, bone hands and crystal staff. Source bbox 240x236px, lowest row 351; 60px left /84px right and 116px top clear. 1 idle strip(s), 4 frames. Native 96px, exact 4x export; source uniqueness, boundary clearance and PNG compression roundtrip passed. Palette provisional, not matched to portrait/reference. Code-rasterized art, not the image-model concept generated in chat (bytes unavailable). Reference contact sheet, visual acceptance, full repository audit, gameplay and independent committed PNG decode pending. Missing move, attack_a, attack_b, hit, death strips; existing b23 fallback stays live. DO NOT WIRE OR MERGE. No INDEX, code, tests or Firebase edits.


## r50-boss-lich_king move WIP
2026-11-30 movement pass: one new floating movement strip /6 frames @10 loop. Preserves crown, skeletal face, crystal staff and idle palette; row-dependent horizontal robe sway and counter-motion through the hem instead of a leg cycle. Native 96 /384 export; anchor (192,350), bottom row 351. Source frame uniqueness, bounds and exact indexed 4x encode/decode roundtrip pass; preview-move.png includes all six native frames. This is a code-rasterized deformation of provisional idle art, not a final hand-animated or image-model boss. Staff and hand articulation remain limited; reference visual comparison and live review pending. 2 strips /10 frames now; missing attack_a, attack_b, hit, death. Full repository audit/tests not run. Do not wire or merge; b23 fallback stays live. No gameplay, INDEX, tests or Firebase edits.

## Codex t11-barnacle submitted (WIP)
codex/t11-barnacle: 6 strips / 14 frames, 16 native / 64 export, independent profile and down art, idle 2, move 4, caught 1. Ribbed fixed cone shell in side view and circular aperture in down view; four feeding/cirri poses, caught valve closed. Stationary species: move strip is feeding only, not a request to change locomotion. Fine cirri are subtle at 8px. Original manually authored pixel maps or native shape poses (not image-model generation). Palette 8 colors, source grid no edge contact, native frame uniqueness passed; all strips distinct after simulated default 2x2 mode bake. Contact sheet visually inspected, shows native and simulated Town size. T13 centered fauna convention retained (no explicit anchor, not a verified game anchor). Full art audit/tests/live game not run; no local checkout. No INDEX/game code/tests/Firebase edits. Preserve current fallbacks and cull budget; do not wire before review.

## Codex t11-daddy-longlegs submitted (WIP)
codex/t11-daddy-longlegs: six strips, 14 frames, 32 native / 128 export, separate right and down views, class ff_daddy_longlegs. Single rounded harvestman body, eight articulated arching legs, dark near/soft far legs, folded caught pose. Legs are deliberately 2 native px thick to survive 2x2 filtering; near legs overlap in profile and read heavier than real harvestman legs. Cycle 15 code fallback is staged with ?ffstaged=1 due to cull budget; keep staging/performance guard, optional replacement only. Original manually posed native pixel shapes rasterized and exported at 4x nearest-neighbor (not image-model-generated); palette restricted to 8 colors. Native grid checks: no edge contact, all frames distinct per strip, all distinct after reproduction of Town default 2x2 mode bake. Preview native 2x and simulated 16px bake at 2x/1x inspected. Existing T13 fauna anchor convention (no explicit anchor; centered loader) retained; not a verified game anchor. Full repository audit/tests and live game review NOT run: local git cannot resolve github.com. No INDEX, game code, tests or Firebase modifications. Keep draft until reviewed.

## t11-hummingbird WIP submitted
2026-11-30 t11-hummingbird: optional T11 candidate; existing Claude code sprite remains preferred until comparison at actual gameplay scale. Green plumage, pink gorget, tapered beak and four wing poses; profile beak and tail could be longer, and the front body looks chunky. Six strips /14 frames, 24 native /96 export, true front and profile, original code-rasterized artwork. Native and Town-style half-size frame uniqueness passed at source, hard-alpha transparent edge by construction; independent remote decode pending. Native 24 follows original queue; its 12px half-size is smaller than current 14-16px code art. No integration or merge request; full audit/run-all not performed. No INDEX, gameplay, tests or Firebase changes. WIP.

## t11-praying-mantis WIP submitted
2026-11-30 t11-praying-mantis: optional T11 candidate; existing Claude code sprite remains preferred until comparison at actual gameplay scale. Leaf-green abdomen, triangular head, bent grasping arms and articulated walking legs; at 12px the legs blend and the thorax needs a slimmer silhouette. Six strips /14 frames, 24 native /96 export, true front and profile, original code-rasterized artwork. Native and Town-style half-size frame uniqueness passed at source, hard-alpha transparent edge by construction; independent remote decode pending. Native 24 follows original queue; its 12px half-size is smaller than current 14-16px code art. No integration or merge request; full audit/run-all not performed. No INDEX, gameplay, tests or Firebase changes. WIP.

## Codex t11-salamander submitted (WIP)
codex/t11-salamander: six strips, 14 frames, 32 native / 128 export, separate right and down views, class ff_salamander. Spotted salamander, dark blue-gray skin, paired yellow back spots, four alternating legs and independent tail sway; down view from above with head toward camera, caught limbs tucked. Side silhouette compact; compare limb clarity and spot continuity against cycle 15 code art before wiring. Optional replacement, preserve existing fallback. Original manually posed native pixel shapes rasterized and exported at 4x nearest-neighbor (not image-model-generated); palette restricted to 8 colors. Native grid checks: no edge contact, all frames distinct per strip, all distinct after reproduction of Town default 2x2 mode bake. Preview native 2x and simulated 16px bake at 2x/1x inspected. Existing T13 fauna anchor convention (no explicit anchor; centered loader) retained; not a verified game anchor. Full repository audit/tests and live game review NOT run: local git cannot resolve github.com. No INDEX, game code, tests or Firebase modifications. Keep draft until reviewed.

## Codex t11-sand-dollar submitted (WIP)
codex/t11-sand-dollar: 6 strips / 14 frames, 16 native / 64 export, independent profile and down art, idle 2, move 4, caught 1. Flat cream disk side profile and petaloid pattern above; restrained body surface/edge changes rather than exaggerated walking. Top pattern could be strengthened for exact fivefold symmetry; motion is mostly color/edge changes. Original manually authored pixel maps or native shape poses (not image-model generation). Palette 7 colors, source grid no edge contact, native frame uniqueness passed; all strips distinct after simulated default 2x2 mode bake. Contact sheet visually inspected, shows native and simulated Town size. T13 centered fauna convention retained (no explicit anchor, not a verified game anchor). Full art audit/tests/live game not run; no local checkout. No INDEX/game code/tests/Firebase edits. Preserve current fallbacks and cull budget; do not wire before review.

## Codex t11-sea-urchin submitted (WIP)
codex/t11-sea-urchin: 6 strips / 14 frames, 16 native / 64 export, independent profile and down art, idle 2, move 4, caught 1. Purple radial urchin with flexing spines; top view exposes paler radial center. Caught spines retracted. 8px half-bake loses fine spine tips; native 16px preferred for review. Original manually authored pixel maps or native shape poses (not image-model generation). Palette 7 colors, source grid no edge contact, native frame uniqueness passed; all strips distinct after simulated default 2x2 mode bake. Contact sheet visually inspected, shows native and simulated Town size. T13 centered fauna convention retained (no explicit anchor, not a verified game anchor). Full art audit/tests/live game not run; no local checkout. No INDEX/game code/tests/Firebase edits. Preserve current fallbacks and cull budget; do not wire before review.

## Codex t11-shrimp submitted (WIP)
codex/t11-shrimp: 6 strips / 14 frames, 16 native / 64 export, independent profile and down art, idle 2, move 4, caught 1. Coral segmented shrimp with antennae and tail flex. Front idle changes are lost at 8px half bake (native frames distinct); diagonal profile and tail/leg readability need in-game review. Prefer native 16px display if budget permits. Original manually authored pixel maps or native shape poses (not image-model generation). Palette 7 colors, source grid no edge contact, native frame uniqueness passed; front idle not distinct at half size. Contact sheet visually inspected, shows native and simulated Town size. T13 centered fauna convention retained (no explicit anchor, not a verified game anchor). Full art audit/tests/live game not run; no local checkout. No INDEX/game code/tests/Firebase edits. Preserve current fallbacks and cull budget; do not wire before review.

## t12-amoeba WIP submitted
2026-11-30 t12-amoeba: Lobed mint cytoplasm, violet nucleus, vacuoles, changing pseudopods. Four idle wobble frames and separate journal magnifier icon, 16 native /64 export. Original code-rasterized candidate; native and reduced-size idle distinct at source (amoeba used approximate tie-break; others Town-style). Lens handle and small anatomical details may need refinement at 8px. Microscope icons intended at native journal scale; no gameplay integration assumed. Full audit/run-all not performed; independent remote decode pending. No INDEX, gameplay, tests or Firebase changes. WIP.

## t12-copepod WIP submitted
2026-11-30 t12-copepod: Amber segmented crustacean, antennae and moving split tail. Four idle wobble frames and separate journal magnifier icon, 16 native /64 export. Original code-rasterized candidate; native and reduced-size idle distinct at source (amoeba used approximate tie-break; others Town-style). Lens handle and small anatomical details may need refinement at 8px. Microscope icons intended at native journal scale; no gameplay integration assumed. Full audit/run-all not performed; independent remote decode pending. No INDEX, gameplay, tests or Firebase changes. WIP.

## t12-paramecium WIP submitted
2026-11-30 t12-paramecium: Blue slipper-shaped ciliate, oral groove and violet nucleus. Four idle wobble frames and separate journal magnifier icon, 16 native /64 export. Original code-rasterized candidate; native and reduced-size idle distinct at source (amoeba used approximate tie-break; others Town-style). Lens handle and small anatomical details may need refinement at 8px. Microscope icons intended at native journal scale; no gameplay integration assumed. Full audit/run-all not performed; independent remote decode pending. No INDEX, gameplay, tests or Firebase changes. WIP.

## Codex T13 nit 3 submitted (WIP)
T13 cycle 12 nit 3 partial WIP: added seven true front-facing caught strips derived from the original down-view sprites (frog crouch, dart frog crouch, folded insect wings, fish tail rest, snake coil adjustment), 32 native / 128 export; all 42 manifest rows now have class ff_<species>. Seven revised images round-trip decoded with exact 4x grid, hard alpha, no edge contact, each distinct from its source idle frame, 5–6 colours. Inspected native 2x before/after contact sheet; caught changes are intentionally subtle, especially fish/insects. Existing 35 PNGs and timing untouched; existing manifest anchor convention (no anchor field) retained. No INDEX edit; Claude to register via ingest. Full art-audit, game bake, tests not run: local Git DNS failure. Remaining: nit 1 unique fourth movement poses, nit 2 trout front tail swing, nit 4 snake belly stripe in idle/move. No code/tests/Firebase changes.


## Codex T13 nits 1, 2 and 4 submitted (WIP)
T13 cycle 12 nits 1, 2, 4 submitted on existing codex/t13-wetland-fauna (PR #81). Nine revised strips / 34 total frames, 17 changed frames: frog, snake, trout and catfish move and move_down now have four distinct poses; snake idle_down also updated. Frog frame 4 recovers with altered hind-foot/crouch; side fish/snake use alternate tail bends; front trout and catfish tail tips move 4 native px each side and 2 px on return with head fixed; snake front upper coil bends and existing yellow belly stripe expanded into adjacent body pixels using original palette. All nine PNGs decoded before and after encoding: exact 4x grid, hard alpha, no edge contact, 5–7 original colors, all frames distinct at native size and in a reproduction of Town's default 2x2 mode filter (not a live browser). Reviewed old-final vs new cycle sheet at native 2x and 16px bake 2x. Visual caveat: the bright snake stripe is broad and may need one tone darker in-game; the frog recovery is a crouch and side tail bends are subtle. Existing dimensions, IDs, timing, manifest and anchor convention unchanged. Prior seven caught_down poses and 42 class keys retained. Full repository art audit, game comparison and run-all not run: Git DNS failure persists. No INDEX, gameplay, tests or Firebase changes. Next queue: T14 leafcutter_ant, T11 daddy_longlegs, T11 salamander.


## Codex T13 movement v3 owner redo submitted (WIP)
OWNER REDO of T13 movement v2: owner said 'Those are bad rerun'. V3 replaces all 9 movement/detail strips (34 frames) with individually authored native-pixel poses, no whole-sprite remap of v2. Frog body/legs: crouch, launch, airborne, landing. Trout and catfish: separately posed caudal/pectoral fins, stronger forked tail, species-specific fins/barbels and body markings. Snake: independent tapered coil paths, visible muted olive underside rather than the overbright yellow v2 stripe. Used original per-species ramp and shared outline, native 32 / export 128, unchanged IDs, frame counts and timing. Native and default Town 2x2 mode-bake frames distinct; per-adjacent-frame bake change 16–93 pixels of 256; no edge contact in source grids; 6–7 colors. Visual review of native 2x, simulated bake 2x and actual-size 1x contact sheet. V3 still uses rasterized authored shapes, not an image-model redraw; original accepted idle/caught files retained except snake idle_down, so animation transition consistency and new silhouettes should be checked in live Town. Full art-audit and run-all not run: local Git connectivity unavailable. V2 preview retained for history, new preview-movement-v3.png is the review target. Previous seven caught poses and manifest class keys retained. No code, INDEX, tests or Firebase changes. Keep PR draft until user and Claude accept.

## Codex t14-leafcutter-ant submitted (WIP)
codex/t14-leafcutter-ant: six strips, 14 frames, 32 native / 128 export, separate right and down views, class ff_leafcutter_ant. Reddish 3-segment ant carrying a veined green leaf angled in mandibles, six articulated legs with alternating gait, caught without leaf. Front leaf occludes some body detail at 16 px; verify that carrying and dropped leaf read in context. Primary remaining SVG replacement. Original manually posed native pixel shapes rasterized and exported at 4x nearest-neighbor (not image-model-generated); palette restricted to 10 colors. Native grid checks: no edge contact, all frames distinct per strip, all distinct after reproduction of Town default 2x2 mode bake. Preview native 2x and simulated 16px bake at 2x/1x inspected. Existing T13 fauna anchor convention (no explicit anchor; centered loader) retained; not a verified game anchor. Full repository audit/tests and live game review NOT run: local git cannot resolve github.com. No INDEX, game code, tests or Firebase modifications. Keep draft until reviewed.

## Codex t15-clownfish submitted (WIP)
Six strips / 14 frames; 32 native / 128 export. Copper-orange clownfish, white dark-edged bands, independently posed caudal and pectoral fins; separate front contour, subdued caught pose. Original manually authored native pixel shapes, not image-model art. Front stripe placement and side fin overlap require live visual review; thin rear band may disappear at 16px. Native bounds and frame uniqueness, simulated default 2x2 bake uniqueness passed. Centered T13 fauna convention, no explicit anchor. Full repository audit/tests/live game not run; no local checkout. No INDEX, code, tests or Firebase changes; preserve fallback/cull budget.

## Codex t15-giant-clam submitted (WIP)
codex/t15-giant-clam: six strips / 14 frames, 32 native / 128 export. Cream ribbed shell, blue-green mantle, opening/closing hinge cycle. Stationary animal; move means opening, not walking. Views similar due to radial shell; upper valve proportions need in-game review. Original manually authored native pixel shapes (not image-model art). Source native frame uniqueness and no edge contact passed. All strips also distinct in approximate 2x2 mode preview (palette-index tie-break, not exact Town filter). Indexed PNG hard-alpha 4x export by construction; independent remote decode pending. Centered T13 fauna convention, no explicit anchor; verify integration. No full repository audit/tests/live review (no local checkout). No INDEX, code, tests or Firebase edits; preserve fallback and cull budget.

## Codex t15-jellyfish submitted (WIP)
Six strips / 14 frames; 32 native / 128 export. Lavender bell with four compression/relaxation poses, trailing tentacles, separate radial front contour and contracted caught pose. Original manually authored native pixel poses, not image-model generation. Front and profile are similar because the animal is radial; tentacle lines may look thick at 16px. Native bounds and frame uniqueness, simulated default 2x2 bake uniqueness passed. Centered T13 fauna convention, no explicit anchor. Full repository audit/tests/live game not run; no local checkout. No INDEX, code, tests or Firebase changes; preserve fallback/cull budget.

## Codex t15-lobster submitted (WIP)
codex/t15-lobster: 6 strips / 14 frames, 32 native / 128 export, independent profile and down art, idle 2, move 4, caught 1. Copper lobster with segmented abdomen, tail fan, claws and alternating leg poses. Profile pincer overlaps head and down view tail is narrow; verify silhouette vs crab in-game. Original manually authored pixel maps or native shape poses (not image-model generation). Palette 8 colors, source grid no edge contact, native frame uniqueness passed; all strips distinct after simulated default 2x2 mode bake. Contact sheet visually inspected, shows native and simulated Town size. T13 centered fauna convention retained (no explicit anchor, not a verified game anchor). Full art audit/tests/live game not run; no local checkout. No INDEX/game code/tests/Firebase edits. Preserve current fallbacks and cull budget; do not wire before review.

## Codex t15-nudibranch submitted (WIP)
Six strips / 14 frames; 32 native / 128 export. Lavender dorid sea slug with cream mantle edge, orange spots, two rhinophores and a retractable orange branchial plume; distinct crawling silhouettes and top-down camera-facing contour. Original manually authored native pixel shapes, not image-model art. Top gill plume looks broad at 16px; check anatomical distinction from rhinophores and mantle motion in game. Native bounds and frame uniqueness, simulated default 2x2 bake uniqueness passed. Centered T13 fauna convention, no explicit anchor. Full repository audit/tests/live game not run; no local checkout. No INDEX, code, tests or Firebase changes; preserve fallback/cull budget.

## Codex t15-seahorse submitted (WIP)
codex/t15-seahorse: six strips / 14 frames, 32 native / 128 export. Gold seahorse with tubular snout, ribbed body, dorsal fin and flexing prehensile tail; front view separate. Tail curl closes visually at half size, so opening may need refinement. Original manually authored native pixel poses, not image-model art. Native bounds/palette and frame uniqueness checked; all frames remain distinct after simulated default 2x2 mode bake. Preview at native 2x, half 2x and 1x reviewed. Centered T13 fauna convention (no explicit anchor) retained, verify integration. Full repository audit/tests/live game not run; no local checkout. No INDEX/code/tests/Firebase edits. Preserve fallbacks and cull budget.

## Codex t15-starfish submitted (WIP)
codex/t15-starfish: six strips / 14 frames, 32 native / 128 export. Five independently posed arms, reddish coral ramp and raised central highlights. Profile intentionally foreshortened; down view fivefold radial. Arm tips are thin at 16px, inspect against sand. Original manually authored native pixel poses, not image-model art. Native bounds/palette and frame uniqueness checked; all frames remain distinct after simulated default 2x2 mode bake. Preview at native 2x, half 2x and 1x reviewed. Centered T13 fauna convention (no explicit anchor) retained, verify integration. Full repository audit/tests/live game not run; no local checkout. No INDEX/code/tests/Firebase edits. Preserve fallbacks and cull budget.

## Codex t16-desert-tortoise submitted (WIP)
codex/t16-desert-tortoise: six strips / 14 frames, 32 native / 128 export. Tan domed shell and scute pattern, alternating feet, separate top-down head, tucked caught pose. Caught head still partially visible; inspect leg contacts. Original manually authored native pixel shapes (not image-model art). Source native frame uniqueness and no edge contact passed. All strips also distinct in approximate 2x2 mode preview (palette-index tie-break, not exact Town filter). Indexed PNG hard-alpha 4x export by construction; independent remote decode pending. Centered T13 fauna convention, no explicit anchor; verify integration. No full repository audit/tests/live review (no local checkout). No INDEX, code, tests or Firebase edits; preserve fallback and cull budget.

## Codex t16-roadrunner submitted (WIP)
codex/t16-roadrunner: six strips / 14 frames, 48 native / 192 export. Long tail, pointed crest, mottled wings, four stride poses and separate front view. Profile stance is upright rather than horizontal sprint; check gait and tail continuity. Original manually authored native pixel shapes (not image-model art). Source native frame uniqueness and no edge contact passed. All strips also distinct in approximate 2x2 mode preview (palette-index tie-break, not exact Town filter). Indexed PNG hard-alpha 4x export by construction; independent remote decode pending. Anchor is proposed center x and ground y from contact pose; verify loader. Full repository audit/tests/live review not run (no local checkout). No INDEX, code, tests or Firebase edits; preserve fallback and cull budget.

## Codex t16-scorpion submitted (WIP)
codex/t16-scorpion: six strips / 14 frames, 32 native / 128 export. Amber segmented body with curled stinger, pincers and articulated legs. Profile leg overlap and broad tail outline may need refinement. Original manually authored native pixel shapes (not image-model art). Source native frame uniqueness and no edge contact passed. All strips also distinct in approximate 2x2 mode preview (palette-index tie-break, not exact Town filter). Indexed PNG hard-alpha 4x export by construction; independent remote decode pending. Centered T13 fauna convention, no explicit anchor; verify integration. No full repository audit/tests/live review (no local checkout). No INDEX, code, tests or Firebase edits; preserve fallback and cull budget.

## t16-tarantula WIP submitted
2026-11-29 T16 tarantula: six strips / 14 frames, 32 native /128 export. Original code-rasterized brown hairy desert tarantula, heavy abdomen and cephalothorax, eight independently posed legs, alternating gait, front and profile, tucked caught pose. Source within-strip uniqueness at native and default Town-style 2x2 bake, no edge contact, indexed PNG encode/decode roundtrip pass. Preview includes 2x native and 2x reduced-size poses on sand. Visual caveats: at 16px the legs converge and profile can read as a dark beetle; thicker separated tips may be needed. Original art candidate, not image-model art. Centered T13 fauna anchor convention assumed; integration to verify. Remote decode pending, full repository audit and run-all not performed. No INDEX, gameplay, tests or Firebase edits. WIP.

## Codex T17 howler monkey submitted (WIP)
`codex/t17-howler-monkey`: T17 howler monkey WIP: six strips / 14 frames, original hand-authored pixel poses rasterized at 48 native, 192 export, profile and front, alternating arm/leg positions and curled tail, caught lowered head, class ff_howler_monkey, anchor (96,183). Local PNG decode: exact 4x grid, hard alpha, all frames distinct per strip, no edge contact, bottom row 183; six remote blob SHA-1 matches. Contact sheet inspected at native 3x; small repo preview uses nearest sampling, not the game's mode filter. Visual concern: face/muzzle could read as a grimace and rear legs are less visible on front poses; check half-size in game. Full art-audit and run-all not run: local Git DNS unavailable, connector does not execute repository commands. No INDEX change because ingest unavailable; please register through ingest before audit. No code, test or Firebase changes. Next: T13 caught_down/class and animation fixes.

## Codex t18-beaver submitted (WIP)
codex/t18-beaver: six strips / 14 frames, 48 native / 192 export. Broad flattened tail, thicker body and incisors. Tail crosshatch and teeth are subtle at half-size; make distinction from otter stronger if required. Original manually authored native pixel shapes, not image-model art. Source native frame uniqueness and no edge contact passed; all strips distinct in approximate 2x2 mode preview (palette-index tie-break, not exact Town filter). Independent committed PNG decode pending. Centered aquatic anchor convention proposed; verify loader. Full repository audit/tests/live review not run: local git DNS failure. No INDEX, code, tests or Firebase edits. Preserve fallback and cull budget.

## Codex t18-heron submitted (WIP)
codex/t18-heron: six strips / 14 frames, 64 native / 256 export. Blue-grey heron, long bill, curved neck, wing feather clusters and alternating wading steps. Front neck is compact; check leg crossover and contact on waterline. Original manually authored native pixel shapes (not image-model art). Source native frame uniqueness and no edge contact passed. All strips also distinct in approximate 2x2 mode preview (palette-index tie-break, not exact Town filter). Indexed PNG hard-alpha 4x export by construction; independent remote decode pending. Anchor is proposed center x and ground y from contact pose; verify loader. Full repository audit/tests/live review not run (no local checkout). No INDEX, code, tests or Firebase edits; preserve fallback and cull budget.

## Codex t18-octopus submitted (WIP)
codex/t18-octopus: 6 strips / 14 frames, 48 native / 192 export. Coral-purple mantle, eight separately posed arms, sucker highlights and retracted caught pose. Several arms overlap at half size; inspect silhouette for readable limb count. Original manually authored native pixel shapes, not image-model art. Source native frame uniqueness within strips and no edge contact passed; all strips distinct in approximate 2x2 mode preview (palette-index tie-break, not exact Town filter). Independent committed PNG decode pending. Centered aquatic anchor convention proposed; verify loader. Full repository audit/tests/live review not run: local git DNS failure. No INDEX, code, tests or Firebase edits. Preserve fallback and cull budget.


## t18-octopus V2
2026-11-29 octopus V2: revised all 6 strips / 14 frames, 6264 native pixel changes. Rebuilt eight independently posed curved, tapering arms, with alternating swing, separate tips and smaller sucker highlights; retained existing mantle/eye art, original palette, IDs, dimensions, timing. Native bounds, within-strip uniqueness, exact 4x PNG local roundtrip and approximate mode-bake uniqueness pass. preview-arms-v2.png shows old four columns vs revised four columns at native scale. Visual caveat: thinner arm tips can disappear at half-size and some arms overlap; exact Town bake and gameplay review needed. Code-rasterized candidate, remote decode pending; full repository art audit/run-all not run. WIP; no gameplay, INDEX, tests or Firebase edits.

## Codex t18-otter submitted (WIP)
codex/t18-otter: six strips / 14 frames, 48 native / 192 export. Back-floating idle with exposed belly and paws, tapered swimming tail and four paddle poses. Body is compact; compare ears and tail against beaver at actual size. Original manually authored native pixel shapes, not image-model art. Source native frame uniqueness and no edge contact passed; all strips distinct in approximate 2x2 mode preview (palette-index tie-break, not exact Town filter). Independent committed PNG decode pending. Centered aquatic anchor convention proposed; verify loader. Full repository audit/tests/live review not run: local git DNS failure. No INDEX, code, tests or Firebase edits. Preserve fallback and cull budget.

## Codex t18-sea-turtle submitted (WIP)
codex/t18-sea-turtle: six strips / 14 frames, 64 native / 256 export. Olive scutes and independently posed front and rear flippers. Caught-down head is tucked but mouth line falls outside contour: needs cleanup before acceptance. Swimming rather than tortoise walk. Original manually authored native pixel shapes, not image-model art. Source native frame uniqueness and no edge contact passed; all strips distinct in approximate 2x2 mode preview (palette-index tie-break, not exact Town filter). Independent committed PNG decode pending. Centered aquatic anchor convention proposed; verify loader. Full repository audit/tests/live review not run: local git DNS failure. No INDEX, code, tests or Firebase edits. Preserve fallback and cull budget.


## t18-sea-turtle caught-down V2
2026-11-29 targeted caught-down V2: Removed detached mouth pixels; closed eyes and moved mouth inside tucked head. 24 native pixels changed; 10 changed after approximate 2x2 bake; 52 bake pixels differ from front idle f1. Original palette, ID, manifest and cell preserved. Local independent indexed PNG roundtrip, 4x grid, palette bounds, no edge contact passed. Comparison sheet preview-caught-v2.png columns idle | old caught | new caught, native 2x above, approximate half-size 2x below. Existing full contact sheet is V1. Remote verification pending; full art audit, exact Town bake and run-all not performed. WIP; no gameplay, INDEX, tests or Firebase changes.

## Codex t18-shark submitted (WIP)
codex/t18-shark: 7 strips / 15 frames, 64 native / 256 export. Blue-grey shark, gill slits, four tail/fin poses, top-down view and requested standalone ff_shark_fin for surface mode. Front caught pose currently identical to front idle f1; needs distinct reaction. Fin-only sprite has a short waterline mark; review against water background. Original manually authored native pixel shapes, not image-model art. Source native frame uniqueness within strips and no edge contact passed; all strips distinct in approximate 2x2 mode preview (palette-index tie-break, not exact Town filter). Independent committed PNG decode pending. Centered aquatic anchor convention proposed; verify loader. Full repository audit/tests/live review not run: local git DNS failure. No INDEX, code, tests or Firebase edits. Preserve fallback and cull budget.


## t18-shark caught-down V2
2026-11-29 targeted caught-down V2: Folded pectoral fins, closed eyes and softened mouth; caught is no longer identical to idle. 306 native pixels changed; 77 changed after approximate 2x2 bake; 77 bake pixels differ from front idle f1. Original palette, ID, manifest and cell preserved. Local independent indexed PNG roundtrip, 4x grid, palette bounds, no edge contact passed. Comparison sheet preview-caught-v2.png columns idle | old caught | new caught, native 2x above, approximate half-size 2x below. Existing full contact sheet is V1. Remote verification pending; full art audit, exact Town bake and run-all not performed. WIP; no gameplay, INDEX, tests or Firebase changes.

## Codex t18-toucan submitted (WIP)
codex/t18-toucan: 6 strips / 14 frames, 48 native /192 export, Black body, cream throat, long multicolored bill and four wing poses. Front bill is foreshortened; check wing anatomy and beak proportions. Original code-rasterized pixel poses, not image-model art; WIP because art handoff prefers generated creature art. All native frames unique within strips, no edge contact, approximate 2x2 mode/luminance bake distinct: true. Proposed perch anchor (96,179). Preview reviewed, exact Town filter/live visual review, independent uploaded decode and full repo audit/tests not run. No INDEX/code/tests/Firebase changes.


## t18-toucan caught-down V2
2026-11-29 caught-down V2: replaced open eyes with dark eyelid lines; front caught pose is distinct at reduced size, though subtle. 18 native pixels changed; 7 changed after approximate 2x2 bake; 7 bake pixels differ from front idle f1. Original palette, ID, manifest and cell retained. Local indexed PNG roundtrip, 4x grid, palette bounds and no edge contact passed. preview-caught-v2.png columns idle | old caught | new caught, native 2x above and approximate half-size below. Existing full contact sheet V1. Remote verification pending; full art audit, exact Town bake and run-all not performed. WIP; no gameplay, INDEX, tests or Firebase changes.

## Codex t19-arctic-fox submitted (WIP)
codex/t19-arctic-fox: six strips / 14 frames, 48 native / 192 export. Cool gray white fur, pointed ears and brush tail. Profile paws and muzzle are blocky; improve rounded anatomy and distinguish from domestic cat at gameplay size. Original code-rasterized pixel shapes, not image-model art; WIP because ART-HANDOFF prefers generated creature art. Source native frames distinct within strips, no edge contact, approximate 2x2 mode preview all distinct (palette-index tie-break, not exact Town). Contact sheet reviewed on snow. Proposed ground anchor; verify loader and foot contact. Independent remote decode pending. Full repository audit, tests and live game not run (no local checkout). No INDEX/code/tests/Firebase edits.


## t19-arctic-fox V2
2026-11-29 arctic fox V2: all 6 strips / 14 frames, 1548 native pixel changes. Shortened and rounded ears, lightened cheek and paw shading, tapered paw corners. Original palette, cell, manifest and timing retained. Source native bounds, exact 4x grid roundtrip and approximate half-size uniqueness pass. preview-fox-v2.png compares old four columns and new four columns at native size on snow. Visual caveat: profile head remains angular and front silhouette still resembles a cat; needs further art review. Code-rasterized revision; full audit and run-all not performed. Remote decode pending. WIP; no INDEX, gameplay, tests or Firebase edits.

## Codex t19-caribou submitted (WIP)
codex/t19-caribou: six strips / 14 frames, 64 native / 256 export. Tan coat, pale neck, branching antlers and alternating hooves. First draft edge contact fixed by shortening antlers; antler tips are still pale and need stronger outline/contrast, legs are blocky. Original code-rasterized pixel shapes, not image-model art; WIP because ART-HANDOFF prefers generated creature art. Source native frames distinct within strips, no edge contact, approximate 2x2 mode preview all distinct (palette-index tie-break, not exact Town). Contact sheet reviewed on snow. Proposed ground anchor; verify loader and foot contact. Independent remote decode pending. Full repository audit, tests and live game not run (no local checkout). No INDEX/code/tests/Firebase edits.


## t19-caribou V2
2026-11-29 antler contrast V2: 6 strips / 14 frames, 1953 native pixel changes. Darkened the pale antler branches with the existing warm-brown ramp and added a narrow dark outline to improve readability on snow. Original base silhouettes, palette, cell, timing, manifest and lower body retained. Native bounds, within-strip uniqueness, 4x PNG roundtrip and approximate mode-bake uniqueness pass. Preview-antlers-v2.png compares old four columns vs revised four columns on snow. Visual caveat: branches are heavier now and still somewhat short for caribou; leg anatomy and exact game-scale fit require review. Remote decode pending; full audit and run-all not run. WIP; no gameplay, INDEX, tests or Firebase edits.

## Codex t19-mountain-goat submitted (WIP)
codex/t19-mountain-goat: six strips / 14 frames, 64 native / 256 export. Shaggy pale coat, beard, dark backward horns and four leg poses. Profile horns overlap and look thick; refine horn silhouette and leg shape before acceptance. Original code-rasterized pixel shapes, not image-model art; WIP because ART-HANDOFF prefers generated creature art. Source native frames distinct within strips, no edge contact, approximate 2x2 mode preview all distinct (palette-index tie-break, not exact Town). Contact sheet reviewed on snow. Proposed ground anchor; verify loader and foot contact. Independent remote decode pending. Full repository audit, tests and live game not run (no local checkout). No INDEX/code/tests/Firebase edits.


## t19-mountain-goat V2
2026-11-29 horn V2: all 6 strips / 14 frames revised, 1812 native pixel changes. Replaced thick overlapping horn masses with two individually tapered, swept horns, separated in both views. Original palette, cell, timing, manifest and lower body retained. Native bounds, distinct frames, 4x PNG roundtrip and approximate mode-bake uniqueness pass. Preview-horns-v2.png compares old four columns vs revised four columns on snow. Visual review: horn silhouette substantially narrower; legs still blocky, live scale and anatomy need further review. Remote decode pending; repo audit and run-all not run. WIP; no gameplay, INDEX, tests or Firebase edits.

## Codex t19-snowy-owl submitted (WIP)
codex/t19-snowy-owl: six strips / 14 frames, 48 native /192 export. Cool-gray silhouette and white plumage, gold eyes, barred wing pattern, four wing poses and blinking caught pose. Code-rasterized original candidate, not image-model art; WIP because handoff prefers generated art. Source bounds, within-strip uniqueness and approximate half-size mode preview distinct: true. Snow background reviewed; wing contour and contrast with existing owl need review. Proposed anchor (96,179). Full repository audit, gameplay tests, exact Town filter and remote decode not run. No INDEX, code, tests or Firebase edits.


## Snowy owl encoding repair (WIP)
Remote decode caught damaged movement PNGs and preview in initial commit. Rebuilt both flight strips from the verified idle frame core, with individually rasterized wing shapes, and regenerated native-size preview. All three new PNGs passed local encode/decode roundtrip; remote verification pending. Existing idle/caught unchanged. Draft, no merge request; profile wing/body overlap and half-size motion require visual review.
## W-06 Frostfox submitted
W-06 Frostfox in-place b40b redraw: 14 existing strips / 68 cells, 192x192, original IDs, timing and anchor (96,171). First idle silhouette 40 native px (160 inclusive exported pixels, top row 12 vs nominal 11); standing bob 39–41, lowered sleep and death. New icy blue fur, pointed ears, white tail tip, true front/rear/profile. Original polygon geometry fitted to native pixel grid then integer 4x export; measured height includes tail. Review tail continuity, silhouette and fit at game scale; rear pose may read as multiple tail shapes and should be checked. Sleep repeats one pose; final death frames differ. All native bounds, hard alpha and exact Git blob hashes checked; individual encoded PNG decoding and full repo audit not run. Preview is a 2x native contact sheet; b04 comparison is Markdown not composite, hero comparison missing. Same INDEX batch, no duplicate registered IDs. No code or tests changed.
## W-06 Pebble Tortle submitted
W-06 Pebble Tortle redraw in-place in b36: 14 existing IDs / 68 frames, 192x192, original timing and anchor (96,173). Original dome shell with shaded stone plates, true back/profile, lowered death and sleep, native standing heights 33–35 px (first idle 34), 4x blocks vertically offset +2 pixels to keep exact anchor; nominal top row 38 rather than 37 because height is inclusive. Native geometry rasterized then fitted vertically before integer 4x export. All PNG blob hashes verified; independent PNG decoding and full audit not run. Idle/sleep contain repeat poses; compare to puffcap via REVIEW.md; b04 composite not supplied. In-place replacement keeps same INDEX batch, no duplicate IDs. No code changes.
## Codex status — B-03 Sabrefang (2026-11-24)
Submitted provisional, review pending. B-03 Sabrefang WIP: original 12 strips / 60 cells, L96 native, 384-cell, anchor (192,347), idle/move per-frame provisional seats. Three directions, icy pale-striped sabre-tooth cat with long ivory canines, crouch/strike/recovery and low final death poses. All native-buffer bounds, hard alpha, baseline, palette and distinct-frame checks passed; Git blob SHA-1 independently computed from generated bytes and matched for all 13 PNGs. Full repository audit and individual PNG decode not run. Contact sheet rendered and inspected. Visual review needed: compact/cubby side silhouette, pale stripes on torso partly hidden by oversized head, modest lunge, feet remain grounded, provisional seat coordinates. Separate saddle overlays next; W-06 exact redraws after B-03 in owner order. No code/tests/Firebase changes.
## Codex status — B-03 saddle overlays
B-03 saddle overlays submitted: Shagtusk and Sabrefang, six strips per mount (idle/move x down/up/right), 60 cells total. Same frame sizes, timing, ground anchors and per-frame seat coordinates as PRs #64 and #65. Distinct front pommel, rear cantle and right profile with stirrup, warm leather/cargo pouches vs frost-blue blanket. Separate overlays, no rider or body pixels. Native bounds, hard alpha, palette and exact Git blob hashes checked. Repeated poses with equal seat coordinates can be intentional. Overlay lowest opaque row is not the creature ground anchor. No composite mount rendering or in-game rider fit tested; seats are provisional. Review both creature PRs first; remeasure seats if integration changes art. Full repo audit not run (no local checkout). Preview shows overlays alone; b04 comparison in Markdown. No code/tests/Firebase changes.
## Codex status: B-03 Shagtusk (2026-11-24)
Submitted WIP on `codex/b03-shagtusk`, pending review. Shagtusk first-pass WIP: 12 original RGBA strips / 60 cells, down/up/right, woolly mammoth silhouette with curved ivory tusks, warm fur and grey trunk. 96 native / 384 cells; anchor assumed (192,347) for L96; existing Tusktop uses y350, so verify in engine. Provisional per-frame rider seats estimated from dorsal coat; no saddle baked in. Native-buffer checks: baseline 347, hard alpha, corners, 8–13 colors, dimensions; 3 attack strips repeat recovery frame. Visual review: front/side death head remains tall and trunk may clip in collapsed poses; fur needs stronger shag clumps, attack readability may need polish. Sleep/eat and saddle overlays deferred (queue specifies 12 enemy strips). Full repository audit and independent strip decode not run; direct connector upload. Next Sabrefang, then saddles, per owner's B-03 sequence. W-06 remains queued per Claude. No code/tests/Firebase changed.

## Codex Town Lily submitted
Town Lily (coolcats_frogs): original green frog villager with broad mouth, webbed feet, lavender outfit and asymmetric bow, four directions and emotes; 13 strips/39 cells, 32 native/128 output. All walk frames distinct, native bounds checked, feet row 29, 4x hard-alpha construction. Happy repeats a pose. Rear bow visibility needs visual review; nine recolors, old/new multi-background comparison, GIF/APNG, full audit, independent PNG decode/hash comparison and gameplay review remain pending. No code/tests/Firebase changes.


## Codex Lily v2
Cycle 7 Lily v2 partial redo: seven strips/22 cells revised; true profile torso, single near arm, connected alternating webbed feet, bow appears on visible side, happy emote and lying sleep. Native buffer checks: all baseline 119, happy 4 distinct, wave 3 distinct, sleep 2 distinct. WIP: right walk f2/f4 and happy/wave touch top row, sleeping snout touches right edge; shorten bow and shift sleeping head left. Wave paw is obscured by the head; redraw foreground paw. Nine variants, animated grid, comparisons, independent PNG decode/hash and full audit pending. Other six base strips unchanged. No code changes.

## Codex T01 Mocha submitted
T01 Mocha (coolcats): original ginger tabby in teal cardigan, 13 strips/39 frames, 32 native /128 export, all four directions, sit, sleep and happy/sad/wave. Existing save key retained; left mirrors symmetric profile, rear has no eyes. Native bounds and bottom row 29 checked, exact integer 4x construction, 8–13 colors/strip. Several walk/happy/wave poses repeat; torso is compact and arms could be more expressive. Nine palette variants, old/new background comparison, animated GIF/APNG and in-game integration review remain pending. No independent PNG decode/hash comparison or repository audit run. No code changes. New owner priority from Claude branch followed.


## Codex Mocha v2
Cycle 7 Mocha WIP partial redo: six strips/20 frames revised, original head pixels retained; narrow profile torso with a single visible arm, near/far feet and opposite contact stride, side-specific tail stripe. Front/rear feet alternate, all four walk frames distinct. All revised PNGs decoded and roundtrip checked, bounds, hard alpha and baseline 119 pass. Contact sheet reviewed: side foot contact may still read as disconnected at extreme strides; repair ankle attachment before acceptance. Emote/sleep redo, nine variants, animated grid, full comparisons and audit remain outstanding. No code changes.


## Codex Mocha v3
Cycle 7 Mocha v3 emote redo: three strips/10 frames, all distinct within strip; happy has changing head/arm pose, wave raised beside head in f2/f4, sleep lying with subtle breathing. Native bounds and baseline 119 passed; 4x hard alpha construction. New head matches original tabby palette but facial proportions differ slightly. Sleep breathing subtle. Previous v2 profile ankle attachment needs polish; nine recolors, animated grid, comparison panel, independent PNG decode/hash and full audit remain outstanding. No code changes.


## Codex Mocha v4 — partial, variants delivered
Mocha v4 WIP: added vil_coolcats_var0..8 (nine 128x128 idle-down palette samples) and palette.json named ramps / source-to-target maps for all colors present in idle-down. Existing 13 animation strips untouched. Original idle frame decoded, 4x pixel blocks and hard alpha checked; native 32x32 silhouette retained, baseline 119 for every sample, 12 opaque colors per PNG. Variant sheet reviewed at 1x and 3x on all three required backgrounds; no old-avatar comparison, animated walk grid, ankle repair, extra animation-only color mapping, runtime variant wiring, independent PNG decode of new blobs or full repository audit/tests yet. Git DNS unavailable; connector push only. No code changes. Do not merge yet.

## Codex Town Buster submitted
Town Buster (doge): original shiba with curled tail, blue sports vest, cream muzzle, four directions and emotes; 13 strips/39 cells, 32 native/128 output, eye line approx 11 and feet row 29. Native bounds checked; 4x hard-alpha construction. Walk passing poses repeat and profile left mirrored; asymmetric vest detail, nine recolors, old/new multi-background comparison, GIF/APNG, full audit, independent PNG decode/hash comparison and gameplay review remain pending. No code/tests/Firebase changes.


## Codex Buster v2
Cycle 7 Buster WIP partial redo: six strips/20 frames revised. Preserved original head and tail curl, replaced side torso with narrow chest profile, one visible arm, angled near/far leg movement and side-specific tail detail. Front/rear strides alternate and all four walk frames distinct. Native bounds, hard alpha, baseline 119 and source/output PNG roundtrip checks passed. Contact sheet reviewed: some side passing poses read as a single leg and feet could be less thin; polish before acceptance. Emotes/sleep, nine variants, animated grid, old/new background comparison, independent SHA calculation and full repository audit remain outstanding. No code changes.

## Codex Town Frosty submitted
Town Frosty (pudgypenguins, T02 by species; owner sequence calls all five T01): original blue-gray penguin with rose scarf, 13 strips/39 frames, 32 native /128 export, all four directions, sit, sleep and happy/sad/wave. Existing save key retained; true rear, profile beak, alternating waddle and flipper wave. Native bounds and bottom row 29 checked, integer 4x construction, 9–13 colors/strip. Walking and happy have repeated poses; left mirrors the right, scarf handedness needs independent redraw. Nine palette variants, old/new background comparison, animated GIF/APNG and in-game integration review remain pending. No independent PNG decode/hash comparison or repository audit run. No code changes. New owner priority followed.


## Codex Frosty v2
Cycle 7 Frosty WIP partial redo: six strips/20 frames revised. Preserved existing head pixels, replaced side torso with curved belly profile, one near flipper, rear tail and offset feet; scarf end moved asymmetrically. All four walk frames distinct; native bounds, hard alpha, baseline 119, source and output PNG roundtrip checks passed. Visual review: profile is somewhat narrow; scarf and feet need connection/shape refinement. Emotes/sleep, nine variants, animated grid, old/new background comparison, independent SHA calculation and full repository audit remain outstanding. No code changes.

## Codex Town Spike submitted
Town Spike (mohawks): original hedgehog with spiny mantle, purple quill crest, pointed snout, green work apron and rear cross straps; 13 strips/39 cells, 32 native/128 output, four directions and all required actions. All 16 walk cells distinct within strips; exact native baseline row 29, bounds, palette and hard alpha checked; all 14 PNG Git blob SHA-1 values independently computed and matched. Happy repeats one pose; left profile mirrored. Nine recolors, old/new multi-background comparison, GIF/APNG, independent PNG decoding, full repository audit and gameplay review remain pending. git ls-remote failed: Could not resolve host github.com; no local checkout. INDEX provisional entry because ingest unavailable. No code/tests/Firebase changes.


## Codex Spike v2
Cycle 7 Spike v2 partial redo: seven strips/22 cells revised. Narrow profile torso with one visible arm, offset connected legs, shaded far foot, quilled rear silhouette; left/right symmetrical mirror. Happy and wave have four distinct poses, raised paw visible in f2/f4; sleep is low and lying but the two sleep frames are identical, so add visible breathing. All native bounds and baseline 119 passed, 4x hard alpha construction. Profile eye small; check readability at native size. Nine variants, animated grid, comparison panel, independent PNG decoding/hash verification and full audit pending. Other six original strips retained. No code changes.


## r49-hero-gravetender attack WIP
2026-11-30 attack pass: Long-handled shovel swings with five connected hand/weapon poses; lantern retained in front/back. 3 new strips /15 frames, 5 @12 once, 256 cell, anchor (128,231), per-frame muzzle coordinates. Reused existing idle head/torso, redrew connected active arm and weapon, posed torso lean. Source uniqueness, 12px minimum cell margin, palette bounds, baseline 231 and 4x indexed PNG encode/decode roundtrip passed. Native comparison sheet preview-attack.png. Code-rasterized candidate; weapon consistency, shoulder articulation, reference comparison and visual approval still need review; portrait palette remains provisional. 9/21 strips (45 frames), missing cast/roll/hit/death. Full art audit/gameplay tests not run. Previous movement PR merged; new branch from current master. No gameplay, INDEX, tests or Firebase edits. WIP, not a merge request.


## R49 Gravetender hit WIP
2026-11-30 Gravetender hit pass: 3 new strips /6 frames, 2 @8 once, 64 native /256 export, baseline 231. Heavy hood/shoulder recoil and deeper crouch, then partial recovery; palette, shovel, lantern and anchored feet retained. Local indexed PNG CRC/encode-decode roundtrip, source 4x grid, distinct frames, 12px minimum clearance, baseline and single connected silhouette pass. Preview-hit.png inspected at 2x native. Deformed existing provisional idle pixels, not hand-animated anatomy; independent arm/weapon motion limited. 12/21 strips, 51 frames; cast/roll/death remain. Full audit/run-all not run (git DNS); do not wire/merge. No gameplay, INDEX, tests or Firebase edits.


## R49 Gravetender cast WIP
2026-11-30 Gravetender cast: 3 strips /15 frames @10 once; shovel raised for two deliberate charge beats, directional release and recovery, lantern retained. Reposed existing original attack art, effects separate, retained palette and weapon grip, mapped opaque muzzle per frame. Native source 4x grid, PNG CRC/roundtrip, 5 distinct frames per direction, one connected silhouette, bounds and baseline 231 pass. Preview-cast.png inspected. WIP: charge poses use pixel reposing rather than independently redrawn anatomy, release resembles attack; 15/21 strips, 66 frames, roll/death remain. Full repository audit/run-all unavailable (git DNS); do not wire/merge. No gameplay, INDEX, tests or Firebase changes.
## r49-hero-punk attack WIP
2026-11-30 attack pass: Guitar-axe backswing, overhead windup, extended strike, follow-through, recovery. 3 new strips /15 frames, 5 @12 once, 256 cell, anchor (128,231), per-frame muzzle coordinates. Reused existing idle head/torso, redrew connected active arm and weapon, posed torso lean. Source uniqueness, 12px minimum cell margin, palette bounds, baseline 231 and 4x indexed PNG encode/decode roundtrip passed. Native comparison sheet preview-attack.png. Code-rasterized candidate; weapon consistency, shoulder articulation, reference comparison and visual approval still need review; portrait palette remains provisional. 9/21 strips (45 frames), missing cast/roll/hit/death. Full art audit/gameplay tests not run. Previous movement PR merged; new branch from current master. No gameplay, INDEX, tests or Firebase edits. WIP, not a merge request.


## r49-hero-punk attack repair
Removed 3 disconnected native pixels from each of up/right f2. All 15 frames now one 8-connected opaque component. Down strip unchanged. Muzzle pixels remain opaque, baseline and distinct frames retained; local PNG encode/decode roundtrip passed. Remote recheck pending. Visual/gameplay review and full audit remain outstanding.


## R49 Punk portrait palette WIP
2026-11-30 Punk portrait-palette pass: recolored 9 existing indexed strips / 45 frames and all three previews to align with decoded b20 portrait. Four exact portrait colors (#201829, #833b64, #ff7ea2, #d59a71); shade ramps retained, metal accents unchanged. Nine palette entries revised, all palette entries unique; every input/output PNG chunk CRC verified; IDAT, tRNS, IHDR and all nonpalette chunks byte-identical, so pixel indices, masks, frame geometry, anchor and muzzle coordinates unchanged. Attack preview visually compared before/after; body proportions remain 156 px (target ~148), artwork still provisional and cast/roll/hit/death missing. No new animation strips. Full repository audit/run-all unavailable due to GitHub DNS; do not wire or merge. No gameplay/INDEX/tests/Firebase edits.


## R49 Punk hit WIP
2026-11-30 Punk hit pass: 3 new strips /6 frames, 2 @8 once, native 64 /256 export, baseline 231. Directional recoil then partial recovery; row-dependent head/shoulder lean and mild squash of original idle art, retains equipment and palette, grounded feet. Local indexed PNG CRC/encode-decode roundtrip, source 4x grid, unique frames, 12px minimum clearance, baseline and single connected silhouette pass. Preview-hit.png shows idle/recoil/recovery. Visual inspection: hit is a deformation of existing provisional art, not new hand-animated anatomy; arms/weapon motion limited. 12/21 strips, 51 frames; cast/roll/death remain. Full audit/run-all not run (git DNS); do not wire/merge. No gameplay, INDEX, tests or Firebase edits.


## R49 Punk cast WIP
2026-11-30 Punk cast: 3 strips /15 frames @10 once; guitar-axe raised for two charge beats, then directional release and recovery. Reposed existing original attack art, effects separate, retained palette and weapon grip, mapped opaque muzzle per frame. Native source 4x grid, PNG CRC/roundtrip, 5 distinct frames per direction, one connected silhouette, bounds and baseline 231 pass. Preview-cast.png inspected. WIP: charge poses use pixel reposing rather than independently redrawn anatomy, release resembles attack; 15/21 strips, 66 frames, roll/death remain. Full repository audit/run-all unavailable (git DNS); do not wire/merge. No gameplay, INDEX, tests or Firebase changes.
## r49-hero-shadowpaw attack WIP
2026-11-30 attack pass: Kunai windup, forward lunge, thrust, follow-through and recovery with deeper crouch. 3 new strips /15 frames, 5 @12 once, 256 cell, anchor (128,231), per-frame muzzle coordinates. Reused idle core and redrew active arm and weapon, posed torso lean. Source uniqueness, 12px minimum cell margin, palette bounds, baseline 231 and exact 4x indexed PNG roundtrip passed. Native contact sheet preview-attack.png. Code-rasterized candidate; weapon readability, pose continuity, reference comparison and visual approval remain pending; portrait palette provisional. 9/21 strips (45 frames); missing cast/roll/hit/death. Full art audit/gameplay tests not run. Previous movement PR merged; new branch from current master. No gameplay, INDEX, tests or Firebase edits. WIP, not a merge request.


## R49 Shadowpaw hit WIP
2026-11-30 Shadowpaw hit pass: 3 new strips /6 frames, 2 @8 once, 64 native /256 export, baseline 231. Low defensive crouch with quick near-upright recovery, mask, kunai, sash and palette retained. Local indexed PNG CRC/encode-decode roundtrip, source 4x grid, distinct frames, 12px minimum clearance, baseline and single connected silhouette pass. Preview-hit.png inspected at 2x native. Deformed existing provisional idle pixels, not hand-animated anatomy; independent arm/weapon motion limited. 12/21 strips, 51 frames; cast/roll/death remain. Full audit/run-all not run (git DNS); do not wire/merge. No gameplay, INDEX, tests or Firebase edits.


## R49 Shadowpaw cast WIP
2026-11-30 Shadowpaw cast: 3 strips /15 frames @10 once; kunai raised for two low charge beats, directional release and recovery. Reposed existing original attack art, effects separate, retained palette and weapon grip, mapped opaque muzzle per frame. Native source 4x grid, PNG CRC/roundtrip, 5 distinct frames per direction, one connected silhouette, bounds and baseline 231 pass. Preview-cast.png inspected. WIP: charge poses use pixel reposing rather than independently redrawn anatomy, release resembles attack; 15/21 strips, 66 frames, roll/death remain. Full repository audit/run-all unavailable (git DNS); do not wire/merge. No gameplay, INDEX, tests or Firebase changes.
## r49-hero-trickster attack WIP
2026-11-30 attack pass: Blink-card draw, wrist windup, directed card presentation, follow-through and recovery. 3 new strips /15 frames, 5 @12 once, 256 cell, anchor (128,231), per-frame muzzle coordinates. Reused idle core and redrew active arm and weapon, posed torso lean. Source uniqueness, 12px minimum cell margin, palette bounds, baseline 231 and exact 4x indexed PNG roundtrip passed. Native contact sheet preview-attack.png. Code-rasterized candidate; weapon readability, pose continuity, reference comparison and visual approval remain pending; portrait palette provisional. 9/21 strips (45 frames); missing cast/roll/hit/death. Full art audit/gameplay tests not run. Previous movement PR merged; new branch from current master. No gameplay, INDEX, tests or Firebase edits. WIP, not a merge request.


## R49 Trickster hit WIP
2026-11-30 Trickster hit pass: 3 new strips /6 frames, 2 @8 once, 64 native /256 export, baseline 231. Agile sideways helmet/shoulder recoil and opposite counterlean recovery, palette, blink cards and feet retained. Local indexed PNG CRC/encode-decode roundtrip, source 4x grid, distinct frames, 12px minimum clearance, baseline and single connected silhouette pass. Preview-hit.png inspected at 2x native. Deformed existing provisional idle pixels, not hand-animated anatomy; independent arm/weapon motion limited. 12/21 strips, 51 frames; cast/roll/death remain. Full audit/run-all not run (git DNS); do not wire/merge. No gameplay, INDEX, tests or Firebase edits.


## R49 Trickster cast WIP
2026-11-30 Trickster cast: 3 strips /15 frames @10 once; blink card raised for two charge beats, brisk directional flick and recovery. Reposed existing original attack art, effects separate, retained palette and weapon grip, mapped opaque muzzle per frame. Native source 4x grid, PNG CRC/roundtrip, 5 distinct frames per direction, one connected silhouette, bounds and baseline 231 pass. Preview-cast.png inspected. WIP: charge poses use pixel reposing rather than independently redrawn anatomy, release resembles attack; 15/21 strips, 66 frames, roll/death remain. Full repository audit/run-all unavailable (git DNS); do not wire/merge. No gameplay, INDEX, tests or Firebase changes.
## r50-boss-lich_king attack WIP
2026-11-30 attack pass: two six-frame strips @12 once, aimed staff strike and wide-arm special. Crown, skeletal face, robe core and palette preserved; new arm and staff poses, crystal staff points forward/down on attack_a strike and rises on attack_b. Native 96 /384 export; anchor (192,350), bottom 351. Attack_b max width 304 versus 240 idle, 40px minimum side margin. Source frame uniqueness, palette bounds and exact indexed 4x PNG roundtrip passed. Per-frame muzzle coordinates included. Preview-attack.png contains native frames. Provisional code-rasterized art; weapon/grip continuity, reference comparison and visual approval remain outstanding. 4/6 strips (22 frames), hit/death missing. Full repository audit and gameplay tests not run. Prior movement PR merged; branch from current master. No INDEX, gameplay, tests or Firebase edits. Do not wire or merge until reviewed.


## r50-boss-lich_king attack repair
Reconnected robe folds in attack_a f2 and attack_b f2–4 by filling one-row gaps with adjacent robe colors; removed small stray fragments. 382 native pixels changed across 4 frames. All 12 frames now one 8-connected opaque component. Muzzle pixels remain opaque, baseline and distinct frames retained; local PNG encode/decode roundtrip passed. Remote recheck pending. Visual/gameplay review and full audit remain outstanding.


## R50 Lich King hit WIP
2026-11-30 Lich King hit pass: 1 new strip /2 frames, 2 @12 once, 96 native /384 export, anchor (192,350), lowest opaque row 351. Crown and skeletal face recoil, robe compresses and counterleans on recovery; staff, palette and hem anchor retained. Local indexed PNG CRC/encode-decode roundtrip, source 4x grid, distinct frames, clearance, baseline and single connected silhouette pass. Preview-hit.png inspected at 2x native. Deformed existing provisional idle pixels, not hand-animated anatomy; independent arm/staff motion limited. 5/6 strips; death remains. Full audit/run-all not run (git DNS); do not wire/merge. No gameplay, INDEX, tests or Firebase edits.


## R50 Lich King death WIP
2026-11-30 Lich King death: 1 strip /8 frames @10 once, 96 native /384 export, anchor (192,350), lowest opaque row 351. Recoil, stagger, tip, land, robe collapse, settle and held final prone pose; final width 232px x height 108px. Existing provisional idle pixels rotated/reposed, not independently drawn anatomy; crown and staff remain attached, actual bone breakup not drawn, skull eyes still visible. Source exact 4x grid, PNG CRC/roundtrip, 7 unique poses plus final hold, all connected, no clipping, baseline pass. Preview-death.png visually inspected. 6/6 action strips, 32 frames, but reference comparison/full repository audit and gameplay review pending; do not wire or merge. No gameplay, INDEX, tests or Firebase changes.
## Codex T17 hawk v2 submitted
T17 hawk v2: six strips / 14 frames redrawn, same IDs and 192px cells. Slim front silhouette (19 native px wide), compact brow, cream streaked chest, yellow legs and hooked bill, long rufous tail. Profile downstroke now drops below belly, flight f2/f3 body rises 4/5 native px with tucked feet, caught eyes are small eyelid lines. Local Pillow independent PNG decode, hard alpha, exact 4x grid, bounds, distinct frames and Git SHA comparison passed on all six. Airborne bottom rows intentionally 163–175 rather than 183. Added class ff_hawk. Visual inspection on grass completed. Full repository audit/tests unavailable: Git DNS failure. Owl comparison, old SVG comparison, half-native in-game review and updated committed preview pending; no code changes. WIP, do not merge before review.


## Codex hawk v3 partial
T17 hawk v3 PARTIAL WIP on existing PR #79. Three strips, seven frames (six revised; move_down f1 pixel-identical). Original 48 native / 192 export, manifest, palette, IDs and (96,183) anchor retained. Front idle eyes now align with 2x2 grid: separate eye pixels at (10,8)/(13,8) and (10,7)/(13,7) in the two Town frames; caught eyelid lines separated. Front flight wings manually reshaped with long leading edges and tip notches, fanned rufous tail in f2/f3. Default Town mode-filter alpha-mask IoU vs master owl measured in same run: f2 0.700 -> 0.518 (passes <0.55); f3 0.660 -> 0.653 (fails); f4 0.625 -> 0.558 (fails narrowly). These V2 measurements differ slightly from Claude's because of reference/bake differences; same method used before/after. All seven encoded frames independently roundtrip decoded with exact 4x grid, hard alpha, original palette, no edge contact and distinct poses at native and bake sizes. Side-by-side preview-hawk-v3.png (V2 | candidate | owl) includes dark/gray/grass backgrounds at 24px 3x and 1x. Visual caveat: f3 wings are too broad/flat at bottom, f2 wings thin, f4 reads more like level glide; catchlight does not necessarily survive bake. Do not replace accepted V2 until f3/f4 target and wing anatomy pass. Full repo audit/tests/live review not run; local Git unavailable. Existing side strips untouched, no INDEX, code, tests or Firebase edits. Branch diverged from master; reconcile handoff notes on integration.


## t17-hawk V4
2026-11-29 hawk V4 targeted front-flight refinement: f1/f2 pixel-identical to V3, f3/f4 reshaped using tapered wings and separated primary tips. Same master owl reference and Town 2x2 alpha occupancy rule (>=2 opaque source pixels): f3 IoU 0.653 -> 0.460, f4 0.558 -> 0.461; both below 0.55. Original color ramp, IDs, cell, timing and anchor unchanged. Four native and baked frames distinct, no edge contact, 4x indexed export local pixel roundtrip passed. preview-hawk-v4.png rows V3, V4, owl at native size on grass. Caveat: f3 is a narrow raised-wing pose and f4 a lowered stroke; continuity and feather mass need live review. Full three-background comparison, repository art audit, tests and remote decode not run. WIP; no gameplay, INDEX, tests or Firebase edits.


## R49 Gravetender roll WIP
2026-11-30 Gravetender roll: 3 strips /18 frames, 6 @12 loop, 64 native /256 export. Tuck, rotate through inverted pose, uncoil, recover. Existing recoil art compressed/rotated on native grid; no independently drawn limb tuck, front/rear are screen-plane tumbles rather than true depth motion. Gear retained. Native source 4x grid, PNG CRC/roundtrip, six distinct frames, single connected silhouette, clearance and baseline 231 pass. Preview-roll.png inspected. 18/21 strips, 84 frames, death remains. Full repository audit/run-all not run (git DNS). Draft, do not wire/merge; no gameplay, INDEX, tests or Firebase edits.


## R49 Gravetender death WIP
2026-12-01 Gravetender death: 3 strips /18 frames, 6 @8 once, 64 native /256 export. Recoil, stagger, tip, land, settle and final prone hold; five distinct poses and intentional identical last frame. Existing original recoil pixels progressively rotated and compressed, not independently redrawn anatomy; equipment remains attached, front/rear are screen-plane falls. Native source 4x grid, PNG CRC/roundtrip, connectivity, clearance and baseline 231 pass. Preview-death.png inspected. 21/21 action strips, 102 frames; art remains provisional, reference comparison/full repository audit and gameplay review pending. Do not wire or merge; no gameplay, INDEX, tests or Firebase edits.


## R49 Gravetender full-pack repair
2026-12-01 Gravetender complete-pack repair: all 21 required strips /102 frames already present. Repaired three duplicate death holds with a distinct one-native-row settling pose, retaining low prone shape and baseline. All revised death strips source-grid and output CRC/pixel roundtrip, six unique frames and final connectivity pass; preview reviewed. Standing height 148 in all directions per earlier measurements. Full native pack-check blocked by DNS and connector call limit; no merge request yet. Next: run pack-check on whole pack, visual reference comparison; no game code, tests, INDEX or Firebase changes.


## R49 Gravetender full-pack check
2026-12-01 Gravetender complete pack: all 21/21 strips and 102 frames present. All decoded via two overlapping 12-strip invocations of repository pack-check.js with alternate PNG decoder: each reports nine expected omitted strips and no other failures; all 21 uniquely covered, 13 colors, 3/3 portrait colors, 148px standing. One shared WARN: back view 72% color-identical; visual inspection still required. Final death holds repaired. Claude can run native pack-check and review the entire pack now independently. Native CLI/full run-all unavailable; artwork provisional, no merge or gameplay changes. Owner requests batches of five complete packs, not individual actions; release each complete pack for review as it clears checks.
## R50 Frost Dragon idle WIP
2026-11-30 Frost Dragon design WIP: 1 idle strip /4 frames @6 loop, 96 native /384 export, anchor (192,350), bottom row 351. Original code-rasterized blue dragon concept with arched neck, pale segmented chest, icy horns, violet-blue wing membranes, clawed feet and curling tail; head bob and small wing/tail shifts. All four idle bboxes meet size band (240x224, 240x228, 240x232, 240x228), no detached pixels, four unique poses, hard alpha and exact 4x by construction; CRC and fixed-deflate roundtrip pass. Preview inspected and Inferno Wyrm reference viewed separately. Art caveats: stylized upright dragon reads friendly; snout and horns need stronger reptilian anatomy, tail is partly hidden by the wing, wings should fold more clearly, top-left shading is simple. This is provisional code-rasterized design, not image-model art; side-by-side b07 reference and final visual bar not met. Move/attack_a/attack_b/hit/death remain. Full art audit/run-all unavailable (git DNS); do not wire or merge, b23 fallback stays live. No gameplay, INDEX, tests or Firebase edits.


## R50 Frost Dragon movement WIP
2026-12-01 Frost Dragon movement: 1 strip /6 frames @10 loop, 96 native /384 export, anchor (192,350), bottom row 351. Alternating front paw lift and stance, visible 4–20 px paw height changes, existing wing/tail/head movement retained; rear haunches not independently animated, forelegs shorten rather than having fully articulated joints. Native exact 4x source grid, output indexed PNG CRC and pixel roundtrip, six distinct frames, no detached pixels, size/clearance and baseline pass. Preview-move.png inspected. 2/6 strips, 10 frames; attack_a/attack_b/hit/death remain. Existing code-rasterized concept still provisional, full repository audit/gameplay review not run. Do not wire or merge; no gameplay, INDEX, tests or Firebase edits.


## R50 Frost Dragon combat WIP
2026-12-01 Frost Dragon combat WIP: 4 new strips /22 frames. attack_a six-frame head windup, open cyan mouth and release (opaque muzzle metadata); attack_b six-frame wing spread from 240px to 320px width, independently painted wing extensions; hit two-frame recoil; death eight-frame fall, seven distinct poses and final hold, final bbox 220x116. All source native grid, output indexed PNG CRC/pixel roundtrip, bounds, single connected silhouette, baseline 351 and per-action uniqueness checks pass. Native combat contact sheet inspected. Special reaches 32px cell side margins, below 40px idle target (idle unchanged); mouth and wing articulation simplistic, death rotates/compresses existing sprite rather than hand-animated breakup. Full audit/gameplay unavailable, no merge request. 6/6 strips, 32 frames. No gameplay, INDEX, tests or Firebase edits; b23 fallback stays live.


## R50 Frost Dragon complete-pack repair
2026-12-01 Frost Dragon complete-pack repair: 6/6 strips, 32 frames. Narrowed the outer wing membranes in attack_b to 304px maximum (40px side clearance); final death frame now distinct (220x112, baseline 351). Both pass PNG roundtrip and contact-sheet inspection. Actual repository pack-check.js logic executed in JS isolate with in-memory filesystem and custom indexed PNG decoder: 4 failures reduced to 1 (attack_a max width 248px vs 244px). Native CLI and gameplay audit not run; do not wire or merge yet. No gameplay, INDEX, tests or Firebase edits.


## R50 Frost Dragon full-pack check
2026-12-01 Frost Dragon complete pack: all 6/6 strips, 32 frames. Narrowed aimed attack outer wing to max 244px; muzzle remains opaque and unchanged. Earlier attack_b max 304px and unique death settle retained. Complete six-action contact sheet preview-complete.png inspected; all six strips decoded and checked with repository pack-check.js logic in JS isolate with original lookCell and alternate indexed PNG decoder: FAIL 0, WARN 0. Native CLI and run-all unavailable due to git DNS; artwork provisional, wings/neck and death anatomy could use visual polish. Claude can run native pack-check and review this independent complete pack now; do not bypass gameplay checks. No gameplay, INDEX, tests or Firebase edits.


## R49 Punk roll WIP
2026-11-30 Punk roll: 3 strips /18 frames, 6 @12 loop, 64 native /256 export. Tuck, rotate through inverted pose, uncoil, recover. Existing recoil art compressed/rotated on native grid; no independently drawn limb tuck, front/rear are screen-plane tumbles rather than true depth motion. Gear retained. Native source 4x grid, PNG CRC/roundtrip, six distinct frames, single connected silhouette, clearance and baseline 231 pass. Preview-roll.png inspected. 18/21 strips, 84 frames, death remains. Full repository audit/run-all not run (git DNS). Draft, do not wire/merge; no gameplay, INDEX, tests or Firebase edits.


## R49 Punk death WIP
2026-12-01 Punk death: 3 strips /18 frames, 6 @8 once, 64 native /256 export. Recoil, stagger, tip, land, settle and final prone hold; five distinct poses and intentional identical last frame. Existing original recoil pixels progressively rotated and compressed, not independently redrawn anatomy; equipment remains attached, front/rear are screen-plane falls. Native source 4x grid, PNG CRC/roundtrip, connectivity, clearance and baseline 231 pass. Preview-death.png inspected. 21/21 action strips, 102 frames; art remains provisional, reference comparison/full repository audit and gameplay review pending. Do not wire or merge; no gameplay, INDEX, tests or Firebase edits.


## R49 Shadowpaw roll WIP
2026-11-30 Shadowpaw roll: 3 strips /18 frames, 6 @12 loop, 64 native /256 export. Tuck, rotate through inverted pose, uncoil, recover. Existing recoil art compressed/rotated on native grid; no independently drawn limb tuck, front/rear are screen-plane tumbles rather than true depth motion. Gear retained. Native source 4x grid, PNG CRC/roundtrip, six distinct frames, single connected silhouette, clearance and baseline 231 pass. Preview-roll.png inspected. 18/21 strips, 84 frames, death remains. Full repository audit/run-all not run (git DNS). Draft, do not wire/merge; no gameplay, INDEX, tests or Firebase edits.


## R49 Shadowpaw death WIP
2026-12-01 Shadowpaw death: 3 strips /18 frames, 6 @8 once, 64 native /256 export. Recoil, stagger, tip, land, settle and final prone hold; five distinct poses and intentional identical last frame. Existing original recoil pixels progressively rotated and compressed, not independently redrawn anatomy; equipment remains attached, front/rear are screen-plane falls. Native source 4x grid, PNG CRC/roundtrip, connectivity, clearance and baseline 231 pass. Preview-death.png inspected. 21/21 action strips, 102 frames; art remains provisional, reference comparison/full repository audit and gameplay review pending. Do not wire or merge; no gameplay, INDEX, tests or Firebase edits.


## R49 Trickster roll WIP
2026-11-30 Trickster roll: 3 strips /18 frames, 6 @12 loop, 64 native /256 export. Tuck, rotate through inverted pose, uncoil, recover. Existing recoil art compressed/rotated on native grid; no independently drawn limb tuck, front/rear are screen-plane tumbles rather than true depth motion. Gear retained. Native source 4x grid, PNG CRC/roundtrip, six distinct frames, single connected silhouette, clearance and baseline 231 pass. Preview-roll.png inspected. 18/21 strips, 84 frames, death remains. Full repository audit/run-all not run (git DNS). Draft, do not wire/merge; no gameplay, INDEX, tests or Firebase edits.


## R49 Trickster death WIP
2026-12-01 Trickster death: 3 strips /18 frames, 6 @8 once, 64 native /256 export. Recoil, stagger, tip, land, settle and final prone hold; five distinct poses and intentional identical last frame. Existing original recoil pixels progressively rotated and compressed, not independently redrawn anatomy; equipment remains attached, front/rear are screen-plane falls. Native source 4x grid, PNG CRC/roundtrip, connectivity, clearance and baseline 231 pass. Preview-death.png inspected. 21/21 action strips, 102 frames; art remains provisional, reference comparison/full repository audit and gameplay review pending. Do not wire or merge; no gameplay, INDEX, tests or Firebase edits.


## Cycle 29 A8 asks (art as drawn in the Realm; code side is done, these need art)

**C29-A8-1 Frost Dragon body size (r50-boss-frost_dragon).** At the game's boss scale (3 x 34 / 220 = 0.4636) the remake's visible body is about 110 px wide
and 100 px tall on screen, against 190-210 px for the other extra bosses (lich_king, hydra, treant_elder, sand_titan, shadow_hydra, clockwork_golem, void_maw),
so the boss reads as a mid creature (see `game/design/beta/img/cyc29-A8-bosses.jpg`, bottom-left). The bolt circle was already shrunk to RM_HIT_R 52 to match
(cyc28). Ask: redraw / regrow the dragon so its opaque body is about 200 px wide inside the 384 cell (keep anchor 192,350, the six strips, frames 4/6/6/6/2/8),
or tell Claude to give it a per-boss display scale. Do not change ids. After a new pack lands the hit circle is re-measured by `cyc27-hitbox-coverage`.
