# Cycle 29 A9: UI layout of the Realm / Mad Maze panels

Probe: Mad Maze world page (`?mode=world&test=1&offline=1`), 60-item pack, 9,999,999 wallet, long hero names, at 195x422, 390x844, 844x390, 1280x720 and Text size 100 / 150. Every panel was opened (Menu, Shop, Backpack gear / stats / relics, Forge, Kill board, Hero picker, Hero stats, Settings sheet, death card, Nexus) and audited for controls covered (`elementFromPoint`), targets < 44 px, text < 12 px, clipped text, sideways scroll (card and page). All offline (blockDb, closed WebSockets, Town / hub stubbed).

## Found and fixed
1. **Menu at 195x422: Close button off screen.** The title "Menu · Adventure" was one unbreakable word (the mode span is `nowrap` and starts with the space), so the card scrolled sideways (196 > 167) and Close sat at x 166..210 of a 195 px screen. `realm-ui.css`: heads may shrink (`min-width:0`), the mode span wraps below 260 px.
2. **Backpack at 195x422 (gear, stats, relics, forge): card scrolled sideways (173 > 167).** The 3 tabs were `repeat(3, 1fr)` with 13 px letter-spaced caps. Now `minmax(0,1fr)`, 12 px, no letter-spacing below 260 px.
3. **Settings sheet at 195x422: card scrolled sideways (188 > 167).** The colour-palette row is 2 columns of 64 px; "Deuteranopia" is 98 px. One column below 260 px.
4. **"relics stay" / "new best tier" toast (`chaseToast`, realm.js) at 195x422:** a `left:50%` absolute box shrinks to half the screen: 97 px wide, 267 px tall, one word per line, starting 143 px above the top edge and lying over the Heroes header and its Close button. Added `width:max-content` to its inline style (one token in one string).

## Tests
- New `game/tests/cyc29-a9-realm-panels-195.test.js` (browser, tier full, registered in test-tiers.json): 11 checks per size x 4 sizes (menu, shop, bp-gear, bp-stats, bp-relics, forge, board, hero, herostats, settings, death: no card scrolls sideways, buttons inside the screen, Close top-most at its centre; plus the toast check; no page errors, `db.attempts() === 0`).
  - OLD code (probe + first run of the test before the Settings entry was added): 6 FAIL at 195x422 (menu x3 messages, 4 bp panels, toast `{"t":-143,"w":97.5,"h":267}`); the Settings overflow measured 188>167 by the probe.
  - NEW code: 52 PASS, ALL PASSED.
- Neighbours on the new code, all ALL PASSED: cyc4-ui-realm-195, cyc13-lead-realm-160, cyc25-realm-forge-ui, realm-backpack-8bit, cyc26-realm-bag, cyc1-ui-realm-hud.
- `a11y-viewport-sweep` with `EXTRA_VPS=844x390,1280x720` on hub-home, hub-map, lantern, realm-world, realm-dungeon: 0 offenders (allow-list stays empty, not edited).
- `run-all-tiers.test.js`: ALL PASSED.
- Test edits to existing tests: none.

## Not fixed / notes
- Gear-coach tip (`#rw-gear-coach`, fixed top, z 60) covers the Menu / Board / Leave / aim buttons at 195x422 while it is up. By design (cycle 27 fix A: hidden under any open panel, OK / Skip are 44 px, dismissible); left as is.
- Probe "covered" hits for `a.rm-mode` inside the closed `Game modes` details and the off-screen `#realm-play-focus` (x -10000) are probe artefacts, not defects.
- Safe-area insets: panels use `calc(12px + var(--st/--sr/--sb/--sl))`; not testable in headless Chromium (no env() emulation), read-only review only.
- Not reached in the time box: Trial panel inside the Nexus, Realm-inside-Town page, Text size 125, landscape pass of the Nexus beyond the "clean" audit at 195 and 844x390, row reflow under the finger on 60-item combine.
