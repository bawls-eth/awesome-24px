# Scheduled-cycle backlog (read this first on every scheduled run)

Owner (2026-12-01): "keep schedule runs, make them productive". Each scheduled run picks the TOP unfinished items below (not random polish), does them with
role agents in worktrees, merges, stamps and pushes only on a green full stamp (see game/design/CYCLE.md). Update this file at the end of every run:
tick what is done, add what the run found. Never start a new cycle while a stamp or agents from an earlier one are still running ("still busy").

## Always first (cheap, high value)
1. Codex branches: `git fetch`, list new `origin/codex/*` commits not in HEAD. Merge only complete, validated, assets-only packs with `/tmp/mergebr.sh origin/codex/<topic>`
   (INDEX.json / queue / board conflicts: union by hand). HOLD BACK any pack whose own note says design stage / WIP / audit not run, or whose merge turns a test red
   (record why in TEAM-BOARD.md). Run `node game/tools/art-audit/run.js`; write redo notes for Codex in CODEX-REMAKE-QUEUE.md + TEAM-BOARD.md.
2. WIRE complete art: a hero class is wired only when all 21 strips + manifest + validation-report + INDEX.json batch exist (add `{id:'r49-hero-<c>'...}` to PACKS in
   shared/mm-art.js and the CLASS_MAP entry; guard test cyc27-art-heroes.test.js flips from 'must be unwired' to 'must be wired', update it with the same strictness).
   Same for boss strips (lich_king needs attack_a/attack_b/hit/death) and the Realm ground/props/enemies packs (R01-R09, R51-R55).
3. Flakes (they hide real regressions): the stamp notes list tests that only pass on retry (a11y-viewport-sweep, arena-world-hooks, beta-g08-provoke,
   cyc12-art-town-wetland, cyc26-realm-bag, cyc6-art-realm-hit-cue, gear-dungeon-drops, isles-tundra-mars, isles-access, shot-readability, smoke-journey ...). Root-cause 2-3
   per run (timing, not 'add a wait'); never loosen a gate.

## Realm gameplay / balance (owner priorities, agents propose with numbers, S implements)
4. DONE (cycle 27, branch dust): dust faucet (boss / chest / dungeon / Trial / quest / mote), sim `beta/tools/cyc27-dust-sim.js`, notes `beta/cycle27-dust.md`, `?dust=0` kill switch. Open owner question: Lv 50 perks (42M dust at ratio 1.25).
5. DONE (cycle 27): decided to leave it (bounded, forge steps need shards too: +18% forge throughput at best), numbers in `beta/cycle27-dust.md` section 5.
6. Blast perk explosion splash (cycle27-blast branch, in progress / merged: check CYCLE-LOG).
7. First-ten-minutes pacing: keep beta-r4-ftue-day-sweep green on every calendar day (it depends on the date seed): run it with FT_DAY=-7..6 after any combat change.
8. Late game: enemy damage vs armour levels, fleet speed at Lv 50, relic builds above the 1.9 DPS pin (owner: relic builds left alone).

## Quality passes (rotate, one per run)
9. Beta angles (owner-asked only; last run 2026-11-30: reports game/design/beta/cycle27-beta1-journey.md, -beta2-gear.md, -beta3-art-ui-combat.md). Re-run an angle after a
   large change to that area.
10. Phone UI: 195x422 / 390x844 / 844x390 sweep of every Realm panel (text >= 12 px, targets >= 44 px, nothing covered): a11y-viewport-sweep plus the cycle27 UI tests.
11. Mini-game versions: Mad Maze page vs Realm in the Town page vs Isles: confusing entry points / duplicated modes (modes report game/design/beta/cycle26-modes.md steps 3-6
   need an explicit owner yes: do NOT do them unasked).

## Do NOT (owner rules)
- Live Firebase: never write, never chat; tests offline (`blockDb`, `db.attempts() === 0`). Do not edit game/firebase-config.js or game/net.js. No secrets.
- No removed features; `pixeltown-save-v1` additive keys only; original art only; never skip / weaken / loosen a test or gate (an intended change updates a test with the
  same strictness and the edit is listed in CYCLE-LOG).
- Owner decisions on record: the player hurt circle stays 15 px; Town backpack keeps the old rules (24 slots, no stacking); no Long dash; the four hero classes without art keep
  the orb (no alias) until Codex delivers.
