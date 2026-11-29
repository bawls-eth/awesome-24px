# Cycle 23 S (Game Systems): weapon power cap raised (MMGearStack headroom 0 -> 0.14)

Owner decision, in chat, answering "weapon power cap: raise it or keep it?": **"Raise it."**

## What changed
- `game/shared/mm-gear-stack.js`: `HEADROOM` 0 -> **0.14**. Nothing else in the module changed: the same soft curve above the knee
  (`knee + room x (1 - exp(-(P - knee) / room))`, room = (knee - 1) x headroom), the same pro-rata scaling and whole-pixel blast, every per-stat hard
  cap (crit 50%, resist 40%, pierce 3) and D's HP / vital / guard / speed / mend curves, the floor at 0, order independence.
  The hard power cap is now T12 1.14 -> 1.1596, T9-10 1.10 -> 1.114, T7-8 1.06 -> 1.0684 (relic pair knee 1.2996 -> 1.3415).
- `?stack=0`: unchanged. realm.js still calls `MMGearStack.stack` only on the stacking path (`src = RM_STACK_ON ? [] : null`) and passes no headroom;
  `opts.headroom: 0` still gives exactly `min(raw, knee)`. The browser test shows the `?stack=0` hero stats are the old numbers (rate 6, crit .063).
- `game/realm.js`: comment only (powerAtCap explains the new ceiling); cache tag `realm.js?v=20261129c23s` in `game/index.html`
  (mad-maze/index.html loads mm-gear-stack.js and realm.js without a `?v=` tag, so nothing to bump there).
- Save formats: untouched (no new key). Soulbound rules, seeds, firebase files: untouched.

## Why 0.14 and not 0.2
New tool `game/design/beta/tools/power-headroom-sim.js` runs the realm stacking path (rolled affixes + up to 3 forged perks + armour + set extras, the
same knee as `_calcStatsNow`) through the gear-balance-sim single-target DPS model (mirrored constants), for all 14 classes, T12 Epic sparkwand (sig
venom), the BEST N-subset of legal weapon perks per class (worst case), 200 seeds. Pin statistic: the mean over seeds of
T12 Epic / old Epic Spark Wand (it reads ~0.02 higher than gear-balance-sim's ratio-of-means at N = 0: 1.811 vs 1.79, so it is the stricter one).

Worst class (ranger / punk / trickster, heavy & light; robe 0.002-0.004 lower), banded (non-relic) build, 1-3 forged perks:

| headroom | mean ratio, worst class | luckiest seed |
|---|---|---|
| 0 (before) | 1.851 | 1.861 |
| 0.10 | 1.871 | 1.884 |
| 0.12 | 1.875 | 1.888 |
| **0.14 (chosen)** | **1.879** | **1.892** |
| 0.15 | 1.881 | 1.894 |
| 0.18 | 1.886 | 1.901 |
| 0.20 (D's estimate) | 1.889 | 1.904 |

0.2 keeps the mean under 1.9 but only 0.011 under, and the luckiest seed breaks it (1.904). The rule "largest headroom that stays at least 0.02 under
the pin" gives 0.14 (1.879; 0.15 is 1.8808, 0.019 under). At 0.14 every seed also stays under 1.9.

Per class, headroom 0.14 (mean over 200 seeds; n = forged perks):

| class (family) | n0 | h0 n3 (before) | n1 | n2 | n3 | max seed |
|---|---|---|---|---|---|---|
| ranger, trickster (light), punk, paladin, berserker, bruiser (heavy) | 1.811 | 1.851 | 1.875 | 1.879 | 1.879 | 1.892 |
| rogue, shadowPaw (light) | 1.807 | 1.843 | 1.865 | 1.870 | 1.870 | 1.883 |
| frostcaller, graveTender, warlock, druid, necromancer, herald (robe) | 1.795 | 1.850 | 1.869 | 1.877 | 1.877 | 1.892 |

## The sims, before / after
- gear-balance-sim: byte-identical output before and after, ALL PASSED (158 gated rows). It models one rolled weapon (per-item cap
  `MMGearAffix.roll` 1.14), not the stack, so the raise cannot move it: DPS T12 Epic / old Epic 1.79 (sets off) / 1.80-1.81 (sets on) every class.
- class-weapon-sim: identical, ALL PASSED (9). isle-boss-sim: identical apart from its wall-clock line. economy-sim (beta/tools): identical.
- world-ttk, realm-boss, world-boss-rush (browser): ALL PASSED before and after.
- Boss solo (z3, T12 Epic, gear-balance-sim times scaled by the stacked DPS gain, 3 forged perks): fastest class rogue 63.3 s -> 62.1 s (h 0) ->
  **61.3 s** (h 0.14); floor 55 s. Class median about 79 s -> about 77 s.
- Forge value (cyc19-forge-stack report): mean extra weapon power from perks 2-3: T9 r2 0.0195 -> 0.0303, T12 r3 0.0228 -> 0.0364.
  Costs unchanged.

## Forge "Power is at its cap" note (cycle 20)
`powerAtCap()` is unchanged: raw >= hard. hard is now the raised ceiling. The cyc20 AT-CAP fixture (T9 Rare a 57 + forged Swift, raw 1.1398) is
still over the new T9 ceiling 1.114, so the note shows; the BELOW fixture (raw 1.0991) stays hidden; `?stack=0` hidden. cyc20-ui-forge-cap passes
without an edit. Between the knee and the ceiling a perk now adds something real, and the note is hidden there.

## Tests
- New `game/tests/cyc23-power-headroom.test.js` (node, smoke tier): 16 checks, 6 fail on the old module (HEADROOM 0) and all pass now: the cap is
  the new value at every band; the closed-form soft curve; a forged power perk on a capped T12 Epic (a 17, own rolls 1.1393) lifts power above 1.14;
  each further perk adds more (diminishing, under 1.1596); the Dread boost on a capped weapon adds; the pin per class <= 1.88 mean and <= 1.9 for
  every seed, 0-3 perks; the raise is real (worst mean up > 0.01 from h 0); hard caps, floor 0, order independence; ?stack=0 (realm.js only calls the
  stack on the stacking path, `headroom: 0` = min(raw, knee)); relic builds move by <= 0.005.
- Existing tests updated ONLY where they hard-coded the old cap value (same strictness, new value):
  1. `cyc17-gear-stack.test.js` "default (D: power headroom 0)..." -> pins HEADROOM 0.14 and the exact closed-form curve value (was min(raw, knee) and
     HEADROOM === 0).
  2. `cyc17-gear-stack.test.js` "scaled affixes stay at or under the cap (within 1%)" -> the cap is the hard cap 1.1596 (was 1.14), same 1% band.
  3. `cyc17-gear-stack.test.js` "T9 Rare wand (a 57) + forged Swift" -> power 1.0991 -> the T9 soft-cap value 1.1132 to 1e-9 (was 1.1000).
  4. `cyc19-forge-stack.test.js` "three stacked perks never pass the power cap" -> the cap is `power.hard` and is checked to be knee + (knee-1) x 0.14
     (was the knee). Its report-only "power at the cap in N seeds" line still counts eff >= knee.
  5. `cyc17-realm-gear-stack.test.js` (browser) "?stack=0: the forged Swift is trimmed..." -> stacked power is the T9 soft value (1.1132, hard 1.114)
     to 1e-9 (was 1.10). The ?stack=0 half of that check is untouched and still passes with the old numbers.
- `test-tiers.json`: the new test is classified (node, smoke: run-all-tiers requires every node test in smoke).
- Green: cyc17-gear-stack 25/25, cyc19-forge-stack 39/39, cyc17-realm-gear-stack, cyc19-realm-forge-stack, cyc20-ui-forge-cap, cyc20-ui-forge-fit, all
  17 gear-* tests, shared-mm-gear* (affix, forge, sets, gear, drops, soulbound), `run-all --only node` 160/160 after the tiers entry. The full browser run-all was
  not run (time box); the browser tests listed above were run one by one on port 9105, offline (they assert db.attempts() === 0).

## Finding for the owner (not changed): relic builds already pass the 1.9 pin, before this cycle
The stacking knee is the product of the power caps of the pieces that "carry power", and realm.js counts ANY signature relic armour (including
`arm_sig_dread`, whose signature is ward) as one: knee 1.14 x 1.14 = 1.2996. With forged perks on the weapon, the stacked ratio at headroom 0 is
already **1.94-1.97** (Dread relic + Dread pair, 1-3 perks) and **2.00-2.04** (Oracle venom relic), luckiest seed 2.07. The raise changes these by
<= 0.001 (their raw power stays under the 1.2996 knee), so this is pre-existing (cycle 17 chose "allow" for relic pairs, cycle 19 added the extra perks).
Options: (a) count only relics whose signature is a power affix (oracle venom, wyrm / maw blast) in the knee, (b) cap the relic-pair knee at
knee(weapon) + one relic's room, (c) accept it. (a) / (b) nerf live builds, so they need an owner call.
