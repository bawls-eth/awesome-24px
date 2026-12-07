# Cycle 29 A3 - Levelling pace (proposal B of cycle28-lategame.md, curve part)

## Found
- Lv 20 cost 3990 xp (12.7 bot minutes, 6.3 for a fast player), so the whole class-unlock ladder (Lv 5/10/20) fell in one evening. The curve was duplicated: `realm.js rmXpNeeded` and `shared/mm-profile.js realmNeed`.

## Fixed
- New single source `game/shared/mm-xp-curve.js` (`MMXpCurve.need`, `total`): Lv 1..9 unchanged (30 + 20 (L-1)), Lv >= 10 `round(190 x 1.25^(L-9))` = 238, 297, 371, 464, 580, 725, 906, 1132, 1416, 1770. Total to Lv 20 8889 xp (was 3990); sim: Lv 20 about 25.9 bot min / 12.9 fast player, Lv 9 still 3.1 min, Lv 10 3.8 min.
- `realm.js rmXpNeeded` and `MMProfile.realmNeed` (now also exported) both return `MMXpCurve.need`; the inline old line remains only as a fallback for a page without the module (identical for Lv 1..9). Script tags (no `?v`) added before realm.js / mm-profile.js in index.html, games/mad-maze/index.html, lantern.html, isles/index.html, hub/index.html. Hero `rx` levelling (`realmXp`, `soleHeroCatchUp`), exploration xp (a % of the current need) and the HUD follow automatically.
- Old saves: every need is >= the old one, so no stored xp exceeds its new need; level and xp are untouched (`rmCleanSave` clamp is need-1). Stale xp above need (hand-edited) levels up at the next gain through the existing loops, never lowers a level or loses xp. Two-tab merge (`keepLevels`, `rmMergeSave`) already keeps the higher level then xp; now pinned on the new curve.

## Tests (real results, port 9303, /tmp/bt.sh)
- NEW `cyc29-a3-xp-curve.test.js` (node, smoke, 35 checks): ALL PASSED. Pins the curve, parity of the three consumers, page script order, old-save safety, stale-xp level-up, two-tab merges. It fails on old code (Lv 10 need 210 vs 238, Lv 20 total 3990, `P.realmNeed` missing).
- Passed after the change: cyc26-hero-level, realm-progress, cyc15-s-systems, class-unlock-ui, class-unlocks-arena, shared-mm-profile-backup (51/0), shared-mm-profile-rekindle, cyc22-realm-build1-chooser, first-ten-minutes, beta-r4-ftue-day-sweep (all 14 days, solo), save-merge-fuzz (5000 runs, 0 issues), run-all-tiers.
- Test edits (same strictness): `cyc26-hero-level.test.js` `need` now the explicit new curve (it pins the formula; hero Lv 20 total follows it); `save-merge-fuzz.test.js` sandbox gets `MMXpCurve` so rmXpNeeded does not use the fallback; `test-tiers.json` registers the new test. cyc15-s-systems, realm-progress, class-unlock* needed no edit (Lv <= 9 or fixed levels). `ftue-metrics.json` rewritten by tests, reverted.

## Not fixed / recommendation
- XP fade for over-levelled zones: NOT shipped. The cycle 28 sim shows the xp RATE is the real lever (Godlands xp x8 x1.5), but a fade touches kill xp in every zone and the pacing gates; it needs its own tuning with `?xpfade=0` kill switch and a pacing sweep. Recommended next: z1 kill xp x0.6 at Lv >= 10 and z2 at Lv >= 15 (cycle28 section b part 2), behind `?xpfade=0`. Without it a skilled player still reaches Lv 20 in about 13 minutes.
- Cache-bust strings not touched: the integrator bumps ?v once (new tags are plain `mm-xp-curve.js`).
