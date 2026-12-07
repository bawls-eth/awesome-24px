# Cycle 29 A20: docs, design index, player help, release notes

Scope: docs and player text only. No game logic, no realm.js, no firebase-config.js / net.js, no cache-bust strings touched.

## Docs written / refreshed
- `game/design/README.md` (new): single entry point; who reads what, every working doc, folders, tools, the Codex acceptance command.
- `game/design/CYCLE-BACKLOG.md`: ticked cycles 27-29 (dust faucet, Blast, flakes A/B/C, art intake, frost_dragon wired, docs); item 8 now says the late-game proposal is written and waits for an owner go; lich_king status corrected (only `death_down` short); new "Done in cycles 27-29" and "Open owner decisions" lists (Lv 50 perk cost vs wallet cap, Trial repeat pay, old-tab `dd`, Blast in boss scaling, artless hero classes, Codex held packs, late-game go/no-go).
- `game/design/CODEX-HANDOFF.md`: priority list replaced by "What to deliver next" (verified today with pack-check: gravetender FAIL 0 / WARN 1 with two redo items; punk FAIL 7, trickster FAIL 8, shadowpaw FAIL 3 (death poses 5 of 6 etc.); lich_king FAIL 1; puffwool v2), plus "How Claude merges your branch". Fixed a wrong command: it said `python3 game/tools/art-audit/run.js` (a Node script); now `node ...`, and pack-check.js is named.
- `game/design/CODEX-REMAKE-QUEUE.md`: "Current Codex deliverables" block at the top with the acceptance command.
- `game/design/RELEASE-NOTES.md` (new): player notes for cycles 25-28 (new / better / fixed), plain words.

## Player-facing strings edited (all in `game/shared/mm-gear-coach.js`, the Gear guide in the Realm menu)
1. `slots` row: appended "Each hero remembers its own gear." (hero gear memory, eqByHero, cycle 27d).
2. `forge` row: appended "Blast makes shots splash onto nearby enemies." (Blast, 27f).
3. NEW row `bag` ("Backpack"): "Matching items stack. Tap ♻ Salvage on a row, or Select several to salvage many at once. A worn piece is never salvaged." Matches the real buttons "♻ Salvage N" (realm.js 5847) and "☑ Select several to salvage" (5793). No number printed (the 60 / 24 slot count differs by page, so it is left out of the text).
4. NEW row `dust` ("Dust"): "Dust comes from salvage, bosses, chests, dungeons, quests and the Trial. Perks and levels cost dust." (faucet kinds boss/chest/dboss/dchest/trial/quest in mm-gear-forge.js).
All rows stay <= 190 chars, no `<>&`, no number outside the derived set.

Checked and left alone: coach tips (tip texts already correct and <= 70 chars), the `levels` row (already says armour perks level, Lv 50, ratio from the module), `limits` row. Lantern's "cannot carry more (24 items)" is the separate Lantern mini-game cap (CARRY_MAX), still true, not changed. Nexus NPC lines do not make claims about the changed features.

## Tests changed on purpose (same strictness, stricter in total)
- `game/tests/cyc25-coach-gear.test.js`: the Gear guide in the real page now expects EIGHT rows equal to `MMGearCoach.guide` (was six): `rows.length === 8` and the label.
- `game/tests/cyc25-coach-text.test.js`: +5 checks (exact row id order; hero-memory sentence; Blast sentence; bag row names quick salvage / Select several / worn-safe; dust row names all six sources). Node test: 56/56.

## Verification
- `node game/tests/cyc25-coach-text.test.js`: 56/56 (was 51).
- `cyc25-coach-gear` (browser, port 9320 via /tmp/bt.sh): ALL PASSED (desktop + 390 + 195 viewports).
- Relative links in README.md, CYCLE-BACKLOG.md, CODEX-HANDOFF.md, RELEASE-NOTES.md resolve (script check; pre-existing bare names in CODEX-REMAKE-QUEUE.md old rows were not touched).
- Numbers spot-checked against source: MAX_LEVEL 50 and LEVEL_COST_RATIO 1.25 (mm-gear-forge.js 113), wallet cap RM_WALLET_MAX 9,999,999 (realm.js 518), pack-check outputs run today, dust sources in the faucet header (mm-gear-forge.js 266), button labels in realm.js.

## Not done / notes
- CHANGELOG.md (game/) is a developer changelog and was not rewritten.
- Older TEAM-BOARD / queue rows still contain historic wording (e.g. old T01-T07 villager asks); they were left as history, the new top blocks say newest wins.
