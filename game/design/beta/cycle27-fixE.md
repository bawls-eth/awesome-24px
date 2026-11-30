# Cycle 27 fix E: the 65 s reward gap on world-shore-f day +1

## Reproduction
The failure depends on the calendar date. Today is 2026-11-30, so the bot's "day +1" is 2026-12-01. On the tip (bbe36c9 plus the fix-B merge, branch claude/animal-crossing-game-7z3roh) `FT_ONLY=world-shore-f FT_DAY=1` gave maxGap 65.4 at 329.8 s, deterministic. It passes on the branch's old base, bbe36c9, only because that tree lacks the merge.

## Diagnosis
- During t=330..395 s the bot stood 279-290 px from one forest_wolf (type `aimed`, art forest_wolf) that stayed at 2.4 hp (12 -> 5.6 -> 4 -> 2.4, then no hit for about 60 s). The wolf is not in RM_HIT_R and its radius is unchanged (hitR 19). It was not behind a wall: 0 wall samples on most frames, 0 bolts absorbed, and the wolf was never inside a solid tile. The bot was not stuck on an obstacle.
- Cause: a stable standoff at the edge of two distance bands. An `aimed` sniper orbits the hero and holds 200-280 px (it approaches when farther than 280, retreats when closer than 200). The bot holds 170-290 px. Both settle at about 280 px. The sniper strafes at about 80 px/s, which moves it about 38 px during the 0.48 s bolt flight, and the hit radius is 19 px. Over the 100 s window about 1100 bolts were fired and the closest one ended 23 px from the wolf.
- Why every bolt missed: touch aim assist (`MMAim.assist`) snaps the aim to the target's centre NOW and discards the manual lead the bot (and a real player) applies. The one-thumb auto-fire path already leads by the target's measured velocity, so the drag path with assist on (the fixture default) was the weaker of the two. In the trace `p.aim` equalled the direct bearing to the wolf within 1 degree on every sample.
- Relation to fix B: unrelated in mechanism. The bigger hit circles only changed which creatures die when, so the date-seeded rng path reached a spawn whose sniper meets the bot at exactly that distance (butterfly effect). The latent defect already existed. A real touch player with assist on can hit the same standoff against a strafing sniper, so this is a real (small) defect and not a harness artifact.

## Change (game code only; RM_HIT_R untouched, gate stays 45 s)
`game/realm.js`, input step, drag branch with aim assist: after `MMAim.assist` snaps to a target, the aim is led by that target's smoothed velocity times the bolt flight time. This is the same formula and 0.6/0.4 smoothing as the existing auto-fire lead. Five new fields (`_asT`, `_asX`, `_asY`, `_asVx`, `_asVy`) are declared in the constructor next to `_afT`. A still target gets no lead, and with no snap (no target in the cone) nothing changes.

## Results
- Day +1 maxGap: 65.4 s -> 7.2 s.
- beta-r4-ftue-day-sweep (all 14 days): ALL PASSED. Gaps by day -7..6: 15.4, 20.6, 15.9, 12.3, 12.4, 7.3, 7.6, 10.2, 7.2, 9.8, 11.9, 15.1, 6.9, 16.2 (worst 20.6 s; it was 25.4 s before).
- ALL PASSED: first-ten-minutes, cyc27-hitbox-coverage, realm-wire, cyc7-lead-hash-alloc, realm-boss, world-ttk, world-boss-rush, cyc25-hitbox, realm-aoe-hitbox, isles-boss-hitbox, run-all-tiers.test.js, plus the aim tests cyc4-assist-realm, cyc4-assist-scale, cyc7-lead-aim-over-hud and shared-mm-pad-aim.

## Test edits
None. Temporary tracing inside first-ten-minutes.test.js was reverted before the commit. Running the tests rewrites game/design/ftue-metrics.json, and that rewrite was not committed.
