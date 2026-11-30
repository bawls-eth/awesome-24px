# Cycle 27 beta 2: the Realm gear power user (backpack, shop, forge, combine, salvage, saves)

Tester only: no game file was changed. Everything ran OFFLINE (`blockDb` + every WebSocket closed + Town/hub stubbed, `?test=1&offline=1&mode=world`),
own static server on port 9202, browsers only through `/tmp/bt.sh`. No Firebase write, no chat, `firebase-config.js` and `net.js` untouched.
Scripts: `game/design/beta/tools/cyc27-beta2-*.js` (observation scripts, they print JSON lines). Screenshots: `game/design/beta/img/cyc27-beta2-*.jpg` (q70).
Run any of them: `BASE=http://localhost:9202/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-beta2-<name>.js`.

## Verdict in five lines

1. The money and item bookkeeping is solid: about 6000 random API operations (buy, sell, combine, salvage, multi-salvage, forge add / level / replace, equip) plus two-tab races, reload, blocked storage and a backup round trip produced **no lost or duplicated item, no wrong charge, no NaN, no page error**.
2. **Major**: multi-select salvage keeps ticked pieces that a type chip (Weapon / Armour / Charm / Ring) later hides; they still count and are salvaged although nothing visible is ticked (F1).
3. **Major**: the backpack row compare ("+x% damage/s", "same as equipped") ignores forged perks, perk levels and affixes: a weapon worth +114% real DPS reads "same as equipped" (F2).
4. The power curve is sound (strictly improving with every perk level, forge panel numbers matched the real arena stats in 850 of 850 level-ups, no `-DPS` step); the only economic oddity is a mild shards-to-dust bypass through combine fodder (F6).
5. Four Minors: a wrong Gear-guide sentence (armour perks DO level), full-pack auto-sell of an untiered Epic upgrade, clipped affix text at 1280, stacked coach tips covering the pack at 195 wide.

## What I ran (and what I could not)

| Area | How | Script |
|---|---|---|
| Economy, prices, buy/sell round trip, all 3 rarities | API, 36 stock rows (ranger) | `econ.js` |
| Salvage dust per tier/rarity, forge cost table | API | `dust.js` |
| Invariant fuzz, 6000 ops, T7..T12 items, 4 runs | API through real `arena` methods, checks after every op (uids unique, nextUid, eq refs, NaN, negative, pack <= 60, dust/shard deltas = shown cost) | `fuzz.js` |
| 60-slot pack, chips, sort, scroll, multi-select, Quick salvage, double-clicks | real Playwright clicks / taps at 1280x720, 390x844 (touch), 195x422 | `ui.js`, `flows.js`, `rapid.js` |
| Full-card layout (every row, text < 12 px, targets < 44 px, horizontal overflow) | forge open, select mode, at 3 sizes | `layout.js` |
| Combine plans (rare + 2 junk, Epic trios, worn slot, class-locked, level-gated, forged survivor) | API | `combine.js` |
| Rarity stat steps, stack DPS 0..Lv 40 | API + `_calcStats` | `rar.js` |
| Panel numbers vs real stats | 850 real `forgeLevelUp` calls, predicted dps / defence / `noGain` vs recomputed | `numbers.js` |
| Row compare vs real stats | 552 weapon pairs + clean cases | `compare.js`, `compare2.js`, `compare3.js` |
| All 14 classes: shop stock, buy, equip every item, icons, NaN scan | API + DOM | `classes.js`, `icons.js` |
| Two tabs (same storage), uid reuse, reload, blocked storage, unknown newer-build items | 2 pages in one context | `tabs.js` |
| Backup export -> wipe -> import, hostile import, reload | `MMBackup` in page | `backup.js` |
| Armour perk levels vs Gear guide text | API + UI | `armlv.js` |
| Shards -> dust through combine fodder | API | `faucet.js` |

**Not tested / limits**: a stale tab running genuinely OLD code (no old build available; I only checked that a newer-build `wpn_` item survives a save and that unknown top-level save keys are dropped by `rmCleanSave`, F9 note); real loot drops in a live fight (I called `collectItem` directly); real touch long-press on the compare line (hover only); sound; the Nexus vendor stall and Town gate; non-ranger classes in the forge UI (they were covered through the shop / equip / combine API and the NaN scan, not by clicking every forge panel); a 100-combine run through the real UI (the 24 combines the UI hammer allowed were checked; 482 combines ran through the API in the fuzz); all-Epic and everything-equipped states were covered only by the combine battery and the fuzz, not screenshotted. Machine load made some image decodes slow (icons) but nothing was broken after a 1-3 s wait.

## Findings

### F1 (Major) Multi-select salvage salvages pieces hidden by a type chip

- **Repro** (1280, 390 and 195 all the same): seed a ranger with a 60-piece pack (mixed weapons / armour / charms / rings, T1..T12, `ui.js`). Open the pack, tap "☑ Select several to salvage", tap the **Weapon** chip, tap "Tick all unworn" (15 weapons, 205 dust), tap the **Charm** chip. Tap "Salvage 15 for 205 dust", wait for the Confirm to wake, tap Confirm.
- **Expected**: either the selection follows the filter (hidden pieces unticked) or the Sure? step says some ticked pieces are out of view.
- **Actual**: the bar still says "15 selected · 205 dust", **no visible row is ticked** (the 15 weapons are hidden), the Sure? text names only the count, and 15 pieces (60 -> 45 items, dust 400 -> 605) leave the pack. Items sold were never shown in the list the player was looking at.
- **Evidence**: `cyc27-beta2-ui.js` lines `ms-filter-hidden-selected` and `ms-result` ("removedWhileFilterWasCharm":15); screenshot `img/cyc27-beta2-ui-ms-hidden-390.jpg` (Charm chip lit, 15 selected, no tick on screen).
- **Fix**: in `game/realm.js` `_msPrune()` (about line 5636) also drop a uid whose `_bpTypeOf(item)` is hidden by `this._bpType` (the `_bpBest`/`_bpType` view), or clear `_msSel` of hidden uids in the chip handler `_bindBpView()` (about line 6188). Alternatively write "(N not shown)" in `.rm-ms-count` and the Sure? line. A node test next to `cyc27` multi-select tests should pin it.

### F2 (Major) Row compare line ignores forged perks, perk levels and affixes

- **Repro**: world mode ranger Lv 40, pack: worn Rare T9 Triple Shot (affix 1, plain) and a second identical Rare T9 Triple Shot carrying forged Keen Lv 20 + Venom Lv 20 + Reach Lv 10. Open the backpack (B), hover (desktop) or long-press (touch) the second row.
- **Expected**: the compare line reflects the real change when worn (the forge panel itself says +x% Damage/s from the real stats).
- **Actual**: the line reads **"same as equipped"** (`weaponCompare(2).deltas` is empty). Equipping it really takes DPS 40.92 -> 87.68 (+114%, crit 0% -> 74%, status chance 0 -> 100%). A different-affix copy also reads "same as equipped" (real +1%), and a T12 Epic reads "+34% damage/s" when the real change is +40%. In a 552-pair sweep of mixed bows/wands the sign even flipped (line "-47% damage/s", real +50%) when one side was a classic wand (the compare uses a different formula from `_gearDps`).
- **Evidence**: `cyc27-beta2-compare2.js` (`row2`, `row4`), `compare3.js` ("same as equipped" text), `compare.js` (`wrongSign` list); screenshot `img/cyc27-beta2-compare-hover.jpg` (compare bar shows the 3 forged perks, then the verdict is "same as equipped").
- **Fix**: `game/realm.js` `_wpnSummary()` (line 6420) builds dps from base damage x shots x rate only. For the percentage use the same proxy the forge uses: `_dpsWith(uid, null)` vs the worn one (already pure and restores the save), or label the line "base damage/s". Also make "same as equipped" depend on that real number, not on an empty delta list.

### F3 (Minor) Gear guide says "Armour perks do not level" (they do)

- **Repro**: ☰ Menu > Gear guide > "Perk levels". Then open the forge on any T7+ armour with a perk (`armlv.js`: Light T9 Rare, Resist).
- **Expected**: the guide matches the game. **Actual**: guide: "A weapon perk levels up to Lv 50 ... Armour perks do not level." The forge shows "Lv 1/50 -> Lv 2: Resist +18.9% status, resist 30.5% -> 38.9%, 100 dust + 94 shards, Level up Resist". The code comment `realm.js:5516` says "cycle 25: armour perks level too"; `mm-gear-forge.js:108` still says "Armour perks never level".
- **Evidence**: `armlv.js` output, `img/cyc27-beta2-armour-forge.jpg`.
- **Fix**: `game/shared/mm-gear-coach.js` line 46 (drop the last sentence or say "Armour perks level too; weapon perks add damage, armour perks add defence"); update the stale comment in `mm-gear-forge.js:108`; the `cyc25-coach-text` test pins the string.

### F4 (Minor) A full pack auto-sells an untiered Epic / Rare that would be an upgrade

- **Repro**: pack at 60 / 60, wear a Common Hearty Charm, let an Epic Hearty Charm drop (or call `arena.collectItem('heartcharm', 3)`).
- **Expected** (the tiered rule, G-04): an upgrade waits on the ground ("Backpack full: make room for ...").
- **Actual**: charms / rings (no tier) always sell: `lastFullSale = {id:'heartcharm', r:3, t:0, shards:30}`; an Epic charm is gone for 30 shards. Tiered upgrades wait (checked: T12 waits, T3 sells).
- **Evidence**: `flows.js` `loot-full` lines (`charm: true, charmSale: shards 30`).
- **Fix**: `game/realm.js` `_fullPackKeeps()` (about line 4331) also keep an untiered drop whose rarity is higher than the best rarity held in that slot, or always keep Epic.

### F5 (Minor) Affix / forged-perk text is clipped at the right edge of the 1280 backpack row

- **Repro**: 1280x720, open the pack (B), look at a Rare T9 weapon with affixes and forged perks (second row in the screenshot).
- **Actual**: "Leech 2.1% of damage as HP" and "Keen +74% crit (forged, Lv 20/50)", "Venom +100.8% status chan...", "Reach +52.4% range (forge..." are cut by the card edge (right column of the row grid). I only looked at this row at 1280 (the 390 / 195 rows I viewed were charms with one short affix), so the narrow sizes are unchecked for long affix lines.
- **Evidence**: `img/cyc27-beta2-compare-hover.jpg`.
- **Fix**: `game/realm-ui.css` row grid for `#realm-bp-list li .af` (affix column): allow `min-width:0; overflow-wrap:anywhere` or give the column a wrap width.

### F6 (Minor, balance) Combine fodder turns shop shards into dust at 1.3 to 3.4 shards per dust

- **Repro** (`faucet.js`, API): own a T12 Common bow, buy Common bows (24 each) and combine up the ladder to Epic, then Salvage.
- **Numbers**: T7 Common 8 dust -> Epic 50 (144 shards, 3.4 shards/dust); T9 10 -> 64 (2.7); T12 13 -> 85 (2.0); T12 **Rare** 49 -> Epic 85 for just 2 junk commons = 48 shards (1.3 shards per dust). Junk (T1-6) salvages for 0 dust alone, so this is the only way to get dust from it.
- **Why it matters**: cycle 26 called dust "the real wall". It is bounded (every T7+ base must drop, the pack caps at 60, shards are finite), so it is NOT an infinite loop, and combine/sell never create currency (checked in the fuzz). But a dust-starved player can now buy dust at about 2 shards each. If that is not intended, salvage dust could ignore rarity bumps made by combine, or the Common step could cost fodder from the same tier band.
- Related: a Rare -> Epic combine adds only about +10 to +14% base stat (T9 weapon +2.1 -> +2.4, T12 armour 85 -> 95 HP, T5 armour +26 -> +29 HP) while the tip says "Epic gear has bonus stats"; fine, but the old comment above `combine()` (`realm.js` ~5237, "+50%..+80% of the stat") is stale.
- **Power curve** (T12 Epic bow, 3 perks, `rar.js`): base 54.9 -> +Swift 60.5 -> +Venom 63.8 DPS; all perks Lv2 69.2, Lv5 84.4, Lv10 109.7, Lv20 145.5 (about 90k dust), Lv30 170 (about 970k dust), Lv40 193 (about 9M dust). Strictly improving, diminishing, cost-gated: sensible. A Lv 50 perk needs 5.6M to 42M dust and was not reachable (a seeded dust of 1e8 loaded as about 1e7: the save clamps dust).

### F7 (Minor) Several coach tips can stack and cover the pack on small screens

- **Repro**: fresh `gc` (no tips seen), open the pack at 195x422, tap "Select several to salvage"; at 1280 open the forge on a weapon.
- **Actual**: the world coach tip ("Combine 3 of a kind" / "Epic gear has bonus stats") floats over the top of the pack card and covers the Sort and select bar; at 195x422 it takes about a third of the screen, and the forge's own tip ("Add up to 3 perks...") shows at the same time (two tips, four dismiss buttons, `img/cyc27-beta2-layout-forge-1280.jpg`). Each is dismissible and 44 px high, so not a blocker.
- **Fix**: show at most one tip at a time, and not while the pack/forge is open (`gearCoachCtx` / world coach in `realm-world.js`).

### F8 (Minor) A worn lower-tier piece "wins" the combine over a better unworn one

- **Repro** (`combine.js` scenario E): worn forged Rare T9 bow + plain Rare T12 bow + Common bow, tap Combine.
- **Actual**: the worn T9 survives (Epic T9), the soulbound T12 (your best tier) is spent; the Sure? line does say "soulbound / your best tier", but the player is not told that unequipping the T9 first would keep the T12. Equipped-slot protection is correct; the text could add "Unequip it first to keep the higher piece". `combineSureText()` (`realm.js` ~5232).

### F9 (Info) What held up, and notes

- Prices: Common 24, Uncommon 56, **Rare 96**; every row sells back for 12.5 to 26% of its price (max ratio 0.26): no buy-and-sell profit. Shop at 60 / 60: "Your backpack is full: sell or combine something first.", Buy tap bought nothing (1280 and 390).
- Sell guards: real dblclick on Quick salvage opens Sure? only; real dblclick on Confirm salvage salvages ONE piece; dblclick on "Salvage N" in multi-select does not confirm; worn pieces cannot be ticked (no tick button), `salvageMany` skips worn ones; dblclick on Combine with two trios combines once; a 40-click Sell hammer at 10 ms sold 2-3 pieces (arm delay works).
- Combine: Epic is never consumed (all-Epic trio and Epic + 2 commons blocked with "Already Epic"), a gated survivor waits in the pack, a class-locked trio can still combine (wear "none"), worn T1 + unwearable T9 -> `blocked: wear`, the worn slot is never left empty.
- Save: two tabs selling the same uid credited once; two tabs forging with 300 dust each paid correctly (80 + 80, 140 left, no free dust); a stale tab equipping a salvaged piece got `false`; reload showed identical state in both tabs; with `Storage.setItem` throwing, Sell stays in memory, forge refuses ("nothing was charged") and the "Not saved" warning chip shows; a newer-build `wpn_` item survives a save; an unknown top-level save key is dropped by `rmCleanSave` (a build that adds keys loses them if an older tab writes: expected for a whitelist, but worth knowing for "additive keys").
- Backup: 60 forged / levelled items round-trip byte-identical (items, eq, dust, shards, nextUid, `gc`). A hand-edited bundle (dust -50, shards 1e30, duplicate uid, level 9999, rarity 9) imports, and the game cleans it on load (dust 0, shards 9,999,999, duplicate and bad-rarity items removed, perk level clamped).
- Forge panel numbers: predicted Damage/s, armour HP/guard/resist and the `noGain` ("no visible change") flag matched the real recomputed stats in 850 of 850 level-ups (40 random T7-T12 weapons and armour of all families, all rarities); no step lowered DPS.
- Layout: no text under 12 px and no target under 44 px in pack, select mode and forge at 1280x720, 390x844, 195x422 (checked over the whole scrolled card, not only the first screen); one 6 px horizontal scroll in the forge panel at 195 wide (card scrollWidth 173 vs 167). Icons: all 14 classes showed an `<img>` for every shop row and no glyph fallback (a first read showed "broken" images under machine load; they decoded within 1 to 3 s). No page error in any run.
