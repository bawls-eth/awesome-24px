# Cycle 27: the dust faucet (CYCLE-BACKLOG items 4 and 5)

Owner-known problem: dust is the forge currency (perk costs, perk levels 2..50, reforge) but the only dust income was salvaging a tiered piece. The beta journey
measured 19 dust in about 20 simulated minutes against 5032 shards (cycle 26: 53 dust in 17 minutes against 150 for the first T12 perk). A player who sells
drops, the default habit, earned **0 dust forever**.

Tools: `game/design/beta/tools/cyc27-dust-sim.js` (node, real shared modules, run `node game/design/beta/tools/cyc27-dust-sim.js [killsPerZone] [--json]`).
Code: `game/shared/mm-gear-forge.js` (`FAUCET`, `faucetDust`, `faucetMobChance`), `game/realm.js` (`grantDust`, `dustFaucetOn`, `dd` save key, `?dust=0`),
`game/games/mad-maze/realm-world.js` and `dungeon.js` (the call sites). Test: `game/tests/cyc27-dust.test.js`.

## 1. The model (assumptions are at the top of the sim, all editable)

A normal human: 600 kills/hour (cyc25-economy "typical"; the beta bot made about 1250), 3 altar boss kills/hour once zone 1 is open (altars respawn after 10 / 15 /
20 min in zones 1 / 2 / 3), 1.5 dungeon runs/hour with 1.4 floors a run from hour 1, 0.5 Trial of Six runs/hour from hour 3 (hero Lv 20), 2 daily quests a day,
a 3 hour play day (the daily soft caps reset), one-time camp chests (the world has 1 / 3 / 3 / 1 per zone). The player moves up with the levels: zone 0 until
0.5 h, zone 1 to 1 h, zone 1/2 to 1.5 h, zone 2 to 2.5 h, zone 3 from 3 h. Item dust comes from REAL drops (the same seeded rolls the game makes) with a salvage
policy `s` = share of tiered drops the player salvages instead of selling: **0 (sells all), 0.35 (normal), 1 (dust-max)**. Salvage dust uses the stack curve
`1 + t x g[r]`, g = 1/2/4/7 (the game default).

Real drops, dust per kill if every tiered drop is salvaged: zone 0 0.12, zone 1 0.52, zone 2 1.8, zone 3 5.7 (T7+ bases, the only ones a perk can go on,
start in zone 2: 0.05 per kill in zone 2, 0.22 in zone 3). The old model validated against the beta: a 301 kill bot run at s about 0.2 gives about 19 dust.

## 2. Forge milestones (dust cost, one T12 Epic perk unless noted)

| milestone | dust | note |
|---|---|---|
| first perk | 150 (T7 Rare 40, T9 Rare 80) | `20 (t - 6) + 10 r` |
| 3 perks (1 + 2 + 3 x) | 900 | |
| perk Lv 10 (one perk) | 4,988 | geometric x1.25 per level |
| 3 perks to Lv 10 | 15,414 | |
| perk Lv 25 | 158,218 | |
| perk Lv 50 | 42,038,356 | the wallet cap is 9,999,999; the single last step (Lv 49 to 50) is 8.4M, so it fits |

Armour perks use the same table (cycle 25 armour levels), so the same numbers apply to armour levels. Every forge step costs dust AND the same number of shards.

## 3. Income per hour of play and hours to each milestone, before and after

Cumulative dust at the END of hour h (normal player, 600 kills/h):

| policy | h1 | h2 | h3 | h4 | h6 | h8 | h12 | h20 |
|---|---|---|---|---|---|---|---|---|
| sells all, BEFORE | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| sells all, AFTER | 161 | 693 | 1,410 | 2,817 | 5,404 | 8,251 | 13,415 | 24,284 |
| normal (s .35), BEFORE | 58 | 358 | 945 | 2,148 | 4,553 | 6,959 | 11,770 | 21,392 |
| normal (s .35), AFTER | 219 | 1,052 | 2,355 | 4,965 | 9,957 | 15,210 | 25,185 | 45,676 |
| dust-max (s 1), BEFORE | 167 | 1,024 | 2,700 | 6,137 | 13,009 | 19,882 | 33,628 | 61,119 |
| dust-max (s 1), AFTER | 328 | 1,717 | 4,110 | 8,954 | 18,413 | 28,133 | 47,043 | 85,403 |

Where the AFTER dust comes from for the normal player (first 4 / 8 / 20 h): salvage 2,148 / 6,959 / 21,392, mob motes 937 / 3,097 / 9,577, altar bosses 1,032 /
2,952 / 8,712, dungeon 275 / 680 / 1,829, Trial 266 / 1,174 / 3,699, camp chests 268 (one-time, all 8), quests 40 / 80 / 200. Steady state (hour 30 to 40):
normal 1,203 dust/h BEFORE -> 2,546 AFTER; dust-max 3,436 -> 4,780.

**Hours of play to each T12 Epic milestone**

| milestone | dust | sells all BEFORE -> AFTER | normal BEFORE -> AFTER | dust-max BEFORE -> AFTER |
|---|---|---|---|---|
| first perk | 150 | never -> **0.9 h** | 1.3 h -> **0.7 h** | 0.9 h -> 0.5 h |
| 3 perks | 900 | never -> 2.3 h | 2.9 h -> **1.8 h** | 1.9 h -> 1.4 h |
| perk Lv 10 | 4,988 | never -> 5.6 h | 6.4 h -> **4.0 h** | 3.7 h -> 3.2 h |
| 3 perks Lv 10 | 15,414 | never -> 13.4 h | 15 h -> **8.1 h** | 6.7 h -> 5.3 h |
| perk Lv 25 | 158,218 | never -> 120 h | 134 h -> **64 h** | 48 h -> 35 h |
| perk Lv 50 | 42.0M | never -> 29,600 h | 35,000 h -> 16,100 h | 12,200 h -> 8,700 h |

Targets met: the first T12 perk at 0.7 to 0.9 h (about the 1 to 2 hour target for a player who never salvages, a little earlier for one who does), perk Lv 10 in
4 to 5.6 hours (a long evening), perk Lv 25 as a 20 to 40 day goal at 3 h/day (64 to 120 h).

**Lv 50 is not reachable by any faucet at LEVEL_COST_RATIO 1.25** (42M dust, and the wallet caps at 9,999,999). The ratio table (hours at the AFTER steady rate,
one T12 Epic perk, normal / dust-max; days at 3 h/day):

| ratio | Lv 10 | Lv 25 | Lv 50 |
|---|---|---|---|
| 1.25 (today) | 4,838 dust | 158,068 (62 h / 33 h, 21 d) | 42.0M (16,500 h) |
| 1.18 | 3,378 | 51,239 (20 h / 11 h, 6.7 d) | 3.27M (1,285 h, 428 d) |
| 1.15 | 2,896 | 31,771 (12.5 h / 6.6 h, 4.2 d) | 1.08M (425 h, 142 d) |
| 1.12 | 2,482 | 19,851 (7.8 h / 4.2 h, 2.6 d) | 360k (141 h, 47 d) |

**This change does not touch the cost ratio** (`cyc24-forge-levels` pins it; owner call, see the open questions). With it as is, Lv 50 is a long-term trophy; to
make it a "many-day" goal the ratio has to drop to about 1.12 to 1.15.

## 4. The faucet (all integers, table in `MMGearForge.FAUCET`)

| source | zone / floor 0..3 | amount | limit |
|---|---|---|---|
| world mob kill (a "dust mote", seeded: `dust:<seed>:<kill no.>`) | chance 3 / 5 / 8 / 10 % | 1 / 2 / 3 / 5 dust | none needed: the rate is 0.03 to 0.5 dust per kill |
| elite kill (zone 3 spider queen) | | 4 / 8 / 16 / 40 | one per elite |
| world altar boss | | 15 / 40 / 80 / 160 | the altar respawn timer (10 / 15 / 20 min), so at most 480 / 960 / 1,440 an hour per zone |
| camp chest | | 8 / 20 / 40 / 80 | one-time per camp (`chests` in the world save) |
| dungeon boss, floor 1 / 2 / 3 | | 30 / 45 / 65 (a lair boss x1.5) | the first 4 of a UTC day in full, then 25% |
| dungeon chest, floor 1 / 2 / 3 | | 8 / 12 / 18 | one per chest room |
| Trial of Six | | 6 x 70 + 140 = 560 a run | the first run of a UTC day in full, later runs 25% (a run counts when it STARTS) |
| daily quest claim | | 15 | the quest itself is once a day |

Grind ceiling of the two repeatable sources in one UTC day (sim section 6): 1 Trial + 4 floor-3 lair bosses = 1,024 dust; 4 Trials + 12 bosses = 1,771; 10
Trials + 30 bosses = 3,349. Altar bosses cost a walk between altars and wait for the timers: at most 1,440 dust an hour in the Godlands with every altar rotating.
That ceiling (about 3k a day from repeatable sources) is the point of the soft cap: a Trial farmer gets full pay once a day, not 560 dust every 3.5 minutes.

Events (raid / swarm) are NOT in the faucet: they pay shards and a boss key already, and a Raid is a timer you cannot repeat at will. Easy to add if wanted.

### The decision (summary)
Give dust to play events, scaled by zone, with timers / one-time / daily soft caps, and leave salvage alone. Salvage is a CHOICE (sell for shards or salvage
for dust) and stays that way; the faucet is what a player gets for fighting bosses and exploring. It roughly doubles a normal player's steady dust (1.2k to
2.5k/h) and lifts the early hours from about 0 to 160 to 220 dust in hour 1 without making the endgame trivial (Lv 25 stays a 20+ day goal).

## 5. Combine fodder, shards to dust (item 5): decision = leave as is

Numbers (sim section 4; fodder = 2 Commons at 24 shards per rarity step):

| base | dust | shards | shards per dust |
|---|---|---|---|
| T7 Common -> Epic | 8 -> 50 | 144 | 3.4 |
| T9 Common -> Epic | 10 -> 64 | 144 | 2.7 |
| T12 Common -> Epic | 13 -> 85 | 144 | 2.0 |
| T9 Rare -> Epic | 37 -> 64 | 48 | 1.8 |
| T12 Rare -> Epic | 49 -> 85 | 48 | 1.3 |

At the normal drop flow the exchange is bounded by the T7+ bases that drop: zone 2 about 29 bases/h (+1,032 dust for 2,731 shards, 2.6 shards/dust), zone 3 about 132
bases/h (+4,123 dust for 9,250 shards of 10,873/h, 2.2 shards/dust). Why this is not an exploit:
1. It needs a base that DROPPED (T7+) and consumes it; nothing loops. No T7+ base, no dust.
2. **Every forge step costs dust and the same number of shards.** A zone 3 dust-max player with the faucet on makes 4,579 dust and 7,239 shards an hour; the best use of
   the exchange (1,850 shards into fodder) lifts forge throughput `min(dust, shards)` from 4,579 to 5,389 an hour, **+18%**, not x2.
3. The closed loop loses: buying the fodder (24 each) and combining nets -65 at the best tier (sim section 5, test A6); combining owned pieces never gains from T3 up and
   at most +5 shards of SELL value on T1 Rare -> Epic (a documented, pack-limited quirk of the cycle 24 combine, not dust).
4. With the faucet, shards stay in surplus; the exchange is a release valve for players who are rich in shards, which is what the owner wanted dust income to fix.

If the owner ever wants it tighter: salvage dust could ignore rarity steps made by combine (needs a per-item flag, a save key), or the combine could take fodder from the
base's tier band. Not worth it at +18% throughput.

## 6. Loop check (no net currency from sell / salvage / combine / buy / vendor)

Items valued at `max(sell shards, salvage dust)` in one pool `shards + dust`:
- shop buy then sell or salvage the same piece: best case -35 (T and rarity worst case), always < 0 (price = 8 x sell).
- combine with shop-bought fodder: best case -251; the closed loop always loses.
- combine of owned pieces: < 0 from T3 up (-13 at T7 Rare), +5 at T1 Rare -> Epic and +1 at T2 (sell value of owned junk); never dust from nothing.
- Nexus vendor: buys at 4 x sell(Common) dust, buy-back pays 0.5 x sell, a sale pays 1 x sell shards, salvage pays `1 + t` dust, all below the price.
- the faucet events are the only sources (boss / chest / mote / dungeon / Trial / quest), each bounded by a timer, a one-time flag or the daily soft cap.
Tested in the real arena: 400 random buy / sell / salvage / combine / vendor operations, the running total (shards + dust + items) never rises above where it began
(`cyc27-dust.test.js` B11), plus the node tables (A5 to A8).

## 7. Edits

- `game/shared/mm-gear-forge.js`: `FAUCET` table, `faucetDust(kind, i, o)`, `faucetMobChance(zone)` exported (additive).
- `game/realm.js`: `RM_DUST_ON` (`?dust=0` = off), `rmDustDay()` (`?qdate=` only under `?test=1`), `dustFaucetOn()`, `grantDust()`, `dustDone()`, `dustBump()`;
  save key `dd` = `{ d: 'YYYY-MM-DD', t, g }` (Trial runs and dungeon bosses paid today): cleaned in `rmCleanSave` (only when present and valid), merged in `rmMergeSave`
  (newer day wins, same day keeps the larger counters); `lastDust` declared `undefined` in the constructor block (pool shape).
- `game/games/mad-maze/realm-world.js`: `dustMote()` (mob / elite) after the kill roll, altar boss before its bag, camp chest before its bag, Trial start / each step /
  completion, daily quest claim; `rush.dustDone`; `dustMote` test hook on the world api.
- `game/games/mad-maze/dungeon.js`: dungeon boss and chest; `openChest` test hook on the dungeon controller.
- Cache-bust: `game/index.html` and `game/games/mad-maze/index.html` realm.js `?v=20261201c27i` (was `20261130c27h`), `realm-world.js?v=20261201b`, `dungeon.js?v=20261201b`
  and `mm-gear-forge.js?v=20261201b` (these two had no tag). `realm-ui.css` / `main.js` tags untouched (cyc26-modes pins them to `c26[b-z]`).
- Tests: new `game/tests/cyc27-dust.test.js` (classified `browser` / `full` in `test-tiers.json`). No existing test was edited.
- Kill switches: `?dust=0` (this faucet only), `?forge=0` / `?gear=0` (the whole forge, so no dust). The Town page does not load the forge module: it never pays dust
  and keeps the old backpack rules.

Not done on purpose: no change to `LEVEL_COST_RATIO`, salvage dust values, shop prices, the wallet cap (9,999,999, still clipped at the next write with the "did not
fit" note) or `game/firebase-config.js` / `game/net.js`. Older tabs (before this build) strip `dd`: their writes reset the daily counters to 0 (the soft cap pays full
once more that day, nothing else is lost).

## 8. Tests

See the bottom of this file ("Results").

## 9. Open questions for the owner

1. **Lv 50 perks**: unreachable at ratio 1.25 (42M dust, wallet cap 9.99M). Keep as a trophy, or lower `LEVEL_COST_RATIO` to 1.12 to 1.15 (Lv 25 in 3 to 4 days, Lv 50 in 6 to 20 weeks at 3 h/day)? A ratio change also changes the pinned numbers in `cyc24-forge-levels`.
2. Is the first-day 0.7 to 0.9 h to the first T12 perk right, or should dust start later (cut the mote chance in zones 0 and 1)?
3. Trial of Six pays full only once a UTC day (560); later runs 25% (140). Too stingy for a player who loves the Trial? Raising `trialStep` to 100 makes a day-one run 780.
4. Should raids / swarms (world events) and the daily streak pay dust too? Not added (the event already gives shards + a key; a streak needs another save key).
5. Combine fodder stays as is (+18% forge throughput at best). If the owner prefers a hard line: make combine-raised rarity not count for salvage dust (needs a flag on the item).
6. Quick-salvage / multi-salvage text stays as it was; should the Backpack footer show "dust today" or a first-time tip ("Bosses and chests drop dust")? Not added (UI text change, owner call).

## Results

- New `cyc27-dust.test.js`: 8 node checks (table, soft caps, loop-check tables A5 to A8) + 18 arena checks (chest per zone, altar boss per zone 1 to 3, elite, seeded mote rate,
  quest claim, daily soft cap and its reset on a new UTC day, the real Trial of Six = 560, wallet cap clip, `?dust=0` / `?forge=0` pay nothing and leave no key, shards and drops
  identical with the faucet on or off, dungeon boss floors 1 to 3 + lair, dungeon chest, old save unchanged, hostile `dd` cleaned, 400-operation currency fuzz): ALL PASSED.
  On the pre-change tree it crashes at the first check (no `FAUCET`), so it fails on old code.
- Neighbours, all ALL PASSED: `shared-mm-gear-forge` (31/31), `cyc24-forge-levels`, `cyc25-econ` (21/21), `nexus-vendor`, `gear-dust-txn`, `cyc9-shop-reliability`,
  `cyc25-realm-forge-ui`, `realm-shop-death`, `cyc27-quick-salvage`, `cyc27-multi-salvage`, `world-sites`, every `gear-*` test, `cyc26-modes`, `cyc8` / `cyc9` / `cyc10`
  pool-shape tests, `run-all-tiers`, `beta-r4-ftue-day-sweep` (max reward gap per day offset -7..+6: 20.6, 15.9, 12.3, 12.4, 7.3, 7.6, 10.2, 7.2, 9.8, 11.9, 15.1, 6.9, 16.2, 6.3 s,
  gate 45 s). Four tests (`gear-default-on`, `world-sites`, `gear-dungeon-drops`, `cyc9-lead-pool-shapes`) failed once while about 12 browser tests ran at once (timeouts, one seed
  difference, one late pool field), then passed alone on this tree and passed on the untouched tree: load flakes, not this change.
