// Cycle 21 S: ID-64 dash build B ("quick dash", cooldown x0.90), spec design/beta/cycle15-design.md item 1. Node only, no browser, no network.
// Runs the REAL RealmArena.prototype._abCd / build1Mul / setBuild1 (realm.js loaded whole in a sandbox, the arena is a bare prototype object, no DOM):
//  - default (no build1): 3.00 s, Dash II (Lv 16) 2.50 s, exactly as before;
//  - build1 "b": 2.70 s, Dash II 2.25 s, trickster Slippery (x0.87) at Lv 16: 1.96 s (trap 3), never under 1 s;
//  - the multiplier is applied after the clamp to the base cooldown (trap 1) and also with no hero and with ?unlocks=0 (trap 2);
//  - a co-op guest is floored at 2.4 s (existing rule); a PvE team room keeps b; a duel ignores it (trap 4); ?build1=0 is the kill switch;
//  - "a" (long dash, not shipped) and junk have no effect; other abilities are unchanged;
//  - saves: realm.build1 ("a" / "b" only) and realm.build1Ask (0..2) through rmCleanSave, rmMergeSave (mine wins when both set, take whichever exists;
//    build1Ask max), old saves byte-identical, garbage dropped; setBuild1 accepts only "b" and writes through onSave.
// Run: node game/tests/cyc21-id64-dash-build.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const U = require('../shared/mm-unlocks.js');
let n = 0, bad = 0;
function check(name, ok, info) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (info ? ' :: ' + String(info).slice(0, 300) : '')); } }
const J = JSON.stringify;
const near = (a, b) => Math.abs(a - b) < 1e-9;

const src = fs.readFileSync(path.join(__dirname, '../realm.js'), 'utf8');
const loc = { search: '' };
const sandbox = { console, MMUnlocks: U, location: loc, URLSearchParams, setTimeout, clearTimeout, Math, JSON };
vm.createContext(sandbox);
vm.runInContext(src + '\n;globalThis.__R = { RealmArena, rmCleanSave, rmMergeSave, RM_ABILITIES: typeof RM_ABILITIES !== "undefined" ? RM_ABILITIES : null };', sandbox, { filename: 'realm.js' });
const R = sandbox.__R;
const DASH = (R.RM_ABILITIES || []).find((a) => a.id === 'dash');
check('the real Dash ability: base cooldown 3 s (setup)', DASH && DASH.cd === 3, J(DASH));
const NOVA = (R.RM_ABILITIES || []).find((a) => a.id === 'nova');
const has = (k) => typeof R.RealmArena.prototype[k] === 'function';
check('RealmArena has build1Mul and setBuild1', has('build1Mul') && has('setBuild1'));

// a bare arena: only what _abCd / _unl / heroLevel / build1Mul read
function arena({ cls, level = 5, build1, role = 'solo', team = null, hero = true } = {}) {
  const a = Object.create(R.RealmArena.prototype);
  a.save = R.rmCleanSave({ level, build1 });
  a._hu = hero ? { cls: cls || 'bruiser', level, key: null, agg: null } : null;
  a.team = team; a.role = role;
  return a;
}
const cd = (opts) => arena(opts)._abCd(DASH);

check('default Lv 5: 3.00 s (unchanged)', near(cd({}), 3));
check('default Lv 16 (Dash II): 2.50 s (unchanged)', near(cd({ level: 16 }), 2.5), cd({ level: 16 }));
check('b Lv 5: 2.70 s', near(cd({ build1: 'b' }), 2.7), cd({ build1: 'b' }));
check('b Lv 16 (Dash II): 2.25 s', near(cd({ build1: 'b', level: 16 }), 2.25), cd({ build1: 'b', level: 16 }));
const slip = cd({ build1: 'b', level: 16, cls: 'trickster' }), slip0 = cd({ level: 16, cls: 'trickster' });
check('trickster Lv 16: Slippery and b stack (2.5 x 0.87 x 0.9 = 1.9575 s), above the 1 s floor', near(slip, 2.5 * 0.87 * 0.9) && slip >= 1 && near(slip0, 2.5 * 0.87), J([slip, slip0]));
check('b with no hero (picker closed): 2.70 s (the build is an account choice)', near(cd({ build1: 'b', hero: false }), 2.7) && near(cd({ hero: false }), 3));
loc.search = '?unlocks=0';
check('b with ?unlocks=0: 2.70 s; default 3.00 s', near(cd({ build1: 'b', level: 16 }), 2.7) && near(cd({ level: 16 }), 3), J([cd({ build1: 'b', level: 16 }), cd({ level: 16 })]));
loc.search = '?build1=0';
check('?build1=0 kill switch: b reads as the default Dash', near(cd({ build1: 'b' }), 3) && near(cd({ build1: 'b', level: 16 }), 2.5));
loc.search = '';
check('co-op guest: b 2.70 s stays (above the 2.4 s floor); Dash II + b (2.25 s) is floored to 2.4 s', near(cd({ build1: 'b', role: 'guest', team: { isPvp: false } }), 2.7) && near(cd({ build1: 'b', level: 16, role: 'guest', team: { isPvp: false } }), 2.4));
check('PvE team host keeps b', near(cd({ build1: 'b', role: 'host', team: { isPvp: false } }), 2.7));
check('duel ignores b (host and guest)', near(cd({ build1: 'b', role: 'host', team: { isPvp: true } }), 3) && near(cd({ build1: 'b', role: 'guest', team: { isPvp: true } }), 3));
check('"a" (long dash) is not shipped: no effect on the cooldown', near(cd({ build1: 'a' }), 3) && near(cd({ build1: 'a', level: 16 }), 2.5));
check('junk build1 has no effect', ['c', 1, {}, 'B', ''].every((v) => near(cd({ build1: v }), 3)));
check('other abilities are untouched by b', NOVA && arena({ build1: 'b' })._abCd(NOVA) === arena({})._abCd(NOVA));
check('build1Mul: b = { cd 0.9, dist 1 }; default / duel = { 1, 1 }', (() => { const m = arena({ build1: 'b' }).build1Mul(), d = arena({}).build1Mul(), p = arena({ build1: 'b', team: { isPvp: true } }).build1Mul(); return near(m.cd, 0.9) && m.dist === 1 && d.cd === 1 && d.dist === 1 && p.cd === 1; })());
{ // trap 1: the multiplier comes after the base clamp. A mod that would push the cooldown ABOVE base is clamped first, then b applies.
  const a = arena({ build1: 'b' }); a._unl = () => ({ ab: [{ ability: 'dash', field: 'cooldown', mode: 'mul', v: 1.5 }] });
  check('trap 1: clamp to the base first, then x0.90 (4.5 -> 3 -> 2.7, never 4.05 or 3)', near(a._abCd(DASH), 2.7), a._abCd(DASH));
}

// ---------- saves ----------
const base = { shards: 4, level: 5, items: [], nextUid: 1 };
const c0 = R.rmCleanSave(base);
check('old save (no keys): no build1 / build1Ask keys, byte-identical through clean and merge', !('build1' in c0) && !('build1Ask' in c0) && J(R.rmCleanSave(c0)) === J(c0) && J(R.rmMergeSave(c0, c0, { known: new Set() })) === J(c0));
check('rmCleanSave keeps exactly "a" / "b"', R.rmCleanSave({ ...base, build1: 'b' }).build1 === 'b' && R.rmCleanSave({ ...base, build1: 'a' }).build1 === 'a');
check('garbage build1 ("c", 1, {}, "B", null) is dropped', ['c', 1, {}, 'B', null, ['b']].every((v) => !('build1' in R.rmCleanSave({ ...base, build1: v }))));
check('build1Ask clamps to 0..2 (0 / junk = absent)', R.rmCleanSave({ ...base, build1Ask: 1 }).build1Ask === 1 && R.rmCleanSave({ ...base, build1Ask: 9 }).build1Ask === 2 && R.rmCleanSave({ ...base, build1Ask: 1.7 }).build1Ask === 1
  && ['x', -3, 0, null, {}, NaN, Infinity, '2'].every((v) => !('build1Ask' in R.rmCleanSave({ ...base, build1Ask: v }))));
const M = (a, b) => R.rmMergeSave({ ...base, ...a }, { ...base, ...b }, { known: new Set() });
check('merge: both set and different -> mine wins', M({ build1: 'b' }, { build1: 'a' }).build1 === 'b' && M({ build1: 'a' }, { build1: 'b' }).build1 === 'a');
check('merge: only one side has it -> taken (a stripped copy never loses the choice)', M({}, { build1: 'b' }).build1 === 'b' && M({ build1: 'b' }, {}).build1 === 'b');
check('merge: build1Ask takes the max', M({ build1Ask: 1 }, { build1Ask: 2 }).build1Ask === 2 && M({ build1Ask: 2 }, {}).build1Ask === 2 && !('build1Ask' in M({}, {})));
{
  const a = arena({}); let wrote = 0; a.onSave = (sv) => { wrote++; return true; };
  const ok = a.setBuild1('b');
  check('setBuild1("b"): sets realm.build1, writes once, the next Dash cooldown is 2.70 s', ok === true && a.save.build1 === 'b' && wrote === 1 && near(a._abCd(DASH), 2.7));
  const b = arena({}); let w2 = 0; b.onSave = () => { w2++; };
  check('setBuild1 refuses "a" (not shipped), junk and null; nothing written', ['a', 'c', null, 1, undefined].every((v) => b.setBuild1(v) === false) && w2 === 0 && !('build1' in b.save));
}

console.log(`cyc21-id64-dash-build: ${n - bad}/${n}`);
if (bad) { console.log('FAILED'); process.exit(1); }
console.log('ALL PASSED');
