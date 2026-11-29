// Cycle 22 S: ID-64 Dash choice save rules (real realm.js in a sandbox, no DOM). Normal has its own stored value "n" (no build1 = Normal, every old
// save unchanged); `realm.build1T` stamps each explicit choice and the merge keeps the NEWEST (a tab holding an older "b" can no longer bring "b" back
// over Normal, the cycle 21 report's merge problem); the top-level `realmB1` mirror ({ v: 1, b, t, k }) gives the choice and build1Ask back after an old
// tab rewrote `realm` without them; setBuild1("n") / build1Later() / build1Cds().
// Run: node game/tests/cyc22-build1-choice.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const U = require('../shared/mm-unlocks.js');
let n = 0, bad = 0;
function check(name, ok, info) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (info ? ' :: ' + String(info).slice(0, 300) : '')); } }
const J = JSON.stringify;
const near = (a, b) => Math.abs(a - b) < 1e-9;
const src = fs.readFileSync(path.join(__dirname, '../realm.js'), 'utf8');
const store = new Map();
const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
const sandbox = { console, MMUnlocks: U, location: { search: '' }, URLSearchParams, setTimeout, clearTimeout, Math, JSON, Date, localStorage };
vm.createContext(sandbox);
vm.runInContext(src + '\n;globalThis.__R = { RealmArena, rmCleanSave, rmMergeSave, RM_ABILITIES, rmReadStoredRealm, rmWriteFxKeep, '
  + 'rmB1KeepOf: typeof rmB1KeepOf === "function" ? rmB1KeepOf : null, rmB1Restore: typeof rmB1Restore === "function" ? rmB1Restore : null };', sandbox, { filename: 'realm.js' });
const R = sandbox.__R;
const DASH = R.RM_ABILITIES.find((a) => a.id === 'dash');
check('helpers exist: rmB1KeepOf / rmB1Restore / build1Later / build1Cds', !!R.rmB1KeepOf && !!R.rmB1Restore && typeof R.RealmArena.prototype.build1Later === 'function' && typeof R.RealmArena.prototype.build1Cds === 'function');
if (!R.rmB1KeepOf || !R.rmB1Restore) { console.log(`cyc22-build1-choice: ${n - bad}/${n}`); console.log('FAILED'); process.exit(1); }

const base = { shards: 4, level: 5, items: [], nextUid: 1 };
const C = (x) => R.rmCleanSave({ ...base, ...x });
const M = (a, b) => R.rmMergeSave(C(a), C(b), { known: new Set() });
// ---------- cleaner ----------
const c0 = C({});
check('old save (no build1): no build1 / build1T / build1Ask, byte-identical through clean and merge', !('build1' in c0) && !('build1T' in c0) && !('build1Ask' in c0) && J(R.rmCleanSave(c0)) === J(c0) && J(R.rmMergeSave(c0, c0, { known: new Set() })) === J(c0));
check('the cleaner keeps "n" (Normal on purpose) and its stamp', C({ build1: 'n', build1T: 5 }).build1 === 'n' && C({ build1: 'n', build1T: 5 }).build1T === 5);
check('build1T without build1 is dropped; junk stamps dropped', !('build1T' in C({ build1T: 9 })) && ['x', -1, 0, NaN, Infinity, null, {}].every((v) => !('build1T' in C({ build1: 'b', build1T: v }))));
check('"N", "normal", "" stay garbage (dropped)', ['N', 'normal', ''].every((v) => !('build1' in C({ build1: v }))));
// ---------- merge: newest explicit choice wins ----------
check('merge: stored Normal (newer) beats this tab\'s older Quick', M({ build1: 'b', build1T: 10 }, { build1: 'n', build1T: 20 }).build1 === 'n', J(M({ build1: 'b', build1T: 10 }, { build1: 'n', build1T: 20 })));
check('merge: this tab\'s newer Normal beats a stored older Quick', M({ build1: 'n', build1T: 30 }, { build1: 'b', build1T: 20 }).build1 === 'n');
check('merge: the winner keeps its stamp', M({ build1: 'b', build1T: 10 }, { build1: 'n', build1T: 20 }).build1T === 20);
check('merge: a stamped choice beats an unstamped cycle-21 "b" either way', M({ build1: 'b' }, { build1: 'n', build1T: 2 }).build1 === 'n' && M({ build1: 'n', build1T: 2 }, { build1: 'b' }).build1 === 'n');
check('merge: equal stamps / both unstamped = this tab (cycle 21 rule kept)', M({ build1: 'b' }, { build1: 'a' }).build1 === 'b' && M({ build1: 'n', build1T: 7 }, { build1: 'b', build1T: 7 }).build1 === 'n');
check('merge: only one side has it -> taken', M({}, { build1: 'n', build1T: 3 }).build1 === 'n' && M({ build1: 'b', build1T: 3 }, {}).build1 === 'b');
// ---------- Normal vs Quick cooldown ----------
function arena(save) { const a = Object.create(R.RealmArena.prototype); a.save = R.rmCleanSave({ level: 5, ...save }); a._hu = { cls: 'bruiser', level: 5, key: null, agg: null }; a.team = null; a.role = 'solo'; return a; }
check('"n" = the default Dash 3.00 s, "b" 2.70 s, absent 3.00 s', near(arena({ build1: 'n' })._abCd(DASH), 3) && near(arena({ build1: 'b' })._abCd(DASH), 2.7) && near(arena({})._abCd(DASH), 3));
{
  const a = arena({ build1: 'b', build1T: 100 }); let w = 0; a.onSave = () => { w++; return true; };
  const ok = a.setBuild1('n');
  check('setBuild1("n"): stores "n" with a stamp above the last one, writes once, the Dash is 3.00 s', ok === true && a.save.build1 === 'n' && a.save.build1T > 100 && w === 1 && near(a._abCd(DASH), 3), J(a.save));
  const t1 = a.save.build1T; a.setBuild1('b');
  check('setBuild1 again: the stamp only grows', a.save.build1T > t1 && a.save.build1 === 'b');
  const k = arena({}); k.onSave = () => true;
  check('build1Later: 1, 2, then stays 2', k.build1Later() === 1 && k.build1Later() === 2 && k.build1Later() === 2 && k.save.build1Ask === 2);
  const cds = arena({ build1: 'b' }); const cv = cds.build1Cds();
  check('build1Cds: { n: 3.0, b: 2.7 } at Lv 5 and the save is left as it was', near(cv.n, 3) && near(cv.b, 2.7) && cds.save.build1 === 'b', J(cv));
  const c2 = arena({}); c2.build1Cds();
  check('build1Cds on an old save leaves no build1 key behind', !('build1' in c2.save));
  const c16 = arena({ level: 16 }); c16._hu.level = 16; const cv16 = c16.build1Cds();
  check('build1Cds at Lv 16 (Dash II): 2.5 / 2.25', near(cv16.n, 2.5) && near(cv16.b, 2.25), J(cv16));
}
// ---------- the realmB1 mirror ----------
check('rmB1KeepOf: null for an old save (no mirror is ever written for it)', R.rmB1KeepOf(C({})) === null);
check('rmB1KeepOf: { v: 1, b, t, k }', J(R.rmB1KeepOf(C({ build1: 'n', build1T: 9, build1Ask: 1 }))) === J({ v: 1, b: 'n', t: 9, k: 1 }));
const stripped = C({});
const back = R.rmB1Restore(stripped, { v: 1, b: 'n', t: 9, k: 1 });
check('restore: a stripped realm gets the choice, the stamp and build1Ask back', back.build1 === 'n' && back.build1T === 9 && back.build1Ask === 1, J(back));
check('restore: a newer stored choice is never overwritten by an older mirror', R.rmB1Restore(C({ build1: 'b', build1T: 20 }), { v: 1, b: 'n', t: 9 }).build1 === 'b');
check('restore: a cycle-21 tab\'s unstamped "b" loses to the stamped mirror "n"', R.rmB1Restore(C({ build1: 'b' }), { v: 1, b: 'n', t: 9 }).build1 === 'n');
check('restore: nothing to do returns the same object; hostile mirrors ignored', R.rmB1Restore(stripped, null) === stripped && R.rmB1Restore(stripped, { v: 2, b: 'b' }) === stripped && R.rmB1Restore(stripped, { v: 1, b: 'zz', k: 'x' }) === stripped && R.rmB1Restore(stripped, []) === stripped);
check('restore never mutates its inputs', (() => { const s = C({}); const k = { v: 1, b: 'b', t: 3 }; const s0 = J(s), k0 = J(k); R.rmB1Restore(s, k); return J(s) === s0 && J(k) === k0; })());
// ---------- storage flow: modern write, old write, read ----------
{
  const KEY = 'pixeltown-save-v1';
  store.clear();
  store.set(KEY, J({ coins: 5, realm: C({ build1: 'n', build1T: 50, build1Ask: 1 }) }));
  R.rmWriteFxKeep();
  const p1 = JSON.parse(store.get(KEY));
  check('a modern write mirrors the choice into the top-level realmB1 (other keys kept)', p1.realmB1 && p1.realmB1.b === 'n' && p1.realmB1.t === 50 && p1.realmB1.k === 1 && p1.coins === 5, J(p1));
  const old = Object.assign({}, p1.realm); delete old.build1; delete old.build1T; delete old.build1Ask;
  store.set(KEY, J(Object.assign({}, p1, { realm: old }))); // an old tab: { ...stored, realm } with its own cleaner
  const r = R.rmReadStoredRealm();
  check('after an old tab stripped the keys, the next read has Normal and build1Ask back', r.build1 === 'n' && r.build1T === 50 && r.build1Ask === 1, J(r));
  check('negative control: without the mirror the choice IS lost', (() => { const p = JSON.parse(store.get(KEY)); delete p.realmB1; store.set(KEY, J(p)); const x = R.rmReadStoredRealm(); return !x.build1; })());
  store.clear(); store.set(KEY, J({ realm: C({}) })); R.rmWriteFxKeep();
  check('an old save never gets a realmB1 key (storage text unchanged)', store.get(KEY) === J({ realm: C({}) }));
  store.set(KEY, '{bad json'); R.rmWriteFxKeep();
  check('a corrupt save is left alone', store.get(KEY) === '{bad json');
}
console.log(`cyc22-build1-choice: ${n - bad}/${n}`);
if (bad) { console.log('FAILED'); process.exit(1); }
console.log('ALL PASSED');
