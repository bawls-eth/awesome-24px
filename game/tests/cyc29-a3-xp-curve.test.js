// cycle 29 A3: the levelling curve (proposal B of beta/cycle28-lategame.md). Node only, no browser, no network, no storage.
//   - MMXpCurve.need: Lv 1..9 = 30 + 20 (L - 1) (unchanged), Lv >= 10 = round(190 x 1.25^(L - 9)); Lv 20 total, strictly rising
//   - ONE source: realm.js rmXpNeeded and MMProfile.realmNeed return exactly MMXpCurve.need for every level; every page that loads realm.js loads the module first
//   - old saves: a hero / account at Lv N stays Lv N, xp is never lost; stale xp above the new need levels up at the next gain; never lowers a level
//   - two tabs: MMProfile.keepLevels and realm.js rmMergeSave keep the higher level (and its xp) on the new curve
const fs = require('fs'), path = require('path'), vm = require('vm');
const { check, done } = require('./helpers');
const ROOT = path.join(__dirname, '..');
const C = require('../shared/mm-xp-curve.js'), P = require('../shared/mm-profile.js');

// (1) pinned numbers
const PIN = { 1: 30, 2: 50, 5: 110, 8: 170, 9: 190, 10: 238, 11: 297, 12: 371, 13: 464, 14: 580, 15: 725, 16: 906, 17: 1132, 18: 1416, 19: 1770 };
check('need pinned: Lv 1..9 are the old line, Lv 10..19 = 238 .. 1770', Object.keys(PIN).every((l) => C.need(+l) === PIN[l]), JSON.stringify(Object.keys(PIN).filter((l) => C.need(+l) !== PIN[l])));
let flat = true; for (let l = 1; l <= 9; l++) if (C.need(l) !== 30 + 20 * (l - 1)) flat = false;
check('Lv 1..9 are exactly 30 + 20 (L - 1) (first-ten-minutes pacing untouched)', flat);
let rising = true; for (let l = 2; l <= 40; l++) if (!(C.need(l) > C.need(l - 1))) rising = false;
check('need rises strictly with the level', rising);
check('xp from Lv 1 to Lv 9 is unchanged (800), to Lv 20 = 8889 (was 3990)', C.total(9) === 800 && C.total(20) === 8889, C.total(9) + ' / ' + C.total(20));
check('bad input is safe (0, NaN, negative -> Lv 1 need 30)', C.need(0) === 30 && C.need(NaN) === 30 && C.need(-5) === 30);

// (2) one source: realm.js and MMProfile follow the module
const realmSrc = fs.readFileSync(path.join(ROOT, 'realm.js'), 'utf8');
const cut = realmSrc.indexOf('\nclass RealmArena');
const mk = (withCurve) => {
  const sb = { MMGear: require('../shared/mm-gear.js'), MMGearAffix: require('../shared/mm-gear-affix.js'), console };
  if (withCurve) sb.MMXpCurve = C;
  vm.createContext(sb);
  vm.runInContext('(function () {\n' + realmSrc.slice(0, cut) + '\n;globalThis.__R = { rmXpNeeded, rmCleanSave, rmMergeSave, RM_MAX_LEVEL };\n})();', sb, { filename: 'realm.js(top)' });
  return sb.__R;
};
const R = mk(true), R0 = mk(false);
let same = true; for (let l = 1; l <= 20; l++) if (R.rmXpNeeded(l) !== C.need(l) || P.realmNeed(l) !== C.need(l)) same = false;
check('realm.js rmXpNeeded and MMProfile.realmNeed equal MMXpCurve.need for Lv 1..20', same);
check('realm.js without the module falls back to the old line for Lv 1..9 only (never throws)', [1, 5, 9].every((l) => R0.rmXpNeeded(l) === C.need(l)));
const pages = ['index.html', 'games/mad-maze/index.html'];
pages.forEach((pg) => {
  const h = fs.readFileSync(path.join(ROOT, pg), 'utf8');
  const a = h.indexOf('mm-xp-curve.js'), b = h.search(/realm\.js\?v=|\/realm\.js"/);
  check(pg + ': loads shared/mm-xp-curve.js before realm.js', a > 0 && b > a, a + ' / ' + b);
});
['hub/index.html', 'games/isles/index.html', 'games/mad-maze/lantern.html', 'games/mad-maze/index.html'].forEach((pg) => {
  const h = fs.readFileSync(path.join(ROOT, pg), 'utf8');
  const a = h.indexOf('mm-xp-curve.js'), b = h.indexOf('mm-profile.js');
  check(pg + ': loads the xp curve before mm-profile.js', a > 0 && b > a);
});

// (3) old saves keep their level and xp
const hero = (id, cls, level, rx) => { const h = { id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] }; if (rx !== undefined) h.rx = rx; return h; };
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
for (const lv of [1, 5, 9, 10, 14, 19, 20]) {
  const s = R.rmCleanSave({ level: lv, xp: 17 });
  check('old realm save Lv ' + lv + ' keeps its level and xp through rmCleanSave', s.level === lv && s.xp === (lv >= 20 ? 0 : 17), JSON.stringify([s.level, s.xp]));
}
const s14 = R.rmCleanSave({ level: 14, xp: 369 }); // old need at Lv 14 was 290, so the old max stored was 289; the new need 580 keeps any old xp
check('an old Lv 14 save with xp 289 (old need - 1) keeps all 289 xp (the new need only grows)', R.rmCleanSave({ level: 14, xp: 289 }).xp === 289 && s14.xp === 369);
const hOld = P.clean(prof([hero('a', 'ranger', 14, 200)])).heroes[0];
check('P.clean keeps a Lv 14 hero and rx 200', hOld.level === 14 && hOld.rx === 200);
let r = P.realmXp(prof([hero('a', 'ranger', 14, 200)]), 'a', 1);
check('hero Lv 14 rx 200 + 1 xp: still Lv 14, rx 201 (need 580)', r.after === 14 && r.hero.rx === 201);
r = P.realmXp(prof([hero('a', 'ranger', 14, 200)]), 'a', 380);
check('hero Lv 14 rx 200 + 380 = need 580: Lv 15, rx 0', r.after === 15 && r.hero.rx === 0);
// stale xp above the need (a hand-edited or future-shrunk curve): levels up at the next gain, never loses it, never lowers
r = P.realmXp(prof([hero('a', 'ranger', 10, 700)]), 'a', 1); // need(10) 238, need(11) 297: 701 -> L11 (463) -> L12 (166)
check('stale rx 700 at Lv 10 levels up at the next gain and keeps the remainder (Lv 12, rx 166)', r.after === 12 && r.hero.rx === 166, JSON.stringify([r.after, r.hero.rx]));
r = P.realmXp(prof([hero('a', 'ranger', 12, 5)]), 'a', 0);
check('a zero gain never lowers a level or xp', r.after === 12 && r.hero.rx === 5);
// the realm arena path: _gainXp's loop is `while xp >= need: xp -= need, level += 1`, replayed with the real rmXpNeeded
const gain = (sv, n) => { sv.xp += n; while (sv.level < 20 && sv.xp >= R.rmXpNeeded(sv.level)) { sv.xp -= R.rmXpNeeded(sv.level); sv.level += 1; } if (sv.level >= 20) sv.xp = 0; return sv; };
const g = gain({ level: 10, xp: 700 }, 1);
check('arena loop: stale xp 700 at Lv 10 + 1 -> Lv 12 xp 166 (nothing lost)', g.level === 12 && g.xp === 166, JSON.stringify(g));
const full = gain({ level: 1, xp: 0 }, C.total(20));
check('arena loop: exactly the Lv 20 total reaches Lv 20; one xp less is Lv 19', full.level === 20 && gain({ level: 1, xp: 0 }, C.total(20) - 1).level === 19);
check('sole-hero catch-up clamps the stored xp to need - 1 of the NEW curve', P.soleHeroCatchUp(prof([hero('a', 'ranger', 1)]), 'a', 12, 99999).profile.heroes[0].rx === C.need(12) - 1);

// (4) two tabs
const mine = prof([hero('a', 'ranger', 11, 40)]), stored = prof([hero('a', 'ranger', 13, 300)]);
let k = P.keepLevels(mine, stored).heroes[0];
check('keepLevels: the stale tab keeps the stored Lv 13 and its rx 300 (new curve)', k.level === 13 && k.rx === 300);
k = P.keepLevels(stored, mine).heroes[0];
check('keepLevels: the leading tab is never lowered', k.level === 13 && k.rx === 300);
k = P.keepLevels(prof([hero('a', 'ranger', 13, 100)]), stored).heroes[0];
check('keepLevels: same level keeps the higher rx', k.level === 13 && k.rx === 300);
let m = R.rmMergeSave({ level: 12, xp: 250 }, { level: 15, xp: 10 });
check('rmMergeSave: the higher level wins even with less xp (Lv 15, 10)', m.level === 15 && m.xp === 10);
m = R.rmMergeSave({ level: 15, xp: 600 }, { level: 15, xp: 10 });
check('rmMergeSave: same level keeps the higher xp (600 of need 725)', m.level === 15 && m.xp === 600);

done();
