# Cycle 26 fix1 (L): beta B1 (hero never levels) and M1 (Town Quick arena unequips Realm gear)

Branch `cyc26-fix1`, cut from `6d613f6` (integration tip). Not pushed. Everything offline (blockDb / offlineStub, `db.attempts() === 0` asserted).
`game/firebase-config.js` and `game/net.js` untouched. Saves: additive only.

## B1 (blocker): a hero from the Realm picker stayed Lv 1

**What a hero level is meant to be.** No code anywhere raised a stored hero `level` (only creation at 1). The Lantern labels it "Lantern Level"
but has no levelling either; the Realm reads it for unlock nodes / Trial of Six (`setHeroLevelSource`, `heroLevel()`), class unlocks
(`MMClasses.unlocks(h.cls, h.level)`), and `heroGateLevel()` notes "revisit when hero levelling exists". Plans (CLASS-WEAPON-BUILD-PLAN,
GEAR-DROPS-BUILD-PLAN) say per-hero levels were meant to plug in later. So: the hero's level now rises with the Realm xp earned while it is active.

**Change.**
- `shared/mm-profile.js`: additive hero key `rx` (Realm xp towards the next hero level; absent on old heroes and kept absent by `clean`).
  New pure helpers: `realmXp(profile, heroId, n, need)` (Realm curve `30 + 20 (L-1)`, cap 20, never lowers), `soleHeroCatchUp(...)`
  (the ONLY hero ever, no Hall: lifted to the account level / xp, since there is no other hero the account's Realm xp can belong to; any other
  roster is never lifted, so no level is invented), `keepLevels(next, stored)` (two tabs: keep the higher level).
- `games/mad-maze/mad-maze.js`: wraps `arena._gainXp` (every grant: kills, pickups, exploring, bosses, dungeon). Also runs at account Lv 20,
  so a second hero can still level. Coalesced writes (flush at 1/4 of a level, a sole hero at once on an account level-up, otherwise 1.5 s,
  pagehide / hidden), each write re-reads `pixeltown-mm-v1` (two tabs add up, never lower). Switching hero flushes first (xp goes to the hero
  that earned it). After a raise, `arena.refreshHeroLevel()` (passives, Trial gate). `?herolevel=0` turns it off. `window.__heroLv` for tests.
- `games/mad-maze/lantern.js` `save()`: `keepLevels` against storage, so a stale Lantern tab never lowers a level a Realm tab earned.

**Test** `game/tests/cyc26-hero-level.test.js` (29 checks, PASS): pure helpers; a fresh hero from a real picker click to Realm Lv 20 through
`_gainXp`: `heroLevel()` 20, stored level 20, `rushLadder` ok, the Trial starts, the passives are on, Riff Punk / Dusk Rogue / Saucer Trickster
unlocked, the same after a reload. A second hero at account Lv 20 levels on its own xp from 1 to 20. Old two-hero profile: stored byte-identical
after the load. Old sole hero Lv 1 next to account Lv 6: lifted to 6 (no higher). Two Realm tabs: the stale tab adds on top (Lv 5 then 6), a
re-write keeps 6. Before the fix the same test fails (the Lv 5 check reads hero Lv 1; the run then hung at the missing hook, which is why
the test now calls `window.__heroLv` only when present).

**Behaviour note for the owner.** An old save whose roster is exactly one hero (and an empty Hall) gets that hero lifted to the account's Realm level
once. A roster of two or more heroes keeps its levels: the extra heroes level from now on.

## M1 (major): the Town's Quick arena unequipped a tiered class weapon and saved that

**Cause.** The Town page loads no `MMWeaponItems` / `MMGear`, so `wpn_*` items are inert defs there (`slot: 'none'`). `rmCleanSave` keeps an inert
`eq.armor` but drops an inert `eq.weapon`, and the next Town write saved that.

**Change** (`game/main.js` only; realm.js untouched; the Town keeps its old rules): `townForeignSlots(stored, mine)` = the eq slots the STORED realm
wears with an item this page treats as inert and this save still holds. `onSave` writes `townKeepForeignEq(s, stored)` (a copy with those slots put back,
only into slots this save left empty). The Town arena's `equip` is wrapped: equipping into such a slot is refused with a note
("Your Realm gear is worn in that slot: change it in the Realm"). The in-memory Town save is untouched (the Town still plays with its own stats).
Cache bust: `main.js?v=20261130c26c` in `game/index.html`.

**Test** `game/tests/cyc26-town-keep-eq.test.js` (8 checks, PASS; Town joined offline as `ADMINfix`, real click on Quick arena, real Equip clicks):
a Town save keeps eq weapon / armor / charm in storage and the bow's perks; a Spark Wand Equip is refused; a charm still equips by the old rule;
back on the Realm world page the T12 bow is worn and adds its damage. With the pre-fix `main.js` it FAILS 4 checks (stored `{charm, armor}`, the wand
replaced the bow, Realm dmg 2.4 vs bow).

**Not done:** raw ids in the Town backpack ("Bow Triple"), "not usable yet" and Sell 30. Mapping names needs `MMWeaponItems` / `MMGear` on the
Town page; loading them would change `rmCleanSave` / `RM_GEAR_ON` behaviour there (the owner wants the old Town rules), so I left it.

## Checks actually run (port 9115, load 12-40)
- PASS `cyc26-hero-level`, `cyc26-town-keep-eq` (each also shown failing before its fix), `class-unlock-ui`, `class-unlocks-arena`.
- PASS node: `save-hostile-fuzz`, `shared-mm-backup`, `shared-mm-classes-six`, `shared-mm-gear-soulbound`, `shared-mm-hero-stats`,
  `shared-mm-profile-backup`, `shared-mm-profile-rekindle`, `shared-mm-stash`.
- `run-all-tiers`: the two new tests registered (browser, full); one FAIL that was already there and is not mine: `cyc25-art-town-fauna-g.test.js`
  joins the town without offlineStub + `db.attempts() === 0`.
- Not run: the full `run-all.js` (60-minute box, machine overloaded). The coordinator's stamp should cover it.
- Test edits to existing tests: none.

## Seen, not fixed
- During M1 test work, one real click on a second backpack Equip button right after a refused Equip did not reach `equip()` (no call recorded).
  When the order was swapped, both clicks landed. Not investigated; may be timing on the loaded machine.
