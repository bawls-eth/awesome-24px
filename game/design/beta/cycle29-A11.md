# Cycle 29 A11: game modes (Adventure / Arena / Co-op / Duel, Lantern and Realm entries)

## Found
1. The Lantern's "Start run" link carries `?hero=<id>`, but nothing on the Realm page read it. Only the link's click handler stored the hero as active, so a middle-click, "open in new tab" or a copied link played the previously active hero (verified: active stayed `h-a` with `?hero=h-b`). The same stale hero survived a menu mode switch.
2. Re-checked from cycle 26 and left alone: Lantern "Start run" still opens the Arena (migration step 1), Arena page has no hero panel / nav button (step 2). Not touched: they change pinned hrefs and the world's forced hero picker and need the owner's decision with the steps 3-6 plan.

## Fixed
- `game/games/mad-maze/mad-maze.js`: small commented block `adoptHeroParam` (before the hero-art code). An `?hero=` id that names an owned hero becomes the active hero (same key and shape the Lantern writes). Unknown ids, `__proto__`, missing profile or blocked storage change nothing. No save format change.

## Tests
- New `game/tests/cyc29-a11-modes.test.js` (offline: blockDb, sockets closed, Town/hub stubbed, local only), registered in `test-tiers.json` (browser, full). 7 checks. On the old code: 2 FAIL (`?hero=<owned id> makes that hero active`, `switch Arena -> Adventure: hero and shards survive`). On the new code: 7/7.
- `node game/tests/run-all-tiers.test.js`: ALL PASSED.
- Neighbours (cyc26-modes, lantern-page, realm-menu): see the final message for results.
- No existing test edited.

## Not fixed
- Lantern "Start run" -> Arena (step 1) and hero panel / nav on the Arena page (step 2): owner decision, see above.
- Co-op / Duel were not exercised beyond the existing local mocks; no defect found by reading `mm-realm-modes.js` and the mode-menu block (switch on a dead run still navigates, shared runs hide the list).
