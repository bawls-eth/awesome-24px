# Cycle 27 fix A (gear / backpack): F1 F2 F3 F4 F5 F7 F8 + B3-06

Source: `game/design/beta/cycle27-beta2-gear.md` and the gear/UI part of `cycle27-beta3-art-ui-combat.md`.
Everything ran offline (blockDb + closed WebSockets, `db.attempts() === 0` asserted), own server on port 9211. `firebase-config.js` and `net.js` untouched, save format unchanged (no new key).

## What changed

| Finding | Fix | Where |
|---|---|---|
| F1 (Major) hidden ticked pieces salvaged | `_bpHides(it)`: `_msPrune()` now also drops a uid whose type chip hides it, so the bar count (`_msTotals`), "Salvage N" and `salvageMany` only ever see visible ticked pieces. The chip handler prunes at once (ticks do not come back). | `game/realm.js` |
| F2 (Major) compare ignores perks / levels / affixes | `_wpnSummary().dps` is the real proxy: `_dpsWith(uid)` (= `_gearDps` of `_calcStats` with that weapon worn, the forge panel's Damage/s); with nothing worn `_gearDps(_calcStats({eqOverride:{weapon:0}}))`. The old base formula stays only as a fallback if stats cannot be computed. "same as equipped" now follows that real number. | `game/realm.js` |
| F3 guide text | Gear guide: "Perks level up to Lv 50 ... Armour perks level too: weapon perks add damage, armour perks add defence." Stale comment in `mm-gear-forge.js` fixed. | `game/shared/mm-gear-coach.js`, `mm-gear-forge.js` |
| F4 full pack auto-sells an untiered Epic upgrade | `_fullPackKeeps(id, gear, gt, rarity)`: an untiered Rare+ charm / ring that beats the best rarity held or worn in its slot waits on the ground ("Backpack full: make room for ..."). Common / Uncommon charms and equal-or-worse ones still sell (so a full pack does not fill up with junk). | `game/realm.js` |
| F8 combine: worn lower tier beats better unworn | Checked the real rule: the survivor is the highest STAT piece (sell value + forged perk levels, `rmCombineStat`), not the worn one. In the beta scenario the forged Keen Lv 9 T9 outranks the plain T12; **unequipping first changes nothing** (tested), so an "unequip first" hint would be false and was NOT added. Instead the Sure? line now explains: "The piece with the most stat (rarity, tier and forged perk levels) survives, so the lower-tier one outranks the higher tier." (only when a higher-tier piece is spent). | `game/realm.js` `combineSureText` |
| F5 affix text clipped at 1280 | The affix span has an inline `white-space:nowrap`; CSS now forces `white-space: normal !important; overflow-wrap:anywhere` on `.rm-afx-i` and lets `.rm-afx` / `.st` shrink (`min-width:0`) in every backpack row. | `game/realm-ui.css` |
| F7 + B3-06 coach tip over panels | The world gear-coach (`#rw-gear-coach`, body level, z-index 60) is now not drawn (class `gc-under`, display:none) while any realm panel (`#realm-overlay .rm-panel` or `[role=dialog]`: menu, pack, shop, board, hero ...) is open, via a MutationObserver on the overlay, and no new tip opens meanwhile (`gcBlocked()` returns `'panel'`). It is not marked seen and returns when every panel is closed. This also stops tips stacking over the pack at 195 wide (the forge's own tip is inside the pack). Tip stays 12px text and 44px buttons. | `game/games/mad-maze/realm-world.js` |

Cache-bust: `realm.js?v=20261130c27c` (game/index.html), `realm-ui.css?v=20261130c26x` (both pages; matches the `c26[b-z]` pin in `cyc26-modes`, no test regex edit). `main.js` untouched. `mad-maze/index.html` loads `realm.js` and `realm-world.js` without a tag (as before).

## Tests

New: `game/tests/cyc27-fixa-gear.test.js` (browser, tier full, registered in `test-tiers.json`). 16 checks failed on the old code (verified by checking out the old source files), all pass now: F1 (chip unticks, no resurrect, stale hidden uids never counted, Confirm takes exactly the visible ticked pieces), F2 (compare % equals the arena's own real-DPS change for 4 pairs including forged perks, a T12 Epic and a wand; the old code printed none / +34% vs +29% / -23% vs +2%), F4, F5, F8, F7 / B3-06 at 1280x720 and 195x422 (menu open: tip hidden and Close button on top; pack open: hidden; closed: tip back; 12px / 44px).
Extended: `game/tests/cyc25-coach-text.test.js` +2 checks (guide does not say armour perks do not level; says they level too). It passed 47/47 before and has no hard-pinned old sentence, so no existing pinned text had to be edited.

Test edits to existing tests: none other than that extension (no assertion was loosened).

Results (all with BASE=http://localhost:9211): cyc27-fixa-gear, backpack-compare, cyc27-multi-salvage, cyc27-quick-salvage, cyc25-coach-gear, cyc25-coach-text (49/49), cyc26-modes, a11y-viewport-sweep, cyc26-bag (37/37), cyc26-fix2-gear, cyc19..cyc25 forge/combine/gear/realm tests (12 files), all 17 gear-* tests: ALL PASSED. cyc26-realm-bag failed once under heavy machine load ("two tabs: tab C sees the cut storage (24) ... 40", a timing check) and passed twice on rerun. `node game/tests/run-all-tiers.test.js`: ALL PASSED.

## Open items / not done

- F6 (combine fodder turns shards into dust) is a balance decision, not touched. The stale comment above `combine()` (~line 5237) was not rewritten.
- B3-07 (pause menu focus trap), B3-08 (hero-picker tag 11px) not in this scope.
- F2 uses the single-target proxy (damage x rate x crit x venom); shot count / pattern differences between weapon styles are only reflected through what `_calcStats` includes, which is also what the forge panel shows. The "+N shots" delta line is unchanged.
- F4 rule is limited to untiered charms / rings (Rare+). Untiered weapons / armour do not exist in gear mode.
