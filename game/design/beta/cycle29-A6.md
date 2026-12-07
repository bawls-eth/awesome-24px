# Cycle 29 A6: dust faucet / economy farming audit

## Found and fixed (regression test: game/tests/cyc29-a6-dust-farm.test.js; 5 of its checks fail on the old source, all pass now)
1. **Altar boss dust was unlimited.** The cycle 27 doc says the altar respawn timer limits it, but the timer lives in the arena clock (`zones.bossDefeated(site, arena.clock)`), so leaving and re-entering the Realm (or a reload) makes every altar boss ready again: 160 dust per zone 3 boss, no cap. Fix: `MMGearForge.FAUCET.FULL_DAILY.boss = 12`; the first 12 altar bosses of a UTC day pay in full, later ones 25% (counter `dd.b`, additive, cleaner and merge updated). Normal play (about 3 bosses an hour, 3 h a day) stays under 12, so the sim milestones do not move.
2. **A clock set back reset the daily caps.** The counters were reset when `dd.d !== today`, so setting the clock back a day paid the first Trial and 4 dungeon bosses in full again. Fix: `_ddNow()` uses the later of today and the stored day.
3. **Two tabs paid the first Trial / dungeon boss twice** (counters were read from the tab's memory only). `_ddNow(true)` takes the larger counters of memory and storage for the daily-capped kinds (not per mob).
4. **A camp chest opened in two tabs paid twice** (loot, shards and dust: 8 dust + 4 shards in the stale tab): the stale tab's `chestOpen` set did not know it. `openChest` now adopts the stored `chests` first.
5. **A daily quest claimed in two tabs paid twice** (15 dust + 138 shards in the test): the world save merge did not carry `claimed`. `nxClaim` adopts a stored claimed flag first and `mergeStored` keeps `claimed`.

## Tests run (this branch, port 9306)
- cyc29-a6-dust-farm: ALL PASSED. On the old source: A1, 1b, 2, 3b, 3c FAIL (5 failed), as intended. (3a, the Trial counter across two tabs, also passes on old code because the arena's periodic resync already merged it in that setup; it stays as a guard.)
- cyc27-dust: ALL PASSED after one edit; cyc1-quest-zone-rewards ALL PASSED; run-all-tiers.test.js ALL PASSED (new test registered browser / full).
- Test edit: cyc27-dust B6 reset only the in-memory `dd` to simulate a fresh day; the faucet now (correctly) takes the larger of memory and storage, so the test also deletes `realm.dd` from storage. Same assertions (560 dust, dd.t = 1).

## Checked, no defect
- Trial enter / leave: counted when it STARTS (dustBump), leaving never resets it. Reload mid-grant: dust is lost with the unsaved write, never doubled (the chest id is written before the grant). `?dust=0`, `?forge=0`, `?gear=0` pay 0 from boss / dboss / quest / chest (tested). The Town page never calls grantDust. Co-op: each seat pays only into its own save.
- Altar timers vs system clock: the arena clock is dt based, so a wall clock change does nothing to them.

## Not fixed / notes
- A stale OLD-code tab (before cycle 27) strips `dd` on its write: not fixable from new code (its cleaner drops unknown keys).
- A clock moved FORWARD gives a new day (new daily caps and quests): needs a server clock, same as every daily in the game.
- Elite (zone 3 spider queen, 40 dust), world mob motes and dungeon chests (8 / 12 / 18) are bounded by kill speed only; a world re-entry resets elite timers. Rates are small, left alone.
- Wallet cap 9,999,999: clipped with a note by `_walletClip`, unchanged.
- **Lv 50 trophy problem (note only):** 42.0M dust against the 9,999,999 cap; only the last step (8.4M) fits. LEVEL_COST_RATIO untouched (owner decision).
- Milestones: not re-measured with a live bot (time box, 4 shared cores). The sim (`cyc27-dust-sim.js 200`, real shared modules) gives T12 Epic first perk 0.8 h and 3 perks 1.9 h for a normal player (doc: 0.7 / 1.8 h); perk Lv 10 4.0 h per the doc table. The altar cap only touches repeat kills beyond 12 a day, so these do not move.
