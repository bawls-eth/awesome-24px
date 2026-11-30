# Cycle 26 fix3 (L): enemy HP scales with the REAL forge damage (beta M5)

Branch `cyc26-fix3`, cut from the integration tip 6d613f6, then merged with the tip 27a9d4b. Not pushed. Port 9117. Cache bust `c26e` (`game/index.html` realm.js).
Firebase was never touched: the browser test runs offline (blockDb, every WebSocket closed) and asserts `db.attempts() === 0`. `firebase-config.js`
and `net.js` are untouched. No save format change.

## The bug: why Lv 38 cleared slower than Lv 10
The beta tester's Lv 20 ranger fights with the **Triple Shot bow style**. That fire path (`realm.js _wShot`, and the class volley `_firePlayerVolley`)
rolls crit at `min(50%, own crit + keen)`. Only the plain bolt rolls up to 100%.

The cycle 25 ratio (`MMGearStack.threat`) was the power PRODUCT `(1 + min(1, keen)) x (1 + swift) x (1 + venom / 2) x blast`. It
- counts Keen up to 100% crit, while the bow is already capped at 50% from Keen Lv ~7 on;
- counts Blast (splash only, no single-target damage);
- does not count Leech (so Leech was never the cause).

Real numbers for the tester's builds (same perk values as `cyc26-beta-play.js`):

| Build | Keen total | Real damage gain vs level-1 perks | Cycle 25 ratio | HP x (B 0.7) |
|---|---|---|---|---|
| Keen / Swift / Leech Lv 10 | 57% (bow rolls 50%) | 1.739 | 1.908 | 1.572 |
| Keen / Swift / Leech Lv 38 | 178% (bow rolls 50%) | 2.754 | 3.842 | 2.566 |

So HP grew by 2.566 while the damage grew by 2.754 / 1.739 relative: Lv 38 was predicted 18.9 s per Trial boss against 18.3 s at Lv 10, which matches
the tester's 20-24 s vs 18-20 s.

The forge panel had the same flaw: `_gearDps` used `1 + st.crit` up to 100%, so "61 -> 235 damage/s" was an over-promise on a class weapon.

## The fix
### `game/shared/mm-gear-stack.js` (additive exports)
- **`dpsFactor(totals, ctx)`** = `(1 + swift) x (1 + min(critCap, crit0 + keen)) x (1 + 0.5 x min(1, venom))`:
  - `ctx.crit0` = the fire path's own crit;
  - `ctx.critCap` = what that path rolls (0.5 for a weapon style or class volley, 1 on the plain bolt);
  - venom is a chance, so it counts up to 100%;
  - swift counts fully, because realm.js turns fire rate above 20 shots/s into damage at the same product;
  - leech, reach, pierce, blast, vital and the other affixes add no single-target damage, so they are not counted.
- **`levelFree(sources, opts)`** returns the uncapped totals of the build without its `lv` sources, or `null` when there are none.
- **`threatTotals(full, ref, ctx)`** = `threatRatio(dpsFactor(full), dpsFactor(ref))`.
- **`threatDps(sources, opts, ctx)`** is the pure all-in-one.
- **Exponent.** `THREAT_B` goes 0.7 -> **0.78**, and `THREAT_RMAX` goes 1e4 -> 4000, so `hpScale` stays < 700 (4000^0.78 = 645; the cycle 25 bound).
  No real build comes near r = 4000 (Lv 50 is about 2-5).
- `threat()` is unchanged and still exported. The game no longer calls it.

### `game/realm.js` (small, local)
- **`_calcStatsNow`** (non-pure calls only) stores `this._thrT = { full: stk.totals, ref: levelFree(src) }`. Without forge levels it stores `null`.
- **`_critCtx()`** returns `{ crit0, critCap }` of the active fire path, with the same conditions as `_wShot`, `_firePlayerVolley` and
  `firePlayerBullet`.
- **`_gearDps(st)`** now uses `_critCtx()` and venom <= 100%. The forge panel's "Damage/s a -> b" and the enemy HP scale therefore read ONE number.
  The browser test asserts that `ratio === panel dps(Lv N) / panel dps(Lv 1)` to 1e-9.
- **`_threatNow()`** is the ratio. It returns 1 without `RM_SCALE_ON` (so `?scale=0` and `?stack=0` are off) and without levels.
- **When the ratio is read:**
  - `enemyHpScale()` reads it live;
  - `setHeroWeapon` refreshes `_threatR`, because a style change moves the crit cap;
  - `_threatR` is still the field that co-op `ps` sends.
- **Unchanged:**
  - co-op: the host decides, and the protocol is unchanged (the `ps` field from cycle 25, clamped 1..1e4 by the host; `hpScale` clamps to 4000);
  - rewards: they are paid from the enemy type and multipliers, never from HP;
  - player power: the hero stats are byte-identical to `?scale=0`, checked in the browser.

**Can the real DPS be read cleanly at the HP-spawn call sites?** No, and it does not need to be. The HP sites only call `threatHp(e)` /
`enemyHpScale()`. The real damage/s depends on:
- the stats pipeline (`stk.totals` exists only inside `_calcStatsNow`);
- the active fire path (`this.weapon` / `heroProfile`, which can change after the stats were computed).

So `_calcStatsNow` keeps the two totals and the ratio is computed when it is read. That gives the same factor `_gearDps` uses, without a second full
`_calcStatsNow` and without a second `MMGearStack.stack(` call in realm.js (the cycle 23 test pins exactly one).

**Display change.** The forge panel's Damage/s on class weapons now includes the weapon's own crit and stops at the 50% cap. The numbers are lower and
honest. On the plain bolt it is unchanged, except that venom stops at 100%.

## Numbers
### The beta tester's builds
Tool: `node game/design/beta/tools/power-scale-sim.js`. Before = the cycle 25 ratio x B 0.7 (what the tester played); after = the real ratio x B 0.78.
Trial times are anchored on the tester's measured 23 s for the no-forge build. Godlands kills per minute are anchored on the measured 61 kills in
60 s (0.98 s per kill = 0.7 s aim + mob time-to-kill).

| Build (Lv 20 ranger, T12 Epic Triple Shot) | Real gain | Ratio before -> after | HP x before -> after | Trial boss, before -> after | Godlands kills/min, before -> after | Tester measured (before) |
|---|---|---|---|---|---|---|
| no forge | 1.000 | 1 -> 1 | 1 -> 1 | 23.0 -> 23.0 s | 61.0 -> 61.0 | 22-24 s, 61 |
| 3 perks Lv 1 | 1.135 | 1 -> 1 | 1 -> 1 | 20.3 -> 20.3 s | 63.2 -> 63.2 | - |
| 3 perks Lv 10 | 1.974 | 1.908 -> 1.739 | 1.572 -> 1.540 | 18.3 -> 17.9 s | 64.8 -> 65.1 | 18-20 s, 43 |
| 3 perks Lv 38 | 3.127 | 3.842 -> 2.754 | 2.566 -> 2.204 | **18.9 -> 16.2 s** | 64.3 -> 66.7 | 20-24 s, 31 |

**In the real browser** (`cyc25-realm-power-scale`, extended; classic wave-5 boss of 120 HP, TTK = HP / panel damage/s):

| Build | Ratio | HP x | Boss HP | Damage/s | TTK |
|---|---|---|---|---|---|
| no forge | 1 | 1 | 120 | 35.17 | 3.412 s |
| Lv 1 | 1 | 1 | 120 | 39.93 | 3.006 s |
| Lv 10 | 1.739 | 1.540 | 185 | 69.43 | 2.664 s |
| Lv 38 | 2.754 | 2.204 | 265 | 109.98 | 2.410 s |

These match the sim exactly. Rogue Lv 50 sparkwand (the cycle 25 case): ratio 4.39 -> 3.01, HP x 2.82 -> 2.36, TTK 0.64x -> 0.785x of the level-1 time.

**Honest caveat on the measured columns.** The model reproduces the tester's Trial ORDER (Lv 38 slower than Lv 10 before), but it under-predicts the
loss: the tester measured 20-24 s, the model says 18.9 s. It does not explain the Godlands kills dropping 61 -> 43 -> 31 at all: already before,
the model has Lv 10 and Lv 38 faster per kill than no forge. Things the damage/s proxy does not see:
- fire-cooldown frame quantisation (`fireCd = 1 / rate` is reset, not carried, so 16 shots/s fire as 15 at 60 fps);
- the 40 live-bolt cap of a 4-bolt style at high rate;
- bot travel and aim, and one noisy run per build.

These are player-side losses that scaling must not chase. A re-run of the tester's `ttk` / Godlands bot on this branch is the real proof (not done
here; see below).

### Zone 3 boss solo by class (gear-balance-sim base / gain x HP scale, 30 seeds)
**Class-weapon crit model (crit <= 50%, as `_wShot`, the path heroes fire):**

| Level | Rogue (fastest) before -> after | Class median before -> after | z3 mob kills/min (median) before -> after |
|---|---|---|---|
| 0 | 62.8 -> 62.8 | 78.5 -> 78.5 | 17.1 -> 17.1 |
| 1 | 57.9 -> 57.9 | 72.1 -> 72.1 | 18.3 -> 18.3 |
| 5 | 56.1 -> 55.0 | 68.9 -> 68.3 | 19.0 -> 19.1 |
| 10 | 59.0 -> 53.4 | 68.6 -> 65.3 | 19.1 -> 19.8 |
| 25 | **65.8** -> 50.9 | **76.6** -> 62.3 | 17.5 -> 20.5 |
| 50 | 60.4 -> **47.9** | 70.4 -> **58.7** | 18.7 -> 21.5 |

Before, every class got slower from L10 to L25. After, every class is strictly faster at each level. Fastest at Lv 50: rogue 47.9 s, then warlock
50.1 s.

**Plain-bolt crit model (crit <= 100%):**
- Lv 50: fastest 45.4 s, median 55.5 s (before: 48.5 / 56.2);
- strictly faster at every level.

Full per-class tables:
- `node game/design/beta/tools/power-scale-sim.js 30` (class weapon, after);
- `... 30 sim power` (before);
- `... 30 game` / `... 30 game power` (plain bolt).

## The knob, and too easy / too hard?
- **Exponent B = 0.78, raised from 0.7.** The ratio is now the real gain, so time-to-kill is about `gain^(B - 1)`: strictly falling for any B < 1.
  B only sets how much each level pays.
  - With 0.7, the fastest class at Lv 50 sat at 45.03 s, on the edge of the window.
  - With 0.78, it is 47.9 s on class weapons and 45.4 s on the plain bolt, so both fire paths are inside 45-60 s, and the class median is 58.7 s
    (at most 60).
  - 0.8 would push the median to about 60.
- **Read on difficulty:**
  - Late game is no longer harder than investing deserves:
    - the Lv 38 build clears a Trial boss in 16.2 s, against 17.9 s at Lv 10 and 23 s at no forge;
    - zone 3 kills per minute rise with every level instead of falling.
  - It is not trivial either:
    - a Lv 50 rogue still needs 48 s for a zone 3 boss solo, against 27 s unscaled;
    - the Lv 38 ranger's Trial boss has 2.2x HP.
  - What remains "too easy" is survival (Leech + Vital), which this fix does not touch. Proposal 3.

## Tests

| Test | Type | Result | Fails before? |
|---|---|---|---|
| `cyc26-fix3-power-scale` (new) | node | 21/21 | yes: the first check (`dpsFactor` / `threatTotals` / `threatDps` missing) fails and exits 1; the HEAD module has no `threatDps` (checked with `git show`) |
| `cyc25-realm-power-scale` (extended, +5 beta checks) | browser, offline, 1280x720 | ALL PASSED (17) | the new checks: yes. Before the fix, `_critCtx` is missing, so the style check fails; the ratio-equals-panel-gain check would read 1.908 vs 1.739 |
| `cyc25-power-scale` | node | 28/28, unedited | - |
| `cyc23-power-headroom` | node | 16/16 | first failed 15/16 when realm.js had a second `MMGearStack.stack(` call; fixed in code (`levelFree` in the module), not in the test |
| gear-balance-sim, class-weapon-sim, cyc24-forge-levels, cyc17-gear-stack, cyc19-forge-stack, cyc24-combine-epic, cyc25-gear, cyc25-armor-levels, cyc25-combine-keep, cyc25-econ, shared-mm-gear-* | node | all passed | - |
| cyc24-realm-forge-levels, cyc25-realm-forge-ui, realm-boss, world-ttk | browser, one at a time, port 9117, after merging the tip 27a9d4b | ALL PASSED each | - |
| world-boss-rush | browser | ALL PASSED before the merge; after merging the tip 27a9d4b (cyc26-bag) it FAILS "each boss gives its normal boss bags only ... no bag left on the floor". It fails identically with realm.js and mm-gear-stack.js reverted to the tip, so the failure is on the tip (backpack 60 / bag change), not from this fix | - |
| `run-all.js --only node --jobs 3` (after the merge) | every node-class test | 172 passed, 0 failed | - |

**`cyc26-fix3-power-scale` covers:**
- `dpsFactor` exact values: the crit cap including the path's own crit, venom <= 100%, and leech / reach / pierce / blast ignored;
- hostile input;
- `levelFree`;
- no forge and level-1 perks give ratio exactly 1;
- the Leech-only build gives exactly 1 at Lv 2..50;
- Keen past the 50% cap: the ratio is flat from Lv 10 to Lv 50 (1.326, against the cycle 25 1.85);
- Blast / Pierce / Reach only give exactly 1;
- the tester's builds: Trial strictly faster at each step after, and Lv 38 slower than Lv 10 before (the bug, asserted);
- time-to-kill strictly falls at every level 1..50 for 6 classes x 2 sparkwand perk sets (gain from the independent power-headroom-sim class-weapon DPS
  model), and for the tester's bow Keen + Swift + Leech;
- the plain bolt: ratio = gain, strictly falling;
- the class-weapon sim: Lv 50 fastest class 45-60 s and strictly monotonic;
- realm.js wiring as source checks.

**The browser test adds:**
- the bow_triple fire path (cap 50%, own 5%);
- no forge / Lv 1: ratio 1 and HP exactly the formula;
- ratio == panel damage/s gain at Lv 10 and Lv 38;
- boss TTK strictly no forge > Lv 1 > Lv 10 > Lv 38;
- `?scale=0` at Lv 38: stats byte-identical and HP today's.

**Test edits:**
- `cyc25-realm-power-scale`: only additive. `open` / `run` take an optional class and an `{ items, eq }` save, the measure also returns
  `_critCtx()` / the style, and the new checks were added. No existing check or threshold changed.
- No other test edited.
- The cycle 25 checks "Lv 50 TTK window >= 0.6x level 1" and "hpScale < 700" pass with the new B, unedited. The second needed `THREAT_RMAX` 4000, a
  code change, not a test change.

## Not done / proposals
1. **No world-mode browser run of a Godlands wave.** The world / dungeon HP sites are unchanged and call the same `threatHp`, which the cycle 25
   source checks pin. The Godlands kills-per-minute figures are the sim model. Re-running the tester's `cyc26-beta-play.js ttk l10 / l38` on this branch
   would give the measured after numbers.
2. **Carry the fire-cooldown remainder.** `p.fireCd += 1 / rate` with a clamp, instead of a reset. This is a player-power change (up to about +10% at
   high swift), so it needs its own balance pass.
3. **Survival is solved by Lv 10 Leech + Vital** (tester). Consider scaling enemy damage by `hpScale^0.15` (the cycle 25 proposal 2), or capping leech.
4. `_dpsWith(uid)` for a different backpack weapon still uses the CURRENT fire path's crit cap (pre-existing: the style follows the worn weapon).
