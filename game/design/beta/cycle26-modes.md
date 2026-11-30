# Cycle 26 L (Lead): the Realm's versions, mapped and simplified

Branch `cyc26-modes` (cut from `6d613f6`, the integration tip). Not pushed. Owner request, verbatim: *"refine simplify the different
versions of its mini game use fable if need"* ("its" = the Realm / Mad Maze).

Short version: the Realm is **one engine (`RealmArena`, `game/realm.js`) reached through 9 doors, in 4 real modes, on 2 pages that
load different rule sets**. This cycle gives the four modes one name each, shows that name in every menu, and makes each solo mode
one tap from the other. Nothing was removed, no rule changed, no save field added. The larger merge (one rule set on both pages,
retiring `?stack=0`) is a plan below, not code.

## 1. Map: every way to play the Realm today

| # | What the player gets | How you reach it | What is different | Who uses it |
|---|---|---|---|---|
| 1 | **World** (big scrolling island, zones 0-3+, Nexus, shop, forge, portals, stash, tutorial, hero picker) | Hub Home card "Realm" (`hub/home.js` FIXED.realm), Hub first idea "Start the guided adventure" (`hub/calm.js` REALM_FIRST), Hub map node `w2-keep` (`hub/hub.js` LINKS), "Where to?" sheet "The Realm" (`shared/mm-nav.js` PLACES), Isles link (`shared/mm-isles.js:38`), Town gate main button (iframe, `main.js` openRealmEmbed) | `mad-maze.js` WORLD -> `RealmWorld.create` (`realm-world.js:138`), `arena.mode = 'world'`; full module set | The promoted door everywhere (SIMPLIFY-PLAN.md section 2, FTUE tests, playtest bots). No analytics exist in the repo (no event sink; `ftue-metrics.json` is a bot measurement), so "who uses it" below is from design docs and bots only |
| 2 | **Daily world** (date seed) | The "Daily" chip on the world and arena pages (`mad-maze.js` dailyUi), map node `w2-daily` | Same as 1 with `?daily=1` seed (`MMDaily.dailySeed`) | A variant of 1 |
| 3 | **Dungeon** (Warren / Bramble / Meadow / Crypt rooms, boss) | World portals (`realm-world.js:1496`, carries `&return=`), Hub map nodes `w2-burrow` (random seed) and `w2-catacombs` (`seed=1`) | `?mode=dungeon` -> `MMDungeonRun.create` (`dungeon.js`); no restart, Leave returns to the world | Part of 1; the two map nodes are stand-alone doors into it |
| 4 | **Trial of Six** (boss rush) and **altar / event bosses** | Inside the world only (Nexus panel, `realm-world.js:2168`; altars `:1286`) | Sub-activities of 1, no URL | Endgame of 1 |
| 5 | **Arena page** (one room, waves, biomes every few waves, boss waves, death screen, restart) | **Lantern Camp "Start run"** (`lantern.html:33`, `lantern.js:567` -> `./index.html?hero=<id>`), a bare `games/mad-maze/index.html` link, `hub/calm.js:37` url field | `mad-maze.js` with no mode: `arena.mode = 'waves'`; same full module set as 1 (gear tiers, stack, forge) but **no hero panel** (`HERO_UI` needs WORLD, `mad-maze.js:341`), **no MMNav button** (`navMode` needs world/dungeon), no tutorial | Only the Lantern promotes it. `?hero=<id>` is written by the Lantern and **read by nothing** (the page reads `pixeltown-mm-active-v1`); three tests pin the href |
| 6 | **In-town Arena** (same wave room inside the Town page) | Town gate second button (`main.js` setupRealmMenu -> `enterRealm`, `:4421`) | Same `RealmArena`, **but the Town page loads none of** mm-gear / gear-affix / gear-drops / gear-sets / gear-stack / gear-forge / classes / weapons / unlocks / difficulty / stash / zones (`game/index.html:561-596`), so realm.js falls back on its `typeof MM... === 'undefined'` branches (95 such guards, 30 modules): old item list, old combine (identical items), no forge perks, no class stats; no menu mode (Esc leaves) | Town players; the owner decided in cycle 23 to leave the Town backpack on the old rules |
| 7 | **Co-op** (2 players, shared waves) | Town gate > Play with friends > per-player button (`main.js` sendRealmInvite 'coop') | `realm-team.js` over the live room; in-town rule set (row 6) | Needs two online players |
| 8 | **Duel 1v1 / 2v2** (best of 3, identical stats) | Same list, "Duel" / "2v2" buttons (`sendRealmInvite` 'duel' / '2v2') | `realm-team.js` `isPvp`; gear and scaling off | Needs 2 / 4 online players |
| 9 | **Local co-op in the world** (same device, BroadcastChannel) | URL only: `?mode=world&party=local[&seat=0-3]` (`mad-maze.js`, `world-team.js`) | No menu entry anywhere | Tests and developers |

Menus that expose them: Town gate card (`#realm-menu`), the Realm page menu (`#realm-pause`, `realm.js` _ensureMenuDom), the Hub
(Home card, calm idea, 4 map nodes), the "Where to?" sheet, the Lantern Camp.

### What confused a player (before this cycle)
- Three different words for the solo modes: "Enter the Realm" / "Quick arena (one room)" (Town), "The Realm" (nav), "Start run" (Lantern, which opens the *other* mode than every other door), "Mad Maze" (page title), "Warren" (dungeon).
- The Realm menu never said which mode you were in, and from the Arena page there was no way to learn the world exists (no nav button, no link).
- "Invite" next to "Duel" and "2v2": two buttons named a mode, one did not.
- The same backpack follows different combine / forge rules in the Town arena and on the Realm page (row 6).

### URL flags (all have a reader; none is dead)
Checked by grep over `realm.js`, `realm-team.js`, `games/mad-maze/*.js`, `shared/mm-*.js`, `main.js`: 88 distinct `?name=` flags are documented in comments and every one has at least one reader (`params.get`, or a `[?&]name=` regex). `telegraphOf` is the only function in `realm.js` / `mad-maze.js` / `realm-team.js` / `world-team.js` with no caller outside its definition in runtime code, and tests call it. **So nothing was deleted this cycle: there was no provably dead flag or function.**

| Group | Flags | Keep? |
|---|---|---|
| Mode / routing | `mode`, `world` (alias of mode=world), `seed`, `daily`, `today`, `at`, `return`, `from`, `biome`, `lv`, `bosses`, `party`, `seat`, `hero` (unread) | keep; propose dropping the `world=1` alias and either reading or dropping `hero` |
| Rule kill switches the owner / tests rely on | `stack`, `scale`, `gear`, `forge`, `weapons`, `unlocks`, `classstats`, `signature`, `build1`, `build1card`, `difficulty`, `ttk`, `lvfloor`, `mut`, `rush`, `trialramp` | keep all |
| Feel / helper switches | `holdfire`, `focus`, `chase`, `hitpause`, `hitfx`, `telegraph`, `danger`, `fog`, `pickups`, `quietpity`, `firstbag`, `idlerest`, `safereturn`, `explorexp`, `goal`, `keys`, `firebudget`, `bossslam`, `nexuswalk`, `nxlife`, `nxfloor`, `floorgate`, `lair`, `narrow`, `dceil`, `r03` | keep for now; candidates to retire one release after each has been default-on for 5 cycles |
| Art switches | `art`, `itemart`, `boltart`, `fxart`, `enemyart`, `bossart`, `bagart`, `tileart`, `dtiles`, `uiicons`, `splash`, `dissolve`, `shorefade`, `smooth`, `tiledetail`, `fielddetail`, `treefix`, `zonegrad`, `icorner`, `godlook`, `dview` | propose one `?art=0` umbrella (already exists in mm-art) plus the per-layer ones only while a layer is new |
| UI / debug | `test`, `hitdbg`, `gearcoach` (not on this tip), `heropick`, `tutorial`, `access2`, `mmsettings`, `settings`, `feedback`, `nav`, `map` | keep |

### Duplicated code paths
1. **Two rule sets for one backpack**: Town page (old) vs Realm page (new). Not identical, so not unified (owner decision, cycle 23).
2. **`?stack=0` old gear path** kept next to the new one: 39 mentions in `realm.js` plus `mm-gear-forge.js`, `mm-gear-stack.js`, `mm-gear.js`. Kept: tests pin the old numbers (1.9 DPS pin, identical-item combine).
3. **Stick binding**: `mad-maze.js` `stick()` fallback vs `MMMoveFloat.bindStick` vs the Town's own binding in `main.js`. The fallback only runs if `mm-move-float.js` fails to load; not identical to the float version, left alone.
4. **Save glue**: `mad-maze.js` loadSave / writeSave copy `main.js` (comment on line 2). Same shape, different error handling; left alone.
5. **World vs waves branches** inside `realm.js`: 15+ `this.mode === 'world' && !this.dungeon && !this.team` tests. One helper would read better; not provably identical conditions (some omit `!this.team`), so proposal only.

## 2. Proposed structure

Four names, used everywhere, defined once in `game/shared/mm-realm-modes.js`:

| Mode | Is | Contains |
|---|---|---|
| **Adventure** (recommended, the one "Play") | the world page | Daily (a seed of it), dungeons, Trial of Six, event bosses |
| **Arena** | one-room waves | the Arena page and the in-town arena (one mode, two doors) |
| **Co-op** | 2 players in the Arena | Town gate |
| **Duel** | 1v1 / 2v2, equal stats | Town gate |

One start menu = the Town gate card and the Realm menu's "Game modes" row show the same four rows; every other door (Hub, nav sheet, Isles) goes straight to Adventure, as today.

### Migration plan for the risky parts (not done; each step is one small commit with its test)
1. **Lantern "Start run" -> Adventure.** Href becomes `./index.html?hero=<id>&mode=world`; the world page reads `?hero=` and skips its forced hero picker when the id equals the stored active hero (otherwise a player with several heroes picks twice). Add an "Arena" text link under it. Tests: `lantern-page` line 57 exact href (update), `site-links:182`, `qa-fixes:124`, `lantern-polish:68` (regexes still pass), `minigame-quality-gate` (primary button), new test: several heroes -> no second picker, Arena link reachable.
2. **Hero panel and MMNav button on the Arena page** (drop the WORLD condition in `HERO_UI` and `navMode`). Tests: `realm-menu`, `nav-realm`, `cyc7-ui-hud`, `beta-w05r3-hud-narrow`, a11y sweep at 195.
3. **Town arena on the new rules**: load the 12 missing modules in `game/index.html` (about 150 KB, lazy on the first gate open), then the Town backpack follows the same combine / forge / stack rules. The owner said to leave this as is; needs an explicit yes. Tests: every `gear-*`, `cyc17/19/24` test re-run with BASE = Town arena, `realm-team` and `realm-2v2` under the live lock, save round trip Town <-> Realm page with forged perks (`realmFx`, `realmLv` mirrors).
4. **Retire `?stack=0`** only after 3: move the old-rule pins (1.9 DPS, identical combine) into one archived node test that runs the old pure functions, delete the runtime branches, keep `?gear=0`. Needs owner sign-off (it is a named kill switch).
5. **Flag diet**: drop `world=1`, fold the 20 art switches under `?art=0`, retire feel switches that have been default-on 5 cycles. Each removal needs its grep proof and the tests that pass the flag moved to the default.
6. **One `isWorld()` helper** in `realm.js` for the 15 mode tests, after listing which ones deliberately include team runs.

## 3. Implemented this cycle

| Change | Files |
|---|---|
| `MMRealmModes`: the one list (Adventure, Arena, Co-op, Duel), `current(search)`, `label`, `href`, `menu`. Pure data, node + browser | `game/shared/mm-realm-modes.js` (new), loaded by `games/mad-maze/index.html` |
| Realm page menu: title reads "Menu · Adventure" / "Menu · Arena" / "Menu · Adventure: dungeon" / "Adventure: daily"; a collapsed **Game modes** row (above Leave) lists the four modes once: current one marked "You are here", the other solo mode is a link, Co-op and Duel say "start at the Realm gate in Town". Hidden in a shared run. A switch runs the normal leave (save, world stash payout) and then opens the other mode, carrying only `test=1` / `from=hub` | `games/mad-maze/mad-maze.js` (modeMenu block + `switchTo` in leaveToTown); no edit in `realm.js` |
| Town gate: "▶ Play Adventure" (hint "The big world: zones, dungeons and loot"), "⚔️ Arena" (hint "Quick waves in one room"), "Play with friends: Co-op, Duel"; per-player button "Invite" -> "🤝 Co-op" | `game/index.html`, `game/main.js` (one line) |
| CSS in a commented block at the end of `realm-ui.css`; cache-bust `c26b` on `realm-ui.css` (both pages), `main.js`, the new module | `game/realm-ui.css`, both html files |

Every mode is still reachable the same way as before; ids, hrefs and data attributes of existing buttons are unchanged.

### Tests
- **New** `game/tests/cyc26-modes.test.js`: 75 checks (10 node + 3 sizes x Realm page and Town gate), real clicks / taps, `db.attempts() === 0` over 6 contexts. On the old tree (`6d613f6` + the test and the unused module file): **9 FAIL, then the run aborts** at the first missing `#realm-modes`. After: **75 / 75**.
- **Edited, same strictness, reason = the labels changed on purpose**:
  - `nav-town.test.js` line 185: `/Enter the Realm/` + `/Quick arena \(one room\)/` -> `/Play Adventure/` + `/^⚔️ Arena/`. Run: 105 / 105.
  - `realm-playthrough.test.js` line 35: same two regexes. **Not run by me**: it joins the live Town through `launch()`.
  - `town-links.test.js` line 27: `/Enter the Realm/` -> `/Play Adventure/`. **Not run by me** for the same reason. `cyc26-modes` asserts the same expressions on the same elements offline.
- Registered in `test-tiers.json` (browser, full).

Results on this branch (own server on 9114, through `/tmp/bt.sh`, machine load factor 5-8):

| Test | Result |
|---|---|
| cyc26-modes | 75 / 75 |
| realm-menu | 39 / 39 |
| nav-town | 105 / 105 |
| town-offline | 38 / 38 |
| first-ten-minutes | 147 / 147 |
| ftue-ft2 | 29 / 29 |
| nav-settings | 46 / 46 |
| side-access | 55 / 55 |
| realm-bugbash | 58 / 58 |
| class-unlocks-arena | 30 / 30 |
| cyc22-realm-build1-chooser | 40 / 40 |
| a11y-viewport-sweep (own server on 9438) | full run under load: 155 PASS, 3 FAIL = 2 new offenders (`realm-dungeon` text-150 mean text x1.18 where x1.2 is needed; `lantern` stash slot 26x48 at 195x422) plus the summary line. Both pages re-run alone twice (`PAGES=realm-dungeon,lantern`): 21 / 21 both times. The Lantern is not touched by this branch. Treat as load flakes, but the coordinator's stamp is the real check |
| world-party | NOT green here: `page.goto` of `?mode=world&test=1&party=remote` times out after 30 s (2 runs, 33 and 35 PASS before it, 0 FAIL). The untouched base tree `6d613f6` times out at the same place on this machine, so it is not caused by this branch |
| run-all-tiers | 48 / 49: the one FAIL names `cyc25-art-town-fauna-g.test.js` (classed without an offline proof); that file is not touched by this branch |
| cyc25-coach-gear | not present on this tip |

Screenshots (before / after, 1280, 390, 195): `game/design/beta/img/cyc26-modes-{before,after}-{gate,menu-adventure,menu-arena}-{1280,390,195}.jpg`.

## 4. Not done
- Lantern "Start run" still opens the Arena, the only door that does not lead to Adventure (plan step 1).
- The Arena page still has no hero panel and no MMNav button (step 2).
- No rule was unified: the Town arena keeps the old combine / forge rules (owner decision), `?stack=0` stays.
- No flag and no code was deleted: none is provably dead.
- The Hub (Home card, map nodes, calm idea) was not relabelled; "The Realm" there already goes to Adventure.
- `realm-playthrough` and `town-links` edits were not executed (live presence).
- The in-town Arena has no menu, so it cannot show the mode list; the gate card is its menu.
- No analytics exist to say which mode players actually use; an offline local counter per mode (additive key) would answer it.
