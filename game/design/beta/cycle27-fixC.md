# Cycle 27 fix C: heroes / phone UI / flow

Source: `cycle27-beta1-journey.md` (findings 1-8) and `cycle27-beta3-art-ui-combat.md` (B3-07, B3-08). Offline only (blockDb, closed WebSockets), no
change to `firebase-config.js` or `net.js`. Save format: additive only (two optional keys). Own server on 9213, browsers through `/tmp/bt.sh`.

## Changes

| # | Fix | Where |
|---|---|---|
| 1 | Per-hero gear memory. `refreshHeroLevel` now gets the hero id (`setHeroLevelSource` result gains `id`). On a hero change the worn pieces are stashed in `save.eqByHero[heroId]` (`{weapon,charm,ring,armor: uid}`), the new hero's remembered pieces are put back (only uids that still exist and fit the slot), then the existing class / tier gate runs. A piece the new hero cannot wear stays in the bag and a 13 px toast says so ("X and Y stay in your bag: this hero cannot wear them"). `save.eqHero` = whose gear `eq` is. Cleaner (`rmCleanEqByHero`) and cross-tab merge keep both keys; hostile values are dropped; at most 12 heroes. Not written until a switch happens (old saves stay byte-identical). The Town "Quick arena" has no hero source, so none of this runs there (cyc26-town-keep-eq unchanged). | `realm.js`, `mad-maze.js` (hero source) |
| 2 | "Choose your Dash" card is docked just under the lowest top-HUD control / goal line (menu, bag, board, Leave, HP, zone, goal stay visible and tappable; hero stays visible). The card already closes when an enemy is near, so I did not add a pause. | `realm-world.js` `b1Show` |
| 3 | Unlock toast: held (display none, 5 s timer restarts on close) while any `[role=dialog]` is open; moved from top 104 px to 158 px (below the goal line); a node already shown this visit is never queued again. | `mad-maze.js`, `mad-maze.css` |
| 4 | Nexus help text: on touch while walking the text box has `padding-left:120px` so the move stick is never over it. F-slot label: 12 px `.nm` now fits 56 px (`letter-spacing:-.5px`, overflow visible), a locked slot shows only `Lv7`. `.hp-tag` 11 -> 12 px. Stats rows: `[x] text` -> `Unlocked: text` (ability sheet: `✔`). Locked class cards drop the repeated class line; an owned hero named like its class shows only `Lv N`. | `realm-world.js`, `realm-8bit.css`, `realm-ui.css`, `mm-hero-stats.js`, `mad-maze.js` |
| 5 | Trial of Six end card gets a "What now?" paragraph (second hero, classes open at hero Lv 5, 10, 20). Crossing Lv 20 shows a 5 s banner after the level banner ("Level 20! Next: the Trial of Six at the Nexus, or start a 2nd hero"). Goal line at Lv 20 (after quests): "Try the Trial of Six, or start a 2nd hero". No save key. | `realm-world.js` |
| 6 | Focus trap: Tab / Shift+Tab wrap inside the open menu, hero picker, bag, board, shop and fall card (`_trapTab`); focus returns to the opener when the panel closes (the old `blur()` in `setMenu(false)` no longer undoes it). | `realm.js` |

Cache-bust: `realm-ui.css` c26e -> `20261130c26f` in both pages (stays inside cyc26-modes' `c26[b-z]`); `realm.js`, `realm-8bit.css` -> `20261130c27c` in `index.html`; the maze page got `?v=20261130c27c` on the changed `realm.js`, `realm-8bit.css`, `mad-maze.js/css`, `realm-world.js`, `mm-hero-stats.js`.

## Tests (new, registered in `test-tiers.json` as browser / full)

- `cyc27-fixc-hero-gear.test.js` (13 checks): Ranger -> Frostcaller -> Ranger keeps/restores bow + armour, damage 4.75 equal, toast 12 px+, memory in save, reload, garbage keys cleaned, 0 db attempts.
- `cyc27-fixc-ui.test.js` (24 checks): Dash card position and hit-testing at 390, toast hold / position / no repeat, Nexus text vs stick, label clipping (Lv3/5/7 + Blizzard at Lv 7), Active tag 12 px, names once, `Unlocked` rows, Trial end card, Lv 20 banner, Tab / Shift+Tab traps, focus return.
- Against the OLD sources (HEAD copies swapped in): hero-gear 6 of 13 FAIL, ui 17 of 24 FAIL; with the fix both ALL PASSED.
- `node game/tests/run-all-tiers.test.js`: ALL PASSED.
- Neighbours: see "Neighbour results" below.

## Test edits

None to existing tests. (I first used the hero level in `unlockTick`; class-unlock-ui pins the account level, so I reverted that part rather than edit the test.)

## Open items

- Dust income / Trial dust (journey #8 second half) is balance, not touched.
- Passive-toast "repeat" was reproduced only as a lost `seen` write; the in-visit dedupe covers it. If it recurs across reloads the cause is storage, not the toast.
- The unlock toast still keys on the account level (not the hero level), as before.
- `#rw-gear-coach` over the pause menu (B3-06) is not part of this task.
- Dash card is not paused; it is docked and still closes on danger.
- Charm / ring are remembered per hero too, so switching back restores the charm that hero wore even if another hero changed it.

## Neighbour results
