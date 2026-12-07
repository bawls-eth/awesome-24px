# Cycle 29 A14: save safety

## Found / fixed
1. realm.js `rmCleanEqByHero`: an own `__proto__` key in `eqByHero` (from JSON) was assigned with `out[id] = e`, re-parenting the cleaned map; `rmCleanSave` was not idempotent for it (125 of 3000 fuzz runs). Fix: skip id `__proto__`.
2. realm.js `rmMergeSave`: storage's heroes were placed before this tab's, so with 12 other heroes in storage the cleaner's 12-hero cut dropped the worn hero's gear memory (eqHero kept, eqByHero entry gone). Fix: this tab's heroes first, storage adds only ids this tab lacks.
3. shared/mm-backup.js `bundle()`: no total limit. Four 1.9 MB values exported a 7.6 MB file that `plan()` refuses ("too big", nothing restored). Fix: export stops at MAX_TOTAL (6,000,000), town save and profile go in first, anything that does not fit is named in `warnings` ("too big for one backup file").

## Tests (real results)
- NEW game/tests/cyc29-a14-save-keys-fuzz.test.js (node, registered smoke): regressions 1, 2, 2b, 4, 4b, 4c + 3000-run seeded fuzz of rmCleanSave / rmMergeSave / rmBagKeepOf / rmBagRestore over dd, eqByHero, eqHero, gc, gp, hostile items. New code: ALL PASSED (0 problems). Old code: 3 FAILED + 125 fuzz problems (old realm.js), 3 FAILED (old mm-backup.js).
- Ran, all pass: save-merge-fuzz (1500 runs, 0 issues, 23 passed), save-hostile-fuzz, shared-mm-backup (65), shared-mm-profile-backup (51), beta-s03-backup-skip, cyc27-fixc-hero-gear, cyc26-realm-bag, cyc5-lead-backup-key, lantern-backup-restore, cyc3-dd-path-merge, run-all-tiers.
- beta-s10-storage-throws: timed out twice under shared-box load (no failure output); not confirmed.
- Existing fuzzers not edited (new keys are covered by the new test).

## Test edits
None to existing tests. test-tiers.json: +1 entry.

## Not fixed
- A pre-cycle-27 tab strips `dd`, `eqByHero`, `eqHero`, `gc` from `realm` (no sibling mirror like realmFx/realmBag). No item/dust/level loss; per-hero gear memory and the dust-faucet counters reset. A mirror would be a feature.
- Unknown keys inside `realm` are dropped by rmCleanSave (top-level keys are kept). Changing that risks byte-identical-save tests.
- Backup restore of `pixeltown-save-v1` keeps the file's object as is (an own `__proto__` key survives in the stored text; loaders spread/parse it, so the impact is limited).
