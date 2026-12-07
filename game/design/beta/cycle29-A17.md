# Cycle 29 A17: copy / wording / text quality

Method: a new browser test harvests every visible text node and every aria-label / title of the Realm panels (backpack Gear / Stats / Relics, shop, kill board, menu + restart confirm, gear guide, forge, multi-select, the fall card with 1 and 7 kills) in 5 states (empty, full bag, worn, 1 shard / 1 dust, 1.2M shards) and applies rules (undefined / NaN / null / [object / Infinity, double space, "1 pieces" plurals, raw ids, placeholders, "armor"/"Defense" spelling, "Level 5"). Plus a source grep of templates for plural / number-format bugs. Owner spelling is British (owner quotes "armour", coach says "defence"), so the minority US spellings were changed.

## Found and fixed
1. "armor" slot labels (backpack slot grid, "armor: empty", equipped list) vs "Armour" chip / hints / coach: now "armour" everywhere visible (realm.js, 3 spots; fallback names 2 spots; shared/mm-items.js "Heavy Armour").
2. Stat label "Defense" vs coach "defence": now "Defence".
3. "+43% xp" (stats line) and Lantern "100 / 320 xp" vs "XP" elsewhere: now "XP".
4. Fall banner / recap "1 kills": now "1 kill" (2 places).
5. Raw long numbers (1234567 in HUD shards, HUD dust, shop header, forge wallet, backpack dust line) while the rest uses rmCompact: now rmCompact (identical below 10,000).
6. Nexus stall "1 items carried": now "1 item carried" (realm-world.js).

## Tests
- NEW game/tests/beta-c29-a17-copy-scan.test.js (browser, tier full; registered in test-tiers.json): before the fixes 10 FAILED (armor / Defense spelling), after: ALL PASSED. `node game/tests/run-all-tiers.test.js`: ALL PASSED.
- Neighbours run (port 9317): realm-backpack-8bit, gear-save-tolerance, lantern-polish: ALL PASSED.
- Test edits (same strictness, intended wording change): realm-backpack-8bit.test.js:49 /^Defense=/ -> /^Defence=/; gear-save-tolerance.test.js:133 "armor: empty" -> "armour: empty"; lantern-polish.test.js:41 "Heavy Armor" -> "Heavy Armour", :60 "320 xp" -> "320 XP".

## Not fixed / notes
- The fall banner uses deliberate double-space separators ("…  no 💎 lost", "  ·  "); the scan normalises only that string.
- Gear guide "No damage cap" sentence (crit, resist, pierce, shots/s) is above an age 8-12 reading level; wording is pinned by cyc25-coach-text, left for a design pass.
- Lantern says "Level 4", the Realm says "Lv 4" (different surfaces, left). Hub gift "N shards" is >= 2 always.
- Town backpack "Bow Triple" and Town / Isles strings were not harvested in this time box.
