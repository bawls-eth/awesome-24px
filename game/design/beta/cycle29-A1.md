# Cycle 29 A1 - armour-level ceilings + leech lock (+ 33% damage floor)

Implements proposal A (+D) of `cycle28-lategame.md`.

## Found
- A heavy Vital + Ward Lv 25-50 build never died to a zone 3 boss at lambda <= 0.6 (sim: >600 s), Vital +300% HP at Lv 50 (1457 HP), Ward wasted past Lv 14.
- Sim with caps + lock only (floor 25%): Lv 50 z3 boss lambda 0.6 = 574 s, so the optional 33% floor IS needed (with it: 264 s).

## Fixed (game/realm.js, game/shared/mm-stats.js)
1. `rmLvKnee(x, knee, ceil)` (new small function above `RM_ARM_LV_KEYS`) applied to the armour-level excess in `_calcStatsNow`: vital knee 0.75 / ceiling 1.25, ward knee 12 / ceiling 18. Identity below the knee, strictly rising, fleet / resist / mend untouched.
2. `_gearTick`: no leech payout for 1.0 s after `_gHurtT` (the bank is kept, still max 3 HP, paid when the lock ends).
3. Damage floor 25% -> 33%: `MMStats.GUARD_FLOOR = 0.33` in `damageTaken` (exported) and the `_guarded` fallback in realm.js (with 1e-9 float guard).
Measured in the real code (heavy T12 Epic, Lv 1 / 5 / 10 / 25 / 50 vital): HP 403 / 518 / 642 / 822 / 856 (was 403 ... 970 / 1457). Matches the sim P3 row: z3 boss at Lv 50: lambda 0.6 >600 s -> 264 s, 1.2 328 -> 110 s, 2.0 209 -> 72 s; Lv 25 253 s. No-forge player: no armour-level term, unaffected. Early levels (below the vital knee, and ward below 12) unchanged; the floor changes only bolts where guard already cuts below 33% (e.g. raw 10 vs guard 10: 3 -> 4 HP).

## Tests (real results)
- NEW `game/tests/cyc29-a1-armour-ceilings.test.js` 13/13 (registered node/smoke): ceilings, strict rise Lv 1<5<10<25<50, Lv 50/Lv 1 HP < x2.2, guard gain <= 18, ?stack=0 = Lv 1, plain armour, 33% floor, leech lock 0 / 0.5 / 0.99 s locked, 1.0 s pays, bank kept. Fails on old code (no rmLvKnee, 25% floor, no lock).
- Pass: cyc25-armor-levels, cyc24-forge-levels, cyc25-power-scale 28/28, cyc23-power-headroom 16/16, cyc17-gear-stack 25/25, cyc26-fix3-power-scale 21/21, gear-balance-sim ALL PASSED, shared-mm-stats-patterns, run-all-tiers, browser (bt.sh) cyc25-realm-gear, cyc25-realm-power-scale, cyc26-hero-level ALL PASSED.
- cyc27-fixa-gear (browser) timed out / errored in the F7 coach-tip section on the loaded shared box; it checks no guard / vital, not rerun to completion.

## Test edits (reason)
- `shared-mm-stats-patterns.test.js`: "25% floor 10 vs GRD 50 = 3" -> 33% floor = 4 (+ 30 vs 50 = 10, GUARD_FLOOR === 0.33): intended floor change, same strictness.
- `gear-balance-sim.test.js`: the mirrored formula `ceil(raw * 0.25)` -> `0.33` and its comment; gated rows all still pass.
- cyc25-armor-levels / cyc24-forge-levels / cyc25-power-scale / cyc23-power-headroom needed no edit (they only assert monotonic rise and ceilings that still hold).

## Not fixed
- Lv 25 -> 50 vital/ward now gain under 5% (accepted in the proposal; the vital ceiling could be raised to 1.5).
- cyc27-fixa-gear browser run not completed (see above).
