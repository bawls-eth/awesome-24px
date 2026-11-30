# Cycle 25 L (Lead Developer): late-game difficulty for uncapped DPS

Branch `cyc25-scale`, cut from 3e3f6c2. Not pushed. Port 9111. Firebase was never touched:
- the browser test runs offline (blockDb, every WebSocket closed) and asserts `db.attempts() === 0`;
- `firebase-config.js` and `net.js` are untouched.

## The problem
Cycle 24 removed every DPS cap while stacking is on. A zone 3 boss solo dropped from 66 s to 29 s at forge level 50, and the cycle 17 55 s floor
broke from about Lv 5.

## What changed
The player's power is not touched. Enemy and boss HP scale with the power that forge LEVELS add.

### 1. Pure curve, in `game/shared/mm-gear-stack.js` (additive exports)
- **`threat(sources, opts)`** is the level ratio: `stack(sources).power.eff / stack(sources without any lv source).power.eff`.
  - Both stacks are uncapped, which is the game path.
  - A build with no forge levels has no `lv` source, so the ratio is exactly 1. That covers no perks, perks at level 1 and every old save.
- **`hpScale(r) = r ^ THREAT_B`** with `THREAT_B = 0.7`:
  - identity for r <= 1 and for any hostile input;
  - smooth and strictly monotonic;
  - slope `B * r^(B-1) <= 0.7`;
  - r is clamped to `THREAT_RMAX = 1e4`, so the result is always below 700.
- **Why a power law, not 1 + k ln(1 + excess).** The DPS gain grows like r^0.84 to r^1 (see the numbers). Any curve whose log-slope is below that
  keeps "more levels = faster kills".
  - A log curve has its steepest log-slope (k) at r = 1. With k high enough to reach a 45-60 s window at Lv 50, Lv 1 to Lv 5 became SLOWER in the sim.
  - The power law has a constant log-slope of 0.7.
- **`threatRatio(full, ref)`** and **`scaleOn(search)`**: `scaleOn` returns false only for `?scale=0`. Any duplicate 0 wins, like `isOn`.

### 2. `game/realm.js`
- **`RM_SCALE_ON`** = stacking on, not `?scale=0`, and the module present. `?stack=0` therefore turns scaling off too.
- **`_calcStatsNow`** (non-pure calls only) sets `this._threatR` from the same `src` / knee as the stats.
- **`enemyHpScale()`**:
  - A solo player or the host decides.
  - It returns 1 for a guest, who mirrors the host's HP from the snapshot, and 1 in a duel.
  - The host takes the strongest ratio among itself and its connected guests.
- **`threatHp(e)`**:
  - Sets `e._hp0` (the unscaled max HP) and `e._hsc` (the factor).
  - When the factor is > 1, maxHp and hp become `ceil(maxHp * f)`. When it is 1, they are not touched.
- **Where it is called:**
  - at the end of `spawnEnemy`, which covers classic waves, summons and world camps (camps build on `e.maxHp`);
  - after the classic `_spawnBoss` overwrite.
- **Composition.** Classic `_scaleWaveEnemy` multiplies on top, as it always did.

### 3. World and dungeon
**`games/mad-maze/realm-world.js`:** `arena.threatHp(e)` is called after the final unscaled HP at 5 sites:
- zone mobs (after `scaleEnemy`);
- world bosses;
- event boss;
- event swarm (before `st.total`, so the event share / tier stays exact);
- the Trial of Six rush boss.

**`games/mad-maze/dungeon.js`:**
- mobs call `arena.threatHp(e)`;
- the boss HP stored in the dungeon state is multiplied by `arena.enemyHpScale()` at dungeon creation, because the state machine owns the boss HP.

The Isles-linked Realm uses the same arena code.

### 4. `game/realm-team.js` (co-op): additive protocol fields only
- **Guest to host input.** New optional field `ps`, the guest's threat ratio:
  - it is sent only when it is > 1;
  - the host cleans it with `rtNum(m.ps, 1, 1e4, 1)`, so an old guest reads as 1;
  - it is forced to 1 in duels.
- **Host to guest snapshot.** Unchanged. It already carries each enemy's `hp` / `maxHp`, so partners see exactly the host's scaled HP.
- **Caveat.** The snapshot clamps maxHp at 99 999. That clamp is not new. Deep classic waves x 1.7 co-op x scale stay far below it, but it is not
  enforced.

### 5. Rewards: my choice
Rewards stay tied to the unscaled enemy:
- Shards, XP and loot are paid from the enemy type, zone and wave multipliers (`def.shards * shardMul`, `RM_XP * xpMul`), never from HP.
- So scaling does not inflate income per kill. Income per MINUTE falls back toward the uninvested level (see the kills/min numbers).
- The browser test proves the per-kill part with a real `_hitEnemy` kill.

### 6. Enemy damage
Enemy damage is not scaled. It is optional in the brief, and the world / dungeon sites overwrite `dmgMul` after `spawnEnemy`, so a clean single point
did not exist in the time box. That is a proposal below.

## Numbers
Tool: `game/design/beta/tools/power-scale-sim.js`, 30 seeds.
- **Build.** The power-level-sim build: T12 Epic sparkwand (sig venom), banded armour, the best 3 perks per class, all at level L.
- **Boss baseline.** Each class's gear-balance-sim "sets on z3 boss solo T12 Epic" time from this cycle's run, divided by the DPS gain.
- **"after".** Multiplied by `hpScale`.
- **Crit models.** "game" puts back the game's crit up to 100%; "sim" is the cycle 24 crit-50% model. Both are shown.

### Zone 3 boss solo, game crit model

| Level | DPS gain | Ratio | HP x | Rogue (fastest) before -> after | Class median before -> after | z3 mob kills/min (median) before -> after |
|---|---|---|---|---|---|---|
| 0 | 1.00 | 1.000 | 1.000 | 62.8 -> 62.8 s | 78.5 -> 78.5 | 17.1 -> 17.1 |
| 1 | 1.08 | 1.000 | 1.000 | 57.9 -> 57.9 | 72.1 -> 72.1 | 18.3 -> 18.3 |
| 5 | 1.34 | 1.302 | 1.201 | 46.7 -> 56.1 | 57.4 -> 68.9 | 21.8 -> 19.0 |
| 10 | 1.65 | 1.678 | 1.430 | 37.9 -> 54.3 | 46.2 -> 66.1 | 25.5 -> 19.6 |
| 25 | 2.29 | 2.599 | 1.927 | 27.4 -> 52.7 | 31.7 -> 61.0 | 32.8 -> 20.8 |
| 50 | 2.87 | 3.212 | 2.220 | 21.8 -> 48.5 | 25.3 -> 56.2 | 37.4 -> 22.2 |

**By class, after scaling, L0 / L5 / L10 / L25 / L50:**

| Class | L0 | L5 | L10 | L25 | L50 |
|---|---|---|---|---|---|
| warlock | 67.0 | 58.9 | 56.5 | 52.1 | 48.0 |
| rogue | 62.8 | 56.1 | 54.3 | 52.7 | 48.5 |
| shadowPaw | 66.6 | 59.5 | 57.6 | 56.0 | 51.5 |
| punk | 75.8 | 66.6 | 63.9 | 59.0 | 54.3 |
| trickster | 76.9 | 67.5 | 64.8 | 59.8 | 55.0 |
| ranger / druid | 84.1 | 73.9 | 70.9 | 65.4 | 60.2 |
| frostcaller | 99.2 | 87.1 | 83.6 | 77.2 | 71.0 |
| paladin | 140 | 123 | 118 | 109 | 100 |

Every class gets strictly faster at each level. Full table: run the tool.

### Cycle 24 crit-50% model
- Rogue: 62.8 / 57.9 / 56.1 / 59.0 / 65.8 / 60.4 s.
- In that model the DPS gain is about r^0.62 because keen above 50% crit is wasted, so L10 -> L25 is SLOWER by about 7 s.
- The game allows crit up to 100%, so I tuned on the game model. This is flagged honestly: if a class weapon's real gain is below r^0.7, levels past
  10 pay nothing against bosses.

### Real game, in the browser test
Hero rogue L20, T12 Epic wand, Swift + Keen + Pierce at Lv 50:
- in-game `_gearDps` gain over the same wand at Lv 1 = 4.39x, which is exactly the threat ratio 4.39;
- HP x 2.817: classic wave-5 boss 120 -> 338 HP;
- boss time-to-kill (HP / damage/s) 2.385 s at Lv 1, 0.543 s at Lv 50 unscaled (0.23x), 1.530 s at Lv 50 scaled (0.64x).

On the plain bolt the gain equals r, so the Lv 50 boss is 0.64x the level-1 time. From the rogue Lv 1 57.9 s that is about 37 s; the class median
72 -> about 46 s.
- That is below the 45-60 s target for the fastest class.
- It is still about 1.6x the unscaled 22 s.
- A higher B (0.8) would fix the plain bolt but makes the class-weapon sim non-monotonic. The class weapon / plain bolt split is the open question
  (proposal 1).

## Tests

| Test | Type | Result (run) | Fails before? |
|---|---|---|---|
| `cyc25-power-scale` (new, smoke) | node | 28/28 | yes: the first check (API missing) fails and exits |
| `cyc25-realm-power-scale` (new, full) | browser, offline, 1280x720 | ALL PASSED (12 checks) | yes: `a.enemyHpScale` / `_threatR` do not exist, so measure() throws |
| gear-balance-sim | node | ALL PASSED (158 gated, 91 report-only) | - |
| class-weapon-sim | node | ALL PASSED (9) | - |
| cyc24-forge-levels | node | ALL PASSED | - |
| cyc17-gear-stack | node | 25/25 | - |
| cyc23-power-headroom | node | 16/16 | - |
| cyc19-forge-stack | node | 39/39 | - |
| cyc24-combine-epic | node | ALL PASSED | - |

Note on "fails before": that was reasoned from the code, not run against the old tree.

**The browser test** covers:
- the uninvested build: ratio 1, scale 1, boss and mob HP exactly the `?scale=0` and `?stack=0` numbers, stats identical;
- level-1 perks: unchanged;
- Lv 50:
  - hero stats byte-identical to `?scale=0`;
  - HP = ceil(unscaled x scale);
  - TTK window: more than 1.3x the unscaled time, below the level-1 time, and at least 0.6x the level-1 time;
- a real kill pays the same shards and XP;
- `?scale=0` is exact;
- `db.attempts() === 0`;
- no console errors.

**Honest run log.** The first run, with B 0.65, FAILED the TTK window check (0.596x < 0.6x). I then raised B to 0.7, which is a design change; the
threshold was not edited. With B 0.7 the run was ALL PASSED.

**No existing test edited.**

**Browser regressions (run one at a time, port 9111):** realm-boss, world-ttk and world-boss-rush each ALL PASSED.

**Not run:**
- `run-all.js`;
- UI screenshots: this change has no UI.

## Not done
- Enemy damage scaling.
- A boss-bar hint ("Scaled to your gear x2.2").
- A world-mode browser test (the world / dungeon sites are covered by node source checks only).
- The co-op `ps` path has no two-tab browser test.

## Proposals
1. Measure the class-weapon engine's real DPS gain per level in the browser (not the plain bolt), then pick B per path, or compute the ratio from
   `_gearDps` with and without levels instead of `power()`.
2. Optional enemy damage x hpScale^0.15, applied in `threatHp` once every site calls it after `dmgMul` (world sites set `dmgMul` before; this needs a
   reorder).
3. Show the scale on the boss bar, so players understand why late bosses stay tough.
