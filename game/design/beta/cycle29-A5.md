# Cycle 29 A5: gear UI + logic (backpack, shop, loot, forge, combine, salvage, sell guards)

Offline only (`blockDb`, every WebSocket closed, Town/hub stubbed, no chat, no Firebase write, `firebase-config.js` / `net.js` untouched). Own server on port 9305, browsers only through `/tmp/bt.sh`.

## Found / fixed

| # | Sev | Finding | Fix |
|---|---|---|---|
| A5-1 | Minor | A type chip (Weapon / Armour / Charm / Ring) with no piece of that type left the backpack list completely blank, no word why (chip says "Ring 0"). | `renderBackpack()` in `game/realm.js`: one dim line "No pieces of this type in your backpack. Tap All to see everything." (`li.rm-bp26-none[data-bp-none]`, only when a non-All chip matches nothing). |
| A5-2 | Minor (carry-over "explain better in the UI") | The Combine preview said which piece is KEPT / USED UP but not why: players kept asking whether unequipping first changes the survivor. Rule is best stat wins (rarity, tier, forged perk levels), worn or not. | `combineBA()` in `game/realm.js` adds one 12 px line to the preview: "Best = highest rarity, tier and perk levels, worn or not: equipping a different piece first changes nothing." The hint sentence itself is untouched (it is pinned by cyc19 / cyc24 / cyc25 tests). |

## Fuzz (the main job)

`game/design/beta/tools/cyc29-a5-fuzz.js`: the REAL arena API, seeded random ops: buy, sell (`discard`), combine (with worn pieces), salvage, multi-salvage, forge add / level / replace, reforge, equip, unequip (equip of the worn piece), `collectItem` (also on a full 60 pack, tiered drops), random broke phases (shards / dust near 0), a page RELOAD after every chunk with a live-save vs persisted-save comparison. After EVERY op: unique uids, `nextUid` above all uids, `eq` points at existing items and never twice, shards / dust finite and not negative, pack <= 60, no NaN in the save or in `_calcStats()`, exact price / dust / shards deltas for buy, sell, salvage, forge, reforge, combine moves no currency and removes exactly 2 items, failed ops change nothing, a worn slot is never emptied by combine, forge keeps the worn pointer, full-pack pickup either stores or sells (never both, never neither).

Results (real runs, seeds 777 / 4242 / 31337 / 5150, about 9,300 random operations, 28 page reloads in total): ZERO invariant violations, zero page errors. Last run (4 chunks x 500 ops, seed 5150): fadd 14 ok, flv 2, frep 3, reforge 4, combine 210 ok / 92 refused, many 48, salv 4, sell 107, buy 54, collect 181, collect on a full pack 83, equip 265, unequip 86. One early run flagged "reload differs" three times: that was the harness (it edited shards / dust directly without saving before the reload), not the game; the harness now saves first and the later run is clean. Items, equipment pointers and nextUid always survived the reload byte for byte.
The forge-heavy ops (level / replace) ran less often than hoped because shop and drop gear dilutes the pack with T0 pieces that the forge refuses; the earlier cycle 27 fuzz (6000 ops, T7+ only, 402 level-ups) covers that side and still passes on this tip. The first version of the script mostly generated Tier-0 shop gear (no forge), so it was tuned (fewer buys, T7+ drops) until forge add / level / replace actually ran in volume.

## Tests run (all real, own server on 9305, through /tmp/bt.sh)

- `cyc29-a5-gear-ui.test.js`: ALL PASSED (6 checks); against the old `realm.js`: FAIL 1b and FAIL 2.
- Neighbours, each ALL PASSED: cyc25-realm-forge-ui, cyc27-fixa-gear, cyc26-fix2-gear, beta-g03-sell-guard, cyc27-multi-salvage, realm-backpack-8bit, cyc25-realm-gear, beta-g02-combine.
- `node game/tests/run-all-tiers.test.js`: ALL PASSED (new test registered, tier full).

## Tests

- New `game/tests/cyc29-a5-gear-ui.test.js` (registered in `game/tests/test-tiers.json`, browser, tier full): empty chip line (Ring chip with no ring shows the line and no row; Charm chip with 2 charms shows them and no line; All chip no line), combine preview names the survivor rule at 12 px, no page error, `db.attempts() === 0`. Verified: on the old `realm.js` 1b and 2 FAIL, on the new code all PASS.
- No existing test edited.

## Not fixed

- The "Sure?" wording for combine fodder (kept; the new preview line covers the "unequip first" question).
- F6 combine fodder rate (balance, left).
- The Gear guide "Combine" row still does not mention that the survivor is picked by stat, not by wear (the string is pinned by `cyc25-coach-text`); the preview line carries it where the player decides.
