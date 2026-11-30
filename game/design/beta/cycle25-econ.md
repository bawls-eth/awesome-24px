# Cycle 25 D (Gameplay Designer): economy and balance after cycles 19-24

Branch `cyc25-econ` (cut from 3e3f6c2), port 9112. Not pushed. Firebase was never touched: the study and the new test are node-only, the browser tests
that ran use the existing offline stubs of those tests.

Tool: `node game/design/beta/tools/cyc25-economy.js [killsPerZone=20000] [--json]` (real `MMZones`, `MMGearDrops`, `MMGearForge`, `MMGear`; about 1 s).
Everything below is that tool's output at 20 000 kills per zone unless stated.

## Assumptions (edit them at the top of the tool)
- Kills per hour: typical 600, grinder 2000. One elite (giant spider queen group) per 100 kills, zone 3 only. Enemy tier mix 70 / 20 / 10.
- Bosses, dungeons, events and chests are NOT counted (they only add), so every income number is a floor.
- Classic (T0) drops are sold, tiered drops are salvaged unless a combine policy says otherwise.
- Nothing here measures real players. These are model numbers from the real tables.

## 1. Shop: what Rare and Epic are worth now

The shop sells Common / Uncommon / Rare at sell x 8 = 24 / 56 / 120 shards. Epic is never sold.

| rarity | price | shards per classic stat multiplier | cheapest way to HOLD one (buy it, or best of the previous rarity + 2 Commons) |
|---|---|---|---|
| Common | 24 | 24 | 24 |
| Uncommon | 56 | 35 | 56 |
| Rare | 120 | 50 | **104** (Uncommon 56 + 2 Commons 48) |
| Epic | not sold | - | **152** (was 360 = 3 Rares, 648 = 27 Commons) |

Findings:
- On weapon, charm and ring slots (all T0) buying a Rare is **dominated**: it costs 120, the combine route costs 104 for the identical result, and a Rare
  is the worst shards-per-stat in the shop (50 per x vs 24 for Common).
- On armour the shop Rare is the only way to a T5 piece (a combine keeps the survivor's own tier, so U T3 + 2 Commons gives a Rare T3). A robe is HP 12 / guard 1 at
  T3 Uncommon, HP 23 / guard 2 at T5 Rare, HP 25 / guard 3 at T5 Epic. So the Rare row has real value only for armour.
- Affordability (bag shards + every drop sold): a Rare (120) is 96 / 37 / 15 / 7 kills in zones 0 / 1 / 2 / 3, the whole 152 Epic path is 121 / 46 / 19 / 9 kills. Epic from
  the shop is a minutes-long purchase from the Midlands on.
- The cycle 24 side effect the owner asked for (cheap Epic) is therefore fully in force: the cheapest Epic costs 2.4x less than before.

Candidate Rare prices (stack on):

| Rare price | cheapest Rare | Epic path | Rare beats the combine route by |
|---|---|---|---|
| 120 (now) | 104 | 152 | 0 (dominated) |
| 104 | 104 | 152 | 0 |
| **96 (implemented)** | 96 | 144 | 8 |
| 90 | 90 | 138 | 14 |
| 80 | 80 | 128 | 24 |

**Recommendation and implemented change:** Rare 96 (sell 15 x 6.4) with gear stacking on; the Epic path moves 152 -> 144 (-5%), so the
owner's cheap-Epic decision is not pushed further. Epic stays out of the shop (the combine is its only source); selling it at sell x 8 = 240 would be dearer than
the 152 route and pointless.

## 2. Faucets vs sinks per hour

### Faucets (mobs; zone 3 includes the 1% elites)

| zone | bags / kill | shards / kill (bag + sold classic) | dust / kill | typical (600 kills/h) dust / shards | grinder (2000/h) dust / shards |
|---|---|---|---|---|---|
| 0 Shore | 0.22 | 0.99 | 0.11 | 66 / 593 | 220 / 1 977 |
| 1 Midlands | 0.28 | 2.37 | 0.50 | 297 / 1 423 | 990 / 4 743 |
| 2 Highlands | 0.34 | 5.47 | 1.73 | 1 040 / 3 279 | 3 465 / 10 930 |
| 3 Godlands | 0.40 | 12.6 | 4.88 | 2 928 / 7 573 | 9 761 / 25 243 |

Dust is the scarce currency everywhere (shards run 2.6:1 ahead of dust in zone 3, 9:1 in zone 0), and tiered gear that can be forged (T7+) only starts in zone 2.

### Sinks: forge (T12 Epic; T9 Rare is 0.53x)
First three perks on one T12 Epic: 900 dust + 900 shards (0.1 h grinder, 0.3 h typical in zone 3): cheap.
Perk levels cost `costFor x 1.25^l` for l -> l+1, dust AND shards. Hours = the scarcer currency (dust), zone 3:

| item | level | dust per perk | 1 perk, typical | 1 perk, grinder | 3 perks, typical | 3 perks, grinder |
|---|---|---|---|---|---|---|
| T12 Epic | 5 | 1 081 | 0.4 h | 0.1 h | 1.1 h | 0.3 h |
| T12 Epic | 10 | 4 838 | 1.7 h | 0.5 h | 5.0 h | 1.5 h |
| T12 Epic | 25 | 158 068 | 54 h | 16 h | 162 h | 48.6 h |
| T12 Epic | 50 | 42 038 206 | 14 357 h | 4 307 h | 43 070 h | 12 921 h |
| T9 Rare | 25 | 84 303 | 29 h | 8.6 h | 86 h | 25.9 h |

(Zone 2 grinder, one perk to Lv 25: 45.6 h; the tool prints every cell.)

### Is 1.25 too cheap or too steep?
3 perks at the same level on a T12 Epic, zone 3, grinder:

| ratio | h to Lv 5 | Lv 10 | Lv 25 | Lv 50 | highest Lv in 20 h / 100 h / 500 h |
|---|---|---|---|---|---|
| 1.10 | 0.2 | 0.7 | 4.5 | 54 | 39 / 50 / 50 |
| 1.15 | 0.3 | 0.9 | 9.8 | 333 | 30 / 41 / 50 |
| 1.20 | 0.3 | 1.2 | 21.7 | 2 100 | 24 / 33 / 42 |
| **1.25 (now)** | 0.3 | 1.5 | 48.6 | 13 000 | 21 / 28 / 35 |
| 1.30 | 0.4 | 1.9 | 108 | 77 000 | 18 / 24 / 30 |
| 1.35 | 0.4 | 2.5 | 239 | 430 000 | 16 / 22 / 27 |

Marginal return at 1.25 (one perk, T12 Epic): Lv 1->2 costs 188 dust for +0.80 level-1 units (234 dust per unit), Lv 5->6 696, Lv 10->11 2 338, Lv 25->26 75 928, Lv 40->41
2.3 million. The curve is therefore **too cheap below about Lv 12 and a hard wall above about Lv 28**:
- Lv 10 (about 2.9x DPS, cycle 24 table) is 5 hours of typical Godlands play, 1.5 h for a grinder: the 55 s boss floor breaks inside one evening.
- Lv 25 (about 3.5x) is 49 grinder hours / 162 typical hours: a real endgame goal.
- Lv 50 is not reachable at any ratio >= 1.15 inside 300 h, so the 50 cap only matters at 1.10.
- A flatter ratio (<= 1.15) would make Lv 25 a weekend (10 h) and push the DPS ceiling up; a steeper one (1.30+) would stop even grinders at Lv 24 after 100 h.

Verdict: **keep 1.25**. Cheap early levels are intentional; the real balance lever is how hard the bosses are, which belongs to cyc25-scale, and a ratio change
would move every purchased level of a saved item. Not changed (also not behind `?stack=0`: levels only exist with stacking on, so a change would be safe to
revert, but I measured nothing that argues for a number other than 1.25).

## 3. Does duplicate loot feel worthless?

Event sim (per zone, 20 000 kills, same drop rolls as the game): items arrive, a player keeps up to 4 low items per slot type as combine fodder, combines (best + 2 weakest
one rarity up) ONLY when the best piece is a higher tier than the Epic already kept, salvages / sells the rest.

| zone | drops / h (600) | combines / h | Epics / h | drops used as fodder | drops salvaged / sold as junk | dust / h combiner vs salvage-all | kills to first Epic (weapon / armour / charm / ring) | final kept tier (w / a / c / r) |
|---|---|---|---|---|---|---|---|---|
| 0 | 74 | 0.4 | 0.2 | 1% | 98% | 65 vs 66 | 188 / 204 / 177 / 246 | 3 / 3 / 0 / 0 |
| 1 | 117 | 0.4 | 0.2 | 1% | 99% | 293 vs 297 | 81 / 158 / 205 / 101 | 6 / 6 / 0 / 0 |
| 2 | 177 | 0.3 | 0.2 | 0% | 99% | 1 033 vs 1 040 | 46 / 29 / 38 / 139 | 9 / 9 / 0 / 0 |
| 3 | 273 | 0.2 | 0.2 | 0% | 100% | 2 922 vs 2 872 | 22 / 32 / 81 / 9 | 11 / 10 / 0 / 0 |

Findings:
1. With the any-rarity combine a slot reaches Epic after 9-250 kills in every zone, and then **99-100% of all later drops cannot change a stat**. Only a higher tier
   (zone 3 mobs top out at T10, elites T11, T12 only from bosses) upgrades it. Drops stop being gear and become a dust / shard faucet. They are not worthless, but
   their value is now ONLY their salvage dust, and a typical drop is small: average 10.7 dust per drop in zone 3, a T9 Rare 28 dust (6.7 of them buy the first
   level of one T12 perk), a T1 Common 2 dust (94 of them).
2. Charms and rings never get a tier (only weapons and armour roll T-tiers), so their kept tier stays 0 forever: the second ring is junk the moment the first Epic is
   made (3 shards for a Common, 30 for an Epic). Reported, not changed.
3. Combining does NOT starve the dust faucet in aggregate (combiner 2 922 vs 2 872 dust/h in zone 3, the combines are 1% of drops), but per item it loses value: three equal
   T9 Rares salvage for 84 dust, the one Epic they make for 37 (44% kept); Uncommon -> Rare keeps 49%, Common -> Uncommon 63%.
4. The drop table itself is not the problem; the pacing is: the first Epic is far too early and all of the later progression is the tier ladder plus dust.

**Implemented (small constant, stack-on only):** salvage dust = `1 + t x g[r]` with g `1 / 2 / 4 / 7` (was 1 / 2 / 3 / 4). Common and Uncommon are unchanged, Rare and Epic pay more.
A combine now keeps 67 / 67 / 58% of the dust of its three inputs (was 67 / 50 / 44%) and never pays out more than the inputs (no dust farm). T9 Rare 28 -> 37, T12 Epic
49 -> 85. Zone 3 dust per hour at the typical rate 2 929 -> 3 573 (+22%); the tool prints the other zones' salvage-all numbers only for zone 3. Since each level costs 1.25x the last, +22% dust is about one extra forge level
(log 1.22 / log 1.25 = 0.9), so it cannot run away. `?stack=0` keeps `1 + t x (1 + r)` and the table `[1,2,3,4]`. Alternatives tried (tool): x1.5 `[1,2,3.5,6]`
keeps 67 / 58 / 57% and +11% dust; value-conserving `[1,3,9,27]` doubles dust and makes a T12 Epic worth 325 dust (would let a few salvaged Epics buy level 10): rejected.

## 4. Soulbound / T11+ with the any-rarity combine

Facts (measured with `MMGear.weaponBonus` and the real `rmCombineRank` order: rarity, then tier, then stats):
- T11 and T12 are soulbound (`MMGear.soulbound`). Combine does not check it. The survivor keeps its own tier, so a soulbound survivor stays soulbound and fodder never becomes
  soulbound: there is no laundering of a tradeable item into a bound one or the reverse.
- Because **rarity ranks above tier**, the weaker stat can survive. Weapon damage bonus: T12 Common 2.55, T12 Uncommon 2.86, T11 Rare 2.88, T9 Rare 2.38, T5 Rare 1.63, T3 Rare 1.25,
  T9 Epic 2.66.
  - Trio {T3 Rare, T3 Rare, T12 Common}: the T3 Rare (1.25) survives and the T12 Common (2.55, soulbound, 2x the stat) is spent.
  - Trio with a T5 Rare: same, 1.63 survives over 2.55.
  - Trio with a T11 Uncommon (2.58): the T3 Rare (1.25) survives.
- The Combine button acts on one tap, with no "Sure?" step (sell and salvage have one for soulbound and signature pieces: `sellNeedsConfirm`). The hint names the pieces, but a
  one-tap loss of a boss relic (T12, `sig`) as fodder is possible by rank.
- Cycle 24's owner words were "Rarity shouldn't matter on combine and should always combine into highest stat even if combined on lower stat item". The implemented rank (rarity first)
  contradicts that in exactly the cases above.

Not implemented (it changes combine logic, not a constant; the owner and the Systems agent should decide):
- **P1 (top priority).** Rank by stats first: survivor = highest `rmCombineStat` (sell value + perk levels) then rarity then tier, or rank by `tier` before `rarity` (T12 Common 2.55
  would beat T3 Rare 1.25). One line in `rmCombineRank`; `?stack=0` unaffected (it uses the old rule). Needs updates to cyc24-combine-epic [rarity-first assertions].
- **P2.** A "Sure?" step (like Sell) when the spent pieces include a T11+ / signature / equipped / forged piece (spend list = the weakest 2): one 12 px text + one tap, no number change.
- **P3.** Never spend a forged (`f` / `fx`) or levelled piece as fodder unless it is the only way to make three: protects invested dust (a Lv 20 perk is 20 000+ dust).

## 5. Recommended constants (with numbers)

| constant | now | recommended | status |
|---|---|---|---|
| Shop Rare price (gear stacking on) | 120 (sell 15 x 8) | **96** | **implemented** (`RM_SHOP_RARE_STACK`, `rmShopPrice`; `?stack=0` keeps 120) |
| Salvage dust per rarity g[r] (stack on) | 1 / 2 / 3 / 4 | **1 / 2 / 4 / 7** | **implemented** (`MMGearForge.DUST_G_STACK`, `salvage(item, { stack: true })`; `?stack=0` and every other caller keep 1 / 2 / 3 / 4) |
| `LEVEL_COST_RATIO` | 1.25 | keep 1.25 | measured, no change |
| Combine survivor order | rarity, tier, stats | stats first (P1) | proposal |
| Combine confirm for T11+ / sig / forged (P2, P3) | none | add | proposal |
| Charm / ring drops | T0 forever | roll tiers (4 slots keep value after the first Epic) or sell Epic ring / charm higher | proposal, no number tested |
| Epic in the shop | not sold | keep not sold | measured |

## What changed (code)
- `game/realm.js`: `RM_SHOP_RARE_STACK = 96`; `rmShopPrice(r)` (Rare 96 only with `RM_STACK_ON`); the 5 sites that computed `sell x RM_SHOP_MULT` (shop stock rows, `buy`, `_shopTap`)
  now call it; `salvageInfo` passes `{ stack: true }` only with `RM_STACK_ON`.
- `game/shared/mm-gear-forge.js`: `DUST_G_STACK`, `salvage(item, opts)` (an option, default = the old table).
- No save field changed. No firebase file touched. The DPS caps, boss scaling and Town cull are untouched.

## Checks actually run
- `node game/tests/cyc25-econ.test.js`: 21/21 pass. On the pre-change realm.js / mm-gear-forge.js the same file fails 7 checks (A1, A3, A6, B3, B6, B7, C1) and passes the rest (the ?stack=0 ones).
  New test, registered in `test-tiers.json` as node / smoke. It checks shop prices (stock rows and `buy()` charging 96 / 120), `?stack=0` equivalence (sandbox without MMGearStack), the
  salvage table, `salvageInfo`, and that a combine never mints dust.
- Existing node tests that touch the changed modules: `shared-mm-gear-forge` 31/31, `cyc3-economy-tuning` ALL PASSED, `cyc19-forge-stack` 39/39, `cyc24-forge-levels` 47/47,
  `cyc24-combine-epic` 28/28.
- Browser tests (own server, port 9112, run solo through /tmp/bt.sh): `realm-shop-death`, `gear-forge-ui`, `cyc9-design-shop-flow`, `cyc19-realm-forge-stack`: ALL PASSED.
  `class-unlocks-arena` first FAILED on the price assertion (see below) and passes after the edit.
- NOT run: the full `run-all.js` suite, the 1280x720 / 390x844 / 195x422 screenshots (no UI layout changed: only a number in an existing price label and the salvage dust figure in an existing
  line; the Shop row text is the same string with 96). No claim is made about those.

## Edits to existing tests (with the reason)
- `game/tests/class-unlocks-arena.test.js` (styled weapons price check): it pinned every styled-weapon price to `RM_RARITIES[r].sell * 8` and `MMWeaponItems.shopPrice(r)`. The
  Rare row is now 96 with stacking on (120 with `?stack=0`). The assertion is split: Rare must equal 96 (stack on) / 120 (off) and equal `rmShopPrice(2)`; Common and Uncommon keep the
  old two-way equality. Same strictness. `MMWeaponItems.shopPrice` itself is unchanged (it still returns sell x 8; used only by that test).

## Not done / open
- Boss and DPS scaling (cyc25-scale), the Town cull, the DPS caps: out of my lane.
- P1 / P2 / P3 above (combine ranking and confirms), charm / ring tiers, `LEVEL_COST_RATIO` (kept).
- The tool cannot see real play: kills per hour, elite frequency and zone mix are assumptions. Boss, dungeon and event income is excluded, so income is a floor.
- Tool caveat: the combine policy in the event sim is greedy and strictly "build only a higher tier"; a player who combines for fun consumes more drops than the 1% shown.
