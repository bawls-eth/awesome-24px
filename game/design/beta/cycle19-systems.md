# Cycle 19 S (Game Systems): forge perks stack, combine per item type

Owner request (verbatim): "Realm forge works but doesn't stack perks. Perks should stack also combine should be per type of item".
Branch `cyc19-systems` from 9b6c939. Not pushed. Port 9105 (worktree), 9438 (a11y sweep), 9106 (a `git archive` of 9b6c939 for the "before" runs).
Firebase was never touched: offline pages, blockDb, every WebSocket closed; every browser test reports `db.attempts() === 0`.
`firebase-config.js` and `net.js` are untouched. No test, threshold or balance constant was edited.

## What changed

### A. Forged perks stack (`game/shared/mm-gear-forge.js`, `game/realm.js`)
- **Item shape (additive).** `f` stays the first forged perk. A new optional array `fx` holds up to 2 more `{ id, v }`, so an item can have
  at most 3 perks (`MMGearForge.MAX_PERKS`). An item without `fx` is byte-identical to before. Old items with only `f` read as a 1-perk list.
- **New pure API.** All of these are deterministic, frozen, never mutate their input, and return null on hostile input:
  - `perks(item)`: the canonical list. Values are recomputed from the per-affix rule (`forgedValue`); the stored `v` is never trusted.
    Duplicates, unknown ids, rolled affixes and the signature are dropped.
  - `addOptions(item)`: every legal affix that is not rolled and not already forged. Cost is `costFor(t, r) x (k + 1)`, where k is the
    number of perks already forged. Returns `[]` at the cap.
  - `addPerk(item, id)`: appends the perk.
  - `replaceOptions(item, index)` / `replacePerk(item, index, id)`: swap ONE chosen perk at the base cost (the old reforge price). The
    other perks stay.
  - `reforge()` / `reforgeOptions()` are unchanged (the ?stack=0 path).
- **Stats.** `_forgedListOf(it, raw)` feeds every perk into `_affixInto`. With stacking on, `_calcStatsNow` already sends these through
  `MMGearStack.stack`, so the power cap, the hard caps (crit 50%, resist 40%, pierce 3) and D's soft curves apply to the summed list.
  The stats cache signature now includes `fx`.
- **UI.** The forge panel shows, in this order:
  1. "Reforge: add perk k+1 of 3 (exact value and cost; the cost grows with each perk)", with the same `forgePick` buttons as before.
     Already-forged perks read "· forged now" (disabled).
  2. "Forged perks (k of 3)", with one "⚒ <perk> · Replace…" button per perk. Replace lists the options at the base cost, then a confirm
     that says "Your other forged perks stay".
  3. "All 3 perk slots are forged. Replace one to change it." (only at the cap).
  4. Salvage, last.

  The confirm text for perk 1 is the old text, word for word. Perks 2 and 3 say "as perk n of 3 … Your other forged perks stay."
  - The backpack row lists every perk with "⚒ … (forged)".
  - The weapon compare line gets "⚒ perk · perk · perk".
  - With stacking on, the row and compare show the untrimmed perks, because the summed list is capped once. Before, an equipped wand
    whose forged Swift was counted in the stats did not show it.
- **Why Salvage moved to the end of the box (stacking on only).** After a confirm, the box grows, and the second tap of a fast
  double-tap must never land on Replace / Salvage. With the add list first, the finger lands on a pick, which is disabled when the
  player cannot afford it. That is the same place the old reforge list sat.
- **Saves.**
  - `rmCleanSave` keeps `fx` only next to a valid `f`. Each entry passes `rmCleanForged`, ids are distinct and differ from `f.id`, at
    most 2 are kept, and junk is dropped (`rmCleanForgedX`).
  - `rmMergeSave` carries storage's `fx` onto a copy that lost it, but only for the same item with the same `f.id`.
  - The combine survivor keeps `fx`. Salvage of other items and buy-back are unchanged. Salvage dust ignores perks, as before.
  - ?stack=0's old `reforge()` now keeps the other `fx` entries; it only drops one that would duplicate the new `f`. Before, it would
    have silently deleted paid perks.
- **New realm methods:** `forgeStackOn`, `forgePerks`, `forgeAddOptions`, `forgeReplaceOptions`, `forgeAdd`, `forgeReplace` and
  `_forgeCommit`. They use the same dust transaction as reforge: resync, price, a fresh uid and UR tag, write at once, undo on a failed
  write, and the MMStash renumber.

### B. Combine per type of item (`rmCombinePlan` in `realm.js`, pure, before `class RealmArena`)
- **Grouping.** Any 3 items of the same slot type (weapon / armor / charm / ring), the same rarity and the same tier (0 when untiered)
  fuse into one item of the next rarity. Inert items and Epic never combine.
- **Survivor.** The equipped item of the group, if any, else the tapped one. It keeps its own id / t / a / sig / f / fx / slot and gets
  a fresh uid and tag (review F4, unchanged).
- **Spent items.** Unequipped first, then those with fewer forged perks, then backpack order.
- **UI.** The button keeps its old short text ("Combine 3→Rare"). Under the row, a 12 px hint and the button's aria-label both say
  "Combine 3 Uncommon weapons → Rare: keeps T5 Flurry, uses T5 Spark Wand + T5 Hammer Throw".
- **195 px.** Combine now gets a full-width row below 260 px. Before, at 195 px, it covered the rarity text in its 2-column cell
  (screenshot `cyc19-systems-combine-195.jpg`).
- **Cache-bust.** `realm-ui.css` and Town `realm.js` are now 20261128c19s.

### C. ?stack=0
?stack=0 restores the old behaviour:
- one forged perk, replace-only reforge, and the old forge panel and texts;
- identical-item combine with no hint;
- `fx` ignored in the stats and in display.

`forgePerks` / `forgeAddOptions` return null. `fx` stays in the save, and the old reforge keeps it (see above).

## Checks actually run (real results)
- **New node test `cyc19-forge-stack.test.js` (smoke): 39/39.** It covers:
  - forge maths: up to 3 perks, distinct perks, cost x2 / x3, replace-one, the cap, hostile fx, an old item with only f, the signature
    never offered, and salvage unchanged;
  - `rmCleanSave` / `rmMergeSave` with fx and hostile values, and an old save byte-identical;
  - `rmCombinePlan` per type vs identical, survivor, spend order, same tier, Epic and junk;
  - the economy numbers below.

  **Before:** it fails on 9b6c939 (FAIL "module: MAX_PERKS…", then `F.perks is not a function`, exit 1).
- **New browser test `cyc19-realm-forge-stack.test.js` (full), at 1280x720, 390x844 and 195x422: ALL PASSED.** It:
  - forges perk 2 and perk 3 through the real buttons, charged base x2 then x3 exactly;
  - checks the cap text, then replaces one perk (the others stay, base cost);
  - checks the row shows 3 forged perks, the compare line lists them, and splash goes up;
  - combines T5 Spark Wand + Flurry Fists + Hammer Throw (Uncommon) into a Rare Flurry Fists, and checks the hint text;
  - checks fx survives a reload;
  - checks every forge / combine target is >= 44 px and text >= 12 px, with no horizontal scroll;
  - checks ?stack=0 (old forge text, no mixed combine, fx ignored in stats, the old reforge keeps fx);
  - checks 0 DB attempts and no page errors.

  **Before:** on 9b6c939 (port 9106) it reports 10 FAILs, then crashes.
- **Existing tests, green on this branch:**
  - shared-mm-gear 62, -affix 43, -sets 31, -forge 31/31, -drops 75, -soulbound 23;
  - cyc17-gear-stack 25/25, gear-balance-sim (ALL PASSED, 158 gated rows), class-weapon-sim 9, cyc3-economy-tuning, save-merge-fuzz
    (5000 runs, 0 issues, 23/23);
  - gear-forge-ui, cyc4-forge-hint, gear-dust-txn, gear-save-fixes, gear-save-fixes-2, gear-stats-pipeline, cyc17-realm-gear-stack,
    realm-shop-death, beta-g02-combine, cyc9-shop-reliability, saves: ALL PASSED;
  - save-compat-pages: ALL PASSED. a11y-viewport-sweep on its own server (port 9438): ALL PASSED. (The first attempt ran both under
    one 590 s timeout and was killed by the timeout, not by a failure. Each was then run alone and passed.)
- **beta-g03-sell-guard is timing-sensitive on both trees.**
  - On this branch: 6 of 8 runs ALL PASSED. One run failed 3c (Salvage awake 340 ms after the confirm; the 400 ms arm leaves only a
    few ms of margin under load). One failed check 4 (vendor double-tap Buy, a code path this branch does not touch).
  - On base 9b6c939: 1 FAIL [4] and 1 FAIL [3f] in 5 runs, on the same checks.
  - During development, one layout I tried (Replace buttons first) made [3f] fail deterministically, so I changed the order (see A).
    The test itself was not edited.
- **Edits to existing tests: none.**

## Economy (from `cyc19-forge-stack.test.js`, 2000 seeds each)
**Items consumed per Epic** are unchanged: 3 Rares, which is 9 Uncommons or 27 Commons. Only matching gets easier.

Bags opened until the first Epic (arena drops, `rollRarity`, the 7 base items, greedy combine, nothing sold):

| Wave | Before (identical items), mean / median | After (per type), mean / median | Ratio after / before |
|---|---|---|---|
| 2 | 56.8 / 57 | 29.9 / 30 | 0.53 |
| 8 | 30.8 / 31 | 17.3 / 17 | 0.56 |

The guard fails the test if per-type makes the first Epic more than 4x cheaper. **Flag for D:** about 1.8x faster to the first Epic. It
is not trivial, but it is a real speed-up. Epic charm / ring shard and XP bonuses come sooner. No constant was changed.

**Forge cost vs value** (`MMGearForge.INCOME`: 4.74 dust and 9.75 shards per Godlands kill):

| Item | Perk 1 (base) | Perks 2 + 3 together | Godlands kills for perks 2 + 3 | Mean extra weapon power product from perks 2-3 | Seeds where 3 perks reach the power cap |
|---|---|---|---|---|---|
| T9 Rare | 80 dust + 75 shards | 400 dust + 375 shards | ~85 | +0.0195 | 200/200 |
| T12 Epic | 150 dust + 150 shards | 750 dust + 750 shards | ~159 | +0.0228 | 200/200 |

- No seed passes the power cap, crit 50% or pierce 3.
- **Flag for D / owner:** the weapon power cap (headroom 0, cycle 17) binds as soon as the second perk is a power affix. Extra power
  perks (keen / swift / venom / blast) then add almost nothing. Most of the value of perks 2 and 3 comes from reach / leech / pierce
  on weapons and from the armour perks (vital / ward / fleet / resist / mend, under D's soft curves).
- The forge panel does not yet warn "power at cap" on a power perk. The knob is `MMGearStack.HEADROOM`, the owner's call from cycle 17.

## Screenshots
`game/design/beta/img/cyc19-systems-forge-{1280,390,195}.jpg` (the forge at 3 perks) and `cyc19-systems-combine-{1280,390,195}.jpg`
(the per-type hint), all written by the new browser test.

## Unresolved
- **Old cached tabs strip fx.** A tab still running an older realm.js strips `fx` when it writes (rmCleanSave drops unknown keys), as
  it did for `f` before the GW gate. A two-tab player with one stale tab could lose perks 2 and 3. A one-deploy gate like GW (keep fx
  first, create it a deploy later) would close this. It needs a coordinator decision.
- **Power perks over the cap add ~0.** There is no in-panel warning yet (see Economy).
- **Hostile save edge case.** If `f` is illegal for the item (a rolled id) but `fx` is legal, the stats count nothing forged.
  `MMGearForge.perks` would list the fx ones. This is safe (it counts less), not unified.
- Locked other-family weapons (the Hammer for a bruiser) can now be spent or kept in a per-type combine. The survivor keeps its own id,
  so tapping a locked one makes a locked Rare.
- The Town page loads realm.js without mm-gear-stack, so `RM_STACK_ON` is false there and the old rules apply in the Town's Realm
  backpack.
