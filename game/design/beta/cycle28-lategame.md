# Cycle 28 - Late game: enemy damage vs armour levels, levelling pace, first dungeon floors, Leech + Vital, Blast threat (PROPOSAL ONLY)

No game code, constant or test was changed. Sim: `game/design/beta/tools/cyc28-lategame-sim.js` (`node ... [a|b|c|d|e|all]`, pure, deterministic, real modules for gear / zone / difficulty / splash numbers; realm.js rules mirrored and cited). Re-run: `node game/design/beta/tools/cyc28-lategame-sim.js all`.

Modelling notes (read before trusting a number):
- Hero Lv 20, T12 Epic heavy armour (HP 112, guard 8), forged armour perks Vital / Ward / Mend at one level n (the best case a player can build; "no armour levels" = the same perks at Lv 1: HP 403, guard 10). Value at level n = level-1 value x n^0.85 (`MMGearForge.levelMul`), added after the stack curves (realm.js 1451-1453).
- Enemy bolt = `round(8 x dmgMul)`, dmgMul = `MMZones.statMultipliers` x `MMDifficulty.zoneScale` (mid band), boss x1.4; Trial = `MMEndgame.rushLadder` dmgMul. Bolt after guard = `max(ceil(raw x .25), raw - guard)` (`MMStats.damageTaken`). All enemy damage sources except lava (5 per 0.7 s) go through `_guarded`.
- Hit rate lambda (hits/s that land, 0.5 s iframes so at most 2/s): 0.1 = the cycle 26 Trial bot (mid build lost 286 of 406 HP in six fights), 0.25 = the cycle 25 dodging bot (15.2 hits/min), 0.6 = an average player, 1.2 = a stationary shooter. These are assumptions, not measurements of a human.
- Leech: HP/s = min(3, own damage/s x leech) (budget 3 HP/s, realm.js 1731); damage/s assumed 150 x 80% uptime. Mend heals only after 3 s without a hit and armour levels can never lift it above max(regen, 1.38) HP/s, so it does nothing in a fight. Resist is a status resist, never a damage cut.

## (a) Enemy damage vs armour levels - measured

| build (heavy) | maxHp | guard | z3 boss bolt (raw 37) | hits to kill | median time to death, lambda 0.25 / 0.6 / 1.2 / 2.0 |
|---|---|---|---|---|---|
| perks Lv 1 | 403 | 10 | 27 | 15 | 157 / 42 / 23 / 16 s |
| perks Lv 25 | 970 (x2.41) | 38.9 | 10 (floor) | 97 | >600 / >600 / 218 / 139 s |
| perks Lv 50 | 1457 (x3.62) | 63.6 | 10 (floor) | 146 | >600 / >600 / 328 / 209 s |
| Trial last boss (raw 35) Lv 50 | 1457 | 63.6 | 9 | 162 | >600 / >600 / 391 / 242 s |
| no leech, Lv 1 | 403 | 10 | 27 | 15 | 158 / 65 / 32 / 19 s (lambda 0.1/.25/.6/1.2) |

- Per-bolt damage by source (raw -> after Lv 1 guard 10): z0 creature 6 -> 2, z1 creature 10 -> 3, z1 boss 13 -> 4, z2 creature 16 -> 6, z2 boss 22 -> 12, z3 creature 26 -> 16, z3 boss 37 -> 27, Trial 32-35 -> 22-25. Dungeon bolts (raw 6-12) are all at the 25% floor (2-3 HP) for any Epic armour.
- Ward is wasted past about Lv 14: guard 8 + 2 x n^0.85 reaches 0.75 x 37 = 27.75 at n = 14, after that every z3 bolt does the floor 10. Ward Lv 15..50 buys nothing against bolts.
- Vital is the unbounded part: Lv 31 = +200% HP (the beta number), Lv 50 = +300%. Armour levels do not feed `threatDps` (they are not weapon `lv` sources), so enemy HP and damage never answer them (ratio exactly 1).
- Sustain vs incoming: leech 3 HP/s out-heals lambda x damage when lambda < 3 / damage: Lv 1 perks vs z3 boss 0.11 hits/s, Lv 25+ 0.30 hits/s (z2 boss 0.5, z1 boss 0.75, z0-z1 creatures 1.0-1.5). At lambda 0.6 leech alone offsets 50% of the Lv 50 z3 boss damage but 19% at Lv 1 perks.
- **Can a build not die?** Realistically yes: heavy armour Vital + Ward at Lv 25+ with Leech Lv >= 2 survives 10 minutes vs a z3 boss at lambda <= 0.6 (zones 0-2 even at 1.2); only a stationary player (1.2-2.0 hits/s) dies, after 2-6 minutes. Zones 0-1 and all dungeons are immortal even at perks Lv 1 (floor damage 2-4 vs 403 HP). It is not mathematically immortal (2 hits/s x 10 = 20 HP/s > 3 + 0), which is why caps below are soft, not a hard "never".

### Proposal A (priority 1): soft ceilings on the armour LEVEL excess, leech lock, optional floor
1. `game/realm.js` 1451-1453 (`if (gr.lvA)`): pass the level excess through a knee-and-ceiling like `MMGearStack.eff` before adding: `vital += knee(L.vital, 0.75, 1.25)` (identity to +75% HP = Lv ~8, never above +125% from levels), `guard += knee(L.ward, 12, 18)` (guard from levels <= 18, total ~28 = just the z3 boss floor point). Strictly increasing (1 - exp), so "Lv 1 < 5 < 10 < 25 < 50 raises HP / guard" (cyc25-armor-levels 73-74) still passes; fleet / resist / mend untouched (resist is already <= 40%, mend <= 1.38).
2. `game/realm.js` 1729-1735 `_gearTick`: no leech payout for 1.0 s after `_gHurtT` (the same clock regen uses): `if (this._stT - this._gHurtT >= 1)`. Leech stays 3 HP/s out of combat pressure, but a player being hit loses it in proportion to lambda.
3. Optional, riskier (shared by all guard users): `MMStats.damageTaken` floor 0.25 -> 0.33 (`game/shared/mm-stats.js` line 22-25; the fallback in realm.js `_guarded` 1656).

Effect (median time to death s, lambda 0.25 / 0.6 / 1.2 / 2.0, heavy):

| policy | z3 boss Lv 25 | z3 boss Lv 50 | Trial last Lv 50 |
|---|---|---|---|
| current | >600 / >600 / 218 / 139 | >600 / >600 / 328 / 209 | >600 / >600 / 391 / 242 |
| A1 caps only (vital knee 1.0 ceil 2.0, ward 20/30) | >600 / >600 / 208 / 132 | >600 / >600 / 243 / 154 | >600 / >600 / 290 / 179 |
| A1+A2 (lock) | >600 / 492 / 168 / 106 | >600 / 574 / 197 / 124 | >600 / >600 / 227 / 140 |
| **A (recommended: caps 0.75/1.25 and 12/18, lock, floor 33%)** | >600 / 253 / 105 / 69 | >600 / 264 / 110 / 72 | >600 / 311 / 122 / 79 |
| P2 alternative: enemy bolt x (EHP gain)^0.35 | 271 / 84 / 46 / 33 | >600 / 228 / 115 / 80 | >600 / 246 / 122 / 85 |

Target reading: a dodging (0.25) player is safe at Lv 25+, an average player (0.6) dies in 4-5 minutes of continuous z3 boss fire (a fight is 20-60 s, so he survives a fight but not a farm), a stationary player in about 2 minutes. HP at Lv 50 falls from 1457 to 856 (x2.1 over Lv 1 perks instead of x3.6), Lv 25 and Lv 50 become nearly equal (822 vs 856): levels beyond about 20 are then almost pure cost sinks for armour - accept it, or raise the vital ceiling to 1.5 (Lv 50 about 950 HP). P2 (enemy damage scaled by armour gain) was tested and not recommended: it changes every enemy bolt, the damage is hidden in the guard arithmetic (raw 82 -> 21) and it needs a new threat input; caps are one place and testable.
Risks / tests: `cyc25-armor-levels.test.js` (strict rise 1<5<10<25<50 holds; Lv 50 finite), `cyc25-realm-gear.test.js`, `cyc27-fixa-gear.test.js`, `cyc26-hero-level.test.js` if they read vital / guard at Lv >= 10 (check numbers: HP 398 -> 429 at Lv 1 -> 2 is below the knee, unchanged), `beta-r4-ftue-day-sweep` untouched (no armour levels in first ten minutes). If the floor 33% is taken: `shared-mm-stats-patterns.test.js` and every test that pins `damageTaken` 25%.

## (d) Leech + Vital: caps / diminishing returns

Current mechanical limits: leech budget 3 HP/s and 3 HP banked (`_gearTick`, `_leechAdd`), resist <= 40% (status only), mend <= 1.38 HP/s. Not limited: leech share (%) itself (Lv 2 already saturates the budget: 0.032 x 2^0.85 = 5.8% of 61 Damage/s = 3.5 HP/s), vital (+300% at Lv 50), guard.
- Leech saturates at weapon-perk Lv 2, so levelling Leech beyond Lv 2 is a dead investment: the 3 HP/s ceiling is the cap. Proposal: keep the 3 HP/s ceiling and add the 1 s lock (Proposal A.2), which is what turns "never dies" into "dies when you stand in the stream" (lambda 0.6, z3 boss Lv 25: >600 s -> 492 s with the lock alone; with the caps 253 s).
- Vital: ceiling +125% from levels (Proposal A.1); the base Vital roll / Lv 1 forge (+10.8%) is untouched.
- Alternative not recommended: scale the leech budget with maxHp (3 HP/s fixed is already 0.2%/s at Lv 50, so a percentage budget would make it stronger).

## (b) Levelling pace

Now: `rmXpNeeded(l) = 30 + 20 (l - 1)`, 3990 XP to Lv 20 (`game/realm.js` 143; duplicated in `game/shared/mm-profile.js` 237 `realmNeed`; exploration XP is a % of the current need, `realm-world.js` 927, so it scales with the curve automatically). Effective bot rates from the cycle 26 beta (xp/s: Shore 4.0, Midlands 4.4, Highlands 4.8, Godlands 6.5; the run reached Lv 20 at 819 s):

| curve | Lv 5 | Lv 10 | Lv 15 | Lv 20 (bot) | Lv 20 (x2 player) | total XP |
|---|---|---|---|---|---|---|
| now | 1.0 min | 3.8 | 8.2 | 12.7 | 6.3 | 3990 |
| x1.15 per level from Lv 10 | 1.0 | 3.8 | 9.0 | 16.5 | 8.3 | 5424 |
| x1.20 | 1.0 | 3.8 | 9.7 | 20.6 | 10.3 | 6908 |
| **x1.25** | 1.0 | 3.8 | 10.6 | 25.9 | 12.9 | 8889 |
| x1.30 | 1.0 | 3.8 | 11.6 | 32.9 | 16.4 | 11516 |

Honest result: the zone xp rates (Godlands xp x8 x1.5) are so high that a levelling curve alone cannot stretch Lv 20 to "an evening" without absurd late needs (x1.3 = 1770 -> 3000 per level and still only 33 bot minutes). The xp RATE is the real lever. Proposal B (two parts, both additive):
1. Curve: levels 1..9 unchanged (the first-ten-minutes bot is at Lv 9 at 3.1 min in both; the 45 s reward gap counts any kill / pickup / xp event so it does not see the curve), then `need(l) = round(190 x 1.25^(l-9))` for l >= 10: 238, 297, 371, 464, 580, 725, 906, 1132, 1416, 1770 (now 210 ... 390). Lv 10 at 3.8 min (the Lv 10 class unlock stays quick), Lv 15 at 10.6 (+30%), Lv 20 at 25.9 bot minutes (x2.0).
2. Rate: extend the existing Shore fade (`MMZones.TABLES.SHORE_XP_FADE`, `mm-zones.js` line 61 / 266) to the Midlands and Highlands by level: kill XP x [1, 1, 1, 1, .85, .7, .6, ...] below the zone's `recLv` is already the pattern; add an over-level fade for z1 at Lv >= 10 (x0.6) and z2 at Lv >= 15 (x0.6), so players are pulled to the zone that matches the level. Without it the Godlands (66 xp per kill at the model xp/kill, 31 kills/min) finish Lv 15 -> 20 in minutes for a 20-minute-skilled player: the x2 player column is the realistic fast case (12.9 min).
Target after B: Lv 20 about 26 bot minutes / 13 for a fast player; still "one evening" unless the rate fade is also taken, so I recommend taking only the curve now and treating "Lv 20 takes 2-3 sessions" as an owner question (cap 20 itself, `RM_MAX_LEVEL`, would be the other lever, but it is a class-ladder / save decision).
Risks / tests (these pin the curve): `cyc26-hero-level.test.js` (`need` = 30 + 20 (L - 1), `toLevel(20) + 500` capped at Lv 20: both must follow the new function), `cyc15-s-systems.test.js` (levels 1..6 needs 30..130 pinned: unchanged by the proposal), `realm-progress.test.js` (need 2/3 unchanged), `save-merge-fuzz.test.js`, `shared-mm-profile` realmXp tests (the default `realmNeed` must match `rmXpNeeded`), `cyc22-realm-build1-chooser`, `a11y-viewport-sweep` (HUD text). Existing saves: a hero at Lv 14 with xp 200 keeps level, xp is clamped (`rmCleanSave` 585: `min(xp, need - 1)`), so no save-format change; players mid-level lose nothing.

## (c) First dungeon floors 1..3

Measured: `deepRun` (mm-endgame.js 272-284) only lifts loot tiers per floor, and `dungeon.js` 270 `scaleOf0` ignores the floor, so floors 1, 2 and 3 have identical enemies. Rooms 1-3 are the "easy" ramp (hp .60/.65/.70, dmg .70/.75/.80, count .60/.70/.80 x biome) for a fresh hero. Warren, mean of 40 seeds, hero Damage/s 61 (Lv 20, unforged T12 Epic):

| room | mobs | enemy HP | clear time (Epic 61 / Uncommon 20 Damage/s) |
|---|---|---|---|
| 1 | 2.1 | 124 | 3.5 s / 7.6 s |
| 2 | 3.4 | 208 | 5.8 s / 12.8 s |
| 3 | 4.2 | 334 | 8.4 s / 19.7 s |
| 4 | 5.3 | 620 | 13.9 s / 34.7 s |
| 5 | 6.8 | 909 | 19.6 s / 50.2 s |
| boss | 1 | 437 (7 s) | |

Five rooms + boss in about 51 s warren (68 s crypt) per floor, the same on all three floors. Bolts: the room 3 crypt bolt is 8; Epic armour guard 10 turns it into the 25% floor (2 HP of 403): damage is not a usable lever on floor 1 without more raw damage.
Proposal C: a floor multiplier on top of `dungeonScale` in `game/games/mad-maze/dungeon.js` line 270 (`scaleOf0`, re-clamped by `MMDifficulty.CLAMP`): `FLOOR = { hp: [1, 1.6, 2.4], dmg: [1, 1.4, 1.9], count: [1, 1.2, 1.35], fire: [1, 1.1, 1.2] }[floor - 1]`, plus lift the easy-room ramp for a levelled hero: `easy = clamp((heroLevel - 5) / 15, 0, 1)` blending ROOM_EASY toward 1.0 (hero Lv 20 faces rooms 1-3 at hp 1.0 / dmg 1.0 / count 1.0 times biome). Predicted warren: floor 1 five rooms 51 s (unchanged for a Lv 5 hero; about 70 s for a Lv 20 hero), floor 2 87 s, floor 3 137 s; boss 437 -> 699 -> 1048 HP (7 -> 11.5 -> 17 s); crypt floor 3 185 s, boss 1468 HP (24 s). Crypt floor 3 room 3 bolt 8 -> 15, i.e. 2 -> 5 HP per hit against guard 10. The forge-level HP scale (`arena.threatHp`) keeps multiplying on top, as today.
Risks / tests: `shared-mm-difficulty.test.js` (dungeonScale values, if the easy blend goes into the module; put the floor and level terms in `dungeon.js` instead and the module tests do not move), `dungeon-mutators.test.js` (mutator re-clamp), `difficulty-curve.test.js`, the deep-run tests (`shared-mm-endgame.test.js`, any dungeon-bot timing: the 94 s five-room cycle 26 bot run becomes about 150 s on floor 3), `first-ten-minutes` does not enter dungeons.

## (e) Blast: should a damped share of its group gain count in the HP threat factor?

Measured (class weapon crit cap 50%, c0 5%, T12 Epic perk levels, Blast px = round(11 x n^0.85)). TTK = hpScale(threat) / damage gain, relative to the same weapon with the perk at Lv 1 (1.00 = unchanged). Keen is the reference build; w = share of the group gain counted in the threat ratio:

| Lv | Keen TTK (boss and pack) | Blast boss TTK w = 0 / .25 / .5 / 1 | Blast pack of 3, w = 0 / .25 / .5 / 1 | pack of 5 |
|---|---|---|---|---|
| 5 | 0.96 | 1.00 / 1.01 / 1.02 / 1.05 | 0.90 / 0.92 / 0.94 / 0.98 | 0.75 / 0.80 / 0.85 / 0.94 |
| 10 | 0.94 | 1.00 / 1.02 / 1.04 / 1.07 | 0.85 / 0.88 / 0.91 / 0.97 | 0.71 / 0.77 / 0.82 / 0.93 |
| 25 | 0.94 | 1.00 / 1.02 / 1.05 / 1.10 | 0.81 / 0.85 / 0.88 / 0.96 | 0.67 / 0.74 / 0.80 / 0.92 |
| 50 | 0.94 | 1.00 / 1.03 / 1.06 / 1.11 | 0.79 / 0.83 / 0.87 / 0.95 | 0.65 / 0.72 / 0.79 / 0.91 |

Reading: with w = 0 (today) a Blast build kills a pack of 3 in 0.79x the Lv 1 time and a pack of 5 in 0.65x, a Keen build only 0.94x (its crit hits the 50% cap at about Lv 8, after which Keen levels do nothing); bosses are untouched. Blast is the strongest pack scaler and the only perk that really grows to Lv 50, which is what the owner asked for ("more explode splash damage"). w = 0.5 would give Blast packs 0.87x (3) / 0.79x (5) and make the boss 6% slower at Lv 50 (HP x1.06 with no single-target gain): a Blast build then feels worse on bosses with every level. **Recommendation: keep w = 0** (it is also what cyc26-fix3 pins), and if the owner wants packs not to melt, apply it where it belongs, as a pack-only term: scale only CREATURE (non-boss) HP by `hpScale(1 + 0.5 (groupGain/groupGain(Lv 1) - 1))` in `realm.js` `enemyHpScale` / `threatHp` for non-boss enemies (`e.boss` false), leaving bosses exact. Effect: pack of 3 at Lv 50 0.79x -> 0.87x, boss unchanged at 1.00. Where: `game/realm.js` 3275-3286 (`enemyHpScale` is called by `threatHp(e)` for every enemy; split on `e.bossName` / world boss flag) and `mm-gear-stack.js` `dpsFactor` (no change needed: add a second pure function `packFactor`). Tests that pin Blast = ratio 1: `cyc26-fix3-power-scale.test.js` line 72, `cyc27-blast-realm.test.js` ("Blast levelled: ratio exactly 1"), `cyc27-blast-kernel.test.js` ("dpsFactor ignores Blast"), so the owner decision must come first. Priority: lowest.

## Order of work

1. **A (armour level ceilings + leech lock)**: smallest change (about 10 lines in realm.js), fixes the one real "cannot die" case, and the numbers are decisive (z3 boss Lv 50 at lambda 0.6: >600 s -> 264 s; Lv 25 and 50 stay far above Lv 1 perks 42 s).
2. **C (floor multiplier)**: new content value for the dungeon, isolated to dungeon.js.
3. **B (xp curve x1.25 from Lv 10)**: easy to implement, but an owner call on how long Lv 20 should take; needs 3-4 test edits with equal strictness.
4. **D (leech)**: delivered inside A (lock); a share cap is not needed because the 3 HP/s budget is already the cap.
5. **E (Blast threat)**: keep w = 0; the optional pack-only term needs an owner yes first.
