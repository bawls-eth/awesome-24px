# Cycle 29 - A7: combat feel + boss fights

Branch worktree `agent-ac7458ae743edb379`, server port 9307, offline pages only (blockDb, closed sockets, stubbed Town/hub). No Firebase traffic, no cache-bust tag touched, `firebase-config.js` / `net.js` untouched. No new arena fields.

Method: stepped the real `arena._update` with fixed dt (1/240 .. 0.05) on the Mad Maze offline page, counting the real `fireEnemyBullet` / `firePlayerBullet` calls; read the boss, slam, Trial layer, dungeon wall and sweep code against the hurt circle (15 px, unchanged).

## Found / fixed

1. **Hero fire rate depended on the frame time (fixed).** `p.fireCd = 1 / rate` discarded the overshoot of the frame the shot landed in. Stat 7.5 shots/s, measured over 20 s: 144 Hz 7.2, 120 Hz 7.1, 60 Hz 6.7, 30 fps 6.0, 20 fps 6.7. Fix (`game/realm.js`, `_updatePlayer`): `p.fireCd = Math.max(p.fireCd, -dt) + interval` (carry at most one frame, so idle time never banks a burst). Now 7.5 +-3% at every rate. **Balance note for the integrator:** a 60 Hz hero's real DPS rises by about 12% (6.7 -> 7.5, the number the stat sheet already shows); 30 fps phones by 25%. Enemy cadence is NOT changed (see "not fixed" 1), so against enemies the 60 Hz hero is slightly stronger. If the owner wants the old 60 Hz feel, lower `RM_PLAYER.fireRate` to 6.7 instead; the frame-rate independence stays.
2. **Boss ground slam ignored i-frames (fixed).** `slamTick` (world, `realm-world.js`) and the dungeon `slamTick` (`dungeon.js`) called `_hitPlayer` directly, so a dash (0.4 s i-frames) or the 0.5 s after a hit did not protect from a slam that landed, unlike every bolt and the lava. Now `dmg > 0 && !(p.iframes > 0)`. Verified: old code 2 hits with i-frames up, new 0.

## Checked, no defect (numbers)

- Boss phases: 1 -> 2 -> 3 in order (hp 99 / 65 / 32 % entry), 1.0 s shield between, bolts cleared on each change; a big hit can skip phase 2 (want = 3 straight from 1), harmless (only the adds of phase 2 are skipped). Boss killed in the bot run at both 60 and 30 fps (wave 5 boss, 1 boss kill each). No stuck/invulnerable boss: invuln only counts down in `_updateBoss`, `world.onLethal` has no implementer.
- Ring gaps: a ring of n bolts at distance d has chord gap 2d sin(pi/n); the hero (hurt 15, gap needs >30) cannot slip between at d < 66 px (n 14), 77 (n 16), 96 (n 20), but hero speed 235 > bolt speed 135-150, so a hero moving away outruns every ring; spawn-inside-hero only happens when standing within 15 px of the boss, then the 0.5 s i-frames absorb it. Phase-3 double spiral (0.4 rad / 0.1 s, two arms) leaves no still spot within ~115 px of the boss, intentional bullet-hell pressure.
- Trial layers: sweep line gap = 3 slots x 28 px (clear 82 px after hurt), spawns 140-300 px away with a 0.8 s warning; lead shot 207 px/s, windup 0.6 s. Dungeon wall pattern: 30 px spacing, 100 px gap (70 px free). Bolt step at the dt cap (0.05 s) is 11.75 px for a 235 px/s bolt, below the 15 px hurt radius (no tunnelling); the loop caps a 200 ms hitch to 50 ms of sim, so a hitch never skips a volley or a phase.
- Slam telegraph vs hit: ring radius R, damage for hero centre within R + 12 (boss body offset), hero body 11: the ring touches the hero body at R + 11, so no hit without the ring overlapping the hero. OK.
- Shake / flash: all screen shake goes through `shakeAmt()` (0 under reduce-motion); the hit vignette goes steady under reduce-motion and off with the flashes pref; telegraph pulse is static under reduce-motion.

## Tests

- New `game/tests/cyc29-a7-combat-feel.test.js` (browser, full tier, registered in `test-tiers.json`): fire rate within 3% of the stat at 144/120/60/30/20 fps and no burst after idle; a landing world slam hits 0 times with i-frames, and is hit without them. Old code: 2 FAIL (rates `{20:6.7, 30:6, 60:6.7, 120:7.1, 144:7.2}`, slam hits 2 with i-frames); new code: ALL PASSED (6/6).
- `run-all-tiers.test.js`: ALL PASSED.
- Neighbours on the new code: `gear-boss-splash` ALL PASSED (world and dungeon slams), `realm-progress` ALL PASSED, `realm-wire` ALL PASSED, `realm-boss` ALL PASSED, `cyc27-blast-realm` ALL PASSED. Others listed at the foot of this file.

## Test edits and why

| file | edit | why it keeps the strictness |
|---|---|---|
| `game/tests/gear-boss-splash.test.js` (STEP) | the hero's i-frames are 0 on the frames the slam wind-up lands (`w <= 1.5/60`), 1e9 otherwise (was 1e9 always) | the file parked the hero at `iframes = 1e9` only to keep it alive and the stubbed `_hitPlayer` recorded the slam through it; with the intended i-frame rule the slam needs a hero in the open. Every assertion is unchanged, and the "no slam" cases still see 1e9 on every other frame so any stray damage still fails them |

## Not fixed

1. **Enemy fire cadence is frame-time dependent** (same `cd = X` pattern): bolts/s at dt 1/120, 1/60, 1/30, 0.05: spiral enemy 10.7 / 9.8 / 9.8 / 9.8 (ideal 11.1), boss phase 1 22.9 / 21.8 / 19.8 / 21.5, boss phase 3 25.3 / 24.0 / 21.9 / 26.7, ring 6.3 / 6.3 / 6.3 / 5.6, aimed flat. So a 30 fps device fights a 10-14% thinner boss. Carrying the overshoot there would make the tuned 60 Hz fights 10-13% denser: a balance change for the owner (or A1-A3), not a bug fix.
2. Phase skip on one very large hit (see above) and the phase-2 adds being skipped: harmless, left.
3. Bots here did not clear wave 1 quickly (~100 s with a non-dodging, retreating bot); not a game defect, only the bot's retreat rule.

## Neighbour results (new code)

`cyc7-lead-aim-over-hud` ALL PASSED, `world-bosses-extra` ALL PASSED, `beta-g23-trial-enter` FAILED once (`1b. Enter still fires: shots 0`, box under load, real-time 12-frame window) and ALL PASSED on the immediate rerun; the carry can only add shots, so it is a timing flake of that test, not a regression.
