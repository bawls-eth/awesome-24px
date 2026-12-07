# Cycle 29 A2 - dungeon floor scaling (proposal C)

## Found
- Floors 1-3 had identical enemies (`dungeon.js` `scaleOf0` ignored the floor; the floor only lifted loot tiers) and rooms 1-3 stayed "easy" for a Lv 20 hero.

## Fixed (game/games/mad-maze/dungeon.js, one commented block at `scaleOf0`)
- Floor multiplier on top of `MMDifficulty.dungeonScale`: hp [1,1.6,2.4], dmg [1,1.4,1.9], count [1,1.2,1.35], fire [1,1.1,1.2], re-clamped to `MMDifficulty.TABLES.CLAMP` (mutators still apply after, as before).
- Easy-room ramp (rooms 1-3, not the boss) blended away with hero level: blend = clamp((Lv-5)/15, 0, 1) (Lv <= 5 = today's numbers exactly; Lv 20 = rooms 1-3 at biome-only scale).
- Boss HP follows automatically (state bossHp reads the boss-room scale hp). Dust faucet (`grantDust('dboss'|'dchest', floor)` and the `dd` soft caps) is a pure function of floor and today's count: untouched.
- No new arena fields, no save keys, `?difficulty=off` stays 1x, floor 1 for Lv <= 5 byte-identical to before.

## Tests (real results)
- NEW game/tests/cyc29-a2-dungeon-floor-scale.test.js (browser, tier full, registered): 12/12 PASS on new code; 6 FAIL on the old dungeon.js (verified by restoring HEAD's file).
- Pass, unchanged: dungeon-mutators, dungeon-lair, mad-maze-dungeon, shared-mm-difficulty, shared-mm-endgame (64 checks), cyc27-dust, run-all-tiers. difficulty-curve, dungeon-biome-bosses, dungeon-polish: ALL PASSED.

## Test edits
- None needed: the pinned tests run floor 1 at hero Lv 1-4 (and shared-mm-difficulty / shared-mm-endgame test the pure modules, which were not touched), so every pin still holds with the same strictness.

## Not fixed / not done
- Boss HP (~1048 warren / ~1468 crypt floor 3) and clear times (137 s / 185 s) were not re-measured in a bot run; only scales were verified (tests above). Full dungeon-flow sweep (death inside, co-op, portal prompts) found no defect in the existing dungeon tests that I ran; I did not add new probes for them within the time box.
