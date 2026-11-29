# Cycle 20 U (UI/UX): forge overflow and the power-cap warning

Branch `cyc20-ui` (local, nothing pushed). Two items. Screenshots: `game/design/beta/img/cyc20-ui-forge-{1280,390,195}.jpg`, `cyc20-ui-cap-{1280,390,195}.jpg`.

## 1. Forge buttons past the backpack card

**Does it predate cycle 19?** Partly. Measured on `9b6c939` (the stamped tip before 1320aa4) with the same item and the forge open:
- 1280x720: buttons right edge 840, item row right edge 856, so inside. The 1280 overflow (887 vs 856, 31 px) is new in cycle 19 (three perks make the affix text longer, which widens an unshrinkable grid track).
- 195x422: buttons right edge 175, row right edge 169, so 6 px past the card. This predates cycle 19.

**Cause.** The item row is a grid (`1fr auto auto auto`, 64 px min-width buttons, nowrap affix spans). Those tracks cannot shrink below their content, so the track sum was wider than the row, and the forge box, which spans all tracks, was wider than the row too.

**Fix.** `game/realm.js` `_forgeDom` adds class `rm-forge-open` to the row while its forge is open; `game/realm-ui.css` (appended block) makes that row one `minmax(0,1fr)` column of exactly the row's width: children stack (Forge toggle, Unequip/Equip and Sell full width, then the forge box, then the compare line) and affix text may wrap. No other row layout changes; closed rows are untouched. Side effect to be aware of: with the forge open, Equip / Sell become full-width stacked bars instead of sitting beside the name.

**Check run.** New `game/tests/cyc20-ui-forge-fit.test.js` (registered, tier full, offline, `db.attempts() === 0`). It opens the forge on a T9 weapon with two forged perks and measures every `button.fg` and the forge box against the item row and the card (`#realm-backpack-body`) in five states (add list, replace picks, salvage ask, add confirm, replace confirm) at 1280x720, 390x844 and 195x422: inside the card, height >= 44, font >= 12, no horizontal scroll.
- Before the fix: 10 FAILED (1280: all five states, buttons right edge 887 vs card 856; 195: all five states, 175 vs 169; 390 passed).
- After the fix: all passed (18 checks plus no page errors).

## 2. "Power is at its cap" line on the forge

**Rule.** New `powerAtCap()` in `game/realm.js`: with gear stacking on, true when the equipped build's `MMGearStack` result has `power.hard > 1` and `power.raw >= power.hard`. It only reads the stack output; no balance number, cap, or `mm-gear-stack.js` line changed. False with `?stack=0`, with no T7+ weapon, and below the cap.

**UI.** When true, a 12 px amber line "Power is at its cap: this perk adds little" (`.rm-forge-cap`, `data-cap-note`) is added under each power perk (keen / swift / venom / blast) in: the add-perk options, the "Forged perks" Replace rows, the replace-pick list, and the add / replace confirm text. Not shown for reach / leech / pierce, not below the cap, not with `?stack=0`. Perks already forged are noted on their Forged-perks row, not duplicated in the add list. The line is a sibling element, so no button text changed (existing forge tests match button text).

**Check run.** New `game/tests/cyc20-ui-forge-cap.test.js` (registered, tier full, offline, 0 DB attempts). At 1280/390/195 on a T9 Rare Spark Wand with forged Swift: the stack really reports raw >= hard; Blast (the one offered power perk) and the forged Swift row carry the note (12 px, inside the card, no horizontal scroll); reach / leech / pierce do not; the blast confirm shows it, the pierce confirm does not. The same wand with no forged perk (raw < hard) shows no note; `?stack=0` shows none. All passed. (Before the change `powerAtCap` did not exist and no note was rendered, so the at-cap checks cannot pass without it.)

Note: in the current affix list the forge only offers swift and blast as power perks (keen / venom are rolled affixes, not forge options), so the test pins what the forge actually offers.

## Existing tests (own server on 9102; a11y-viewport-sweep on its own server, port 9438)
gear-forge-ui, cyc4-forge-hint, cyc19-realm-forge-stack, cyc17-realm-gear-stack, beta-g03-sell-guard (passed this run, no flake seen; known timing-flaky), cyc9-shop-reliability, realm-backpack-8bit, a11y-viewport-sweep: all ALL PASSED. The full `run-all.js` was not run (30-minute box).

## Unresolved
- Equip / Sell stacking full-width while the forge is open is a design choice a human may want to restyle (side by side at 1280).
- The cap note is decided from the equipped build only; forging an unequipped weapon that would replace the equipped one is judged against the current build.
- Not done: full `run-all.js` stamp.
