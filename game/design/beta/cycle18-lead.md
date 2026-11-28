# Cycle 18 - Lead (L): the two racy checks that blocked cycle 17

Branch `cyc18-lead` from 8e0af87. Commits: 9320413 (Isles air hint), de5003d (Town cull). Not pushed. No test, threshold or pin
was edited. Firebase was never touched: offline stubs only, every run reported 0 database attempts.
Server: `python3 -m http.server 9101` from the worktree (new code). For the "before" numbers I used a `git archive` copy of 8e0af87
served on 9102. Every browser ran through /tmp/bt.sh.

## (1) cyc15-s-systems [69 air]: the check is wrong, not the code

**Cause, from failing runs.** I ran a scratch copy of the test that prints `r` and the meter before `envSet` (diag69.js, scratchpad).
On base 8e0af87 that gave 6 PASS and 2 FAIL in 8 runs, and the result follows one thing exactly:
- **PASS (6/6):** `I.env().o2` is still `{t: 96.2, left: 0, empty: true}`. That is the meter latched before `envSet(0, 5)`. With
  `step(0,0,0.05)`, `envStep` (10 Hz, `envS.acc < 0.1` returns early) did not tick, so `airHint()` saw a stale "out of air" meter.
- **FAIL (2/2):** `envStep` did tick (the leftover `envS.acc` was 0.05 or more; it depends on how many soothe and feed steps ran).
  The live meter was then `{t: 5.117, left: 84.9, empty: false, warn: false}`, so `airHint()` correctly returned '' and the
  guard line won.

`envSet(w, o)` sets the seconds of exposure (`meter(t)`: t = seconds exposed, left = 90 - t), and other tests rely on that
(`envSet(0, 72)` means low air, `envSet(0, 90)` means empty). So `envSet(0, 5)` means 85 s of air left, which is not low. The check only
passed when the hint read a stale latched meter. This is the opposite of what the brief assumed: the stale value was the danger one, not the calm one.
(The KO_AND_TAME comment "keep the Air meter full while feeding" next to `envSet(0, 90)` suggests the author read the argument as
seconds left.)

**Code change (9320413), as requested.** `airHint()` now reads the live meter: a new `airLive()` evaluates
`ENV.oxygen(envS.o2T, false, tank)` and uses the same low rule (`warn || left <= AIR_WARN`). The hint text uses the live `empty`.
The arrow, the sparkle rule and the toasts still use the latched flags (they run on the 10 Hz / 5 Hz ticks).

**Checks run (new code, port 9101):**
- Real `cyc15-s-systems.test.js`, ONLY=69, 5 solo runs: **5/5 FAIL** on the two [69 air] checks, deterministically, with live meter
  t=5.117, left 84.9. Full `cyc15-s-systems.test.js` once: 2 FAILED (the same two), everything else passed.
- Scratch copy with only the premise corrected, `envSet(0, 5)` -> `envSet(0, 85)` (5 s left), ONLY=69: **10/10 consecutive PASS**
  (all four [69 air] checks).
- cyc13-ui, isles-first-ten, beta-w18-isles-howto, isles-access, cyc16-ui-isles-toast: one solo run each, all exit 0.

**Unresolved: needs a coordinator decision.** With 9320413 the stamp is red on [69 air] every time, where before it was red about
half the time. The test has to change, and I did not change it. The one-line fix is `I.envSet(0, 5)` -> `I.envSet(0, 85)` on line
132 of cyc15-s-systems.test.js (it passed 10/10 above). The alternative is to drop 9320413 and keep the flaky check. Do not cherry-pick
9320413 without the test fix.

## (2) cyc13-lead-town-cull-far [7]: raised legitimately

**Cause.** Two probes (cull18c.js and cull18d.js, scratchpad) attributed each 40-pass arm's measures to object classes. The real
mark saving (fish shadows, butterflies, a far ring and the 🔍 label) was about 7.5 to 10 objects per pass in every run. Two
time-varying populations that have nothing to do with the marks were hiding it:
1. **Rooted re-reads came in bursts.** All ~289 `_cfix` boxes were re-read on the same 8 passes of every 64, because they settle
   together at load with the 8-pass stagger and then wait +56. That made a burst of 24 to 35 re-reads per pass, then none for
   56 passes, so a pass swung from 185 to 222 measures. The rooted share of a 40-pass window ranged from 0.2 to 7.2 per pass, and
   the test's two back-to-back windows sampled different parts of that cycle (one probe: "Image settled/out" 27.1 vs 20.9 per pass).
2. **The sparkle pool and the "E: log" label.** `ffSparkles` follow specimens within 260 px of the player and get `uncull()` every
   frame, and `ffHint` follows the specimen in reach. While shown they were measured on every pass, so 0 to 7 measures came and went
   as animals wandered in and out of 260 px.

**Code change (de5003d, main.js, cullOffscreen and the flora/fauna setup):**
- Each rooted box gets a fixed slot in the 64-pass cycle (`o._cph`, given once, round robin). Its next read is the next pass in its
  slot: `_cv = pass + 56 - ((pass + _cph) & 63)`. That is about 4.5 rooted re-reads on every pass. The wait is never longer than 64
  passes (only the first one is shorter), so cyc14's 64-pass rule is unchanged.
- `ffSparkles` and `ffHint` now declare `_cdraw` (the cycle 16 slow-ambient-mover path the bugs use). When one is found inside the
  cull line it stays drawn and is read again on the 8th pass. `uncull()` never sets a cull bit and hiding resets the mark, so nothing
  in view can disappear.
- The 320 px margin, the 8-pass waits, the sprite rule and every threshold are untouched.

Per-pass rooted re-reads after the change (cull18d.js, 140 passes): 4 or 5 on every pass. The highest pass was 198 measures (was
225). The 40-pass window means were 191.9 to 193.0 (were 188.5 to 196.1).

**Saving distribution for [7], real test, 8 solo runs each:**

| | savings (noMarks - withMarks, objects/pass) | mean | [7] result |
|---|---|---|---|
| before (8e0af87, port 9102) | 2.7 1.9 0.6 2.7 1.6 3.4 4.4 4.0 | 2.7 | 8/8 FAIL |
| after (de5003d, port 9101) | 12.4 11.6 11.7 10.9 12.1 9.8 9.7 9.8 | 11.0 | 8/8 no FAIL line |

With the marks, measures were 191.4 to 192.7 per pass, against about 196 to 199 before.

**Other tests, one solo run each on the new code:** cyc9-lead-town-cull-pin (193 per pass), cyc14-lead-town-cull-rooted (192.9 per
pass, 289 rooted), cyc4-town-cull-alloc, cyc7-lead-hash-alloc, cyc16-lead-town-cull-bugs, beta-s07-town-cull and beta-g13-beach-first
(it reads `ffHint`) printed no FAIL line. My filter did not keep their exit codes or the "ALL PASSED" line, so "no FAIL line" is
what I can claim. Rerun them once in the stamp.

**cyc3-ui-town-labels** failed once in that suite run: "[1280x720] no two static Town labels overlap: 🔍 / Frosty 16x3". Reruns
passed: 2/2 on the new code and 2/2 on base 8e0af87 (ALL PASSED). 🔍 is a moving label and my change does not move or show
anything, so I read it as an existing timing flake. It is not proven unrelated beyond those 4 reruns.

## Not done
- No full stamp (tools/stamp.sh) and no `run-all.js` this cycle (time box).
- 64-pass slots: a rooted box whose `_cfix` is removed (a resting animal that wakes) keeps a future `_cv` up to 64 passes away, as before.
