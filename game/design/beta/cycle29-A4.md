# Cycle 29 A4: the new player on a phone (390x844 touch, 195x422)

Offline only (`blockDb`, every WebSocket closed, Town/hub stubbed, 0 database attempts in every run). Own server on port 9304, browsers through `/tmp/bt.sh`.
Probes were throw-away scripts built on `game/design/beta/tools/cyc27-beta1-lib.js` (fresh storage, real CDP touch for the first-minutes run, `_gainXp` for levels, `world.nexus.open()` for the Nexus, a real tap on the portal prompt for the dungeon).

## Found
1. Phone 195 px: the dungeon portal prompt ("Enter Warren dungeon") was forced onto one line (inline `white-space:nowrap`) and measured 220 px on a 195 px screen: x -13 to 208, text clipped on both sides.
2. Phone 195 px: the "Unlocked: Keen Eye - ..." toast was an absolutely placed box at `left:50%`, so it shrank to half the screen (98 px) and stacked its text one letter per line: 252 px tall, over the HUD and the abilities.
3. 390 and 195: any long `#realm-banner` (for example the dungeon fall line "You fell in the Warren... no lost - no cache this time (3 kills or a minute alive earns one) ...") was a half-width column (195 px wide, 228 px tall at 390; the same cause: absolute + `left:50%` = shrink-to-fit in half the screen).
4. Checked and fine on the real tip (390 and 195): hero picker (no text < 12 px, no target < 44 px), first-minute coach (1/6 to portal 5/6 advances on real touch input, sticks do not overlap, 25 kills and Lv 5 in 30 s of play), the Dash card (docked below the HUD at 390, HP/menu/bag/Leave stay visible; at 195 it docks to the bottom), the Unlock toast (now held while a dialog is open, below the goal line at 390), the Lv 20 "What now?" text ("What now? Menu, then Pick hero: start a second hero. New classes open at hero Lv 5, 10 and 20." and the goal line "Try the Trial of Six, or start a 2nd hero" read well), Nexus at 390 (help text clear of the stick), dungeon HUD and fall summary at both sizes (0 text < 12 px, 0 targets < 44 px, no horizontal overflow), 0 page errors.

## Fixed (CSS only, `game/games/mad-maze/mad-maze.css`, one small appended block)
- `.mm-toast { width: max-content }` (toast sizes to its text, capped by its existing `max-width`): 195 px toast is now 183 x 84.
- `#realm-banner { width: max-content }`: long banners use up to the existing `max-width`.
- `@media (max-width:300px)`: `#rw-portal, #rw-site` wrap inside the screen (`white-space: normal !important` beats the inline nowrap, `width: max-content`, `max-width: calc(100vw - 8px)`), banner 15 px text.

## Tests
- New `game/tests/cyc29-a4-narrow-phone.test.js` (registered in `test-tiers.json`, tier smoke, class browser): at 195x422 and 390x844, fresh storage, real hero tap; checks the unlock toast, the portal prompt and a long banner stay inside the screen, are not a column, 0 page errors, `db.attempts() === 0`. It uses `&build1card=0` so the Dash card (a dialog) cannot hold the toast out of sight (a race under load). Verified RED on the old CSS (195 toast 97 x 252, portal prompt x -12.5 / 220 wide; the banner check failed at 390 with a 195-wide half-width banner) and GREEN after: `ALL PASSED` (10+2 checks).
- Neighbours run on the final CSS: `beta-g15-tutorial-first-minute` ALL PASSED, `class-unlock-ui` ALL PASSED, `beta-r3-boss-bar-fall` ALL PASSED, `cyc27-fixc-ui` ALL PASSED (two other runs died with `page.goto` 30 s timeouts with machine load average 24-35 and one with the banner rule temporarily off, so those are load flakes, not code; the same test passed on the old CSS and again on the final CSS).
- No existing test was edited.

## Not fixed
- 195 px Nexus: the stage is 127 x 172 and the help text sits at y 391 of 422, partly below the fold under the move stick (390 is fine). Needs a layout pass of `#rw-nexus` for short screens.
- 195 px Dash card docks at the bottom over the sticks and ability buttons while the game runs (it closes by itself when an enemy is within 300 px, and "Decide later" is 44 px). A decision for the owner: skip the card on screens under 480 px tall, or pause.
- Dungeon entered from the world shows only "Back to the world" on death (no "Try again (same seed)", by design G-24).
- The 195 px HUD stacks compass, hero bar, bag, board, menu and Leave about 100 px deep; the coach card sits over the board/menu buttons on that size (not measured as overlap on a hit-test, only seen in screenshots).
- Not covered: hand-played bosses, the Trial entry through the real Nexus walk UI, a full 10 real minutes.
