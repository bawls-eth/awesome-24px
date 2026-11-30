# Cycle 26 S: bigger Realm backpack (owner: "En large bag size")

Branch `cyc26-bag` (cut from the integration tip 6d613f6). Port 9111. Not pushed.

## What changed
- `RM_BACKPACK` (game/realm.js) is now `RM_STACK_ON ? 60 : RM_BACKPACK_OLD` (24). It is declared right after `RM_STACK_ON` (TDZ: it used to sit at the top).
  - Mad Maze Realm (loads mm-gear-stack.js): 60.
  - `?stack=0`: 24 exactly (browser-checked: a 30-item save loads as 24, counter "24 / 24", no chips).
  - Town page (game/index.html): it loads realm.js but NOT mm-gear-stack.js, so `RM_STACK_ON` is false there and the Town keeps 24 and every old rule (owner decision). Node-checked (sandbox without MMGearStack).
- Every use reads the constant, so all follow it with no other edit: loot pickup sell-on-full (`collectItem`, the cache pickup, dungeon.js bags), shop buy limit (`buy`), shop and backpack counters ("n / 60 items", "backpack full"), "Backpack full" toasts and messages, forge room check, realm-tutorial, `rmCleanSave` (keeps the first RM_BACKPACK), `rmMergeSave` (the F8 "cut the LEAST valuable first" ranking now cuts at 60). Combine / discard / sell only remove items, no cap involved.
- Backup (game/shared/mm-backup.js): nothing to raise. `pixeltown-save-v1` has no item cap; the byte caps are 2 MB per value / 6 MB per bundle, a 60-item save with realmBag is about 8 KB. Proven by test G (bundle -> plan -> restore of a full 60-item save).

## Stale tabs (data loss hole closed)
An older tab (cycle 25 or before) or the Town page cleans `realm` with a 24-slot cleaner and would cut a 60-item pack to 24 on its next write.
Same design as realmFx / realmLv / realmB1: a new SIBLING top-level key `pixeltown-save-v1.realmBag = { v: 1, m: [items 25..60, cleaned], e?: { slot: uid } }`.
- Written only by a 60-slot tab (in `rmWriteFxKeep`, after every page write), only while the pack holds more than 24, rebuilt from the live save each time, so a sold or combined item drops out at once. Absent otherwise: an old save stays byte-identical. A 24-slot page (Town, ?stack=0) never writes or deletes it.
- Restored on every read (`rmReadStoredRealm` through `rmKeepRestore`, and the arena constructor), first in the chain so fx / levels then apply to restored items.
- No resurrection: an old tab only ever sees the FIRST 24 items (its cleaner keeps those), so it can never sell or combine an overflow item. Restore runs only when the stored pack has <= 24 items (what an old writer leaves; a >24 pack was written by a 60-slot tab and is left alone), and puts back only the SAME items: uid absent from the pack, uid below nextUid, UR tag not on any kept item. An overflow item's equip comes back only into an empty slot. `rmWriteFxKeep` never runs the bag restore (that would bring back an item this tab just sold).

## UI (60 rows)
- The backpack card is already the scroll area (`overflow-y: auto`, `touch-action: pan-y`); checked with a real CDP touch drag at 195x422 and 390x844 and the wheel at 1280x720, last row reachable, no horizontal scroll.
- New, small, optional (60-slot pack only; `?bagview=0` hides it): "Sort: best first / newest last" toggle (equipped, then tier, then rarity: the merge's keep order) and type chips All / Weapon N / Armour N / Charm N / Ring N. View only, per tab, never saved; filtered rows stay in the DOM with `hidden` so every data-uid lookup still works; the scroll position is kept across a toggle (focus with preventScroll). Chips are >= 44 px, text 12 px. CSS in a commented block at the end of game/realm-ui.css.
- Render time of the 60-row list: median 48 ms (quiet run) to 99 ms (loaded machine) at 1280x720. Test bound 200 ms.
- Cache-bust: realm-ui.css `?v=20261130c26a` (both pages), realm.js `?v=20261130c26a` (Town).

## Tests (fail before, pass after)
- `game/tests/cyc26-bag.test.js` (node, 37 checks): caps 60 / 24 / 24 (?stack=0); cleaner keeps 60; merge cut at 61 drops the least valuable (never the T12 or the equipped one), order kept; mirror contents, none at <= 24, untouched on a 24-slot page; storage flow modern -> 24-slot write -> restore of all 40 (same uids, tags, fx, equip) -> next write puts them back; no resurrection after a sale / combine in a 60-slot tab or a sale in the old tab; hostile mirrors (bad v, non-array, __proto__, held uid, uid >= nextUid, reused tag, unknown id, bad rarity, bad equip, 5000 entries, corrupt storage); Backup round trip of a full 60-item save. Before: fails to load (no rmBagKeepOf, RM_BACKPACK 24).
- `game/tests/cyc26-realm-bag.test.js` (browser, offline, 3 viewports + ?stack=0 + two tabs): fill to 60, one more pickup sold for shards, buy blocked at 60, counter texts, render time, touch / wheel scroll, last row, sort / filter chips; two-tab stale write cut to 24 and the overflow comes back in tab A (resync) and a fresh tab C, C's write restores storage. db.attempts() === 0, no page errors.
- Both registered in game/tests/test-tiers.json (node smoke / browser full, timeoutSec 400).

## Existing tests updated ONLY from the old capacity 24 to the new 60 (Mad Maze page, stacking on)
- `beta-g04-full-pack.test.js` check 2: `r2.n === 24` -> `60` (the pack is filled to RM_BACKPACK, so after one sale + pickup it holds 60).
- `gear-save-fixes-2.test.js` F11: `f11.n === 24` -> `60` (same: filled to RM_BACKPACK).
- `cyc6-shop.test.js` full-pack block: the "full backpack" save builds 60 items (was 24) and the refused buy expects `s.n === 60` (was 24).
- `gear-save-fixes.test.js` F8: the merge-cut fixture uses 58 base items (was 22) so the merge is 62 -> cut to 60 (was 26 -> 24), and the four extra uids moved past the base (30/31/50/51 -> 130/131/150/151, nextUid 40/52 -> 140/152) because uids 30-58 are now base items; assertions unchanged apart from 24 -> 60.

## Regression run (port 9111, through /tmp/bt.sh)
Green: class-unlocks-arena, cyc19-realm-forge-stack, cyc20-ui-forge-cap, cyc20-ui-forge-fit, cyc21-realm-fx-stale-tab, cyc22-realm-build1-chooser, cyc24-realm-combine-epic, cyc24-realm-forge-levels, cyc24-realm-lv-stale-tab, cyc25-econ, cyc25-gear, cyc25-realm-forge-ui, cyc25-realm-gear, cyc25-realm-power-scale, cyc9-design-shop-flow, cyc9-shop-reliability, every gear-* test, realm-shop-death, save-compat-pages, save-hostile-fuzz, save-race-tabs, saves, save-merge-fuzz, shared-mm-save-merge, cyc17-gear-stack, cyc19-forge-stack, cyc21-fx-keep, cyc22-build1-choice, cyc24-forge-levels, cyc24-combine-epic, cyc25-armor-levels, cyc25-combine-keep; the four updated tests above green when re-run.
Flakes (timing on the loaded machine, green when re-run alone): gear-default-on check 3 (the hint note read 300 ms after load; failed twice in the parallel batch, passed alone), beta-g03-sell-guard (3c once, 4 once, then passed alone: the known cycle 20 timing flake; it does not touch the pack size).

## Open
- An old tab's own merge cut (it keeps 24 of its memory + the first 24 in storage) can still drop a 60-slot tab's item that sits INSIDE the first 24 when the old tab also picked items of its own; the mirror covers only the overflow it cannot see (mirroring all items would resurrect items the old tab sold). Small window, only while an old tab is open.
- An overflow uid that the old tab reused for its own pickup (only if it never synced) is not restored (uid already held).
- The Town Realm stays at 24 (owner decision); a 60-item pack opened in the Town shows its first 24 and the Town never removes realmBag, so the Mad Maze page gets everything back.
