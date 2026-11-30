# Cycle 25 - L (Lead Developer), branch cyc25-hitbox

The owner's complaint was "hit box smaller than enemy often". This is the follow-up to cycle 16 (`cycle16-lead.md`). Cut from 3e3f6c2. Static server port 9118. Every browser run went through /tmp/bt.sh.

## 1. Player hurt circle: measured, NOT changed (stays 15 px)

New tool `game/design/beta/tools/cyc25-hurt-bot.js`. It runs a deterministic dodging bot on the offline Mad Maze page (`?test=1&offline=1`) with simulated time. The page loop is stopped and the bot steps `arena._update(1/60)`.

How the runs are set up:
- The main rng is seeded, and a separate seeded mix rng drives the enemies. Every 6 s the field gets 4 fresh enemies (spiral / aimed / ring) at seeded spots, so each run sees all three bolt patterns.
- The hero never dies. A hit is counted and gives 0.5 s iframes, the same as a real hit.
- 24 seeds x 60 s, and the same seed is played at each radius.
- The bot dodges by what a player SEES, never by the hurt radius:
  - "visible" means the bolt rim (6) plus the hero body (11) plus a margin;
  - it makes a new decision every 133 ms, and only the 2 most urgent bolts count;
  - it keeps about 220 px from the nearest enemy.
- A hit is called "looks like a miss" when the bolt's straight path never brings its bright core (r 2) onto the hero's 11 px body, meaning closest approach > 13 px.

The radius is now a field, `arena._hurtR`, with default `RM_PLAYER.r + 4` = 15, the same as before. The bot uses it to set the radius.

| hurt radius | hits (24 x 60 s) | hits / min (mean, sd) | vs 15 | hits that look like misses |
|---|---|---|---|---|
| 15 (today) | 364 | 15.17 (3.68) | 100 % | 147 (40.4 %) |
| 14 | 328 | 13.67 (3.61) | 90.1 % | 86 (26.2 %) |
| 13 | 291 | 12.13 (3.05) | 79.9 % | 0 |
| 11 | 200 | 8.33 (2.39) | 54.9 % | 0 |

I repeated the run with a more careful bot (margin 5 instead of 2) and got the same picture: 15 = 338 hits (37.9 % look-like-miss), 13 = 266 (78.7 %), 11 = 201 (59.5 %). Every run had 0 page errors and 0 DB attempts.

**Verdict:**
- The owner's complaint is real. About 4 in 10 bolt hits at 15 px are rim-only grazes, where the bright core never touches the body.
- 13 px removes every one of them, but cuts hits taken by about 20 %. That is outside the 10 % budget.
- 14 px is at the edge of the budget (-9.9 %), but 26 % of its hits still look like misses, so it does not fix the complaint.
- Following the task rule, **I left 15 px in place**. I did not add a `?hurt=0` switch because nothing changed.

Proposal: shrink to 13 px and pay back the difficulty somewhere else, for example +1 enemy bolt damage (8 -> 10 is +25 % per hit, which would cancel the -20 % hits). That needs a balance call from the coordinator. Re-run the bot with `RADII=15,13` after any change.

## 2. Enemy contact / melee, drifters, custom-rad enemies: audit, no change needed

- **Contact damage:** Realm enemies deal no contact damage. The only `_hitPlayer` callers are enemy bolts, lava, the boss ground-slam (realm-world.js and dungeon.js) and duel bolts (realm-team.js).
- **Boss slam:** it hits when `dist - 12` falls inside the drawn slam ring `MMSplash.slamR`, that is, when the hero's body edge is on the ring. That matches what is drawn.
- **Drifters:** they are hit at 15 px. Drawn size is gradient radius 11 with a +-3 px bob (14), or the art drawn 31 px wide (15.5). No real mismatch, the same result as cycle 16.
- **`e.rad` (zone / B7 creatures with a custom radius):** nothing outside `spawnEnemy` writes it (`grep '\.rad\b'` over realm.js and games/mad-maze shows only its reset to 0). The `drawEnemy` world hook has no user either. Every live enemy therefore uses the type radius through `_hitR`, which cycle 16 already covered.
- No real mismatch was found, so no code change and no test for this item.

## 3. Isles creatures and the code-baked bosses now follow their drawn bodies (games/isles/isles.js)

Drawn extents I measured (`hitShapes()` probe, opaque alpha > 40 of the idle frame, in px from the feet):

| body | old bolt area | drawn box | new extra area |
|---|---|---|---|
| frost dragon (ice, code art) | circle r 48 at feet - 36 (top feet - 84) | x -64..64, feet - 115 .. feet + 10 | ellipse rx 64, ry 62.5 |
| red titan (mars, code art) | same circle | x -53..53, feet - 106 .. + 10 | ellipse rx 53, ry 58 |
| glacier shellback (strip) | circle r 23 at feet - 8 (top feet - 31) | strip ~50 px tall | ellipse rx 24, ry 25 |
| parrotlet (strip) | r 17 (top feet - 25) | strip 46 px | ellipse rx 15, ry 23 |
| shellcrab / reef puffer (strip) | r 17 | ~32 px | ellipse rx 16-18, ry 15-16 |

What changed:
- `bossBodyHit`: without a strip it now uses the code art's measured box. `artBox` measures the box once per art with getImageData and caches it on the art.
- Bolt-vs-creature now uses `creatureBodyHit`: the old circle OR the body ellipse. It reads the strip for the creature's current act and dir, or the code art box, as `bossBodyHit` does.
- The hit area never gets smaller. Bolts more than 150 px away skip the strip lookup.
- Everything is read-only: `stripOf` is not called, so drawing state never changes here.

## 4. `?hitdbg=1` debug overlay (draw-only, off by default)

**Realm** (`_drawHitDbg`, called only when `this._hitDbg`):
- yellow: enemy `_hitR`
- green: drifters at 15
- cyan: hero hurt circle (`_hurtR`)
- white: hero body (11)
- orange dots: enemy bolt centres

**Isles** (`drawHitDbg`, only when `HITDBG`):
- yellow: the old circle
- cyan: the body ellipse
- white: the hero (HERO_R 10)

When the flag is off the cost is one boolean test per frame. Counters `arena.hitDbgN` and `__isles.hitDbg().drawn` exist for tests.

## Tests

- New `game/tests/cyc25-hitbox.test.js` (registered in test-tiers.json, browser / full). Results:
  - after the change: **ALL PASSED**, 20 checks;
  - with the HEAD isles.js + realm.js: the test crashes at once (`I.hitShapes is not a function`). The test needs the new read-only API, so this run does not show the behaviour;
  - behavioural before-run: the new API was kept, but the hit logic was forced back to the old rules (boss: strip ellipse or nothing; creature: old circle only). Result: **3 FAILED**, the three "inside the drawn body" bolts (dragon head 0 dmg, titan 0 dmg, shellback back 0 dmg). Restored afterwards (grep confirms the temporary line is gone), and the run was ALL PASSED again.
- It checks:
  - real bolts (I.fire + I.step) on the frost dragon (feet - 100 hits, feet - 135 misses), the red titan (feet - 98 hits, feet - 130 misses) and a glacier shellback (feet - 42 hits, feet - 70 misses);
  - the overlay is off by default and draws when `?hitdbg=1` is set, on Isles and on the Realm page;
  - the hurt radius is still 15;
  - 0 console errors and 0 DB requests on every page.
- Regression runs (port 9118, one at a time, final code):
  - **ALL PASSED**: isles-boss-hitbox, realm-aoe-hitbox, realm-wire, class-abilities-arena, gear-boss-splash, isles-boss, realm-access2 (the one-thumb / auto-fire test; no file is named `one-thumb.test.js`), isles-access.
  - **cyc9-lead-pool-shapes is a timing flake.** In the batch run it failed [A] once ("late: dropBag"; the field is not one of mine). Re-run alone with my code: ALL PASSED, ALL PASSED. With the HEAD realm.js it failed differently ([C] "scene busy", kills 0). These are timing flakes on the shared machine, not caused by this branch. My new fields (`_hurtR`, `_hitDbg`, `hitDbgN`) are all set in the constructor.
  - I did not run the full `run-all.js`: 10 agents share the machine.

## Not done
- Hurt circle change (by rule; proposal above).
- Bolt splash still selects from `_er` (cycle 16 proposal, unchanged).
- Overlay screenshots exist at 1280x720 only: `img/cyc25-cyc25-hitbox-realm-1280.jpg` (yellow enemy rings, green drifters, cyan / white hero rings, orange bolt centres) and `img/cyc25-cyc25-hitbox-isles-dragon-1280.jpg` (the frost dragon's cyan body ellipse around its wings and head, and the yellow old circle inside it). Both runs had 0 errors and 0 DB. The overlay is debug-only and adds no UI, so I took no 390 / 195 screenshots.
- The bot tool is not a test. It takes about 3 minutes per 72 runs, so it lives in design/beta/tools.
