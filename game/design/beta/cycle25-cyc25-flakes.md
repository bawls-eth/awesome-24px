# Cycle 25 - cyc25-flakes (role S, Game Systems): stamp reliability

Branch `cyc25-flakes`, server port 9119. No game code changed; every edit is test setup or harness. No assertion or threshold changed.

## 1. Recurring flakes (stamps 40-50, /tmp/stamp*.out + the shard logs left in /tmp/tmp.*/)

Failing suites per stamp, counted over the last 11 stamps: beta-r4-b08-passive-2min 11, a11y-viewport-sweep 7, cyc12-lead-realm-listeners 6,
world-firebudget 5, isles-access 5, shot-readability 4, realm-access2 4, cyc6-art-realm-hit-cue 4, cyc2-art-isles-field 4, world-perf 3,
world-page 3, isles-tundra-mars 3, cyc21-realm-dash-build 3, cyc16-ui-isles-toast 3, arena-world-hooks 3, beta-s02-town-two-tabs 6 crashes
(FAIL-STDERR), cyc9-lead-pool-shapes 2.

## 2. Root causes found and fixed

| Test | Failure seen in the stamps | Class | Root cause | Fix |
|---|---|---|---|---|
| realm-access2 | `one-thumb ... shot down {"killedAt":-1,"shots":0}` | setup timing | ID-51 idle rest (`RM_IDLE_REST_S` = 5 game s) pauses one-thumb auto-fire by design. The idle clock was never reset: game seconds spent loading plus the 3 s "off" sim passed 5 s on a loaded box | `sim()` starts with `a._idleT = 0; a.resting = false` |
| world-firebudget | `6 s of real shore play ... {"maxLive":0,"fired":0}` | setup timing | the same idle rest: resting enemies stand down (no fire) | the "real play" loop sets `a._idleT = 0` each frame (a playing player gives input) |
| cyc12-lead-realm-listeners | `page.click: Timeout 30000ms exceeded`; `why: resting`, `why: overlap`, `why: toast` | setup timing | the idle rest hid the hint (jhBlock = resting); the "Resting" chip widens the zone strip, so the second showNow found an overlap and the ✕ never became clickable (the 30 s click timeout); a notice toast up at that moment hid it too | section [B] keeps the hero awake (rAF loop sets `_idleT = 0`) and waits until `!resting && !_noticeT && jitHint.state().block === ''` before each showNow |
| cyc21-realm-dash-build | `cd 2.63 / 2.61 (needs > 2.55... <= 2.7)`, earlier 2.63 vs 3.0 | wall-clock timing | the cooldown was read after a 60 ms wall-clock wait; a few long frames on a loaded box counted it down | `pressQ` records the value the press SETS (first write above 0 into `abilityCd[0]`, via a temporary accessor that is removed right after) |
| beta-r4-b08-passive-2min | `FAIL-STDERR page.goto: Timeout 30000ms exceeded` (11 of 11 stamps) | harness / load | four cold Realm loads at once in one browser; the `load` event missed 30 s before any check ran | the four `page.goto` calls go one at a time (a promise gate); the 2-minute watch itself still runs side by side |
| beta-s02-town-two-tabs | `route.fetch: Request context disposed` (unhandled rejection, after every check passed) | harness | the renamed-restore check reloads tab B last; its main.js was still in the route handler when `ctx.close()` ran | handlers are tracked and awaited (`Promise.allSettled`) before `ctx.close()`, fulfil is awaited; `helpers.launch()` got the same try/catch `exposeGame()` already had |
| a11y-viewport-sweep | `new a11y offender [isles] contrast #toast 1.01:1 #0c0e1b on #0b0d1a` | harness | the Isles toast fades in (0.2 s opacity transition). The contrast audit skipped mid-fade text only for 0.01 < opacity < 0.99, so the first fade-in frames (opacity <= 0.01) were measured as text of the background colour | text with opacity product < 0.99 is skipped, i.e. opacity <= 0.01 is treated like the opacity 0 that `shown()` already treats as hidden. Resting contrast is still measured for every visible text |
| a11y-viewport-sweep (solo) | ERR_CONNECTION_REFUSED when run alone without BASE | harness | default BASE assumed a server on 9438 | with no BASE the test starts its own static server on a free port, reruns itself with BASE, stops the server. run-all / stamp always pass BASE (no ERR_CONNECTION_REFUSED was found in any kept shard log: it only hit solo runs) |

### Fails before / passes after (deterministic reproduction)

A load flake is luck, so each fix was proven by injecting what a loaded box does (temporary copies `zz-inj{B,A}-*.test.js`, deleted after the
run; B = the HEAD test, A = this branch, same injected line):

| Injection | Before (HEAD) | After |
|---|---|---|
| realm-access2: `_idleT = 4.5` at the end of open() (idle game seconds during a slow load) | rc 1, `killedAt -1, shots 0` (the stamp signature) | rc 0 |
| world-firebudget: `_idleT = 30` before the play window | rc 1, `maxLive 0, fired 0` (the stamp signature) | rc 0 |
| cyc12-lead-realm-listeners: `_idleT = 30` after open() | rc 1, `page.click` TimeoutError (the stamp signature) | rc 0 |
| cyc21-realm-dash-build: four 50 ms `_update` frames right after the Q press | rc 1, 9 FAIL (`cd 2.68` vs 3.0, `2.43` vs 2.7) | rc 0 |

Plain runs of the fixed tests on this branch are in section 4.

## 3. Harness: tools/stamp.sh and run-all.js

- `run-all.js --retry-once` (new, used by stamp.sh): after the shard's pass every failed file gets ONE more run inside the same shard, while
  the other shards still work. A pass there is outcome `retry` ("ok+ ... PASSED ONLY ON THE IN-SHARD RETRY"), listed under `retried` in
  `--results`, in the summary line and in the stamp notes ("PASSED ONLY ON THE ONE IN-SHARD RETRY ... flakes to fix"); it is never counted
  as a first-pass pass (the notes' first-pass count subtracts it) and history counts it in the `solo` bucket so `--list-flaky` keeps naming it.
  A file that fails twice stays failed and still goes to the stamp's solo rerun. The retry and the old `--rerun-failed` share one loop
  (`rerunFailed`), so cyc9-lead-stamp-stderr's pin (failDetail used exactly twice) still holds: checked, ALL PASSED.
- stamp-merge.js reads `retried`; checked with a synthetic shard file: notes say `1/3 on the first pass. PASSED ONLY ON THE ONE IN-SHARD RETRY ...: b.test.js. STILL RED ...: c.test.js`.
- Why it cuts wall time: stamp 49's serial solo pass took 733 s for 9 files and stamp 50's 223 s for 6, run after all four shards
  finished. With the retry inside the shard those reruns overlap the other shards; only a file that fails twice still costs solo time.

## 4. Measurements

- Before (stamps 49 and 50, from /tmp/stamp49.out, /tmp/stamp50.out): shards 3782-3841 s and 3024-3348 s; first-pass failures 9 and 6; solo
  pass 733 s and 223 s; all passed solo.
- After (this branch, a box loaded by the other agents: load average about 5 on 4 cores): `run-all.js --files <the 6 fixed tests + isles-access +
  cyc9-lead-stamp-stderr> --retry-once` gave 8 passed, 0 failed, 0 retries used, 299.9 s (passive-2min 156 s, listeners 20 s, firebudget 21 s,
  access2 53 s, dash 5.5 s, two-tabs 19 s, isles-access 26 s). That is one run of a targeted shard, not a full shard of 170: it shows the fixed
  tests pass and the new flag works on real runs. It does not measure the full-stamp wall time; the coordinator's next stamp will.
- a11y-viewport-sweep: the full 11-minute sweep was NOT run here. Only the start of the no-BASE path was checked (it started its own server
  and pages loaded: PASS lines for hub-home at 5 viewports). The opacity edit is untested by a full run.

## 5. Not done

- cyc6-art-realm-hit-cue (bullet trail / white core pixel counts small on some runs), cyc2-art-isles-field (`pure: one full grass chunk < 3 ms`,
  a wall-clock perf threshold measured with performance.now: 3.03-4.04 ms under load), shot-readability, world-perf, world-page,
  isles-tundra-mars (`6b a tap skips the lift-off` read 2007 ms), cyc16-ui-isles-toast, isles-access (`waitForLoadState('networkidle')` 30 s
  timeout at the 7th open page; passed in my solo run) and cyc9-lead-pool-shapes [C] (cycle 22's pause / fixed clock / 3 spawned creatures
  plan) were NOT fixed: out of the time box. isles-access: proposal = close the earlier contexts it no longer needs before opening tundra/mars
  (all seven pages stay open and render) instead of waiting longer.
- Shard balancing / overlapping teardown not changed: the four shards already finish within about 10 % of each other (3024-3348 s); the
  wall time is CPU contention on 4 cores shared with other agents, not imbalance.
- The full stamp was not run (coordinator runs it).
