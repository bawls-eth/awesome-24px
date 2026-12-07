# Cycle 29 A19: test-suite health

Box load was 15-24 on 4 cores during the whole session (20 agents), so every run below was made under heavy load; "idle" runs were not available.

## Found / fixed

| Test | Root cause | Fix |
|---|---|---|
| beta-s07-town-cull | Not a stamp-flake yet, but a latent one found while removing its blind sleeps. After joining, the cull converges over many frames, not milliseconds: at game frame 20 about 40 of the 48 objects overlapping the view were still culled until cull pass ~9 (measured with a debug script, 8 samples). The old `waitForTimeout(1500)` only covered that when the box ran >= ~20 fps. Also `inViewCulled` returned an empty list when nothing was in view (vacuous pass). | Wait on real signals: the cull has run, camera view (position AND size) unchanged for 12 frames, 12 cull passes since, `_cullAt` matches the view; for the 3 teleports the same wait replaces `waitForTimeout(400)`. New non-vacuity checks: >= 10 drawn objects must overlap the view at each spot. 2/2 green under load. |
| dungeon-pickups | Check "a coin 100 px away is magnetised ... (shards rise)": when the hero's own frames had already magnetised every coin before the step ran (`pulled.none`), the test compared shards with a count read AFTER the payout (`mag.s0`), which can never rise. Reproduced under load. Plus blind sleeps (250/700/500 ms) that a loaded box can outlast. | Baseline shards read before the first room clear; sleeps replaced by `waitForFunction` on `got.coin` rising / `chestOpen`. 1/1 green after the fix (failed before). |
| cyc1-art-isles-hitflash | `per < 1` ms per flashing creature was an unscaled wall-clock budget (first-hit build included): the measured 2.9 ms under load. Blind 800 ms sleep. 30 s waits. | Budget via `LS.budget(1)` (exactly 1 ms when idle, scaled up to 6x by load-scale.js), 800 ms sleep -> 3 real rAF frames after `stripsReady()`, goto/wait timeouts via `LS.budget`. 1/1 green at load factor 5.63 (printed 6 ms limit). |
| gear-dungeon-drops | Fixed sleeps (200/300/500/600 ms) between "boss dead" and reading the drops; a loaded box runs fewer frames in that time. | `frames(page, n)` (real rAF frames) after boss death, `waitForFunction(chestOpen)` for the treasure chest. 1/1 green. |
| beta-g08-provoke | Test logic is deterministic (hand-stepped arena at fixed dt; 6/6 green under load 19, no local repro). The only load-dependent parts are the 30 s navigation / ready budgets of the first world load under 4 shards. | goto and ready wait use `LS.budget(30000)`. Honest status: root cause for the stamp failures NOT reproduced; this removes the only load-dependent budget. |

Not reproduced / not touched (no local repro; recurring in the stamp lists): isles-tundra-mars, cyc5-ui-isles-compact, isles-access, first-ten-minutes, cyc6-art-realm-hit-cue, enemy-art, world-perf (cycle 27/28 reports already cover them), world-party (many `.catch(() => {})` on waitForFunction followed by state checks, so these are not hidden; its ms-based `waitForTimeout(300/2000/800)` remain), cyc14-s-systems (32 sleeps, 26.7 s).

## Hidden failures (part 2)

* `game/tests/run-all.js`: a suite that exits 0 while printing a `FAIL ...` line (swallowed assertion / lost exit code) is now a failure (status forced to 1, stderr says "exited 0 but printed a FAIL line (a hidden failure)", so tools/stamp.sh shows it via FAIL-STDERR). Verified with a throwaway suite (reported failed), and the whole node tier ran clean with it: `node game/tests/run-all.js --only node --jobs 2` -> 175 passed, 0 failed.
* Scanned all 734 test files: every suite either calls `done()` (sets `process.exitCode`) or has its own `process.exit(1)` on failure; the 13 files that print an unconditional `ALL PASSED` are each preceded by an `if (bad) ... process.exit(1)`. No test without assertions found (3 files with < 2 assertion calls are gear-balance-sim, shared-no-conflict-markers, isles-bugbash: all gate through `ck`/exit codes).
* Vacuous passes found and strengthened: beta-s07-town-cull (above). Seen but left (the earlier check already fails when the precondition is missing, so not vacuous): cyc27-fixc-ui `3b` (guarded by `t0 && goal.vis`, `3` fails when the toast is missing), cyc7-idle-rest `if (zc.rests)` (both branches assert).

## Shard balance / speed (part 3)

* Sharding is already cost-balanced bin packing from measured `.timings.json` (`--balance`); `.timings.json` is gitignored and absent here, so the slowest-15 ranking could not be taken from real timings. By static fixed waits: total `waitForTimeout` = 1338 calls / 763 s across the suite (about 3 min per shard of 4, so not the main cost of the 1.5 h). Largest: beta-r4-b08-shore-survival 40.4 s (a deliberate real 40 s passive run; could become game-time based but that changes what it asserts, left), cyc14-s-systems 26.8 s (32 sleeps), cyc25-coach-gear 18.5 s, deepdelve-perf 13.5 s (12 s "let the governor settle": could wait on the governor state, left), cyc10-s-first-end 12.3 s, class-unlock-ui 11.1 s, mad-maze-dungeon 11 s.
* Wall time cut: removed ~4.2 s of fixed sleeps in the 4 tests above and replaced the rest with readiness waits (each is now exactly as long as the game needs).

## No more dirty tree (part 4)

* New `game/tests/lib/artifact-guard.js`, required by `helpers.js` (every browser test and ftue test uses it). Unless `WRITE_ARTIFACTS=1` (everything) or `WRITE_METRICS=1` (ftue-metrics.json only), writes to `game/design/ftue-metrics.json` and `game/design/beta/img/**` (fs.writeFileSync / writeFile / appendFile / createWriteStream / fs.promises.writeFile, which is what Playwright's `page.screenshot({path})` uses) are redirected to `<os.tmpdir()>/pixeltown-test-artifacts/<same relative path>`. One central place instead of 26 edited tests; the "INFO wrote ..." lines still print the design path (cosmetic).
* Verified: `cyc1-danger-meter` (3 jpgs) and `town-first-ten` (metrics json) ran, `git status` clean except my edits, files appeared under `/tmp/pixeltown-test-artifacts/`. New unit test `test-artifact-guard.test.js` (node, smoke tier, 5 checks: redirect for jpg and json, committed json byte-identical, opt-in flag passes through, no leftover) -> ALL PASSED.
* Flag-gated writers left as they are (explicit flags already): a11y-viewport-sweep (`A11Y_SEED/PRUNE/REPORT`), the three golden fixtures (`--write`).

## Tests run (real results)

* `node game/tests/run-all-tiers.test.js` -> ALL PASSED (after adding the new suite to test-tiers.json).
* `node game/tests/test-artifact-guard.test.js` -> ALL PASSED.
* `run-all.js --only node --jobs 2` -> 175 passed, 0 failed (311.9 s).
* Browser (via /tmp/bt.sh, own server on 9319): beta-s07-town-cull ALL PASSED 2/2 (failed 3/3 with the intermediate fixes, see its row); dungeon-pickups ALL PASSED (failed before); gear-dungeon-drops ALL PASSED; cyc1-art-isles-hitflash ALL PASSED; beta-g08-provoke ALL PASSED (6/6 before, 1/1 after).

## Edits and reason

helpers.js (load guard); lib/artifact-guard.js (new); run-all.js (hidden FAIL guard); test-tiers.json + test-artifact-guard.test.js (new suite); beta-s07-town-cull, dungeon-pickups, gear-dungeon-drops, cyc1-art-isles-hitflash, beta-g08-provoke (above). No `?v=` strings, firebase-config.js, net.js or game code touched; nothing written to Firebase.

## Not fixed / flagged

* Game observation (not changed, hot path): right after the Town opens the cull leaves ~40 of the ~48 objects that overlap the view culled for about 30 frames (pass 1 measured at camera (0,0), later passes re-use settled boxes). On a slow device that is visible pop-in for ~1-3 s after joining. Worth a look by whoever owns `cullOffscreen` (main.js ~2491).
* Flake causes above marked "not reproduced" remain open; world-party and cyc14-s-systems still carry ms sleeps.
* Only part of the 725 suites could be looped under load: the box (load 15-24) made one browser run take 2-5 minutes, so a full loop-of-5 per test was impossible in the time box.
