# Cycle 22 S (Game Systems): ID-64 Dash chooser, cyc9-lead-pool-shapes [C] flake

Branch `cyc22-systems` from 521d10b (integration tip). Not pushed. Static server port 9105 (this worktree); the "before" runs used a copy of the tree with
the 521d10b versions of the three changed runtime files, served on port 9106. Firebase was never touched. Every browser run was offline (blockDb, every
WebSocket closed) and asserted `db.attempts() === 0`. `firebase-config.js` and `net.js` are untouched. No existing test was edited.

## 1. ID-64 build B chooser

**The save rules (`game/realm.js`, additive only).**
- **Normal is now stored.** `realm.build1 = "n"` means Normal was chosen on purpose. The cleaner keeps `"a"`, `"b"` and `"n"`. A save with no
  build1 (every old save) still means Normal, byte for byte as before.
- **Choices are stamped.** `realm.build1T` is kept only next to a build1. `setBuild1` sets it to `max(Date.now(), last + 1)`, so a tab's next
  stamp is always higher than its last one.
- **The merge keeps the newest choice.** `rmMergeSave` takes whichever side has the higher stamp. On a tie, or when neither side has a stamp (a
  cycle-21 `"b"`), this tab wins, which is the cycle 21 rule. So a tab holding an older `"b"` can no longer bring `"b"` back over Normal.
- **The choice has its own mirror: `pixeltown-save-v1.realmB1 = { v: 1, b?, t?, k? }`.**
  - It is a top-level key next to `realmFx`, not a field inside `realmFx`. I deviated from the brief here on purpose.
  - A cycle-21 tab rebuilds `realmFx` from its own fields on every write, and deletes it when no item has fx. So a field added inside `realmFx`
    would be wiped by exactly the tab it must survive.
  - It uses the same write hook (`rmWriteFxKeep`, after each page write) and the same read paths (`rmReadStoredRealm`, the constructor).
  - The mirror wins only over a missing choice or an older stamp. `build1Ask` takes the max.
  - It is written only once a choice or a "Decide later" exists, so an old save never gets the key.
- **New arena methods.**
  - `setBuild1('b' | 'n')`. `'a'` and junk are still refused.
  - `build1Later()` adds 1 to `build1Ask`, capped at 2.
  - `build1Cds()` gives the real Normal and Quick cooldowns for this hero (3.0 / 2.7, or 2.5 / 2.25 with Dash II).

**The card (`game/games/mad-maze/realm-world.js`, world page).**
- **When it appears.**
  - It is queued by a level-up to Lv 5 or higher when there is no build1, `build1Ask < 2` and the player is not in a team room.
  - It waits 2.2 s, so the Level banner is gone first.
  - It then waits for a quiet moment, using the ID-55 `feQuietWhy` rule (no enemy within 420 px, no boss, event, Trial, dungeon or panel), and it
    never opens while the ID-55 card or an ID-53 hint is up.
- **What it shows.** Two options and a third button:
  - "Quick dash (2.7 s): ready a little sooner"
  - "Normal dash (3.0 s): as it is"
  - "Decide later"

  Below 300 px wide or 480 px tall the description text is hidden, so all three buttons fit without scrolling.
- **Behaviour.**
  - Focus goes to Quick. Esc counts as Decide later. Focus returns to `#realm-canvas-wrap` afterwards.
  - The card sits at the top of the screen; the test checks it ends above the hero.
  - An enemy within 300 px closes it without counting as a put-off. It reopens at the next quiet moment, at most twice per level-up.
  - "Decide later" twice means the card never shows again.
- `?build1card=0` turns the card off.
- The test hook is `__mm.world.build1Card()`.

**The Settings line (`game/games/mad-maze/mad-maze.js`).** The Realm sheet `#mm-settings` has a "Dash (Q)" row with "Normal dash 3.0 s" and "Quick dash
2.7 s". The current choice is shown with `aria-pressed`. A click writes through `setBuild1`. Cache bust: `game/index.html` now loads
`realm.js?v=20261129c22s`.

**Checks run (real results).**
- **New node test `cyc22-build1-choice.test.js` (smoke): 30/30 ALL PASSED.** It covers:
  - the cleaner (`"n"`, stamps, junk);
  - the merge: newest wins either way, a stamped choice beats an unstamped cycle-21 `"b"`, and a tie means this tab;
  - Normal 3.0 s vs Quick 2.7 s, `setBuild1('n')`, the stamp only growing, `build1Later` going 1, 2, 2, and `build1Cds` (also at Lv 16);
  - the mirror: an old save never gets `realmB1`; a modern write, then an old write, then a read gets the choice back;
  - a negative control (without the mirror the choice IS lost), and that a corrupt save is left alone.

  **Before** (521d10b realm.js): FAIL, exit 1 (the helpers do not exist).
- **New browser test `cyc22-realm-build1-chooser.test.js` (full), offline: ALL PASSED in 3 consecutive runs after the final edit.**
  - **1280x720:**
    - an old save at Lv 4 shows no card;
    - real XP to Lv 5 opens the card once, with focus on Quick;
    - a real click on Quick stores `b`, `build1T` and `realmB1`, and a real Q press starts 2.7 s;
    - a reload keeps it, and a later level-up shows no card;
    - Settings shows "Normal dash 3.0 s / Quick dash 2.7 s"; a real click on Normal stores `n`, and Q starts 3.0 s, also after a reload.
  - **Two tabs:**
    - stale tab A holds the older `b` and writes after tab B chose Normal: Normal stays;
    - an old-tab write strips build1, build1T and build1Ask: A's next write puts Quick back;
    - after a second old write, a fresh tab reads Quick from the mirror and a real Q press starts 2.7 s.
  - **Decide later:**
    - Esc counts as Decide later: `build1Ask` becomes 1 and focus returns to the game;
    - the card comes back at Lv 6; Decide later makes it 2;
    - there is no card at Lv 7, and none after a reload at Lv 8.
  - **390x844 and 195x422:**
    - the card's buttons are at least 44 px tall with text at least 12 px, all three fully visible, inside the screen and above the hero, with no
      horizontal scroll;
    - a tap on Quick gives a 2.7 s Q;
    - the Settings line buttons are at least 44 px and 12 px, and a tap on Normal stores `n`.
  - 0 page errors and `db.attempts() === 0` at every size.
  - **Before** (521d10b files): it crashed at the first card check (`build1Card` is not a function), exit 1.
- **Two honest test-harness notes.**
  1. In the first version of the two-tab case, a storage event had already resynced tab A, so its "stale" `b` carried B's newer stamp. That was a
     tie, and A won. The test now gives A back its own older stamp, which is the real stale-tab case.
  2. One run on a loaded machine read a Q cooldown of 2.53 s, 0.17 s after a 2.7 s press. The Q check now reads the cooldown the game sets
     (`_abCd`, which must be exactly 2.7 or 3.0) and the running cooldown (it must be at or below that and above 2.2 or 2.5). The press now also
     waits until the canvas has focus.
- **Kept green on the final code (port 9105, through /tmp/bt.sh):**
  - browser: cyc21-realm-dash-build, cyc21-realm-fx-stale-tab, class-abilities-arena, save-compat-pages, save-race-tabs,
    a11y-viewport-sweep (BASE = 9105) all ALL PASSED. The first three were rerun after the last card change; the other three ran on the code
    before the label change;
  - node: cyc21-id64-dash-build 27/27, cyc21-fx-keep 27/27, save-merge-fuzz (5000 runs, 0 issues, 23/23).
- Screenshots: `img/cyc22-systems-card-{1280,390,195}.jpg` and `img/cyc22-systems-settings-{1280,390,195}.jpg`.

**Unresolved / decisions to review.**
- **Players already past Lv 5 with no choice** see the card at their next level-up, not at once. That is still at most twice.
- **"a" (Long dash)** is still kept by the cleaner but has no effect and is not offered.
- **A cycle-21 tab** strips `"n"`, and its merge may write its in-memory `"b"` without a stamp. The next modern read restores `"n"` from
  `realmB1`, because a stamped mirror beats an unstamped `"b"`. Between those two moments, storage briefly holds `"b"`.
- **The Mad Maze wave page** (non-world) has only the Settings line. That matches the spec.

## 2. Flaky test cyc9-lead-pool-shapes [C]

**Reproduced.** I ran a scratch copy of the [C] session 13 times:
- 8 runs solo: n = 3, 4, 3, 3, 4, 3, 3, **2**. The 2 came with `{"fired":400,"kills":0}`, the same as the stamp failure.
- 5 runs with two other browser tests running in parallel: n = 3, 4, 3, 3, 3.

The scratch copy (not committed) is the same 400 steps from `?test=1&seed=123`. It logs every creature that leaves or arrives, with its distance
and HP.

**Why n is sometimes 2. Not a game bug: the test relies on luck.**
- Seed 123 is a **jungle** isle. Only the arrival greeter (a parrotlet) is on screen at the start. The nearest spawn groups are a shellback pair
  and a parrotlet pair, at the 22-tile spawn ring.
- The test walks a ~12-tile square. Every disappearance logged was a **distance despawn**, not a death:
  `GONE 3:shellback d34 hp70/70` and `GONE 4:parrotlet d35 hp60/60`. Full HP, kills 0, at the `DESPAWN_R = 34` tile edge, on a group about 22
  tiles out when the hero walks away from it.
- This is the designed "despawn far creatures, the group comes back later" rule (isles.js `spawnTick`). The group respawns once it is back
  inside 22 tiles. The count at step 400 just oscillates between 2 and 4 with where the hero is on the square.
- **The nondeterminism comes from two real-time sources:**
  1. `spawnTick` places a group's members with `RNG.create('isles|' + SEED + '|g' + gi + '|' + Math.floor(clock.now() / 1000))`, and
     `clock.now()` is `Date.now()`. So the spawn jitter depends on the wall-clock second, and the synchronous 400-step loop spans a different
     number of real seconds on a loaded machine.
  2. The page's own requestAnimationFrame loop runs a load-dependent number of real frames between `waitForFunction(creatures().length > 0)`
     and the `evaluate`. That advances creature AI and wandering on the shared AI stream.

  So the same seed gives a creature 0 to 2 tiles further out, and whether it crosses 34 tiles before step 400 varies.
- The creature cap (24, or 12 with `perf=low`) is never reached, nothing is killed, and no hostile kills anything. Creatures do not vanish
  wrongly. They despawn by distance and respawn as designed.

**Proposed minimal deterministic setup (test NOT edited).** Right after the `waitForFunction`, in the same `evaluate`, before the loop:
1. `I.pause(true)`, so no real frames run between the wait and the loop;
2. `I.clock.set(Date.UTC(2030, 4, 1))`, so `Math.floor(clock.now() / 1000)` is the same at the start of every run;
3. make the scene busy on purpose: `I.spawn(sp, tx, ty)` three wild creatures (any `I.packSpecies` id) inside the walking square, 3-5 tiles
   from the start. They can never reach the 34-tile despawn edge during a 12-tile square.

With (3) alone, `n >= 3` holds regardless of the wall clock, because the spawned creatures stay within ~20 tiles. Alternatively, keep the setup and
assert the busy-ness on the peak live count during the loop instead of the count at the last step. Optional game-side hardening: seed the group
jitter from `simT` instead of `clock.now()`. That touches the Isles spawn and is not done here.

## Files
- `game/realm.js`, `game/games/mad-maze/realm-world.js`, `game/games/mad-maze/mad-maze.js`, `game/index.html` (cache bust)
- New tests: `game/tests/cyc22-build1-choice.test.js` (node, smoke) and `game/tests/cyc22-realm-build1-chooser.test.js` (browser, full),
  both registered in `game/tests/test-tiers.json`
- Screenshots: `game/design/beta/img/cyc22-systems-*.jpg`

## Not run
- Full `node game/tests/run-all.js` and the 4-shard stamp: coordinator.
- `saves.test.js` and `realm-progress.test.js`: live class, Firebase stays blocked.
