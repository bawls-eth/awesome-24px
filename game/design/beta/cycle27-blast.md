# Cycle 27 - Blast perk: more explosion splash damage

Owner request: "Make it more explode splash damage." (the Blast weapon perk, forge id `blast`, "Blast +N px splash").

## What changed

| | before | after |
|---|---|---|
| radius | 24 + v px | 30 + v px (cap 80) |
| share of the hit | flat 0.30 | 0.45 + 0.35 v/(v+40) (cap 0.8) |
| inner (full damage) / edge share | 0.35 r / 0.50 | 0.50 r / 0.65 |
| max targets | 3 | 4 (5 from v >= 30) |
| ring | 0.6 r -> r, alpha .25 fill, 2 px | 0.6 r -> 1.15 r overshoot, alpha .4 fill, 3 px; small explosion sprite from r 36 (was 40), sized max(64, 1.8 r) |

v is the summed Blast px (tier 4-12 px at level 1, forge level n: v1 n^0.85). The numbers live in `MMSplash.blastSpec` / `blastFrac` /
`groupGain` (game/shared/mm-splash.js); `_calcStats` (realm.js) fills `st.splashR/Frac/Max` from it. A splash STYLE (staff_comet ...) keeps its own
spec and gains the Blast px plus the share growth (`frac + (blastFrac(v) - 0.45)`).

Numbers for a 10-damage hit, adjacent neighbour at 10 px (v1 = 8): old 3.00 -> new 5.08 (+69%); at 20 px old 2.2 -> 4.3 (about x2).
At every tier px 4..12 and every distance inside the old radius the new splash is >= +60%.

| forge Lv | v px | r | share | targets | group gain (Damage/s) | dmg on 10 px neighbour |
|---|---|---|---|---|---|---|
| 1 | 8 | 38 | .508 | 4 | 1.464 | 5.08 |
| 2 | 14 | 44 | .543 | 4 | 1.495 | 5.43 |
| 5 | 31 | 61 | .604 | 5 | 1.551 | 6.04 |
| 10 | 57 | 80 | .655 | 5 | 1.598 | 6.55 |
| 25 | 123 | 80 | .714 | 5 | 1.652 | 7.14 |
| 50 | 222 | 80 | .747 | 5 | 1.681 | 7.47 |

Radius saturates at 80 (kernel cap) near Lv 10; the share keeps growing so levels never become pointless.

## Honest numbers

- Forge panel Damage/s and backpack compare (`_gearDps` / `_dpsWith`) = single-target proxy x `_blastGain(st)` = `MMSplash.groupGain`:
  1 + min(max, 1 neighbour) x share x area-average falloff. Assumption: one neighbour in the splash (a pair, deliberately conservative). 1.46x at tier-1
  Blast, 1.68x at Lv 50 (old proxy: 1.025). It is 1 with `?splash=0`. Panel and compare read the same function, so before/after lines match the stats.
- Enemy HP threat factor (`dpsFactor` / `threatDps`, B 0.78): DECISION - Blast stays OUT (unchanged; cyc26-fix3 pins it). Reasons: Blast adds no
  single-target damage, so scaling boss/enemy HP by it would give bosses more HP with no matching player gain (a Blast build's boss time would rise with level);
  keeping it out makes groups die faster with every Blast level (group TTK = 1 / groupGain falls strictly 1..50, node test) while bosses are exactly unchanged,
  so the 45 s fastest-class window (cyc26-fix3-power-scale, 21/21) is untouched. Trade-off: mobs do not get tougher for Blast builds, i.e. packs fall faster
  for Blast builds than for Keen builds with the same level count. Owner may want a damped share in the threat factor (e.g. half the group term), see below.
- The weapon POWER proxy (`factor('blast')` in mm-gear-stack.js / mm-gear-affix.js, the +45% cap) is unchanged: it feeds the soft caps and the 1.9 pin. DPS
  pins unchanged: cyc23 pin worst class 1.879 (< 1.9), cyc25 / cyc26 sims pass.

## FX / budgets

Unchanged: 24 splash FX events per frame (`RM_SPLASH_FX`), one combined number per 1/6 s (low graphics: slower), <= 22 live texts, 12 code rings, one reused spec
object, no per-hit allocation. One splash per bolt (`b.sq`), the primary is passed as `skip` to `MMSplash.pick`, so no enemy is hit twice by one bolt. Reduced
motion: ring static at r (no overshoot, no explosion sprite). `?splash=0` and `?stack=0` unchanged. Hurt circle and enemy bullets untouched. No new save keys.
New arena field `_spG` declared `undefined` in the constructor block.

## Tests

- New `cyc27-blast-kernel.test.js` (node, smoke, 10 checks): +60% minimum over the old Blast, numbers, strict growth Lv 1..50, targets, hostile input, primary never
  picked, groupGain values, dpsFactor ignores Blast, group TTK strictly falls.
- New `cyc27-blast-realm.test.js` (browser, offline, 12 checks): real `_calcStats` stats (r 38, share .508, 4 targets), adjacent enemy 5.08 vs old 3.0, primary
  untouched, one splash for a piercing bolt, FX budget (60 splashes in a frame -> <= 24 rings, <= 1 number), forge Lv 1..50 Damage/s strictly rises with threat ratio
  exactly 1, Damage/s = proxy x group gain, `?splash=0`, `?stack=0`. Both fail on the old code (no API; r 32, share .30).
- Test edit (same strictness): `gear-forge-ui.test.js` lines 103 / 113: forged Blast 5 px splash radius `29` -> `35` (24 + 5 became 30 + 5). Nothing loosened.
- Registered in `test-tiers.json`. Cache-bust realm.js / mm-splash.js `c27h` (index.html, mad-maze/index.html).

## Open balance questions for the owner

1. Group-gain assumption (1 neighbour). Raising it to 2 shows Blast at 1.9x in the panel at tier 1.
2. Should a damped part of the group gain count in the enemy HP threat factor? With none, Blast levels make mobs strictly easier relative to Keen; with the
   full gain, bosses get tougher for Blast builds without more boss damage. A half-weight needs the cyc26-fix3 "Blast levelled: ratio exactly 1" pin to change.
3. Radius hits the 80 px cap at Lv 10; after that only share (+0.09 to Lv 50) and targets (5) grow. Raising `MAX_R` is a kernel-wide decision.
4. The Blast power proxy for the stacking soft caps is still the old +45%-capped number.
