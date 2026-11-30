# Cycle 25 S (Game Systems): combine never loses a worn item, armour perk levels, stat-first combine, cooldown extras, Replace warning

Branch `cyc25-gear` from 3e3f6c2. Not pushed. Port 9113. Firebase never touched: every browser test is offline (`blockDb`, every WebSocket closed) and asserts
`db.attempts() === 0`; `firebase-config.js` and `net.js` untouched. No save format change beyond the additive `l` on ARMOUR perk entries (old saves load unchanged).

## Order of work (coordinator)
1. Owner bug: "I had weapon disappear upon combine and stats were lost".
2. Owner: "Fix armour upgrade levels".
3. D econ P1-P3 (stat-first rank, Sure? step, plain fodder first).
4. The cycle 24 Unresolved list (cooldown extras + gear total, Replace warning, wearability tie-break). The Town Realm backpack was NOT changed (owner).

## 1. Weapon disappeared on combine (data-loss bug) - FIXED
**Cause.** Since cycle 24 the survivor is the best of three. `combine()` deleted the slot of every spent worn item and only re-pointed a slot whose OLD
uid was the survivor. When the worn weapon was the weaker one, it was spent, the survivor stayed in the bag and the slot was left EMPTY.

**Fix (rmCombinePlan + combine, realm.js).** A slot type holds at most one worn item.
- Worn item spent and the survivor can be worn (`_combineWearOk`: `_gearOk` level / class gates + weapon family) -> `plan.eqTake`; the survivor (fresh uid + UR
  tag, perks f / fx / l kept, `_forgeUid` follows) takes that slot. `combine()` refuses to run if that check fails, so a worn slot never ends empty.
- Survivor cannot be worn -> first rebuild the trio from UNWORN items only (`plan.eqKept`: the worn item stays worn, not spent); if fewer than two unworn
  remain, the best WEARABLE piece of the three survives and takes the slot (`wear: 'equip'`); if none is wearable -> `blocked: 'wear'` (button "Can't combine",
  disabled, hint says why). Never a silent unequip.
- Hint / aria: "Your equipped Common Quickfire Wand will be used and the Epic T9 Spark Wand takes its place." / "Your equipped ... stays equipped (not used)." /
  "Cannot combine: your equipped ... would be used, and your hero cannot wear the best of these 3 ...".
- `?stack=0`: the identical-item rule keeps the worn copy (unchanged; tested).

## 2. Armour perk levels - BUILT (stacking on)
- `MMGearForge.perks / levelOptions / levelUp / addPerk / replacePerk` take an optional last argument `{ armor: true }`. Without it (every old caller,
  `?stack=0`) armour never levels, exactly as before. realm.js passes `RM_FOPT` = `{ armor: true }` only with stacking on.
- Same storage (`l` 2..50 on f / fx, v = level-1 value), same curve n^0.85, same cost x1.25^l, same 3-distinct-perk limit.
- Cleaner keeps `l` on armour now; `rmMergeSave` keeps the higher; the `realmLv` mirror restores armour levels too.
- Stats: an armour perk's level EXCESS skips the MMGearStack curves and is added after them: vital -> HP, ward -> guard, fleet -> speed (only +-1e9 safety,
  no stat below 0). Limits kept: resist <= 40% (st.resist), regen never above the mend ceiling (1.38/s) unless it was already above it.
- Forge UI: the same "Lv n/50 -> Lv n+1" row, a real before -> after line `HP a -> b · guard c -> d · ...` (`.rm-forge-lvdef`, 12 px) and the Level up
  button (44 px); confirm repeats HP and guard. Row "(forged, Lv n/50)" works for armour. The four-stat compare strip / gear total show the effect through DEF.

**Numbers** (`node game/tests/cyc25-armor-levels.test.js`, Epic, a hero of that family; value at Lv 1 / 5 / 10 / 25 / 50; T5 cannot be forged, the forge opens at T7):

| piece | HP (vital) | guard (ward) | speed (fleet) | resist | regen (mend) |
|---|---|---|---|---|---|
| light T7 | 311/358/408/541/738 | 6/9/12/20/33 | 248/263/278/320/382 | 23.5%/40%/40%/40%/40% | 0.5/1.38/1.38/1.38/1.38 |
| light T9 | 345/420/502/717/1037 | 7/10/13/21/34 | 253/276/302/368/467 | 32.8%/40%... | 0.8/1.38... |
| light T12 | 384/494/612/925/1389 | 9/15/21/38/63 | 258/290/325/417/553 | 40% at Lv 1 | 1.2/1.38... |
| robe T7 | 306/351/401/532/725 | 5/8/11/19/32 | 264/281/297/343/411 | 23.5%/40%... | 0.5/1.38... |
| robe T9 | 336/410/489/699/1011 | 5/8/11/19/32 | 267/293/321/394/503 | 32.8%/40%... | 0.8/1.38... |
| robe T12 | 372/478/593/896/1345 | 7/13/19/36/61 | 271/306/344/446/595 | 40% at Lv 1 | 1.2/1.38... |
| heavy T7 | 318/366/417/554/755 | 7/10/13/21/34 | 236/251/266/308/370 | 23.5%/40%... | 0.5/1.38... |
| heavy T9 | 357/435/519/742/1073 | 8/11/14/22/35 | 239/262/288/354/453 | 32.8%/40%... | 0.8/1.38... |
| heavy T12 | 403/518/642/970/1457 | 11/17/23/40/65 | 240/272/307/399/535 | 40% at Lv 1 | 1.2/1.38... |

**Survivability / time-to-kill (for cyc25-scale).** Armour adds no DPS, so boss time-to-kill does not change. Hero time-to-DIE does:
- HP: vital Lv 10 = about 1.6x HP, Lv 25 = 2.4x, Lv 50 = 3.6x (T12 heavy 403 -> 1457).
- Guard is flat (`MMStats.damageTaken`: max(25% of the hit, hit - guard)). The base enemy bullet is 8, so guard >= 6 already sits on the 25% floor; ward
  levels only matter against zone-scaled bullets (`b.dm`). A Lv 25+ ward makes almost every hit 25%: with vital Lv 50 too, effective HP is about 3.6 x 4 = 14x.
- Speed: fleet Lv 50 more than doubles move speed (240 -> 535-595 px/s). **Flag:** not capped by request; at 30 fps that is about 18-20 px per frame (the hero
  radius is 11): not tested for wall tunnelling. Recommend a mechanical limit if it shows up.
- Resist and mend saturate at Lv 2-5 (40% / 1.38/s); the panel then says "no visible change: this stat is at its limit".
- **For cyc25-scale:** scaling boss HP by gear power covers DPS only; armour levels lower the hero's damage taken instead. If late zones should stay
  dangerous, enemy bullet damage (or the guard floor) needs to scale with armour power, e.g. by the hero's effective-HP ratio vs Lv 1.
- Cost is the same as weapon levels (T12 Epic Lv 1 -> 10: 4 838 dust + shards per perk, Lv 1 -> 25: about 158 000).

## 3. D econ P1-P3 - BUILT
- **P1 stat first.** `rmCombineRank`: stat total (`rmSellValue` + perk levels) first, then rarity, tier, wearability, lowest uid. {T3 Rare, T3 Rare, T12 Common}
  -> the T12 Common survives -> Uncommon T12. The result is still one rarity step up (Epic cap).
- **P3 plain fodder first.** The two spent pieces are the lowest-stat PLAIN (no f / fx) pieces first; forged / levelled ones only when fewer than two plain exist.
- **P2 Sure? step.** A Combine tap whose spent pieces include one that is equipped, forged / levelled, soulbound (T11+), a signature, or the best tier you own in
  the slot (the survivor not keeping that tier) first shows `Sure? This combine uses X (equipped) and Y (your best tier). They are gone after it.` (12 px)
  with "Confirm combine" / "Cancel" (>= 44 px). Plain junk stays one tap. `combine(uid)` itself is still one call (test hooks), like `discard`.

## 4. Cycle 24 Unresolved items
1. **Cooldown extras.** Epic Swift Charm: dash cooldown x0.95; Epic Scholar Ring: every other skill (Nova, Shield, Overdrive, signature) x0.95, on top of the
   cycle 24 extras. Floors in `_abCd`: Dash >= 1 s (guest 2.4 s), a skill >= 1 s and, for a co-op guest, >= the cooldown the host enforces
   (6.4 / 11 / 16 s, realm-team.js). Off in duels and `?stack=0`. Shown in the row ("Epic: +0.05 s safe time, -5% dash cooldown"), the compare line
   (#realm-bp-ba: "+ Epic Swift Charm: ..." / "loses Epic ..."), the gear total (" · Epic: Swift Charm: ...; Scholar Ring: ...") and the Stats panel rows
   "Dash cooldown cut 5%" / "Skill cooldown cut 5%" (only while one is worn; the old table is otherwise unchanged). The Epic charm / ring extras are now in the gear total.
2. **Replace loses levels.** The Replace list and the confirm show `⚠ This loses <perk> Lv N: the new perk starts at Lv 1 and the N-1 levels (X dust + Y 💎 spent)
   are not refunded.` (12 px, role alert); the confirm button reads "Confirm: pay ..., lose Lv N"; the "Replace…" row reads "(loses Lv N)". Cost = `levelCostTotal`.
3. **Wearability.** When the best of three cannot be worn, the best wearable piece survives if it is within one rarity step (hint "keeps the best one you can
   wear"); otherwise the best survives as before; none wearable -> "Your hero cannot wear any of these 3 ...".
4. **Town Realm backpack:** untouched, as the owner asked.

## Tests
New (registered in test-tiers.json; node = smoke, browser = full):

| test | type | result (final code) | fails before? |
|---|---|---|---|
| cyc25-gear | node | 36/36 | yes: 20 of 35 failed against the cycle 24 realm.js (REALM_SRC) |
| cyc25-combine-keep | node | 47/47 | yes: 34 FAIL against the cycle 24 realm.js (first 37 checks; run before P1-P3 were added) |
| cyc25-armor-levels | node | 66/66 | yes: 47 FAIL against the cycle 24 realm.js |
| cyc25-realm-gear | browser, 1280 / 390 / 195 | ALL PASSED | not run against old code; it asserts hint / Sure? / Lv-loss / armour-level texts that the old code does not produce |

Edits to existing tests (intentional behaviour changes, same strictness):
1. `cyc24-combine-epic.test.js`: "Common T5 + Rare T0 + Uncommon T9: the Rare survives (rarity first)" -> the Uncommon T9 survives -> Rare (P1 stat first:
   sell 23 > 15 > 13).
2. `cyc24-realm-combine-epic.test.js`: the robe trio spends the Uncommon T10 robe (the best tier owned; the survivor keeps T9), so the first tap now asks
   "Sure?"; a check that it names "Uncommon T10 Cursed Robe (your best tier)" and consumes nothing was added, then the test taps "Confirm combine". All later checks unchanged.
3. `cyc24-forge-levels.test.js`: "rmCleanSave: armour perks never keep l" -> "keep l" (owner: armour levels); the source-regex check for the lv push was
   updated to the new code shape (the lv source is still pushed only on the stacking path).

### Checks actually run (port 9113, one at a time, final code unless noted)
- `node game/tests/run-all.js --only node`: **166 passed, 0 failed** (run on b5147c4; the later commits changed only CSS, two hint / loss-line strings and the
  browser tests; the cyc25 node tests and cyc24-combine-epic were re-run after them: all pass).
- Browser, ALL PASSED: cyc25-realm-gear (3 viewports, final), cyc24-realm-combine-epic (final), cyc19-realm-forge-stack, beta-g02-combine,
  cyc24-realm-forge-levels, cyc24-realm-lv-stale-tab, cyc17-realm-gear-stack, cyc20-ui-forge-cap, cyc20-ui-forge-fit, cyc21-realm-fx-stale-tab,
  cyc22-realm-build1-chooser, realm-shop-death, save-compat-pages, gear-save-fixes, gear-save-fixes-2.
- cyc21-realm-dash-build failed twice under load at 1280 ("cd" 2.85 / 2.77 read after the key press, while `_abCd` itself returned max 3: elapsed time on a
  loaded machine) and passed alone on the third run. No charm is worn in that test, and the node test proves `_abCd` is unchanged without an Epic charm.
- Not run: a11y-viewport-sweep, the world / boss suites, gear-balance-sim / class-weapon-sim individually (they are in the node run-all, which passed).
- Screenshots: `game/design/beta/img/cyc25-gear-{combine-sure,replace,stats}-{1280,390,195}.jpg`. At 195x422 the row's Unequip / Sell buttons sit over the
  item name (the row grid at that width; looks pre-existing, not changed here).

## Not done / proposals
- Fleet Lv 50 speed: no tunnelling test; consider a mechanical move-speed limit.
- Enemy damage scaling vs armour power (see the cyc25-scale note above).
- The 4-stat compare strip shows armour levels only through DEF; no per-perk "Lv" in the gear total line.
- The browser test was not run against the old code (only the node tests were).
