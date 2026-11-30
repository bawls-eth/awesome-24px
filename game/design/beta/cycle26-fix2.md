# Cycle 26 fix 2 (S, Game Systems): Realm bag / combine / forge / storage items from the Fable beta

Branch `cyc26-fix2` (worktree cut from `claude/animal-crossing-game-7z3roh` at `6d613f6`), own server on 9116, browsers through `/tmp/bt.sh`.
Source: `cyc26-beta:game/design/beta/cycle26-beta-realm.md` (M2, M3, M4, m1, m3, m7, m8). Everything offline (blockDb, WebSockets closed,
`db.attempts() === 0`); no Firebase write; `game/firebase-config.js` and `game/net.js` untouched; no save key changed or removed (no new save key at all).

## What changed

| Item | Fix | Where |
|---|---|---|
| **M3** combine eats a level-gated Epic | `rmCombinePlan` takes `opts.canWearLater` (locked ONLY by the hero level, class OK). Such a piece ranks as a valuable survivor (stat first, as before): the cycle 25 "prefer a wearable piece within one rarity step" no longer beats it (that stays for class locks). If it survives it waits in the bag (`wear: 'later'`, the hint says "you can wear it at hero Lv 20, it waits in your backpack"); Equip shows by itself once the level is reached. Worn-slot rule kept: if the worn item would be spent, the trio is first rebuilt from unworn pieces (`eqKept`, the worn item stays worn); if that is impossible the combine is **blocked** (`blocked: 'wear'`, `later: 1`, or `'epic'` when the survivor is already Epic) and nothing is used: "Cannot combine yet: your equipped ... would be used, and the best of these 3 ... needs hero Lv 20 ... Nothing is used. Get one more ... or reach hero Lv 20." The beta scenario (Lv 12, worn Common T1 jerkin, Rare T5 cuirass, Epic T12 jerkin) now shows "Already Epic" on every row and `combine()` changes nothing. When the cycle 25 class-lock fallback still spends a higher-stat piece to keep the worn slot filled, the Sure? line names it `YOUR HIGHEST-STAT PIECE`. | `game/realm.js` `rmCombinePlan`, `combinable`, `_combineWearLater`, `combineText`, `combineNeedsConfirm` |
| **M4** salvage of the worn levelled weapon has no warning | New `forgeSpentInfo(uid)` / `lossText(uid)`: worn slot + every forged perk with its level + about what was spent (perk adds + levels 1 -> l, `MMGearForge.levelCost` / `levelCostTotal`). Salvage ask shows it as a 12 px alert line (`.rm-sal-loss`, `data-sal-loss`), e.g. "⚠ This is your EQUIPPED weapon: the slot is empty after it. Its 3 forged perks (Keen Lv 39, Blast Lv 38, Venom Lv 38) are lost: about 9.4M dust + 9.4M 💎 spent, not refunded." Sell's "Sure? Sell +N" shows the same line (`.rm-sell-loss`, gone with the 3 s ask). `sellNeedsConfirm` now also asks for any forged / levelled piece. | `game/realm.js`, CSS block at the end of `game/realm-ui.css` |
| **M2** storage blocked, no warning | Root cause: `mad-maze.js` `writeSave` swallowed the SecurityError and returned `undefined`; `_persist` treats anything but `false` as written, and with an unreadable storage it took the "page saves elsewhere" branch, so `saveOk` stayed true. Now `writeSave` returns `true` / `false`; `_persist` also marks not saved when `rmStorageBlocked()` (window.localStorage getter or getItem throws; no localStorage at all is NOT blocked); `start()` sets `saveOk = false` and shows the ID-65 chip from the first second; the in-play notice reads "Storage blocked: progress is not saved" (was "Storage full"). | `game/games/mad-maze/mad-maze.js` `writeSave`, `game/realm.js` `rmStorageBlocked`, `_persist`, `start` |
| **m3** text under 12 px | Shop / bag rarity word `.rar`, perk lines `.rm-afx` (inline 11 -> 12 px) / `.rm-afx-i`, the coach at <= 260 px wide: 12 px. Also on touch devices the weapon compare line opens only by long-press (`li.cmp-on`, as the backpack-compare test designs it): a tap's `:hover` / `:focus-within` showed it between press and release at 195 wide and pushed Sell away from the finger (a real tap landed on the compare line; found by the new test). | end of `game/realm-ui.css`, `game/realm.js` `_affixHtml` |
| **m7** levels that buy nothing are sold silently | `forgeLevelOptions` adds `noGain` / `limit`: the hero's full stat block (`_calcStats` with the item worn) before and after the level; identical = no real stat. Weapon line: "... · no visible change: at its limit (crit 100%)"; Level up button "... · no visible change: at its limit" (+ `data-no-gain`); the confirm step: "⚠ No visible change: crit 100% is already reached. This level costs ... and adds nothing now." Still purchasable (no rule change). Limits named: crit 100%, status chance 100%, pierce 3, resist 40%, regen ceiling, else "its limit". Armour keeps its cycle 25 line and gets the same confirm warning. | `game/realm.js` `_statSigWith`, `forgeLevelOptions`, `_forgeDom` |
| **m8** wallet cut silently | `RM_WALLET_MAX` (9 999 999, same value); `_walletClip()` runs before every write: clips shards / dust and shows "Wallet full (9,999,999 max): 16 💎 did not fit" (once per 20 s; `walletClips`, `lastWalletClip`). | `game/realm.js` |
| cache-bust | `realm.js?v=20261130c26d` (Town), `realm-ui.css?v=20261130c26d` (Town + Mad Maze) | `game/index.html`, `game/games/mad-maze/index.html` |

## m1: reloading mid-run heals and returns the hero to spawn (report only, not changed)

Structural, so I read it as intended: the save (`pixeltown-save-v1` `realm`) holds progression only (level, XP, items, wallet, kills); a page load always
starts a new run, and `_beginRun()` (`realm.js`, about line 3051) puts the hero in the middle at full HP, the same as "Restart run" and "Try again".
There is no `pos` / `hp` key and nothing in the code or design notes that tries to keep run state across a reload. It is a free escape + heal
(the beta tester's point); making it a rule would need a design decision (e.g. save run HP with a timestamp), not a bug fix. Left for D.

## Tests

New:
- `game/tests/cyc26-fix2-gear.test.js` (node, 28 checks): the beta tester's exact M3 scenario from all three rows (save byte-identical, Epic kept), the 4th-piece cases (survivor in bag, worn kept, `eqKept`), Equip allowed at Lv 20, `wear 'later'` beats a wearable lower piece, the loud Sure? line, junk still one tap; M4 loss text / costs / Sell confirm; M2 `_persist` with a throwing storage (vm sandbox: `window.localStorage` getter throws); m7 Keen Lv 39 -> 40 `noGain` + "crit 100%", a Blast level not flagged; m8 clip + note. **Before the fix** (`REALM_SRC=` the `6d613f6` realm.js): 13 FAIL, then a TypeError on the missing `lossText`.
- `game/tests/cyc26-fix2-realm.test.js` (browser, 1280x720 and 195x422 touch, 32 checks): M2 with the `throwingStorage` helper (chip visible from the start, `saveOk` false, a real `_persist` counts the fail); m3 fonts; m7 button / line / confirm; M4 Salvage line (12 px, inside the screen, Confirm salvage 44 px and reached by elementFromPoint), Cancel keeps the levels, Sell Sure? line by a real tap at 195; 0 page errors; `db.attempts() === 0`. ALL PASSED (run alone).

Intentionally changed test (same strictness):
- `game/tests/cyc25-combine-keep.test.js` section B, first case: "level-gated T12 Rare wand + worn Common wand + Common wand: a WEARABLE wand survives and is worn" became "... blocked (the T12 wand is never spent, the worn wand stays worn, the save is byte-identical; the hint names the T12 wand and Lv 20)". Reason: this is exactly the M3 behaviour the owner asked to change (the cycle 25 rule spent the level-gated best). The class-lock case of section B (robe wearer, heavy cuirass) is unchanged and still passes.

Results on this branch (each run once with BASE on 9116; see the list at the end of this file for the second batch):
- node: cyc26-fix2-gear 28/28, cyc25-combine-keep 47/47, cyc25-gear 36/36, cyc24-combine-epic 28/28, cyc25-econ 21/21, cyc24-forge-levels 47/47, cyc25-armor-levels 66/66, shared-mm-gear-forge 31/31, cyc25-power-scale 28/28, cyc19-forge-stack passed.
- browser: cyc26-fix2-realm ALL PASSED, cyc25-realm-forge-ui, cyc25-realm-gear, cyc24-realm-forge-levels, cyc24-realm-combine-epic, beta-g02-combine, backpack-compare: ALL PASSED.

## Not done / notes

- The T-tier badge in a bag row (`.rm-tier`, inline 11 px bold) is still 11 px: not in the beta list and it sits in a tight name line; the a11y sweep is the judge.
- M5 balance (enemy HP scaling vs forge damage, the threat ratio counting Keen past 100% crit) is D's: `noGain` levels could be left out of the threat ratio, not done here.
- `forgeSpentInfo` costs are "about": the add cost is taken at the item's CURRENT rarity (a piece forged at Rare and later combined to Epic paid a little less).

### Second batch (browser, BASE on 9116, one at a time through /tmp/bt.sh)

- cyc14-s-systems (ID-65 chips), beta-s10-storage-throws, realm-backpack-8bit, gear-forge-ui, cyc19-realm-forge-stack, cyc15-ui, cyc12-s-shop-pin: ALL PASSED.
- a11y-viewport-sweep: first run (in the batch) lost its browser at the end ("Target page, context or browser has been closed", 4 `stalk` contexts: machine load);
  re-run alone: 155 PASS, 2 FAIL, both the same item: `[lantern] #stash > button.slot 26x48 "Stash slot 1 empty" @ 195x422`. `lantern.html` loads none of
  the files this branch changes (no realm.js / realm-ui.css / mad-maze.js / mad-maze.css; `git diff 6d613f6 --stat` lists only realm / mad-maze files), so this
  offender is not from this branch; every Realm / Mad Maze page of the sweep passed. Left for U (Lantern stash grid at 195 wide).
