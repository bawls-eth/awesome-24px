# Cycle 17 D: Realm gear stacking (audit, proposal, balance safety)

Owner request: "Realm should stack armour and weapon upgrades" (gear upgrades must ACCUMULATE, not replace or override each other).
Author: D Gameplay Designer, branch `cyc17-design`. Design note only: no game code changed, no balance constant changed. The model and every number
below come from `game/design/beta/tools/stacking-audit.js` (node, real shared modules, deterministic; re-run it any time) and from re-running the existing node sims.
Line numbers are `game/realm.js` at this branch tip unless a file is named.

## 0. The one fact that drives everything

The Realm has four equip slots: `weapon`, `charm`, `ring` (`RM_SLOTS`, realm.js:123) plus `armor` pushed at load when MMGear is on (realm.js:246).
So **a hero wears exactly ONE armour and ONE weapon**. Today nothing "stacks" across armour pieces or weapons because a second piece cannot be worn; equipping a
better piece replaces the old one completely (the old one stays in the backpack and contributes nothing). Charm and ring are never tiered (`MMGear.clean`
strips `t` from anything that is not `sparkwand` / `wpn_*` / `arm_*`, mm-gear.js:clean) and only add their flat T0 amount x rarity.

"Stacking" therefore has two possible meanings, and S/the owner must pick (the formulas in section 2 work for both):
- **A. Cross-piece**: more than one armour and/or weapon contributes at once (extra slots, or an "upgrade layer" that keeps the pieces you outgrew).
- **B. Cross-level**: one piece keeps every lower tier row it passed (T12 piece = sum of rows T1..T12) and the forged / rolled / set bonuses all add.

The tool measures both (`stack 2W+2A`, `3W+3A` = A; `ladder` = B).

## 1. Audit: what adds, what is max-only, what overrides, where an upgrade is lost

Legend: ADD = summed; MUL = multiplier on the subtotal; OVR = a later write replaces an earlier one; CAP = clamped. Pipeline order is
`_calcStatsNow` (1024): base + level -> per-slot loop (armour via `_armorInto` 1154, weapon tier, charm / ring flat) -> sets (1048-1055) -> class profile `heroProfile`
(1059, MUL) -> unlock tree `_unl().mul` (1061, MUL) -> world `heroScale` -> buffs / status mods (1065-1069) -> `vital` / `swift` (1071) -> caps and `_calcGuard` (1072-1076).

| Stat | Sources today | How combined | Cap today | Where an upgrade is lost |
|---|---|---|---|---|
| Max HP | base 100 + 8/level; armour `hp` (`armorStats`, mm-gear.js); Hearty Charm (flat x rarity, `st.maxHp += round(v)`); `vital` affix + Banded set +4% | flat ADD, then class `hp` MUL (bruiser 1.167, rogue 0.875), unlock `hp` MUL, then `(1+vital)` MUL (realm.js:1071) | none on maxHp; unlock `hp` <= 1.08 only in `MMUnlocks.capsOk` (a test, not enforced at runtime) | Only one armour slot: swapping armour discards the old HP. Flat gear HP is multiplied by the class profile, so the same armour is worth 0.875x to a rogue and 1.167x to a bruiser. |
| Guard | armour `grd`; `ward` affix; Banded +1 at band >= 4; `extraGuard` (test hook); `MMStats.fromLegacy().GRD` is always 0 (no legacy item grants guard) | ADD into `gr.guard` (realm.js:1160, 1175, 1052) then `_calcGuard` (1187) | `MMStats.clampStat` 50 only inside `damageTaken` (mm-stats.js); `stats.guard` itself is uncapped; floor 25% of the bolt (`_guarded` 1202); `armorBroken` sets guard to 0 (OVR, intended) | Single armour slot. `ward` and Banded guard are ADD, nothing is lost today. |
| Speed | base 235; armour `speed` (light +2..12, heavy 0..-6, robe 0); Swift Charm; `fleet` affix | ADD (1074 `st.speed += gr.speed`), then class / unlock / status MUL | status mods clamp `CAPS.speed` (mm-status.js `mods`); no gear cap | Heavy armour is negative: stacking heavies would go below zero without a floor (section 2). |
| Damage | base 1; tiered weapon `weaponBonus` = amount/0.5 x WD[t] x Q[r] (T12 Epic = +3.57); T0 weapon amount x rarity | ADD to `st.dmg`; the tier formula REPLACES the classic amount (`tb !== null ? tb : amount*mult`, 1038) so a tiered weapon never also gets the T0 value (intended); then class, unlock, heroScale MUL; buff / status `dm` clamped 0.5..1.6 | none on gear damage | One weapon slot: upgrading T8 -> T12 discards T8's +1.75. `MMGear.clean` strips `t` from `quickwand`, so the rate wand can never be tier-upgraded (it is dropped from the tier ladder by design). |
| Fire rate | Quickfire Wand (T0 only, +1.5 x rarity); `swift` affix | wand ADD to `st.rate`; `swift` MUL (1071); class / unlock MUL | none | Sparkwand (damage) and Quickwand (rate) share the single weapon slot: choosing one OVERRIDES the other. |
| Crit | `keen` affix (weapon, relic) + Dread/set `keen`; weapon-style crit (`MMWeapons`) | ADD (`gr.crit`); style crit ADD at the use site (1815, 2835) | `min(0.5)` at 1072 AND again at 1815 / 2835 | Over 0.5 the surplus is silently dropped (no signal). |
| Resist | armour family `res` (T12 30%); `resist` affix | family value is ASSIGNED, not added: `gr.resIds = ...resists; gr.famRes = s.res` (realm.js:1158) = OVR; affix ADD into `allRes`; `_resistFor` (1194) = `min(0.4, fam + all)` | 40% | **OVR bug for stacking**: a second armour would overwrite the first one's family list and value. Today's T12 Epic heavy + `resist` roll = 0.45 raw -> 0.40 (5 points lost to the cap, 19 of 60 seeds). |
| Leech | `leech` affix (weapon T9+, relic), Dread boost | ADD (`gr.leech`) | heal budget 3 HP/s and bank 3 (`_leechAdd` 1290, `_gearTick` 1277); no cap on the stat | Beyond the budget extra leech heals nothing (a cap in effect). |
| Regen | `mend` affix (armour only) | ADD | none; only after 3 s unhurt (`_gearTick`) | none |
| Status / venom | robe armour `statusChance`; `venom` affix | ADD; used as `min(1, oh.chance + stats.status)` (1950) | 1.0 | none |
| Pierce / Reach / Blast | `pierce`, `reach`, `blast` affixes (+ sets) | ADD | pierce `min(3)` (1072), reach `min(0.5)` (2857), blast `splashMax` 3 | blast on a style with its own splash only widens by px (3441-3444): the `frac` part is lost. |
| Set bonuses | Banded (band match: +4% `vital`, +1 `ward` at band >= 4), Dread pair (+25% signature) | ADD into the same `gr` terms; `MAX_ACTIVE` 2; read from `eqItems.weapon / eqItems.armor`, which are plain assignments (1039, 1047) = OVR, one pair only | Dread boost trimmed to the weapon cap (`sigBoost`, mm-gear-sets.js:41) | Mixing a T8 weapon with a T9 armour (different bands) loses the Banded +4% HP; with several pieces only the last-iterated pair is read. |
| Forge | one forged affix `f` per item (T7+); salvage -> dust | `reforge` REPLACES any earlier `f` (mm-gear-forge.js:73) = OVR, by design; `_forgedOf` (1092) re-derives a canonical value and, on a weapon, trims it into the weapon power cap (1110-1118) | weapon power cap | Re-forging discards the old forged affix; salvage destroys the whole piece. A forged weapon affix that does not fit under the cap is trimmed away silently. |
| Weapon affix power | `keen`, `swift`, `venom`, `blast` (DPS-weighted product) | rolled with a product cap per tier band: `MMGearAffix.cap` 1.06 / 1.10 / 1.14 (mm-gear-affix.js `roll`, pro-rata scaling) | 1.14 at T11-12 | **Leak**: a signature relic (`arm_sig_*`) sits in the ARMOUR slot but carries a weapon affix (venom / blast / leech / pierce); realm.js sums it into the same `gr` terms outside the weapon cap, so weapon + relic can pass 1.14 (tool: product 1.113 on one seed, 1.207 at the best seed over 400). |
| Relics | `arm_sig_*` = T12 armour-slot pieces (mm-gear.js `SIG_LIST`); `MMEndgame.relicBook` only lists found / not found | not a separate stat source | as armour | Equipping a relic replaces the tier armour (single slot). |
| Unlock-tree passives | `MMUnlocks.aggregate` | `mul` stats multiply together (stack); `sig` fields are last-write-wins (`out.sig[m.field] = m.v`) = OVR (intended: a node overwrites a signature number); on-hit statuses are separate entries | `capsOk`: hp <= 1.08, iframes <= 1.10 (test only) | none for stat nodes |
| Stat potions | Timed world potions (`MMPickups`): Power / Swift / Guard / Wit become the statuses `damaging` x1.25, `swift` x1.2, `armored` taken x0.75, `inspired` (realm-world.js:1907 `POTION_STATUS`, `applyStatus`). The permanent `MMItems.POTION_GAIN` (+2 POW / GRD / SWF / KNK, +10 LIFE, refused at the class cap) is NOT wired into realm.js (no caller outside mm-items.js and quests) | status mods MUL; re-drinking the same potion REFRESHES the timer (no second stack); opposite statuses cancel (`OPPOSITE` in mm-status.js); gear damage x status x `buffDmg` clamped to 0.5..1.6 (realm.js:1066) | dmg 0.5..1.6, taken 0.x..1.x (`CAPS`) | Same-potion stacking is refresh-only; `armored` is a damage-taken multiplier and never raises `guard`. |

Summary of the places an upgrade is lost today (all are "OVR or single slot", none is a bug while only one armour and one weapon exist):
1. Single armour and single weapon slot (realm.js:123, 246).
2. `gr.famRes = s.res; gr.resIds = ...` assignment in `_armorInto` (1158): must become an additive per-status resist map before a second armour is allowed.
3. `eqItems.weapon / armor` assignments feeding `_setsOf` (1039, 1047): set logic reads one pair.
4. Quickwand / Sparkwand exclusivity and the tier ladder skipping Quickwand.
5. `reforge` replaces `f`; `_forgedOf` trims a weapon forge to the power cap; Dread `sigBoost` trims or returns null at the cap.
6. Silent caps: crit 0.5, resist 0.4, pierce 3, reach 0.5 drop the surplus with no feedback (only the Stats drop-down shows the final value).
7. The armour-relic affix leak outside the weapon power cap.

## 2. Proposal: additive stacking with a per-stat soft cap that reuses the existing power cap

### 2.1 Rules
1. Every equipped piece (and, for meaning B, every lower tier row it keeps) contributes its stat terms ADDITIVELY into one raw total per stat:
   `raw_s = sum over pieces of c_s(piece)` including rolled affix, forged `f`, set bonus, charm and ring. Resist becomes a per-status map summed per status id (replaces the assignment at 1158).
2. A stat is passed through a knee-and-ceiling curve with the knee at today's best-in-slot (BiS) value `H_s`, so **nothing reachable today changes**:

   ```
   eff_s(x) = x                                         for x <= H_s
   eff_s(x) = H_s + (C_s - H_s) * (1 - exp(-(x - H_s) / (C_s - H_s)))   for x > H_s      (always < C_s, slope 1 at H_s, monotonic)
   C_s = H_s * (1 + headroom_s)      or the existing hard cap when that is lower
   ```
3. The DPS-weighted weapon affixes (`keen`, `swift`, `venom`, `blast`) are NOT given a per-stat curve; they go through the **existing power-product cap** `MMGearAffix.cap(12)` = 1.14 using the very same pro-rata scaling `MMGearAffix.roll` already performs (mm-gear-affix.js:75: `s = (cap - 1)/(P - 1)`), applied to the summed list of all pieces. This is the "reuse the existing power cap" requirement.
4. Speed has a floor: gear speed >= 2 x today's worst (-6) = -12 px/s (heavy stacks cannot stall the hero); the ceiling is a soft cap at `H x 1.15`.
5. A one-line UI hint "capped" next to a stat that is on the curve (the Stats drop-down already exists, realm.js:5133) so the surplus is not silent.

### 2.2 Per-stat knee H (measured: best single T12 Epic weapon + armour set, with set bonuses, 400 seeds x 3 families x 6 signatures + relics) and ceiling C

| Stat | H (today's best set) | Headroom | Ceiling C | Note |
|---|---|---|---|---|
| Max HP (flat gear) | 112 | +15% | 128.8 | before class / unlock / vital MUL |
| `vital` | 0.16 | +15% | 0.184 | HP% from affix + Banded |
| Guard | 11 | +15% | 12.65 | 12 + 1 at T12 sets; stays far under the MMStats 50 clamp |
| Speed (gear px/s) | +24 | +15% | +27.6 | floor -12 |
| Weapon damage bonus | 3.57 | +1% | 3.606 | the pinned DPS ratio leaves only ~5% total, section 3 |
| DPS affix product | 1.14 (1.207 with a relic) | 0 | `MMGearAffix.cap(12)` 1.14 | reuse; relic leak fix below |
| Crit (`keen` + style) | 0.09 gear | 0 | 0.5 hard (existing) | `st.crit`, 1072 |
| Resist (family + affix) | 0.45 raw | 0 | 0.4 hard (existing) | `_resistFor` |
| Leech | 0.07 (incl. Dread boost) | 0 | 0.07, plus the existing 3 HP/s budget | |
| Regen (`mend`) | 1.2 HP/s | +15% | 1.38 | needs 3 s unhurt |
| Status chance (robe + venom) | 0.06 armour part | 0 | 0.06 | `min(1, ...)` stays |
| Pierce | 2 | 0 | 3 (existing) | |
| Reach | 0.10 | 0 | 0.5 (existing) | |

Why the ceilings sit at today's BiS: `gear-balance-sim.test.js` pins DPS "T12 Epic / old Epic Spark Wand" <= 1.9 (today 1.80-1.81 with sets) and "T12 Epic / T9 Common" <= 1.85;
that leaves ~5% DPS of headroom in total, so offence headroom must be near zero. Defence has no such pin (the only defensive pins are `hits to die L20 z3 T8` >= 15 / 12 / 11 for heavy / light / robe, which a single armour still meets). A stack of T1-T8 pieces reaches the knee only at roughly 3 pieces, so the lower the tier the more fully additive stacking feels: this is where players notice it.

### 2.3 Fixes S needs for the curve to be safe (all in realm.js unless noted)
- `_armorInto`: replace the `famRes` / `resIds` assignment with a per-status additive map (then `_resistFor` reads `map[id] + allRes`, still `min(0.4)`).
- Feed `_setsOf` the best (weapon, armour) pair, not the last-iterated pieces.
- Count relic weapon-type affixes inside the power product (move the product cap from `MMGearAffix.roll` per item to the summed `gr` list), then use `max(cap(12), power of the best equipped pair)` as the ceiling so today's relic builds (up to 1.207) are not nerfed.
- Keep the `pixeltown-save-v1` shape untouched: stacking is computed at stat time from existing `eq` / `items` (for meaning A a new additive `eq` key such as `armor2` is the only save change; `RM_EQ_KEYS` 4 -> 5 and the cleaner must keep unknown keys).
- Add the curve as a pure function in `game/shared` (e.g. `MMGearStack.eff(stat, raw)`) so a node test can pin it.
- Tests that must exist before merge (each must fail before and pass after): identity (`eff(x) == x` for x <= H for every stat), monotonic, `eff < C`, speed floor, resist map additive across two armours, power product <= 1.14 with a relic, and "today's loadouts give byte-identical stats" over the gear-stats-pipeline fixtures.

## 3. Balance safety numbers (real runs)

### 3.1 Existing sims re-run (this branch, no game code touched, so before == after for them)
Run on this worktree at the branch tip:
- `node game/tests/gear-balance-sim.test.js`: **ALL PASSED (158 gated rows, 91 report-only)**. Key rows (sets on): T12 weapon affix power (max over seeds) 1.14 <= 1.14; DPS T12 Epic / T9 Common 1.68-1.69 (<= 1.85); DPS T12 Epic / old Epic Spark Wand 1.80-1.81 (1.4-1.9); hits to die L20 z3 T8 heavy 19, light 13 (>= 15 / 12); first T12 median 1.50-1.68 h (1.5-4 h); z3 boss solo T12 Epic 62.8-140 s (>= 55 s). Report-only misses stay as before (rogue first T12 1.50, paladin z3 T10 219 s, three splash single-target rows 0.81-0.82).
- `node game/tests/class-weapon-sim.test.js`: ALL PASSED (9). `shared-mm-gear-affix` ok 43 assertions, `shared-mm-gear-sets` ok 31, `shared-mm-gear-forge` 31/31.
- `node game/design/beta/tools/economy-sim.js 4000`: zone 3 mob gear/kill 0.208, dust/kill 4.47, shards/kill 9.57; zone 3 elite dust/kill 13.79; reforge T11 dust 100 = 23 mob kills (zone 3), shop Rare 120 shards = 13 kills in z3.
- NOT run: the browser tests (`world-ttk`, `gear-stats-pipeline`) need the shared port-8440 server and the browser harness; they failed with ERR_CONNECTION_REFUSED here, so no result is claimed. The sims above do not model more than one weapon and one armour, so they cannot see stacking; the proxy below does.

### 3.2 Stacking proxy (`node game/design/beta/tools/stacking-audit.js`)
Proxy check first: for today's single weapon + armour the proxy DPS ratio vs a T0 Epic Spark Wand is 1.79 (heavy / light) and 1.84 (robe) against the sim's pinned 1.80-1.81, so the proxy tracks the real sim.
Epic (r3), class = bruiser (heavy) at the tier's gate level, affixes sampled over 60 seeds from T7. RAW = plain sum; CAPPED = section 2 curve. htd = hits to die from one z3 bolt (same formula as the sim). DPS idx = dmg x rate x (1+crit) x (1+status/2).

| Tier | Level | Loadout | RAW HP | RAW htd | RAW GRD | RAW DPS idx | CAPPED HP | CAPPED htd | CAPPED GRD | CAPPED DPS idx |
|---|---|---|---|---|---|---|---|---|---|---|
| T1 | 1 | today 1W+1A | 126 | 6.0 | 2.0 | 24.9 | 126 | 6.0 | 2.0 | 24.9 |
| T1 | 1 | 2W+2A | 135 | 7.0 | 4.0 | 37.2 | 135 | 7.0 | 4.0 | 37.2 |
| T1 | 1 | 3W+3A | 145 | 8.0 | 6.0 | 49.5 | 145 | 8.0 | 6.0 | 49.5 |
| T4 | 6 | today | 205 | 9.0 | 3.0 | 32.8 | 205 | 9.0 | 3.0 | 32.8 |
| T4 | 6 | 2W+2A | 235 | 12.0 | 6.0 | 53.0 | 235 | 12.0 | 6.0 | 53.0 |
| T4 | 6 | 3W+3A | 266 | 16.0 | 9.0 | 73.3 | 266 | 16.0 | 9.0 | 57.9 |
| T4 | 6 | ladder T1..T4 | 257 | 17.0 | 10.0 | 77.7 | 257 | 17.0 | 10.0 | 57.9 |
| T8 | 14 | today | 344 | 17.2 | 5.3 | 44.2 | 344 | 17.2 | 5.3 | 44.2 |
| T8 | 14 | 2W+2A | 437 | 28.7 | 10.5 | 77.3 | 419 | 27.4 | 10.4 | 60.4 |
| T8 | 14 | 3W+3A | 533 | 52.2 | 15.7 | 112.1 | 428 | 32.4 | 12.5 | 61.8 |
| T8 | 14 | ladder T1..T8 | 587 | 84.3 | 29.3 | 188.5 | 417 | 31.6 | 12.6 | 59.0 |
| T12 | 20 | today | 473 | 28.3 | 8.9 | 63.0 | 473 | 28.3 | 8.9 | 63.0 |
| T12 | 20 | 2W+2A | 640 | 75.4 | 17.5 | 122.7 | 509 | 38.7 | 12.6 | 64.8 |
| T12 | 20 | 3W+3A | 823 | 118.0 | 26.0 | 192.7 | 524 | 39.8 | 12.6 | 64.7 |
| T12 | 20 | ladder T1..T12 | 1150 | 164.7 | 58.9 | 417.5 | 494 | 37.6 | 12.6 | 63.8 |

Light (rogue) and robe (warlock) behave the same way (full table: run the tool; e.g. T12 light today 317 HP / 16.9 htd / DPS 73.4, 2W+2A capped 359 / 26.5 / 75.5). Common-rarity (r0) rows: T12 heavy today 428 HP, DPS 48.7; 2W+2A capped 505 HP / 64.8 DPS.

Reading it:
- Uncapped stacking is unsafe: T12 3W+3A raw gives 823 HP and 118 hits-to-die (4.2x today's 28), DPS idx 3.1x; the cumulative ladder gives 1150 HP and 417 DPS idx (6.6x). That would end every boss fight and every pinned TTK.
- Capped, T1-T4 stacks are untouched (fully additive, still below the knee for 2W+2A) and T8+ stacks land between today's value and the T12 BiS, never past it: T8 2W+2A capped is +22% HP (419 vs 344), +59% hits-to-die (27.4 vs 17.2) and +37% DPS (60.4 vs 44.2) over today's T8, and stays below today's T12 on HP (473) and DPS (63.0).
- T12 stacks gain only +7.6% HP (509 vs 473), +37% hits-to-die (guard 12.6 vs 8.9, the guard ceiling) and +3% DPS (64.8 vs 63.0). Guard is the stat that moves most because the 25% bolt floor still bounds damage taken (`took` never below ceil(raw x 0.25)).
- Pinned DPS ratio on the proxy (T12 Epic vs T0 Epic Spark Wand, pin <= 1.90): today 1.79 / 1.79 / 1.84 (heavy / light / robe); capped 2W+2A 1.84 / 1.84 / 1.89; capped 3W+3A 1.84 / 1.84 / 1.89; capped ladder 1.81 / 1.81 / 1.86. All inside the pin, robe within 0.01 of it (that is why status and flat damage headroom are 0 and 1%: at 3% damage and 5% status the robe stack measured 1.93, a break).
- Boss solo T12 Epic: proxy DPS up at most about 3% over today's T12 set (64.8 vs 63.0), so the sim's boss solo time (62.8-140 s, floor 55 s) would move by about -3% at most. This is an estimate from the proxy: the boss sim itself was not re-run with stacked loadouts (it cannot model them).

### 3.3 Flags (cap / negative checks)
- Stats above the proposed ceiling in the CAPPED column over all 96 scenario rows (2 rarities x 4 tiers x 3 families x 4 loadouts; up to 60 affix seeds each from T7): **0** (the tool checks every capped stat against C and the power product against 1.14; it prints "violations ... 0").
- Stats below zero in the CAPPED column (any stat) and final speed <= 0: **0**. RAW heavy speed does fall (T12 ladder heavy 184 final px/s vs 194 today) but never near zero; the -12 gear-speed floor holds.
- RAW totals that pass today's existing hard caps (the last column of the tool = seeds out of 60 where raw power > 1.14, resist > 0.4, keen > 0.5 or pierce > 3): 3W+3A and ladder at T8 and T12 60/60, 2W+2A at T12 60/60, 2W+2A at T8 0-2/60; T1 and T4 0/1. Today's single T12 Epic set is already over in 19-23 of 60 seeds (the resist family 30% + a `resist` roll up to 15% = 45% vs the 40% clamp): that surplus is silently dropped today. Raw crit (max 0.10) and pierce never exceed their caps in these loadouts.
- Relic leak: weapon (sig venom) + `arm_sig_oracle` reached a power product of 1.113 on seed 3 and 1.207 as the best of 400 seeds, above the 1.14 weapon cap. Not a stacking bug but must be decided before stacking (section 2.3).

## 4. Open decisions for the owner / S
1. Meaning A (extra slots) or B (ladder keeps lower rows)? The proxy shows both are safe under the curve; B changes no UI, A needs an extra slot, a save key and a backpack UI.
2. Headroom: offence is pinned by `gear-balance-sim` at about 5% total. Raising the ceiling (for example +15% DPS) means editing pins (an owner call; this note changes no constant). Defence headroom 15% is a proposal, not pinned.
3. Relic leak: nerf (cap at 1.14) or allow (ceiling = best equipped pair). The note recommends allow, to avoid nerfing a live rare build.
4. Unlock-tree `capsOk` is test-only; stacking makes a runtime clamp of `hp` / `iframes` multipliers worth adding.
