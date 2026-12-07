# Cycle 29 A13: Town page test and fix

Offline only (offlineStub, `db.attempts() === 0`, ADMIN bot). Server on port 9313.

## Found
1. **Museum wild ledger lost species across two Town tabs (fixed).** `saveFloraFaunaLog` wrote the whole `ffDiscovered` set with a plain
   `writeSave`, and `adoptSave` never took the set from storage. A stale second tab that logged one species overwrote the species the first
   tab had logged (storage went `[fox]` to `[deer]`), and the lost species paid its +1 star again when found again. The fossil / fauna / flora
   donations already used a union write; the wild ledger did not (the beta-s02 lint only covers `museum*`).

## Fixed (game/main.js, small marked blocks "cycle 29 A13")
- `saveFloraFaunaLog` now `writeSaveMerged` with `townUnion(stored, mine)`, takes the union back into memory, and a refused write is retried
  through the existing flush hook (`FFLOG_FLUSH`, run by `flushResAfterWrite`).
- `adoptSave` adopts `ffDiscovered` from storage (this tab's unsaved ids kept while storage refuses writes), same rule as the museum sets.

## Tested, no defect found
- Join at 195x422, 390x844, 1280x720 offline: 0 database attempts, 0 page errors; displayList 977-978 objects, 652-779 culled.
- 332 fauna / flora specimens (incl. tarantula, daddy longlegs, leafcutter ant, scorpion, desert tortoise) after 8 s: all inside the world, no NaN,
  no missing texture.
- HUD overlap audit at the three sizes: no overlapping UI pairs apart from the full-screen containers.
- Fishing: `rollFishSpecies` over 2 ponds x 24 h x seasons x sizes x rng extremes always returns a species; cast, bite, catch flow ends idle,
  journal and save updated, no errors.
- Claim-key merge functions (`townLayerSave` and the four mergers) fuzzed in node: unions, max, no input mutation, hostile values and
  `__proto__` keys do not throw or pollute.

## Tests
- NEW `game/tests/cyc29-a13-town-ledger-two-tabs.test.js` (tier full, browser, registered in test-tiers.json): FAILS on old code
  (3 of 7 checks: storage `["deer"]`, no adoption, re-log changes storage), PASSES on new (7/7).
- Neighbours, all ALL PASSED: beta-s02-town-two-tabs, cyc16-s-claim-merge-fuzz, cyc16-s-claim-merge-tabs, cyc15-lead-pay-once-guard,
  cyc12-lead-museum-panel, cyc10-art-town-insects-museum, cyc26-town-keep-eq, run-all-tiers.test.js.
- No existing test was edited.

## Not fixed / suspected, not verified
- Other whole-record writes without a merge: `mail` (claimed list), `bugoff` record, `villagerAffinity`, `villagerTalkDay`, `bounty`. A stale tab
  could in principle overwrite them; not reproduced, left alone (outside the time box).
- Not measured: weak-phone CPU throttle frame time, NPC / quest flows, Bug-Off minigame.
