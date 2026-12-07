# Scheduled-cycle backlog (read this first on every scheduled run)

Owner (2026-12-01): "keep schedule runs, make them productive". Each scheduled run picks the TOP unfinished items below (not random polish), does them with
role agents in worktrees, merges, stamps and pushes only on a green full stamp (see game/design/CYCLE.md). Update this file at the end of every run:
tick what is done, add what the run found. Never start a new cycle while a stamp or agents from an earlier one are still running ("still busy").

## Always first (cheap, high value)
1. Codex branches: `git fetch`, list new `origin/codex/*` commits not in HEAD. Merge only complete, validated, assets-only packs with `/tmp/mergebr.sh origin/codex/<topic>`
   (INDEX.json / queue / board conflicts: union by hand). HOLD BACK any pack whose own note says design stage / WIP / audit not run, or whose merge turns a test red
   (record why in TEAM-BOARD.md). Run `node game/tools/art-audit/run.js`; write redo notes for Codex in CODEX-REMAKE-QUEUE.md + TEAM-BOARD.md.
2. [x] frost_dragon wired (cycle 28b). WIRE complete art: a hero class is wired only when all 21 strips + manifest + validation-report + INDEX.json batch exist (add `{id:'r49-hero-<c>'...}` to PACKS in
   shared/mm-art.js and the CLASS_MAP entry; guard test cyc27-art-heroes.test.js flips from 'must be unwired' to 'must be wired', update it with the same strictness).
   Same for boss strips (lich_king: 5 of 6 strips pass; only `lich_king_death_down` is short, 7 of 8 distinct poses) and the Realm ground/props/enemies packs (R01-R09, R51-R55).
3. Flakes (they hide real regressions). DONE in cycles 28a-28c, root-caused and tests-only (reports `beta/cycle27-flakesA.md`, `cycle27-flakesB.md`, `cycle28-flakesC.md`):
   [x] A and B (cycle 28a): cyc14-s-systems, shot-readability, a11y-viewport-sweep, smoke-journey, cyc6-art-realm-hit-cue, enemy-art, cyc12 / cyc16 / cyc5, isles-tundra-mars, first-ten-minutes (fixed waits replaced by readiness signals).
   [x] C: phone-panel, realm-duel, world-perf (ABBA pooled), cyc9-lead-pool-shapes; isles-access not reproduced (12/12 green, test now prints pending requests on timeout).
   Still to watch: any test that passes only on retry in a stamp. Root-cause 2-3 per run (timing, not 'add a wait'); never loosen a gate.

## Realm gameplay / balance (owner priorities, agents propose with numbers, S implements)
4. [x] DONE (cycles 27 and 28a): dust faucet (boss / chest / dungeon / Trial / quest / mote), sim `beta/tools/cyc27-dust-sim.js`, notes `beta/cycle27-dust.md`, `?dust=0` kill switch, daily soft caps (`dd`). Open owner questions are in the list at the bottom.
5. [x] DONE (cycle 27): decided to leave it (bounded, forge steps need shards too: +18% forge throughput at best), numbers in `beta/cycle27-dust.md` section 5.
6. [x] DONE (cycle 27f): Blast perk explosion splash (`beta/cycle27-blast.md`, tests cyc27-blast-kernel / cyc27-blast-realm). Open: group-gain assumption, whether Blast counts in boss scaling (see bottom list).
7. First-ten-minutes pacing: keep beta-r4-ftue-day-sweep green on every calendar day (it depends on the date seed): run it with FT_DAY=-7..6 after any combat change.
8. Late game: PROPOSAL written, no game change yet (`beta/cycle28-lategame.md`, sim `beta/tools/cyc28-lategame-sim.js`): (A) soft ceilings on armour Vital / Ward + 1 s leech lock, (C) dungeon floor multipliers, (B) slower levelling curve, (D) leech, (E) Blast out of the threat factor; recommended order A, C, B, D, E. Waits for an owner go. Relic builds above the 1.9 DPS pin: left alone (owner).

## Quality passes (rotate, one per run)
9. Beta angles (owner-asked only; 'cycle27-beta*' reports are the latest and their fixes shipped in 27d; last run 2026-11-30: reports game/design/beta/cycle27-beta1-journey.md, -beta2-gear.md, -beta3-art-ui-combat.md). Re-run an angle after a
   large change to that area.
10. Phone UI (swept in 28b: Lantern Stash slots, a11y sweep now covers the whole page, dungeon HUD honours Text size; report `beta/cycle28-ui.md`): 195x422 / 390x844 / 844x390 sweep of every Realm panel (text >= 12 px, targets >= 44 px, nothing covered): a11y-viewport-sweep plus the cycle27 UI tests.
11. Mini-game versions: Mad Maze page vs Realm in the Town page vs Isles: confusing entry points / duplicated modes (modes report game/design/beta/cycle26-modes.md steps 3-6
   need an explicit owner yes: do NOT do them unasked).

## Do NOT (owner rules)
- Live Firebase: never write, never chat; tests offline (`blockDb`, `db.attempts() === 0`). Do not edit game/firebase-config.js or game/net.js. No secrets.
- No removed features; `pixeltown-save-v1` additive keys only; original art only; never skip / weaken / loosen a test or gate (an intended change updates a test with the
  same strictness and the edit is listed in CYCLE-LOG).
- Owner decisions on record: the player hurt circle stays 15 px; Town backpack keeps the old rules (24 slots, no stacking); no Long dash; the four hero classes without art keep
  the orb (no alias) until Codex delivers.

## Done in cycles 27-29 (so nobody repeats it)
- [x] Quick salvage per backpack row (27a), multi-select salvage (27b), 63 Codex branches merged assets-only (27c), three Realm betas + fixes A-E (27d), open-chest button fix (27e).
- [x] Blast splash (27f), pack-check.js and the Codex audit (27f), dust faucet + flakes A/B (28a), Codex intake + phone UI (28b), flakes C + late-game proposal (28c).
- [x] Art intake: r50-boss-frost_dragon ACCEPTED and WIRED (28b). r49 hero packs and lich_king are NOT wired (see "Codex held packs").
- [x] Player docs (cycle 29 A20): `game/design/README.md` (index), `RELEASE-NOTES.md` (cycles 25-28), Gear guide rows for backpack and dust.

## Open owner decisions (an agent must NOT decide these)
1. **Lv 50 perk cost vs the wallet cap**: a Lv 50 perk costs about 42M dust at LEVEL_COST_RATIO 1.25, the dust wallet caps at 9,999,999. Keep as a trophy, or lower the ratio to 1.12-1.15 (the cyc24-forge-levels pins change with it).
2. **Trial repeat pay**: the Trial pays full dust once per UTC day, then 25%. Keep, or pay more on repeats?
3. **Old-tab `dd`**: a tab from before cycle 28 strips the additive `dd` key, so the daily dust cap pays once more that day. Accept, or add a mirror like `realmBag`?
4. **Blast in boss scaling**: Blast stays out of the enemy-HP threat factor (boss time unchanged). Also open: the group-gain assumption (1.46x tier 1, 1.68x Lv 50) and the radius cap 80 (`beta/cycle27-blast.md`).
5. **Hero classes without art** (punk, gravetender, trickster, shadowpaw): they keep drawing the orb, no alias, until a Codex pack passes. Do you want a stand-in sprite meanwhile?
6. **Codex held packs**: `w06-puffwool` (palette only: needs the 12 colours appended to the b36 palette, redo as `codex/w06-puffwool-v2`), `t17-hawk` (V4 frames cherry-picked; branch conflicts), `dev-qa-integ` (old diverged branch, never merged blind), r49 `gravetender` (back view is 72% identical to the front, weapon changes hand), r49 punk / trickster / shadowpaw (5 of 6 distinct death poses, heights 156 / 140 vs 148, trickster idle_up a front copy), r50 `lich_king` (death 7 of 8 poses).
7. **Late-game proposal** (`beta/cycle28-lategame.md`): go / no-go on A-E. Also still open from earlier: hurt circle 15 vs 13 px (decision on record: stays 15), one-time lift of a lone old hero to the account level, aim-assist lead on touch (27d, small feel change).
