# Cycle 29 A10: keyboard, gamepad, accessibility (Realm, desktop)

## Found and fixed
1. **Gamepad could not operate any Realm dialog.** Start opened the bag, then d-pad / stick / A / B did nothing (focus stayed on `<body>`, B did not close). Fix: `_padNavTick()` in `game/realm.js` (called from `_padPauseEdge`): d-pad or left stick walks the focus through the open dialog (menu, bag, board, shop, heroes, fall card), A presses the focused control, B closes like Esc and focus returns to the opener. Edge-triggered; a button held while a dialog opens presses nothing.
2. **d-pad did not move the hero** (CONTROLS.md promises "left stick / d-pad"). `_padFill` and `MMPad.read` now map buttons 12-15 to movement when the stick is inside the dead zone (the stick wins past it).
3. **Dialogs were not modal for assistive tech and did not take focus on open** (focus stayed on the page behind; first Tab landed anywhere). Now `aria-modal="true"`, the dialog itself takes focus (tabindex -1, no ring), and `_trapTab` treats focus on the dialog itself as "outside" so Tab goes to the first control and Shift+Tab to the last.
4. **Bag re-render dropped keyboard focus** when item art arrived (`setItemArt`): focus fell to `<body>` and the next Tab left the dialog. The same control is refocused after the re-render.
5. **Reduce motion missed the Realm HUD**: with the OS setting or `html[data-reduce-motion="1"]` the banner still popped in (`realm-pop`) and the HP / boss / XP bars still tweened. Added a block at the end of `game/realm-ui.css` (loaded by the Town and the Realm page; `mad-maze.css` has its own copy of those rules, so style.css alone did not reach the Realm page).

## Checked, no defect
- Every Realm dialog has role and label; live regions exist for zone, rest, event hint, site note, journey hint, hero status and the gear coach tip (`rw-gear-coach` is `role=status`, polite).
- Icon-only buttons all have names (only two empty hidden buttons, `rw-site` / `rw-lair`, filled when shown).
- Focus rings visible (solid 2-3 px outline or the default auto ring) in bag, shop, board, menu, heroes.
- Contrast (computed on bag, board, menu, shop, heroes, all bag tabs): no body text under 4.5:1 apart from disabled "Buy" (4.38, disabled is exempt) and glyph-only close/resume buttons whose background is a gradient my probe cannot sample (UI 3:1 passes).
- Screen shake is 0 under reduce motion; canvas flash is a steady tint.

## Tests
- New `game/tests/cyc29-a10-keypad-access.test.js` (registered, tier full, browser): offline (blockDb, WebSockets closed), Gamepad API mock. **On old code: 14 FAILED; on new code: ALL PASSED.**
- Neighbours on the new code: `cyc27-fixc-hero-gear` ALL PASSED, `realm-menu` ALL PASSED, `shared-mm-pad-aim` ALL PASSED, `nav-realm` ALL PASSED, `run-all-tiers` ALL PASSED. `hero-pick`: passed once on old code; on new code 1 FAIL then ALL PASSED on rerun (the failing check reads state right after a click whose close is an async promise race: looks like a pre-existing timing flake on a loaded box, not proven either way).
- `cyc27-fixc-ui` times out at `page.goto` (30 s) both on old and new code on this loaded box with the single-threaded server: not run to completion, unverified.

## Test edits
None to existing tests.

## Not fixed / notes
- The Realm has no remappable keys (CONTROLS.md says so explicitly: one fixed scheme); nothing claims remapping.
- In duels (team mode, `paused` false) a pad A press while a dialog is open still also casts ability 0; dialogs there do not freeze the run by design.
- Realm pad has no dash button (abilities on A/B/X/Y, RB/LB); not changed.
