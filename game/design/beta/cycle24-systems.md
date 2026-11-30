# Cycle 24 S (Game Systems): weapon perk levels with no DPS cap; one combine rule (any 3 of a type, the best survives); Epic armour / charms / rings

Branch `cyc24-systems` from 90d107d. Not pushed. Firebase was never touched:
- pages run offline with blockDb, and every WebSocket is closed;
- every browser test asserts `db.attempts() === 0`;
- `firebase-config.js` and `net.js` are untouched.

Ports: 9105 (tests), 9438 (a11y sweep).

## Owner requests, verbatim, in order
1. "Need changes to relm bullet weapons should have stacked perks so you can max weapons to very high levels stacking perks of the same to add more dps"
2. "3 cursed robes should combine and add more stats from rare to epic"
3. "Also add rings and charms that do the same"
4. "Rarity shouldn't matter on combine and should always combine into highest stat even if combined on lower stat item..." This supersedes the cycle 19
   combine rule and decisions 2 / 3 on combining.
5. "There shouldn't be a cap on dps". This supersedes the 3.5x-5x ceiling and the cycle 17 / 23 weapon power caps for stacking-on builds.

`?stack=0` restores every old behaviour exactly:
- no levels in the stats or the UI;
- the capped stack;
- the identical-item combine;
- the old armour, charm and ring numbers;
- crit 50%;
- no rate conversion.

## 1. Weapon perk levels (final design after request 5)

### Item shape
- An `f` / `fx` entry may carry an optional integer `l` (2..50). Absent means level 1, so old items and saves are byte-identical.
- The stored `v` stays the LEVEL-1 value, so old tabs and `?stack=0` read level 1.
- Weapons only: armour perks never level, and the cleaner drops `l` on `arm_` items.
- The 3-distinct-perk limit is kept. A level is the only way to stack the same perk.

### Curve
- `v(n) = v1 x n^0.85`.
- It has no finite limit: every level adds a little less than the one before, and it keeps growing.
- Multipliers: Lv 2 1.80x, Lv 5 3.93x, Lv 10 7.08x, Lv 25 15.4x, Lv 50 27.8x.
- MAX_LEVEL is 50. That is a save-format bound, not a DPS cap.

### Cost
- Going from level l to l+1 costs `costFor(t, r) x 1.25^l` dust AND shards. This is geometric, and the cost is the only limiter.

### Stats
- A levelled perk counts its level-1 value in the normal affix list. The excess `v(n) - v1` goes into a MMGearStack `{ lv }` source.
- With stacking on, realm.js now calls `MMGearStack.stack(src, { knee, uncapped: true })`, which means:
  - no power soft cap (knee / headroom 0.14) and no LEVEL_CEIL;
  - every keen / swift / venom / blast source adds in full: forged perks, levels, the Dread boost and relic extras.
- The module's capped behaviour without `uncapped` is unchanged. cyc23-power-headroom still pins it.
- The per-item ROLL cap in `MMGearAffix.roll` (a weapon's own rolled affixes) is KEPT. That is what keeps the pin exact for weapons with no forge
  perks.

### Limits that stay (mechanics, not DPS)
| Limit | Value |
|---|---|
| Crit chance | <= 100% (`UNCAPPED_HARD.keen` = 1; was 50%) |
| Resist | <= 40% per status |
| Pierce | 3 |
| Reach | 50%, at its point of use |
| Status chance | <= 100% |
| Leech | the 3 HP banked budget in `_leechAdd` |
| Stats | no stat below 0 |
| Numeric safety | every total clamped to +-1e9 (`SAFE_MAX`); finite only; hostile saves cleaned (level 2..50 integers only) |

### Fire rate and engine limits
- Gear swift may now take the hero's fire rate past `RM_RATE_CAP` = 20 shots/s. The surplus becomes damage instead: rate is held at 20 and dmg is
  multiplied by the rest, so the damage/s is identical.
- This means no unbounded shots per frame. The browser test shows a x3 rate status giving rate 20 and DPS exactly x3.
- Per-hit damage is still rounded as before.

### Compact numbers
- `rmCompact` keeps the old text below 10 000, then shows 12.5K / 3.2M / 4.1B.
- It is used in the floating hit numbers (`_numTxt`), the forge panel (damage/s and costs) and the compare line's damage/s %.

### "Power is at its cap" note
- `powerAtCap()` returns false for an uncapped stack, so the note never shows with stacking on: no power cap exists there.
- The code path is kept for a capped stack.
- cyc20-ui-forge-cap was updated (see "Edits to existing tests").

### Stale tabs
- New sibling top-level key `realmLv` = `{ v: 1, m: { "<n|id|r|t|a|f.id>": { p: { perkId: level }, u? } } }`, present only while some item has
  level >= 2.
- A cycle 21-23 tab rebuilds `realmFx` from its own fields, so levels cannot live there (the cycle 22 build1 reasoning).
- On every read, a stripped level is restored onto THE SAME item, and a level is never lowered.
- `rmMergeSave` keeps the higher level of the same item. Combine, `?stack=0` reforge and `_forgeCommit` carry `l`.

### UI (forge panel, "Forged perks" list, weapons only)
Each perk shows:
- `Swift +3.7% fire rate · Lv 1/50 → Lv 2: Swift +6.7% fire rate`;
- `Damage/s 29.2 → 30.1 (+2.9%) · 100 dust + 94 💎`, taken from the real stats with the weapon worn, before and after;
- a `⬆ Level up Swift → Lv 2 · cost` button (>= 44 px, 12 px) that asks first, then Confirm.

The backpack row reads `(forged, Lv 4/50)` and the compare line reads `Lv 4`.

### DPS numbers
Tool: `game/design/beta/tools/power-level-sim.js`, run with 30 seeds. The build is a T12 Epic Spark Wand (sig venom) with banded T12 Epic armour and
the BEST 3 legal perks per class, all at level L. "pin" = T12 Epic / old Epic Spark Wand; "vsInv" = vs the same wand without forge perks.

| class group | L0 | L1 | L5 | L10 | L25 | L50 |
|---|---|---|---|---|---|---|
| ranger, punk, paladin, berserker, bruiser, trickster | 1.809 / 1.00x | 1.967 / 1.09x | 2.464 / 1.37x | 2.942 / 1.64x | 3.542 / 1.97x | 4.430 / 2.48x |
| frostcaller, graveTender, warlock, druid, necromancer, herald | 1.787 / 1.00x | 1.944 / 1.09x | 2.434 / 1.37x | 2.907 / 1.64x | 3.499 / 1.97x | 4.376 / 2.48x |
| rogue, shadowPaw | 1.806 / 1.00x | 1.955 / 1.08x | 2.420 / 1.34x | 2.734 / 1.52x | 3.294 / 1.84x | 4.122 / 2.31x |

Luckiest seed: L10 3.63, L50 6.58.

The sim is conservative:
- its DPS model (mirrored from gear-balance-sim) still caps crit at 50%, so keen builds are underestimated;
- the game now allows crit up to 100%.

The browser test shows the size of the gap: a Lv 50 swift + keen wand has crit 100% and 4.4x the level-1 damage/s.

### Boss and dungeon time-to-kill
This uses cycle 23's method: gear-balance-sim zone 3 boss solo, scaled by the stacked ratio. Fastest class: rogue.

| Build | Rogue time-to-kill |
|---|---|
| L0 | 66 s |
| L1 (3 perks) | 61 s |
| L5 | 49.5 s |
| L10 | 43.8 s |
| L25 | 36.4 s |
| L50 | 29 s |

Other classes are 0-8% slower. Dungeon time-to-kill scales the same way (single-target).

**Honest flag.**
- The 55 s solo zone-boss floor from cycle 17 is broken from about Lv 5 (all three perks).
- At Lv 25+ a zone 3 boss takes about half its intended time. With crit at 100% it is faster than these numbers.
- Late zones become easy for fully invested players.

No test enforces the floor on stacked builds: gear-balance-sim models one rolled weapon, it still passes, and it was not edited.

**Proposal (not implemented): zone difficulty scaling for late game.** Either of these would work:
- Scale boss / elite HP by the player's gear power when it is above the old cap, e.g. HP x max(1, P_eff / 1.16)^0.5, so investment still pays but
  bosses keep a floor near 40 s.
- Add "Mythic" zone tiers (T13+) whose HP grows geometrically, giving the uncapped DPS somewhere to go.

### Economy: what each level costs
Kills are Godlands kills, every bag salvaged: 4.74 dust and 9.75 shards per kill. Dust is the gate.

| Target | One perk, T12 Epic (dust = shards) | 3 perks (Godlands kills) |
|---|---|---|
| Lv 1 -> 2 | 188 | about 120 kills |
| Lv 1 -> 5 | 1 081 | about 685 kills |
| Lv 1 -> 10 | 4 838 | about 3 060 kills |
| Lv 1 -> 25 | 158 068 | about 100 000 kills |
| Lv 1 -> 50 | 42 038 206 | about 26.6 million kills: not reachable in practice, the cost is the cap |

T9 Rare is 0.53x of these. Steps in the browser test: 100 / 125 / 156 dust.

## 2-4. Combine: one rule (owner refinement)

### Rule (stacking on)
- **Who combines.** ANY 3 items of the same slot type combine, whatever their rarity and tier: weapon / armour / charm / ring. A charm never combines
  with a ring.
- **Which three.** The tapped item plus the 2 weakest other items of that type. Unequipped items are spent first.
- **Who survives.** The best of those three, whichever row was tapped. `rmCombineRank` orders by:
  1. rarity;
  2. tier;
  3. its own stat total (`rmSellValue` + forged perk levels);
  4. "the hero can wear it" (`_gearOk`, and not a locked weapon family);
  5. the lowest uid.

  The wearable preference is a tie-break only: the best-stat rule wins first, as decided. The survivor keeps its own id, t, a, sig, f, fx, levels and
  slot. It moves one rarity up with a fresh uid and UR tag, and stays equipped if it was.
- **Nothing is wasted.** If the best of the three is already Epic, the plan is `blocked`: the button reads "Already Epic" (disabled) and the hint
  says "Already Epic: nothing to upgrade (…)". Nothing is consumed. Inert items never combine.
- **Hint.** The 12 px hint and the aria-label say exactly what happens, for example "Combine 3 armour pieces: keeps the best (Rare T9 Cursed Robe,
  equipped), uses the 2 weakest (Common T9 Cursed Robe + Uncommon T10 Cursed Robe) → Epic". Every row of a type with >= 3 items offers it.
- **`?stack=0`.** The old identical-item rule (same id, rarity and tier) exactly.
- **Superseded.** The earlier cycle 24 "mixed-tier armour takes the highest tier" logic was removed: the survivor keeps its own tier.
- **Cursed Robes.** Three Cursed Robes of any rarity / tier mix now combine.

### Economy (cycle19-forge-stack sim, 2000 seeds, arena drops, greedy combine)
**Bags opened to the first Epic:**

| Rule | Wave 2 | Wave 8 |
|---|---|---|
| Identical-only (`?stack=0`) | 56.8 | 30.8 |
| Cycle 19 per-type | 29.9 | 17.3 |
| Now | **9.3** | **7.0** |

The first Epic is 3.2x faster than cycle 19 at wave 2, and 6x faster than identical-only.

**Items consumed per Epic:**
- before: 3 Rares (= 9 Uncommons = 27 Commons);
- now, cheapest path: 1 Rare + 2 of anything (3 items); from Commons only, 7 Commons (C+C+C -> U, then U+C+C -> R, then R+C+C -> E).

**Knock-on effects:**
- Fewer items are needed per Epic, so more drops are left to sell (shards) or salvage (dust). Shard and dust income rises slightly.
- Epic gear, and with it the Epic armour / charm / ring extras below, becomes an early-game normal.

**Balance pins and sims affected:**
- the cyc19 economy guard (edited, see below);
- class-unlocks / shop economy: Rare shop items lose value, which is a flag for D;
- gear-balance-sim and class-weapon-sim are not affected (they model rarity directly).

## 2-3. Epic armour, charms and rings
**Epic armour.** `MMGear.armorStats(id, t, r, { epic: true })` is used only by realm.js `rmArmorStats` while stacking is on:
- Epic guard = (tier guard + 2) x family, always at least Rare + 1 after rounding;
- family resist x1.10, capped at 40%;
- HP keeps Q.

Every other caller and `?stack=0` get the old numbers. Rare -> Epic, stacking on:

| family | T5 HP / guard / resist | T9 | T12 |
|---|---|---|---|
| light | 26->29 / 3->4 / 10->11% | 60->67 / 5->6 / 20->22% | 85->95 / 6->7 / 30->33% |
| robe | 23->25 / 2->3 / 10->11% | 53->59 / 3->4 / 20->22% | 75->84 / 4->5 / 30->33% |
| heavy | 30->34 / 4->5 / 10->11% | 70->78 / 6->7 / 20->22% | 100->112 / 8->9 / 30->33% |

Before this change, Epic guard and resist equalled Rare's.

**Epic charms and rings** (`RM_EPIC_EXTRA`, Epic only, stacking on). The extra is shown in the row as "· Epic: …" and counted in the stats:

| Item | Epic extra | Applied through |
|---|---|---|
| Hearty Charm | +0.3 HP/s regen | MMGearStack mend curve |
| Swift Charm | +0.05 s safe time | iframes |
| Lucky Ring | +5% XP | xp |
| Scholar Ring | +5% shards | shards |
| Warding Ring | +1 guard | MMGearStack guard curve |

- **Not built:** the dash and skill cooldown ideas. The compare line exists only for weapons, and the 'gear total' does not list the charm / ring
  extras. These are unresolved.
- **Survivability:** armour, charm and ring changes add no DPS, so hero time-to-kill does not move from them. I ran no dedicated time-to-die sim.

## Tests
### New tests (all registered in `test-tiers.json`; node tests are smoke tier, browser tests full tier)
| Test | Type | Result | Fails before? |
|---|---|---|---|
| cyc24-forge-levels | node | 47/47 | yes: first check |
| cyc24-combine-epic | node | 28/28 | yes |
| cyc24-realm-forge-levels | browser, 3 sizes | ALL PASSED | yes |
| cyc24-realm-lv-stale-tab | browser, two tabs | ALL PASSED | yes |
| cyc24-realm-combine-epic | browser, 3 sizes | ALL PASSED | yes |

**cyc24-forge-levels covers:**
- the curve (n^0.85, rising at every level to 50, no asymptote), the save bound, cost x1.25, the 3-perk limit, old item = level 1, hostile levels,
  armour never levelling;
- MMGearStack: uncapped (totals = raw, hard = Infinity), crit 100%, pierce 3, numeric safety at 1e9, the capped path still cycle 23, order
  independence;
- the save cleaner, merge and `realmLv` restore;
- the pin (no perks <= 1.9 for every class and seed; the capped module path still <= 1.9) and monotonic DPS L0 < 1 < 5 < 10 < 25 < 50, including
  Lv 49 -> 50;
- the `?stack=0` guards.

**cyc24-combine-epic covers:**
- the best survives whichever row is tapped (robes, mixed rarities and tiers), with the tie-breaks: lowest uid, tier, levels, canWear;
- an Epic-led trio is blocked; with a 4th item the Epic is left out; equipped items are consumed last;
- charm + ring never combine; hostile input; `?stack=0` keeps the identical rule;
- Epic armour > Rare in guard and resist at T5 / T9 / T12 for every family; old numbers without opts;
- the Epic charm / ring extras are off under `?stack=0`.

**cyc24-realm-forge-levels:**
- real Level up and Confirm buttons, three levels; the shown level, cost and damage/s equal the real stats; charged 100 / 125 / 156 dust;
- row and compare-line levels; the level survives a reload;
- targets >= 44 px, text >= 12 px, no horizontal scroll; no cap note;
- a Lv 50 wand: DPS more than 2x level 1, crit 100%, pierce 3, all finite; with a x3 rate status, rate 20 and DPS exactly x3;
- compact numbers: 9999.5, 12.5K, 3.2M!, 4.1B ×2;
- `?stack=0` has no level UI and ignores a stored level.

**cyc24-realm-lv-stale-tab:** a cycle 21-23 writer strips `l` in realm and in realmFx. The levels come back in tab A and in a fresh tab C, whose stats
count them. A save without levels never gets `realmLv`.

**cyc24-realm-combine-epic:**
- taps the WEAKEST of three mixed-rarity items, for robes, charms and rings; the best survives one step up, still equipped;
- HP, guard and resist go up; the rows show the Epic extras;
- the Epic-led wand trio shows "Already Epic" (disabled) and nothing is consumed;
- `?stack=0` keeps the old rule and numbers.

### Edits to existing tests (each with its reason, same strictness, new intended value)
1. `cyc19-forge-stack.test.js`. Reason: owner request 4 (any rarity / tier, the best survives) and the owner's "do not restrict it".
   - "per type: 3 different Rare T0 weapons combine (T9 wand does not join)" -> the tapped wand + the 2 weakest; the T9 wand joins the group.
   - "the equipped item of the group survives…" -> the BEST of the three survives (the T9 wand); the equipped item is not consumed while unequipped
     ones exist.
   - "tiered: same tier required…" -> any tier joins; the weakest (T8, then the highest-uid plain T9) are spent.
   - "Epic and junk never combine" -> an all-Epic trio returns a `blocked: 'epic'` plan (nothing consumed); junk is still null.
   - The economy sim skips blocked plans.
   - The economy guard "after >= before / 4" (a guard against trivial Epics) -> pinned to the measured new cost, 9.3 / 7.0 bags within 10%, and
     cheaper than identical-only.
2. `cyc19-realm-forge-stack.test.js`, two checks. Reason: request 4.
   - The hint text -> the new exact hint.
   - The survivor "T5 Flurry (the tapped one)" -> "T5 Spark Wand". All three are Uncommon T5 with equal stats, so the tie-break picks the wearable
     one with the lowest uid.
3. `cyc23-power-headroom.test.js`, one check. Reason: request 5. The realm.js call regex now expects `{ knee, uncapped: true }` (was "no headroom
   argument"). The module's capped behaviour is still pinned by the other 15 checks.
4. `cyc17-realm-gear-stack.test.js`, one check. Reason: request 5. Stacked power was the T9 soft-cap value 1.1132 (hard 1.114) and crit / status were
   scaled down pro rata. Now eff = raw = 1.139810254, there is no hard ceiling, and crit / status are unscaled. The `?stack=0` half is unchanged.
5. `cyc20-ui-forge-cap.test.js`, the at-cap block. Reason: request 5 says to show the note only where a real cap exists, and none exists with
   stacking on. The former at-cap build is now uncapped (eff = raw > knee, hard = Infinity, powerAtCap false); no note on any option, row or
   confirm; perks still offered; no sideways scroll. The below-cap and `?stack=0` checks are unchanged.

No test was skipped, and no threshold was loosened to hide a failure. The economy pin was re-pinned to the new measured value with a 10% band at the
owner's explicit "do not restrict".

## Checks run on the final code (03cb896)
**Node.**
- `run-all --only node`: 163/163 passed.
- gear-balance-sim ALL PASSED (158 rows), class-weapon-sim ALL PASSED (9), isle-boss-sim ALL PASSED.
- economy-sim output unchanged.

**Browser:** see the coordinator report. The final rerun list is:
- all gear-*;
- realm-shop-death, beta-g02-combine, cyc9-shop-reliability, class-unlocks-arena;
- cyc17 / 19 / 20 / 21 browser tests;
- save-compat-pages, save-race-tabs;
- world-ttk, realm-boss, world-boss-rush;
- the three cyc24 browser tests;
- a11y-viewport-sweep on port 9438.

**Final rerun results (on 03cb896).**
- Every browser test in the list passed, except gear-dungeon-drops: it failed once in the batch ("old seed (warren 11): classic boss bags match default
  vs ?gear=0") and passed solo right after. That makes it a batch flake. I did not prove it unrelated beyond the solo pass.
- a11y-viewport-sweep (port 9438): 1 run, 2 new offenders, no "allow-list stale" failure:
  - `[realm] realm-dungeon | pref:text-150` mean text x1.19 (needs >= x1.20);
  - `[isles] #toast` contrast 1.01:1, a toast caught mid-fade. Isles code is untouched by this branch.

  My second run was stopped (killed by the session), so I could not tell a flake from a real regression. **This needs a rerun before merge.** If the
  realm-dungeon x1.19 repeats, a likely cause is the new fixed-size 12 px texts (combine hint / forge rows) in the dungeon backpack.

**Bug caught during this work.** One intermediate edit commented out `st.leech / regen / reach / pierce / venom` with a `//` comment. The new Lv 50
check caught it (pierce missing), and it was fixed in 03cb896. Every browser result before that commit is superseded by the final rerun.

Screenshots: `game/design/beta/img/cyc24-systems-forge-levels-{1280,390,195}.jpg` and `cyc24-systems-combine-epic-{1280,390,195}.jpg`.

Cache-bust: `realm.js?v=20261129c24s` in `game/index.html`. mad-maze/index.html loads the shared modules without a tag.

## Unresolved
- **Bosses become easy from about Lv 5.** The 55 s floor is broken, and Lv 25+ halves zone-boss time. The difficulty-scaling proposal above is not
  built.
- **Sim underestimates crit builds.** power-level-sim (the gear-balance-sim mirror) still caps crit at 50%, while the game allows 100%.
- **Cheap Epics.** Epic is now about 3x cheaper than cycle 19 and 6x cheaper than identical-only. Shop Rares and the Rare -> Epic grind lose value.
  This is a flag for D.
- **Mixed armour families.** Combine can survive with a piece of another armour family when it ranks best (wearability is only a tie-break). The hint
  names it before the tap.
- **Forge panel order.** The add-perk list sits above the level rows until all three perk slots are forged.
- **Losing levels on Replace.** Replacing a levelled perk loses its levels; the Replace confirm text does not say so yet.
- **Town Realm backpack.** The Town page has no MMGearStack, so the Town backpack keeps every old rule.
- **Charm / ring extras display.** The extras are not in the gear total, and the dash / skill-cooldown extras are not built.
