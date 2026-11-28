# Cycle 17 S (Game Systems): Realm gear stacking

Owner request: "Realm should stack armour and weapon upgrades". Branch `cyc17-systems`, port 9105. Aligned with D's audit (`cyc17-design` 700b960,
`beta/cycle17-stacking.md`) and with the coordinator's decisions: there is still ONE weapon slot and ONE armour slot (plus charm and ring). No new eq key,
no save change. The pins stay as they are: no DPS, power-cap or balance test was edited. D's knee and ceiling are used, the relic pair is allowed, and no
runtime unlock clamp was added.

## Audit (short; D's table has the full one)
Most sources already add up: armour HP / guard / speed / status, the `ward` / `vital` / `fleet` / `mend` / `resist` affixes, Banded, the charm / ring
amounts and the weapon tier bonus. A tiered weapon replaces the T0 amount, which is intended. The class and unlock multipliers apply on top.
Upgrades were lost in three places:
1. **Forge (F6 trim)**: `_forgedOf` trimmed a weapon's forged affix to fit the weapon's own cap after its rolled affixes. On a weapon whose rolls are
   near the cap, the forged affix became 0. The player paid dust and shards and got nothing.
2. **Dread pair**: `MMGearSets.sigBoost` trimmed the +25% signature boost in the same way, or returned null. When it returned null the set was not active at all
   (28 of 300 T12 sig-blast seeds).
3. **Family resist**: it was assigned (`gr.famRes = s.res`), not added.

Max-only or hard caps: crit 0.5, resist 0.4, pierce 3 and the weapon power product cap (1.06 / 1.10 / 1.14).

## What changed
- **New `game/shared/mm-gear-stack.js` (MMGearStack, UMD, pure).** `stack(pieces, { knee, headroom })` takes a list of N sources. It adds them per key in
  sorted order, so the order of the sources does not matter. Every key has a floor of 0; speed is the only key that can go negative, with a floor of -12.
  The weapon power affixes (keen / swift / venom / blast) are capped on the SUMMED list. The knee is the product of the existing per-item caps of the
  pieces that carry power (a T7+ weapon, and a signature relic), so a relic pair is never nerfed. D's power headroom is 0, so the power product is
  min(raw, knee). It is shared pro rata, which is the `MMGearAffix.roll` rule, and blast stays a whole number of pixels. HP, vital, guard (+ward),
  speed (+fleet) and mend go through D's curves (`eff(stat, raw)`). The curves change nothing up to today's best-in-slot H, sit soft above H and always
  stay below C. The resist map is summed per status id, with 0.4 per status. `isOn('?stack=0')`.
- **`mm-gear-sets.js`**: `active(eq, { uncapped: true })` returns the full Dread boost. When the option is not passed, the result is the same as before.
- **`realm.js`**: `RM_STACK_ON` is true only when gear is on, `?stack=0` is not set and MMGearStack is loaded. When it is on, `_calcStatsNow` collects these
  sources and passes them to `MMGearStack.stack` in one call:
  - the armour piece and its per-status resist
  - the armour affixes and the weapon affixes
  - the forged affix without the per-item trim (`_forgedOf(it, raw)`; the default call still trims, so the F6 pin holds)
  - the uncapped set bonuses

  `_resistFor` reads the summed `resMap`.
- **UI**: a "Gear total: PWR +x · DEF +y · SPD +z · LCK +w%" line, with a note when the affix power product is capped. It appears in three places: under
  the four stats on the Stats tab, at the end of the Stats table, and in the compare strip on the Gear tab. The compare strip also has a
  "Before → after: PWR a→b · DEF … · SPD … · LCK …" line for the item you tap. That line has a fixed height (2 lines, 4 at 195 px), so filling it does not
  move the rows. At 195 px the four stat rows overflowed the pane by 54 px before this cycle; the CSS now fits them. `realm-ui.css` cache-bust is 20261128c17s.
- **`?stack=0`**: the old path exactly: in-place sums, the F6 trim, capped sets, no new lines, `gearTotal()` null.
- **Saves**: no field added or changed. Soulbound rules and world seeds are untouched.

## Before / after power numbers (real runs)
| Loadout | Before (?stack=0) | After (stacking) |
|---|---|---|
| T9 Rare Spark Wand a=57 (keen .063, venom .068) + forged Swift 3.7% (bruiser L20, T6 heavy armour, Uncommon Hearty Charm) | forged Swift trimmed to 0; power product 1.0991; fire rate 6.00/s; crit 6.3%; status 6.8% | Swift counts; product 1.1000 (the T9 cap, raw 1.1398); fire rate 6.16/s; crit 4.56%; status 4.92% |
| T12 heavy Dread + T12 sig-blast wand a=20 | Dread pair not active (boost trimmed to 0) | Dread pair active (+2 blast), shared under the 1.14 cap |
| T12 a=1 sig-blast wand + Dread armour | blast 8 + 1 (trimmed) = 9 px, splash 33 | blast 10 px, splash 34, keen .07 -> .06995 (product 1.1420 -> 1.14) |
| Any loadout without a forge or Dread trim (400 random T7-T12 weapon + armour pairs) | - | identical per key (node test); same max HP 372 / guard 3 in the browser test |

`gear-balance-sim`: ALL PASSED (158 gated rows) before and after. It uses the shared modules, and no pin moved. HP and guard stacking above today's
best-in-slot can only happen once a second piece can be worn, so D's curves cap it for the future.

## Checks actually run (port 9105, through /tmp/bt.sh)
- Node: `cyc17-gear-stack.test.js` 25/25 (new, smoke). It covers additive sums, order independence over 300 shuffles, the floor at 0, the power cap
  (default min(raw, knee) and the headroom curve), D's H/C table with identity, monotonic and < C checks, the speed floor, the per-status resist map,
  N pieces, whole-pixel blast, old saves byte-equal over 400 pairs, the forge numbers, the Dread opt-in, and the `?stack=0` gate. It fails before
  this change because the module is missing.
  Also passed: shared-mm-gear 62, -affix 43, -sets 31, -forge 31/31, gear-balance-sim ALL PASSED, class-weapon-sim 9.
- Browser: `cyc17-realm-gear-stack.test.js` ALL PASSED (new, full tier, offline, db.attempts() === 0). It equips an armour, a charm and an upgraded weapon,
  then checks:
  - defence from the armour plus the charm equals the two alone
  - the gear total equals total minus base, in all three places
  - before → after for a bag armour
  - resist on and off
  - `?stack=0` gives the old numbers and shows no lines
  - 390x844 and 195x422 fit with no horizontal scroll

  It fails before this change: run with the module removed, it reports FAIL. Screenshots: `img/cyc17-systems-stack-1280.jpg`, `-390-gear/stats.jpg`, `-195-gear/stats.jpg`.
- Existing browser tests, all ALL PASSED after the final change:
  - gear: stats-pipeline, stats-dropdown, hero-stats, sets-wired, forge-ui, save-fixes, save-fixes-2, soulbound, default-on, splash-player, boss-splash
  - realm and saves: realm-shop-death, class-unlocks-arena, cyc9-shop-reliability, saves, save-compat-pages, world-ttk
  - layout: cyc4-ui-realm-195

  These passed after the earlier step (before the headroom-0 change): gear-save-tolerance, gear-dust-txn, gear-signature-drops, cyc13-lead-realm-160.
  Two were red during the work and were fixed in code; no test was edited:
  - gear-forge-ui on the phone: the before → after line pushed the rows and the tap missed. The fix is the fixed-height line.
  - gear-sets-wired: blast was fractional on the soft cap. Blast is now whole pixels.

## Unresolved / proposals
- With one slot of each kind and the pins kept, stacking cannot raise weapon power past today's cap. The forge and the Dread pair now always count, but
  they share the cap pro rata, so rolled crit / status go down a little when a forged Swift fills the cap. Real growth needs an owner call on the DPS pin
  (`opts.headroom` is ready; 0.2 would keep the 1.9 pin per D's 1.84 robe proxy).
- A second armour or weapon slot (meaning A in D's doc) would only need a new eq key: the stack function, the resist map and the curves already take N pieces.
  The best-pair set lookup is not needed while there is only one pair.
- No runtime unlock-tree HP / iframes clamp was added, because no test shows that it leaves every reachable loadout unchanged.
- The full stamp (`run-all`) was not run (it is the coordinator's job).
