# Cycle 27 fix B: combat hit boxes (B3-01, B3-02)

Branch `worktree-agent-afdf7d57ae3f806e2` (not pushed). Owner complaint: "hit box smaller than the enemy".

## Change
- `game/realm.js`: new table `RM_HIT_R` (art id -> bolt hit radius, 26 ids). `_hitR(e)` now uses it for a boss (id from `_bossName(e)`: `bossArt`, else the wave tier) or a creature with `e.art` in the table; an explicit `e.rad > 0` still wins; everything else keeps `ceil(1.3 * _er) + 2`. `spawnEnemy` also resets `e._bk = null` so a pooled enemy never keeps the previous boss id (`_hitR` can now call `_bossName` before the first draw).
- NOT changed: `_er` (art scale, contact, enemy-bullet rules, aim helper), `_hurtR` (hero hurt circle stays 15), enemy bullets, art, HP, saves. Only player bolts / lobs / AoE / bones (every `_hitR` caller) see the bigger circle.
- `game/index.html`: `realm.js?v=20261130c27fixb`. `games/mad-maze/index.html` loads `../../realm.js` with no tag (nothing to bump).
- Radii come from the drawn opaque pixels (alpha > 40, 4 idle frames, real `_drawEnemyArt` / `_drawBossArt`), chosen so <= 13 % are outside. The circle stays centred on `e.x, e.y` (the art body sits 15 to 60 px above it, so the radius is larger than the body is wide).

## Numbers (% of drawn pixels outside the circle; radius old -> new)
Creatures: wind_sprite 70.5 -> 25 -> 59; harpy 67.3, 25 -> 47; wraith_knight 49.9, 25 -> 48; water_elemental 52.1, 19 -> 37; thorn_vine 63.3, 19 -> 41; fire_elemental 48.6, 19 -> 34; giant_spider_queen 77.2, 19 -> 37; crab_giant 71.5, 22 -> 40; ghoul 41.8, 22 -> 39; ogre 56.7, 22 -> 39; stone_golem 39.5, 22 -> 29; minotaur 53.2, 22 -> 45; golem_lava 57.6, 22 -> 42; puffcap 21.8, 22 -> 26 (only when the creature art id is set, i.e. world / dungeon enemies; the classic arena ring enemy has `e.art` null and keeps 22). After: all <= 13 %. The other 24 creatures are unchanged (worst: archer 14.2 %, skeleton 12.6 %).
Bosses (hit radius 47 before): lich_king 50.6 -> 73; hydra 54.1 -> 73; treant_elder 51.8 -> 74; sand_titan 48.8 -> 68; frost_dragon 51.8 -> 72; shadow_hydra 55.2 -> 77; clockwork_golem 48.9 -> 68; void_maw 52.1 -> 70. Also the tier bosses that were over 15 %: bone_colossus 24.8 -> 54; inferno_wyrm 32.3 -> 59; crystal_titan 29.2 -> 56; mire_queen 15.5 -> 50. Unchanged: void_oracle 3.3, dread_knight 3.8, storm_harbinger 12.4, forest_warden 9.2 (47). After: all 16 bosses <= 13 %.
(My own measure differs by a few points from the beta script, which diffed screenshots; same ranking.)

## Balance (time to kill)
Boss HP, damage, patterns are untouched. A shot aimed at the boss centre hit before and still hits; the gain is for shots at the head / flanks, spread fans, lobs and AoE (reach = radius + `_hitR`). Hit area grows by (73/47)^2 = 2.4x for the extras (about 1.9x to 2.7x across the 8), 1.2x to 1.4x for the 4 tier bosses. Bolts that used to pass through the visible body now hit, so a hero with spread or off-axis aim kills an extra boss somewhat faster; a perfectly centred single bolt is unchanged. HP-based tests (world-ttk, realm-boss, power-scale sims) do not model geometry and are unchanged. If extras prove too easy, raise their HP rather than shrink the circle.

## Tests
New `game/tests/cyc27-hitbox-coverage.test.js` (browser, tier full, offline): 38 creatures + 16 bosses <= 15 % outside; wide ones got bigger circles, the other 24 keep the generic radius, `_er` and `_hurtR` (15) unchanged, `e.rad` wins. Fails on old code (3 checks), passes on new (11 checks). Registered in `test-tiers.json`.
Run (own server on 9212): cyc27-hitbox-coverage, realm-wire, cyc7-lead-hash-alloc, cyc9-lead-pool-shapes, cyc10-lead-arena-shape-rare, realm-boss, world-ttk, cyc25-realm-power-scale, cyc26-fix3-power-scale (21/21), cyc25-hitbox, realm-aoe-hitbox, isles-boss-hitbox, world-boss-rush, art-integration, cyc1/3 hit tests, `run-all-tiers.test.js`: ALL PASSED. Flakes under machine load that passed on re-run with no change: cyc8-lead-pool-shapes (busy-scene eb=0 once), cyc5-hit-pause-play, cyc6-art-realm-hit-cue.
Test edits: none to existing tests.

## Open items
- The circle is centred on the belly, so for tall sprites the lower part of the circle is empty space below the feet (wind_sprite radius 59). A per-id centre offset would fit better but touches every hash / hit site; not done.
- Classic-arena puffcap (art id null) stays at 21.8 % outside.
- No redraw; B3-03 to B3-10 not in scope.
