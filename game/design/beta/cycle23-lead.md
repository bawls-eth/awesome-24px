# Cycle 23 - Lead (L): far resting fauna are cheap; the tarantula and the daddy longlegs ship

Branch `cyc23-lead` from 125a6e3. Not pushed. Firebase never touched: offline stubs only, every run reported 0 database attempts.
`firebase-config.js` and `net.js` untouched. Save format untouched. Art unchanged (the two species are the existing cycle 15 / 16 code
art; this cycle only wires them by default). Server: `python3 -m http.server 9101` from the worktree; the "before" numbers come from a
`git archive` copy of 125a6e3 served on 9102. Every browser ran through /tmp/bt.sh.

Owner decision (chat, "Change."): the pin rule "a pass measures >= every sprite" becomes "a pass measures >= every MOVING sprite".
Nothing else in the pin tests was loosened (22% / cap 215, the 20.5% line, cyc13 [1]-[7], the 320 px margin, the 8-pass re-read).

## (1) Far resting strip animals (main.js)

- `refreshFloraFaunaNear` (400 ms): a strip animal (animated `fft_*` Sprite) that is not near the camera (160 px) and whose last
  step has ended declares `_crest = 1`; near again it sets `_crest = 0` and calls `uncull()`. This is the exact rule cycle 14 already
  uses for Image animals (`_cfix`). `stepFloraFauna` also wakes it (`_crest = 0` + `uncull()`) the moment a step starts.
  `_crest` is declared up front on every strip sprite (pool-shape rule).
- `cullOffscreen`: a `_crest` Sprite measured and found beyond the cull line keeps its box (`_cs = 5`) and is read again on the 8th
  pass (first wait staggered by list index, then every 8th pass). On the passes between, it is skipped ONLY while its cull bit is set
  and its kept box is still beyond the current cull line; the pass the line reaches the kept box (camera arrives) it is measured at
  once. `uncull()`, hiding, a forced pass or the end of the rest read it at once (`_cs` reset). Anything inside the line, every
  walking sprite and every non-fauna Sprite take the old path (measured every pass).
- An animal only moves while it is within 160 px of the view (well inside the 320 px line), so a kept box is the true box.

## Measured per pass (probe: scratchpad c23/probe.js, standing still, 121 passes, Date shifted to the UTC time shown)

Today's (2026-11-29) Bug-Off is live 14:00-16:00 UTC (`bugOffStartHour()` = 14), so 14:30 is the live window; 20:30 is the slot the
brief named (not live today). Line = 20.5% of objects (200.5 at 978); cap = 22% (215).

| clock (UTC) | build | objects | sprites | mean | max | moving sprites (mean) | headroom to 20.5% (max) | to cap 215 (max) |
|---|---|---|---|---|---|---|---|---|
| 03:00 | before (125a6e3, default) | 978 | 187 | 192.6 | 197 | 15.7 | 3.5 | 18 |
| 09:00 | before | 978 | 187 | 191.4 | 199 | 21.2 | 1.5 | 16 |
| 14:30 Bug-Off live | before | 978 | 187 | 192.6 | 213 | 21.6 | -12.5 | 2 |
| 20:30 | before | 978 | 187 | 193.2 | 202 | 21.5 | -1.5 | 13 |
| 23:30 | before | 978 | 187 | 191.9 | 201 | 16.3 | -0.5 | 14 |
| 20:30 | before + `?ffstaged=1` | 978 | 197 | 202.7 | 208 | 21.7 | -7.5 | 7 |
| 03:00 | after (default, both species on) | 978 | 197 | 95.4 | 108 | 16.9 | 92.5 | 107 |
| 09:00 | after | 978 | 197 | 95.2 | 110 | 22.7 | 90.5 | 105 |
| 14:30 Bug-Off live | after | 978 | 197 | 96.0 | 117 | 20.9 | 83.5 | 98 |
| 20:30 | after | 978 | 197 | 95.2 | 109 | 21.9 | 91.5 | 106 |
| 23:30 | after | 978 | 197 | 94.0 | 108 | 16.1 | 92.5 | 107 |

("max" is the single worst pass; the tests assert the mean.) Worst clock after: Bug-Off live, max 117, 83 objects under the 20.5% line.
About 125 strip animals rest far at any time; both new species fit with large headroom, so both ship.

## (2) The staged species ship by default (mm-town-fauna.js)

`stagedOn()` is now true unless `?ffstaged=0`; `?ffstrips=0` still turns every strip off. 5 tarantula + 5 daddy longlegs specimens are
animated Sprites (`fft_tarantula`, `fft_daddy_longlegs`, cell 16). Cache tags bumped in game/index.html:
`main.js?v=20261129c23`, `shared/mm-town-fauna.js?v=20261129c23`.

Screenshots (offline, zoom 3, camera on the first specimen; both drawn, not culled):
`img/cyc23-lead-tarantula-1280x720.jpg`, `img/cyc23-lead-tarantula-390x844.jpg`, `img/cyc23-lead-daddylonglegs-1280x720.jpg`,
`img/cyc23-lead-daddylonglegs-390x844.jpg`.

## Test edits (each one, with the reason)

Shared helper used where the sprite rule was asserted: per pass, count the Sprites whose x / y / rotation changed since the previous
pass ("moving"), and require `measured - moving >= 0` on EVERY pass (slack), plus that it was sampled on every pass. This replaces
`measured(mean) >= sprites` only; it is per pass, so it is stricter in form than a mean.

| test | edit | reason |
|---|---|---|
| cyc9-lead-town-cull-pin [1] | `info.measured >= info.sprites` -> per-pass slack >= 0 (and >= 10 passes) | owner rule change |
| cyc14-lead-town-cull-rooted [1] | same | owner rule change |
| cyc16-lead-town-cull-bugs [1] | same | owner rule change |
| cyc4-town-cull-alloc | same | owner rule change (same "every sprite" clause) |
| cyc16-lead-town-cull-bugs [5] | picks a far Sprite that is not a resting animal (`_crest !== 1`) and walks it 1 px/frame | the sprite it picked was not moving; with the new rule a resting animal is not required every pass. The check is now on a sprite that really moves |
| cyc13-lead-town-cull-far [6] | same as above | same |
| cyc10-lead-town-cull-sprites [1] | the "once per pass" set is non-still sprites that are not resting far; calls window widened only by <= 1 read per 8 passes per resting animal; `missed === 0` kept | same rule, expressed on helper calls |
| cyc16-art-tarantula | old "default" checks now run on `?ffstaged=0`; old `?ffstaged=1` art checks run on the default Town; + one check that the default bakes tarantula, daddy longlegs and salamander | the species are default-on now; every art assertion unchanged |
| cyc15-art-forest-floor | old "default" check runs on `?ffstaged=0`; art checks on the default Town | same |
| new: cyc23-lead-town-cull-rest | [1]-[7], see the file header | fails before (6 FAIL on 125a6e3), passes after |
| test-tiers.json | the new test classified browser / full | run-all-tiers requires it |

## Results (new code, port 9101, each run solo, one after the other)

See the summary below (filled from scratchpad c23/suite/summary.txt).
