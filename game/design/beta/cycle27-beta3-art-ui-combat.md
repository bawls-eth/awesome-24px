# Cycle 27 beta tester 3 of 3: Realm art, UI and combat feel

Tester only: no game file changed. Everything OFFLINE (`blockDb` + every WebSocket closed + Town/hub stubbed, `db.attempts() === 0` and 0 page errors in every run).
Own static server on 9203, browsers only through `/tmp/bt.sh`. Scripts: `game/design/beta/tools/cyc27-b3-*.js`. Images: `game/design/beta/img/cyc27-beta3-*` (JPEG q70).

## Verdict in five lines

1. **Owner's "hit box smaller than enemy" still reproduces, and I can now name it**: 13 of the 40 world creatures and all 8 "extra" bosses (b23) are drawn 1.3 to 1.7 times wider/taller than the hit circle. 48 to 80 % of their pixels are outside it (bolts visibly pass through heads and arms). The 27 older creatures and 8 tier bosses are fine (0 to 35 % outside). This is a code fix, not a redraw.
2. **4 of the 14 classes still have no hero art** (punk, graveTender, trickster, shadowPaw): a green orb with a face in all four facings (Codex redraw). The other 10 have distinct front / back / side views, no missing strips, no console errors.
3. **UI is in good shape on the panels I could scan**: no horizontal scroll, 0 targets under 44 px and 0 texts under 12 px in menu, bag, stats, relics, shop, settings, hero stats, kill board at 195x422, 390x844, 844x390, 1280x720. Exceptions: the hero-picker "Active" tag (11 px), and the **gear-coach tip bubble sits on top of the pause menu and, at 195x422, on seven HUD buttons**.
4. NOT covered (honest): live combat: bullet density, boss-pattern fairness, i-frames, shake / flash, dash, abilities in real play (no live combat run; see "Not tested"), item / perk / rarity icon sheets, ground and props per zone, Isles, Town-embedded Realm, death card, gamepad.
5. Biggest UI issue: the gear-coach tip is layered over the pause menu (hides Resume / close) and over seven HUD buttons at 195x422; the pause menu is not a focus trap.

## What I ran

| # | What | Script | Output |
|---|---|---|---|
| 1 | 14 hero classes x 4 facings (real WASD key + mouse aim), canvas shown 1:1 at device scale 3 (nearest neighbour), seeded Lv 20 save | `cyc27-b3-heroes.js` | `cyc27-beta3-heroes-sheet1.jpg`, `-sheet2.jpg` |
| 2 | Enemy hit circle vs DRAWN pixels: 40 creatures (every `MMOverworld.CREATURE_TIERS` entry with its real type) + 16 bosses spawned one by one in the live world page, frozen, screenshot with and without the enemy (pixel diff over 4 idle frames for creatures, 1 frame for bosses), compared with the game's own `_hitR(e)` (the radius your bolts hit) | `cyc27-b3-hitbox.js enemies` / `bosses` | `cyc27-beta3-hitbox-enemies-1/2.jpg`, `-bosses-1/2.jpg` (yellow ring = real `_hitR`), `-hitbox-*.json` (all numbers) |
| 3 | Panels at 4 sizes: main HUD, pause menu, settings, bag (gear / stats / relics), shop, hero stats, hero picker, kill board. Per panel: text < 12 px, targets < 44 px, sideways overflow, covered buttons (`elementFromPoint`), screenshot | `cyc27-b3-ui.js [195\|390\|844\|1280]` | `cyc27-beta3-ui-*.jpg`, `cyc27-beta3-ui-log-*.txt` |
| 4 | Probes: pause menu text per mode (world / arena page), keyboard Tab order, forge panel at 390, death card, reduce-motion flag | `cyc27-b3-probe.js` | `cyc27-beta3-probe-*.jpg` |
| - | Boss debug look (game's own `?hitdbg=1` ring over a live boss) | `cyc27-b3-bossdbg.js` | (images deleted: my pinning stopped the art loading; the final numbers use the unpinned run) |

Method note for #2: the hero is 150 to 250 px away, the enemy is frozen (creatures pinned every 2 ms; bosses move on their own so I read `e.x / e.y` at the exact screenshot instant). Canvas is 960x540 shown 1:1 (viewport 960x540), so the numbers are in logical canvas px.

## Findings

### Art and hit boxes

**B3-01 (Major, code fix). 13 world creatures are drawn far bigger than the circle your bolts hit.**
- Repro: `?mode=world&hitdbg=1`, spawn the creature (`arena.spawnEnemy(type,x,y)` then `e.art = id`), or meet them in the Midlands / Highlands / Godlands. Or run `cyc27-b3-hitbox.js enemies`.
- Expected: the hit circle covers the visible body (0 to ~15 % of pixels outside, like the 27 old creatures: slimes, beetles, wolf, archer 0 to 12 %).
- Actual (hit radius `hitR` is the TYPE's: spiral 25, aimed 19, ring 22; drawn bbox in px; "out" = % of drawn pixels outside the hit circle):

| creature (type) | hitR | drawn w x h | out | note |
|---|---|---|---|---|
| giant_spider_queen (aimed) | 19 | 57 x 55 | 79.6 % | rare elite; circle covers only the belly |
| wind_sprite (spiral) | 25 | 76 x 68 | 71.2 % | |
| thorn_vine (aimed) | 19 | 59 x 60 | 63.8 % | |
| crab_giant (ring) | 22 | 60 x 57 | 59.3 % | |
| ogre (ring) | 22 | 58 x 60 | 58.7 % | |
| harpy (spiral) | 25 | 63 x 71 | 55.7 % | |
| golem_lava (ring) | 22 | 53 x 68 | 54.6 % | |
| wraith_knight (spiral) | 25 | 63 x 74 | 51.5 % | |
| water_elemental (aimed) | 19 | 59 x 53 | 51.4 % | |
| fire_elemental (aimed) | 19 | 57 x 58 | 50.7 % | |
| minotaur (ring) | 22 | 45 x 66 | 50.5 % | |
| ghoul (ring) | 22 | 43 x 63 | 48.8 % | |
| stone_golem (ring) | 22 | 37 x 46 | 26 % | milder |

  (also mild: skeleton 18 %, puffcap 19 %, archer 12 %, goblin_scout 10 %). Cause: `realm.js` `_drawEnemyArt` scales every strip by `2.8 * er / 130` assuming a 130 px visible body, and these wave-2 strips are wider/taller than that; the circle also sits at `e.y`, the body's belly, because the art is drawn from `e.y + 0.9 er`, so heads are 15 to 25 px above the ring (`cOff y` -15 to -26 in the json).
- Evidence: `cyc27-beta3-hitbox-enemies-1.jpg` (wind_sprite, harpy, wraith_knight, water_elemental), `-enemies-2.jpg` (giant_spider_queen, crab_giant, ghoul, ogre, minotaur, golem_lava); numbers in `cyc27-beta3-hitbox-enemies.json`.
- Fix: no redraw. Give these creatures their own `e.rad` (`_er(e)` already honours `e.rad`; nothing writes it, `spawnEnemy` resets it to 0) from a table keyed by art id, e.g. rad = drawn width / 2.8 / 1.3 (about 24 to 30), or scale the art down per creature (a per-id `ENEMY_VISIBLE_W` in `shared/mm-art.js`). Files: `realm.js` `_er` / `_drawEnemyArt`, `games/mad-maze/realm-world.js` `spawnZ` (sets `e.art`), `shared/mm-art.js`. Re-run `cyc27-b3-hitbox.js enemies` to confirm `out` < 15 %. Balance: a bigger circle makes these creatures easier to hit, so decide whether HP moves with it.

**B3-02 (Major, code fix; redraw optional). The 8 "extra" bosses (b23 template) are drawn about 1.5x bigger than the boss hit circle.**
- Repro: spawn `arena.spawnEnemy('boss')`, set `e.art = e.bossArt = '<id>'` in the world page, or fight them at altars / the Trial of Six. `cyc27-b3-hitbox.js bosses`.
- Expected: circle (`_hitR` = 47) covers the body. Actual: lich_king, hydra, treant_elder, sand_titan, frost_dragon, shadow_hydra, clockwork_golem, void_maw are 104 to 148 px wide and 139 to 163 px tall; 49 to 62 % of drawn pixels are outside the circle, the head starts 98 to 111 px above the circle centre while the circle top is 47 px above it, so a shot aimed at the head passes through. Tier bosses are mostly fine: dread_knight 3 %, void_oracle 11 %, storm_harbinger 13 %, forest_warden 19 %, mire_queen 19 %, bone_colossus 21 %, but inferno_wyrm 35 % and crystal_titan 34 % (132 to 139 px wide).
- Evidence: `cyc27-beta3-hitbox-bosses-2.jpg` (the 8 extras: a small yellow ring on the belly of a body about 3 times its area), `-bosses-1.jpg` (tier bosses), `-bosses.json`. Same cause the cyc26 art audit measured (about 1.5x), still unfixed.
- Fix: per-boss `BOSS_VISIBLE_W` (`shared/mm-art.js`, now one value 220) or a larger `rad` for boss ids so `_hitR` is about 70 for the extras (changes the "boss body" for bolts only; slam / bullet radii stay). The alternative is the R08 redraw at the tier-boss size; the code fix is cheaper and does not need Codex.

**B3-03 (Major, needs Codex redraw). `punk`, `graveTender`, `trickster`, `shadowPaw` have no hero art: a green ball with a face and white eyes in every facing.**
- Repro: seed a hero of that class (Riff Punk / Grave Tender / Saucer Trickster / Shadow Paw), open `?mode=world`; `window.__heroArt.stat` = `{applied: 0}` for these four (it is `applied: 1` for the other ten). Every facing, so also no true back / side view.
- Evidence: `cyc27-beta3-heroes-sheet1.jpg` rows punk, graveTender, trickster; `-sheet2.jpg` row shadowPaw.
- Why it matters: they are unlock rewards (Riff Punk ranger Lv 5 and so on); the reward looks like a placeholder. Same finding as cycle 26 (not fixed).
- Fix: Codex strips per `ART-HANDOFF.md` (3 views x 7 actions, 256 cell, hero palette) then add the ids to `MMArt.CLASS_MAP` (`shared/mm-art.js` line 19). CODEX-REMAKE-QUEUE style: "heroes b04: punk, graveTender, trickster, shadowPaw, down/up/right x idle/walk/attack/cast/roll/hit/death".

**B3-04 (Minor, judgment, possible redraw). Warrior ("bruiser") right/left view reads as a front three-quarter, not a true profile.** In the 200 px crop both pauldrons and the visor face show in "right" and "left" (`heroes-sheet1.jpg`, row bruiser). Ranger, mage, cleric, rogue, warlock, paladin, berserker, druid, necromancer show a clean profile or back. This is from one frame of the walk cycle, so confirm on the strip before asking for a redraw.

**B3-05 (Observation, no defect proven). Hero hurt circle vs sprite.** The hero sprite is about 32 px wide x 50 px tall; the hurt circle is 15 px radius (30 px wide), so the hero's torso is about as wide as the circle. The core marker (pink dot) is on the chest. Not re-measured: cycle 25 `cycle25-cyc25-hitbox.md` already did the dodge-bot study (40 % of hits at 15 px are grazes) and left 15. I do not add a finding.

### UI

**B3-06 (Major at 195x422, Minor elsewhere). The gear-coach tip bubble (`.rw-gear-coach`, text "Combine 3 of a kind: the best one survives...", buttons "Got it" / "Skip tips") is drawn above the pause menu and above the HUD.**
- Repro: seeded Lv 20 hero with a few items and `gc` not yet seen, open the Realm world; wait about 2 s so the tip appears; tap the menu button (or press Esc).
- Expected: the tip does not cover the dialog that is open, or it closes when a dialog opens.
- Actual: at 390x844 the tip covers the Menu's top: "▶ Resume" and the "✖" close are under it (`elementFromPoint` returns `gc-text` / `gc-row`; Playwright `tap('#realm-menu-close')`, `tap('#realm-bp-btn')` timed out until "Got it" was tapped). At 195x422 (`cyc27-beta3-ui-log-195.txt`) the bubble covers seven HUD buttons at once: Menu, Board, Leave, Aim, minimap, Gear, Daily, and the Menu tap fails until dismissed. At 844x390 and 1280x720 it covers Resume / close of the pause menu. At 390x844 it also sits on the HP / level readouts (`cyc27-beta3-ui-hud-390.jpg`, `-ui-menu-390.jpg`).
- Fix: `z-index` below `#realm-pause` / `.rm-panel`, or hide the coach while any panel is open; at 195 wide shrink to one line. Likely file: `shared/mm-gear-coach.js` or `realm.js` `rw-gear-coach` CSS (`realm-ui.css`).

**B3-07 (Minor). The pause menu is not a focus trap.** Tab from the last button ("⚙ More settings") leaves the dialog and lands on page text and HUD buttons behind it ("Mad Maze: the ...", `realm-play-focus`, in the arena page `realm-bp-btn`, `realm-board-btn`) (`cyc27-b3-probe.js`, `tab-order`). Order inside the menu is logical (close, Resume, Pick hero, Hero stats, Restart, Gear guide, Game modes, Leave, Sound, Reduce motion, Aim assist, More settings). Fix: wrap Tab / Shift+Tab in `realm.js` `_ensureMenuDom`.

**B3-08 (Minor). Text under 12 px: the hero-picker tag `.hp-tag` "Active" is 11 px** at all four sizes (`realm-ui.css` hero panel). The cyc26 list (`.rar` 11 px, `.rm-afx-i` 11 px) did not reproduce in the panels I scanned (0 tiny texts in menu, bag gear / stats / relics, shop, settings, kill board, hero stats at 195, 390, 844, 1280). Scan is limited to text visible in the viewport at that moment; long scrolled lists were only seen where the panel opened at its top.

**B3-09 (Minor, cosmetic). Pause-menu type is mixed**: Resume / Pick hero / Leave use the pixel monospace face, "Game modes" and the four settings toggles use a rounded sans face with green outlines (`cyc27-beta3-probe-menu-world.jpg`). Reads like two styles in one dialog (`realm-8bit.css` vs `realm-ui.css`).

**B3-10 (Minor). Hero picker at 195 and 390 wide**: the list is 1700 px tall at 195 wide (7 locked cards, then "＋ New hero" at y 1693), so the only way to start a new hero is a long scroll; no sticky action. Not a bug, a reach problem.

### Modes / entry points (d)

Only checked what is visible in the menu: the pause menu now names its mode ("Menu · Adventure" on the world page, "Menu · Arena" on the arena page) and has a "Game modes" row; the arena page menu has no "Pick hero" / "Hero stats" (expected, cyc26 map row 5). I could not open the "Game modes" accordion with my script (my click found nothing to open; the row may not be a plain button), so I did not verify the mode picker content, Co-op and Duel (online, forbidden offline), the Town-embedded Realm or Isles. No new duplicate or broken entry found, but this is thin coverage.

## Checked and fine

- All 14 classes load, zero page errors; 10 with art show distinct down / up / right (and mirrored left) views at game scale, same standing height, no halo, crisp pixels.
- 40 creature ids and 16 boss ids render real art (no placeholder shapes, no 404), idle frames stable over 4 samples.
- No horizontal page scroll (docW = viewport) in any panel at 4 sizes; every visible button 44 px or more in the panels scanned.
- Menu buttons all tabbable in a sensible order; "Reduce motion" is exposed as a toggle in the menu (default off; `matchMedia` off in my context so the OS preference path was not run).
- Forge panel at 390: "Close forge", Equip, Sell, "Salvage for 2 dust" all 44 px high, "Reforge opens at T7" text explains why a T1 item has no reforge.

## Not tested (could not or ran out of time)

- Live combat feel: bullet density and readability, boss pattern fairness, i-frames, dash, abilities, screen shake / flash comfort, hit cue and effects (I only froze and measured enemies; nothing was fought).
- Whether boss slam / ring telegraphs match the drawn size (cyc25 checked the slam; I did not).
- Item / perk / rarity icon contact sheet, bolt and effect art, ground and props per zone (the cyc26 audit covers these; I did not re-check).
- The death card (my `_die()` call left `state: 'dead'` but `#realm-death` stayed hidden within 1.5 s, which may be my shortcut; cyc26 saw the real card, so I do not call it a bug), the in-bag Forge flow with a forgeable T7+ item, kill board contents, relic tab contents.
- Gamepad focus (only keyboard Tab order was read).
- Landscape 844x390: scanned (0 tiny, 0 small, no overflow) but I did not look at every screenshot.
- Canvas scaling: the 960x540 logical canvas is shown with `image-rendering: pixelated` at 1.333x on 1280x720, a non-integer factor, so some art pixels are 1 px wider than others; I did not quantify shimmer.
- `node game/tests/run-all.js` was not run (no code changed).
