# Cycle 21 S (Game Systems): stale-tab forge perks, ID-64 dash build B

Branch `cyc21-systems` from f95c1d8 (integration tip = origin/master). Not pushed. Static server port 9105 (this worktree).
Firebase never touched: every browser test runs offline (blockDb, every WebSocket closed) and asserts `db.attempts() === 0`. `firebase-config.js` and
`net.js` untouched. No existing test, threshold or balance constant edited. Saves: additive optional keys only; soulbound / T11+ rules and world seeds unchanged.

## 1. Stale-tab forge perks (`fx`)

**The hole.** A tab still running pre-cycle-19 code cleans `realm` with a cleaner that does not know `fx` and writes `realm` back whole, so perks 2 and 3
vanish from storage. A modern tab that is still open already puts them back (cycle 19 rmMergeSave rule), but a tab opened AFTER the old write read the
stripped storage and lost them for good.

**Why not the GW gate.** The GW / G7 pattern ("ship a build that only KEEPS the key, create it one deploy later") only works before the key exists. `fx`
creation shipped in cycle 19 and is on origin/master (f95c1d8), so a gate now cannot protect perks that players already have. I used the
additive-key preservation style instead.

**Fix (`game/realm.js`).**
- Every page writes the Town save as `{ ...stored, realm }` (main.js `townLayerSave`, mad-maze.js `writeSave`), so any old writer keeps the other
  TOP-LEVEL keys. A modern tab now mirrors fx into a new top-level additive key `pixeltown-save-v1.realmFx`:
  `{ v: 1, m: { "<n>|<id>|<r>|<t>|<a>|<f.id>": { fx: [...], u? } } }`.
- The mirror exists only while some item has fx. A save without fx never gets the key and stays byte-identical. Once no item has fx, the key is
  removed.
- `rmFxKeepOf(sv)` / `rmFxRestore(sv, keep)` are pure helpers. A stripped item gets its fx back only when all of these match: uid, id, rarity, tier,
  affix seed, the first perk `f.id`, and the UR tag when both sides carry one. The fx is cleaned again with `rmCleanForgedX`, and an item that already
  has fx is never overwritten.
- Every deliberate change (forge add / replace, combine) gives the item a fresh uid and tag, so a stale mirror entry can never match a changed item.
- `rmReadStoredRealm()` (used by every resync / persist) and the RealmArena constructor restore from the mirror.
- After each successful page write, `rmWriteFxKeep()` rebuilds the mirror from storage. It rebuilds through the restore, so an old write in between
  does not erase it. It is wired by wrapping the page `onSave` in the constructor, so `_persist` is unchanged; `save-merge-fuzz` runs the real
  `_persist` source.
- Cache-bust: `game/index.html` now loads `realm.js?v=20261129c21s`.
- `pixeltown-save-v1.realm` itself is unchanged.

**Checks run (real results).**
- New node test `cyc21-fx-keep.test.js` (smoke): **27/27 ALL PASSED**. It covers:
  - the mirror round trip and the same-item rule (other uid, f.id, r, t, a or UR tag: no restore; a missing tag still restores);
  - a hostile mirror, and that inputs are never mutated;
  - rmMergeSave of stale memory with restored storage keeps perks 2 and 3;
  - a negative control: without the mirror, the perks ARE lost;
  - a fake-localStorage flow: modern write, then old write, then read keeps the perks;
  - no-fx saves are never touched, the mirror is removed when the last fx goes, and a corrupt save is left alone.

  **Before** (f95c1d8 realm.js): FAIL, `rmFxKeepOf is not defined`, exit 1.
- New browser two-tab test `cyc21-realm-fx-stale-tab.test.js` (full): **ALL PASSED (12 checks)**. It uses one context, so the tabs share storage:
  - tab A (this build) has f + 2 fx;
  - tab B writes the save the way an old page does (`{ ...stored, realm }` with fx stripped);
  - tab A resyncs, keeps the 3 perks and writes them back;
  - after a second old write, tab A closes and a fresh tab C reads all 3 perks on the same item, `_forgedListOf` counts 3, and C's first write
    restores storage;
  - a save without fx never gets `realmFx`;
  - 0 page errors, `db.attempts() === 0`.

  **Before**: 5 FAILs (no mirror; tab C reads `["swift"]` only).
- Kept green on this branch:
  - node: `cyc19-forge-stack` 39/39, `save-merge-fuzz` (5000 runs, 0 issues, 23/23), `save-hostile-fuzz` (see the r2 summary at the end);
  - browser: `gear-save-fixes`, `gear-save-fixes-2`, `gear-save-tolerance` and `cyc19-realm-forge-stack` ALL PASSED; for `save-compat-pages` and
    `save-race-tabs` see the results section at the end.
- **`saves.test.js` was NOT run.** test-tiers marks it `live`: it joins the real Town as an ADMIN bot through Firebase, and this cycle keeps Firebase
  blocked. It does not touch the realm code changed here.
- Screenshot: `img/cyc21-systems-fx-stale-tab-1280.jpg` (tab C). This is a save-path change with no UI, so I took no phone sizes for item 1.

## 2. ID-64 dash build B ("quick dash", cooldown x0.90)

**Changes (`game/realm.js`).**
- `RM_BUILD1 = { b: { cd: 0.9, dist: 1 } }`.
- `realm.build1` and `realm.build1Ask` follow the spec:
  - `rmCleanSave` keeps `build1` only when it is exactly `"a"` or `"b"`. It clamps `build1Ask` to 0..2; 0 or junk means absent, so an old save is
    byte-identical.
  - `rmMergeSave`: when both sides have `build1`, this tab's value wins; otherwise the one that exists is taken. `build1Ask` takes the max.
- `_abCd` follows the spec traps:
  1. The build multiplier is applied after `Math.min(ab.cd, cd)`, then `Math.max(1, …)`, then the existing 2.4 s guest floor.
  2. It also applies with no hero and with `?unlocks=0`.
  3. Slippery and B stack: 2.5 × 0.87 × 0.9 = 1.96 s, which the spec accepts.
  4. Duels ignore the build.
  6. The ring reads `abilityCd`, as the spec says.
- New `build1Mul()` (`?build1=0` is a kill switch) and `setBuild1('b')`, which writes at once through the cross-tab merge.

**Checks run (real results).**
- New node test `cyc21-id64-dash-build.test.js` (smoke): **27/27 ALL PASSED**. It loads the real `RealmArena.prototype` and checks:
  - default 3.00 / 2.50 s;
  - b 2.70 / 2.25 s, and trickster Lv 16 at 1.9575 s;
  - no hero and `?unlocks=0` still apply b;
  - a guest: 2.7 s, and Dash II + b is floored to 2.4 s;
  - a PvE host keeps b; a duel ignores it; `?build1=0`;
  - "a" and junk have no effect, and Nova is unchanged;
  - trap 1 with a mod over base (4.5 → 3 → 2.7);
  - the clean / merge / old-save rules, and that `setBuild1` accepts only "b".

  **Before**: 8 FAILs, then a crash (`build1Mul is not a function`).
- New browser test `cyc21-realm-dash-build.test.js` (full), at 1280x720, 390x844 and 195x422: **ALL PASSED (24 checks)**:
  - an old save: a real Q key press gives a 3.0 s cooldown and moves the hero;
  - `setBuild1('b')` writes `realm.build1` to the Town save;
  - the next real Q gives 2.7 s with the distance unchanged, and the choice survives a reload;
  - the Q button shows the countdown;
  - no horizontal scroll, 0 page errors, `db.attempts() === 0`.

  Screenshots: `img/cyc21-systems-dash-b-{1280,390,195}.jpg` (Q shows the "3" countdown, i.e. ceil(2.7)).
- `cyc14-design-id64-economy` ALL PASSED (the sim is unchanged and still reads realm.js).
- class-abilities-arena, class-unlocks-arena, realm-wire, arena-world-hooks, cyc15-design-coach-keys and beta-s10-storage-throws: see the results
  section at the end.

**Spec ambiguities and conflicts (not guessed, flagged).**
1. **No chooser UI shipped.** The spec's Lv 5 card (realm-world.js) and the Settings / hero-panel line were not built in this 40-minute box. The
   player cannot pick B yet. Only the data path (`setBuild1`, the keys, the cooldown) ships. `build1Ask` is cleaned and merged but nothing writes it
   yet.
2. **"Normal" cannot win the merge.** The spec's Settings line offers Normal / Quick / Long, but Normal = key absent. Under the merge rule "take
   whichever exists", a stored `"b"` always comes back over a cleared key, so going back to Normal is impossible as specified. `setBuild1` therefore
   refuses anything but "b". Normal needs its own stored value (for example `build1 = "n"`) or a timestamp. That is a spec decision for D / L.
3. **"a" is kept but has no effect.** The cleaner keeps it, as the spec's save rule says. The cooldown and distance stay default, because the task
   shipped B only. `setBuild1('a')` is refused.
4. **Old tabs strip both keys.** A pre-cycle-21 tab strips `build1` / `build1Ask`, the same hole as item 1. The cost is small (the choice is free to
   redo), but the card would show again. The `realmFx` mirror could be extended to carry them, but that is not done.
5. Spec test 6 (move the sim to read one `RM_BUILD1` table) was not done. The sim still models B as x0.90 by its own numbers.

## Unresolved
- The chooser UI (card + Settings line), the Normal / merge conflict, A, and mirroring `build1` against old tabs: all above.
- An old Town backup restored over a modern save brings its own `realm` without fx. The mirror then restores fx onto any item with the same uid,
  tier, seed and first perk, which is the intent.
- `saves.test.js` (live class) not run, see item 1.

## Regression run results (final code, port 9105, all through /tmp/bt.sh)
- **Browser, ALL PASSED (0 FAIL each):**
  - the new tests: cyc21-realm-fx-stale-tab, cyc21-realm-dash-build;
  - save tests: gear-save-fixes, gear-save-fixes-2, gear-save-tolerance, cyc19-realm-forge-stack, save-compat-pages, save-race-tabs;
  - ability tests: class-abilities-arena, class-unlocks-arena, realm-wire, arena-world-hooks, cyc15-design-coach-keys;
  - beta-s10-storage-throws.
- **Node, ALL PASSED:** cyc21-fx-keep 27/27, cyc21-id64-dash-build 27/27, cyc19-forge-stack 39/39, save-merge-fuzz (5000 runs, 0 issues, 23/23),
  save-hostile-fuzz, cyc14-design-id64-economy.
- **A real bug caught on the way.** The first version guarded the constructor read with `typeof localStorage`. That getter throws SecurityError when
  storage is blocked, so beta-s10-storage-throws failed 3 checks ("[realm] main canvas / root visible" and others). The read now goes only through
  `rmReadFxKeep()` (try/catch), and the test passes.
- **Not run:** `saves.test.js` and `realm-progress.test.js`. Both are `live` class (they join through Firebase), and Firebase stays blocked this cycle.
- **Not run:** the full `node game/tests/run-all.js` and the 4-shard stamp. Those are for the coordinator.
