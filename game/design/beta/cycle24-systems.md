# Cycle 24 S (Game Systems): forge levels on weapon perks; mixed-tier armour combine + Epic armour; Epic charms and rings

Branch `cyc24-systems` from 90d107d (merged into the worktree). Not pushed. Firebase never touched (offline pages, blockDb, WebSockets closed, every
browser test asserts `db.attempts() === 0`); `firebase-config.js` / `net.js` untouched. Ports 9105 (tests), 9438 (a11y sweep).

Three owner requests, in the coordinator's order:
1. "Need changes to relm bullet weapons should have stacked perks so you can max weapons to very high levels stacking perks of the same to add more dps"
2. "3 cursed robes should combine and add more stats from rare to epic"
3. "Also add rings and charms that do the same"

## 1. Forge levels on weapon perks

### Design (numbers chosen)
- **Item shape (additive).** An `f` / `fx` entry may carry an optional integer `l` (2..10). Absent means level 1, so old items and old saves read as
  level 1, byte-identical. The stored `v` stays the LEVEL-1 value, so old tabs and `?stack=0` read level 1.
- **Weapon perks only.** Armour perks never level: `levelOptions` returns `[]`, `levelUp` returns null, and the cleaner drops `l` on `arm_` items.
- **The 3-distinct-perk limit is kept.** A level is the only way to stack the same perk; `addPerk` of an id already forged still returns null.
- **Curve.** `v(n) = v1 x (1 - 0.88^n) / 0.12`, rounded on the affix's unit grid. `MAX_LEVEL = 10`. Multipliers:
  Lv 2 1.88x, Lv 5 3.94x, Lv 10 **6.01x**. (The coordinator's example said ~6.5x; with r = 0.88 and 10 levels the formula gives 6.01x.)
  Every step adds less than the one before, and every step is still visible.
- **Cost.** Going from level l to l+1 costs `costFor(t, r) x 1.5^l` dust and shards (geometric x1.5). Levels 1 -> 10 of ONE perk cost 112.3x the
  base forge price.
- **Stats.**
  - A levelled perk counts its level-1 value in the normal affix list, under exactly today's caps (knee, HEADROOM 0.14, F6 rules).
  - The EXCESS (`v(n) - v1`) goes into a new MMGearStack source `{ lv: {...} }`. It is added after the normal power soft cap, under its own explicit
    ceiling `MMGearStack.LEVEL_CEIL = 1.9`: the weapon power product of a levelled weapon is capped at 1.9, where it was 1.1596 at T12.
  - The hard caps are unchanged: crit 50%, pierce 3, resist 40%; reach 50% and the leech budget at their point of use. They still apply after the
    level excess.
  - Blast stays whole pixels. With no `lv` source the MMGearStack output is identical to cycle 23. Order-independent; hostile lv values are skipped.
- **`?stack=0`.** realm.js only reads levels on the stacking path (`_forgedListOf` / `_affixInto`), and the level UI needs `forgeStackOn`. A stored
  level is kept in the save and ignored in the stats.
- **Stale tabs.** Every tab before cycle 24 strips `l`. A cycle 21-23 tab also rebuilds `realmFx` without `l`, so the levels cannot live inside
  `realmFx` (the cycle 22 build1 reasoning).
  - **New sibling top-level key `realmLv`** = `{ v: 1, m: { "<rmFxKey>": { p: { perkId: level }, u? } } }`. It is present only while some item has a
    level >= 2.
  - Every read restores a stripped level onto THE SAME item (uid, id, r, t, a, first perk, UR tag) and never lowers one. A level-up always gives a
    fresh uid and tag, like every forge.
  - `rmMergeSave` keeps the higher level of the same item. Combine survivors, `?stack=0` reforge and `_forgeCommit` carry `l`.
- **UI** (forge panel, "Forged perks" list, weapons only). Per perk:
  - `Swift +3.7% fire rate · Lv 1/10 → Lv 2: Swift +7% fire rate`;
  - `Damage/s 41.3 → 42.8 (+3.6%) · 120 dust + 113 💎`, where damage/s = dmg x rate x (1 + crit) x (1 + venom/2) of the real stats with this weapon
    worn, before and after;
  - a `⬆ Level up Swift → Lv 2 · cost` button (>= 44 px, 12 px), which asks first ("Level up … to Lv 2/10 … for … ? Damage/s a → b") and then
    Confirm;
  - at max: `· Lv 10/10 (max level)`.

  The Replace row and its cycle 20 cap note stay where they were. `powerAtCap()` uses the level ceiling for a levelled weapon
  (`power.lv.raw >= LEVEL_CEIL`), else the cycle 23 rule. The backpack row says `(forged, Lv 4/10)` and the compare line `Swift +x% fire rate Lv 4`.

### DPS numbers (new tool `game/design/beta/tools/power-level-sim.js`)
Same model as cycle 23's power-headroom-sim:
- build: T12 Epic Spark Wand (sig venom), banded T12 Epic armour, the BEST 3 legal perks per class, every perk at level L;
- pin statistic: mean over seeds of the ratio T12 Epic / old Epic Spark Wand;
- vsInv: the ratio to the same wand with no forge perks;
- 40 seeds in the test, 30 below.

| class group | L0 pin / vsInv | L1 (3 perks, = cycle 23) | L5 | L10 (max investment) |
|---|---|---|---|---|
| ranger, punk, paladin, berserker, bruiser, trickster | 1.808 / 1.00x | 1.872 / 1.04x | 2.353 / 1.31x | 2.646 / 1.47x |
| frostcaller, graveTender, warlock, druid, necromancer, herald | 1.787 / 1.00x | 1.868 / 1.05x | 2.347 / 1.32x | 2.640 / 1.48x |
| rogue, shadowPaw | 1.805 / 1.00x | 1.863 / 1.03x | 2.314 / 1.29x | 2.549 / 1.42x |

- The luckiest seed at L10 is 3.10. The mean weapon power product is 1.000 / 1.143 / 1.441 / 1.623 at L0 / 1 / 5 / 10. The 1.9 ceiling binds only
  on lucky rolls.

**Honest flag: the 3.5x-5x target is NOT reached. Max investment is 1.42x-1.48x the DPS of the uninvested same-tier weapon.** The decisions keep
every hard cap, and the curve is about 6x. Under those two rules, DPS can only come from swift (fire rate) and keen (crit, which stops at the 50% hard
cap). On the T12 wand venom is the signature, so it cannot be forged, and blast is splash, not single-target. Swift at Lv 10 is +32.5%. Reaching
3.5x would need swift of about +250%, about 46x the level-1 value. That is far outside any diminishing curve over 10 levels.

Options for the owner / coordinator. Not done, because each one breaks a stated rule:
- (a) a steeper curve and more levels, e.g. r 0.97 with 20 levels, for about 15x;
- (b) let levelled keen pass the 50% crit cap;
- (c) give each level a flat damage multiplier as well as the perk value.

The new LEVEL_CEIL 1.9 sits above everything the current curve reaches on average, so it does not need to change for (a) or (c) at small sizes.

### Pins
- **Unchanged pin**, for weapons without levels and level-1 perks: T12 Epic / old Epic <= 1.9 for every class (mean) and every seed. It is asserted
  again in the new test (L0 / L1), and cyc23-power-headroom still passes unchanged (16/16).
- **New explicit pin, max investment** (3 perks at Lv 10): **<= 3.2** for every class and every seed. Measured worst mean 2.646, luckiest seed 3.10.
- **No existing test was edited.** None of them hard-codes a cap for levelled weapons, because levelled weapons did not exist before.

### Boss / dungeon time-to-kill (flag)
This uses cycle 23's method: gear-balance-sim zone 3 boss solo times, scaled by the stacked DPS ratio. Fastest class, rogue: 61.3 s with 3 level-1
perks (cycle 23).

| Perk levels | Rogue time-to-kill | Class median |
|---|---|---|
| Lv 5 (all three perks) | 61.3 x 1.863 / 2.314 = **49 s** | about 63 s |
| Lv 10 (all three perks) | **45 s** | about 56 s |

- **The cycle 17 floor of 55 s for a solo zone boss is broken by Lv 5+ builds.** That floor lives in gear-balance-sim, which models one rolled weapon
  and never the stack, so no test fails. I did not hide it: max investment makes the zone 3 boss about 27% faster than today's best build.
- **Proposal:** keep the 55 s floor for unlevelled builds. Add a "max investment" floor of 40 s, with the same strictness, once the owner accepts
  the curve. A one-line check in a future gear-balance-sim extension can read power-level-sim.
- The cost below (about 10 700 Godlands kills for one maxed weapon) means this is end-game only.
- Dungeon time-to-kill scales the same way (it is single-target DPS).

### Economy: what "very high" costs
Kills are Godlands kills, every bag salvaged (`MMGearForge.INCOME`: 4.74 dust and 9.75 shards per kill). Dust is the gate.

| Item | Lv 1 -> 2 | Lv 1 -> 5 | Lv 1 -> 10 (one perk) | 3 perks to Lv 10 |
|---|---|---|---|---|
| T9 Rare | 120 dust + 113 shards (26 kills) | 975 + 915 (206 kills) | 8 986 + 8 425 (1 896 kills) | 26 958 dust, about 5 700 kills |
| T12 Epic | 225 + 225 (48 kills) | 1 828 + 1 828 (386 kills) | 16 850 + 16 850 (3 555 kills) | 50 550 dust, about 10 700 kills |

Each step for T12 Epic, in dust (kills):

| Step | Dust | Kills |
|---|---|---|
| 1 -> 2 | 225 | 48 |
| 2 -> 3 | 338 | 72 |
| 3 -> 4 | 506 | 107 |
| 4 -> 5 | 759 | 161 |
| 5 -> 6 | 1 139 | 241 |
| 6 -> 7 | 1 709 | 361 |
| 7 -> 8 | 2 563 | 541 |
| 8 -> 9 | 3 844 | 811 |
| 9 -> 10 | 5 767 | 1 217 |

## 2. Cursed Robe combine and Epic armour
**Findings verified.**
- (a) `rmCombinePlan` required the same tier. The Cursed Robe is band 5 (T9 and T10 both drop), so T9 + T9 + T10 never fused. Before this change the
  new browser test fails: `combinable(1)` is null.
- (b) `armorStats`: Rare -> Epic only multiplied HP (Q 1.25 -> 1.40); guard and resist did not change.

**Change.**
- **Combine.** With perType on (stacking), armour of the SAME id combines across the tiers of its band. The survivor (the equipped one, else the
  tapped one) takes the highest tier among the combined pieces of that id. If the new tier is above the hero's gate, the piece is gated (unlikely
  inside one band).
  - Weapons, charms, rings and different armour ids keep the same-tier rule.
  - `?stack=0` keeps the old identical same-tier rule.
  - The hint reads "Combine 3 Rare armour pieces → Epic: keeps T10 Cursed Robe (equipped) (the highest tier), uses T9 Cursed Robe + T10 Cursed Robe".
  - Soulbound and inert rules are untouched.
- **Epic armour.** New `MMGear.armorStats(id, t, r, { epic: true })`, passed only by realm.js `rmArmorStats` while stacking is on:
  - Epic guard = (tier guard + 2) x family. It is always at least Rare + 1 after the family's rounding (light T9 would otherwise round 5 -> 5).
  - Family resist x1.10, capped at 40%.
  - HP keeps Q.

  Every other caller (sims, MMGearSets, gearStats) gets the old numbers, and so does `?stack=0`. The backpack row and the stats use rmArmorStats.
  Guard goes through the MMGearStack guard curve and resist through the per-status 40% cap.

Rare -> Epic, stacking on:

| family | T5 HP / guard / resist | T9 | T12 |
|---|---|---|---|
| light | 26->29 / 3->4 / 10->11% | 60->67 / 5->6 / 20->22% | 85->95 / 6->7 / 30->33% |
| robe | 23->25 / 2->3 / 10->11% | 53->59 / 3->4 / 20->22% | 75->84 / 4->5 / 30->33% |
| heavy | 30->34 / 4->5 / 10->11% | 70->78 / 6->7 / 20->22% | 100->112 / 8->9 / 30->33% |

(Before this change, Epic guard and resist equalled Rare's.)

Effect on the sims:
- Time-to-kill BY the hero is unchanged, because armour adds no DPS.
- gear-balance-sim, class-weapon-sim and shared-mm-gear outputs are unchanged: they call armorStats without opts.
- The hero survives longer: Epic armour takes 1 more guard off every hit and resists 2-3 points more.
- Heavy T12 Epic HP 112 sits exactly at the HP curve knee (H 112), so no soft cap is reached.
- **No survivability pin breaks.** I did not run a dedicated time-to-die sim (time box). world-ttk / realm-boss results are in "Checks".

## 3. Charms and rings
**Combine.** Charms and rings already combined per type (cycle 19, tier 0). The browser test proves it through the real Combine button, and nothing
blocked it:
- Hearty + Hearty + Swift gives an Epic Hearty Charm;
- Warding + Lucky + Scholar gives an Epic Warding Ring;
- a charm never mixes with rings (node test).

So the economy is unchanged by this cycle: the cycle 19 numbers still hold (first Epic about 1.8x faster than identical-only).

**Epic extra stat** (`RM_EPIC_EXTRA`, stacking on, Epic only, untiered only). It is shown in the row as "· Epic: …" and counted in the stats:

| Item | Epic extra | How it is applied |
|---|---|---|
| Hearty Charm | +0.3 HP/s regen | MMGearStack mend curve |
| Swift Charm | +0.05 s safe time | added to iframes |
| Lucky Ring | +5% XP bonus | added to xp |
| Scholar Ring | +5% shard bonus | added to shards |
| Warding Ring | +1 guard | MMGearStack guard curve |

- The Lucky / Scholar pair is crossed on purpose: each ring's extra is the other ring's stat. Each extra is small next to the base (for example, a
  Rare ring gives 12% x 2.4).
- `?stack=0`: no extra, old text.
- **Not done:** the dash-cooldown / skill-cooldown ideas. They need new stat plumbing; the simple stats above were chosen instead.
- **Not shown:** the compare line exists only for weapons, so charms and rings have none. The 'gear total' does not list charm / ring extras.

## Tests
**New tests.**
- `cyc24-forge-levels.test.js` (node, smoke): 46 checks, covering the curve, max level, cost growth, the 3-perk limit, old item = level 1, hostile
  levels, armour with no levels, the LEVEL_CEIL and hard caps, order independence, rmCleanSave / rmMergeSave / realmLv restore, the pins, and
  `?stack=0` guards. On the old module it fails at the first check ("module: MAX_LEVEL…") and exits.
- `cyc24-realm-forge-levels.test.js` (browser, full) at 1280x720 / 390x844 / 195x422: ALL PASSED. It covers:
  - the real Level up and Confirm buttons, three levels;
  - the shown level, cost, and damage/s before -> after equal to the real stats;
  - the charge equals the shown cost; costs 120 / 180 / 270;
  - row and compare-line levels; the level survives a reload;
  - targets >= 44 px and text >= 12 px; no horizontal scroll; no cap note below the ceiling;
  - `?stack=0` has no level UI and ignores a stored level;
  - 0 DB attempts.
- `cyc24-realm-lv-stale-tab.test.js` (browser, full): ALL PASSED. Two real tabs plus a simulated cycle 21-23 writer (strips `l` in realm and in
  realmFx). The levels come back in tab A, a fresh tab C reads them and its stats count them, and a save without levels never gets realmLv.
- `cyc24-combine-epic.test.js` (node, smoke): 23/23. It covers:
  - T9 + T9 + T10 Cursed Robes plan tier 10;
  - other ids and other bands never join; weapons keep the same tier;
  - 3 charms combine, 3 rings combine, never charm + ring;
  - Epic armour > Rare in guard and resist at T5 / T9 / T12 for every family; no opts = old numbers;
  - rmArmorStats / rmEpicExtra are off under `?stack=0`; hostile input.

  It fails on the old code (no tier in the plan, no rmArmorStats).
- `cyc24-realm-combine-epic.test.js` (browser, full) at three sizes: ALL PASSED. Through the real Combine buttons, one Epic T10 Cursed Robe (still
  equipped) gives the hero higher HP, guard and resist. It also gets the Epic Hearty Charm (regen) and the Epic Warding Ring (guard), checks
  `?stack=0`, and asserts 0 DB attempts.

**Edits to existing tests: none.**

All five new tests are registered in `test-tiers.json` (node -> smoke, browser -> full).

Screenshots: `game/design/beta/img/cyc24-systems-forge-levels-{1280,390,195}.jpg` and `cyc24-systems-combine-epic-{1280,390,195}.jpg`.

Cache-bust: `realm.js?v=20261129c24s` in `game/index.html`. mad-maze/index.html loads the shared modules without `?v=`; mm-gear.js and the other
shared modules carry no tag in the Town page.

## Checks run (real results)
See the coordinator report. Node checks:
- cyc17-gear-stack 25/25, cyc19-forge-stack 39/39, cyc23-power-headroom 16/16, cyc21-fx-keep 27/27, save-merge-fuzz 23/23 (5000 runs);
- shared-mm-gear 62, shared-mm-gear-sets 31, shared-mm-gear-forge 31/31;
- gear-balance-sim ALL PASSED (158 rows), class-weapon-sim ALL PASSED (9), isle-boss-sim ALL PASSED;
- economy-sim output unchanged (it does not model levels).

Browser checks, on port 9105 unless noted:
- cyc17-realm-gear-stack, cyc19-realm-forge-stack, cyc20-ui-forge-fit, cyc20-ui-forge-cap, cyc21-realm-fx-stale-tab: ALL PASSED. This first run
  happened during the armour edits; the full re-run results are in the report.
- The rest of the browser keep-green list is in the coordinator report.

## Unresolved
- **The 3.5x-5x DPS target is not reachable under the kept hard caps** (see above); this needs an owner choice: (a), (b) or (c).
- **Zone boss solo floor.** Lv 5+ builds beat the 55 s floor (estimate 49 s at Lv 5, 45 s at Lv 10). No test enforces the floor on stacked builds;
  proposed new floor 40 s for max investment.
- **Forge panel order.** In the forge panel the "add perk" list (while fewer than 3 perks) sits above the level rows, so on a phone the level-up
  button is below the fold until all three slots are forged.
- **Losing levels on Replace.** Replacing a levelled perk loses its levels; the Replace confirm text does not say so yet.
- **Town Realm backpack.** The Town page has no MMGearStack, so the Town backpack keeps the old rules: no levels, no Epic extras, same-tier armour
  combine. This is the same as cycle 19.
- **No survivability sim.** I did not run a dedicated survivability (time-to-die) sim for Epic armour and the charm / ring extras.
- **Mixed-tier combine and the level gate.** The survivor can rise one tier inside the band; at that tier the hero's level gate may lock it
  (equipped but gated).
