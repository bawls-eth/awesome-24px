// Cycle 29 A1: armour-LEVEL ceilings (Vital excess knee +75% / ceiling +125%, Ward excess knee 12 / ceiling 18 guard), the 1 s leech lock after a hit
// and the 33% damage floor (MMStats.damageTaken). Node only (realm.js loaded whole into a vm, a bare arena), no browser, no network.
// Run: node game/tests/cyc29-a1-armour-ceilings.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const G = require('../shared/mm-gear.js'), A = require('../shared/mm-gear-affix.js'), K = require('../shared/mm-gear-stack.js'), U = require('../shared/mm-unlocks.js'), F = require('../shared/mm-gear-forge.js'), S = require('../shared/mm-stats.js');
let n = 0, bad = 0;
function check(name, ok, info) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (info ? ' :: ' + String(info).slice(0, 400) : '')); } }
const J = JSON.stringify;
const src = fs.readFileSync(path.join(__dirname, '../realm.js'), 'utf8');
function load(stack) {
  const sb = { console, MMGear: G, MMGearAffix: A, MMGearForge: F, MMUnlocks: U, MMStats: S, location: { search: '' }, URLSearchParams, setTimeout, clearTimeout, Math, JSON, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  if (stack) sb.MMGearStack = K;
  vm.createContext(sb);
  vm.runInContext(src + '\n;globalThis.__R = { RealmArena, rmCleanSave, rmLvKnee: typeof rmLvKnee === "function" ? rmLvKnee : null };', sb, { filename: 'realm.js' });
  return sb.__R;
}
const R = load(true), R0 = load(false);
function arena(Rx, items) {
  const a = Object.create(Rx.RealmArena.prototype);
  a.save = Rx.rmCleanSave({ level: 30, items: JSON.parse(J(items)), eq: { armor: 1 }, nextUid: 100, shards: 1e6, dust: 1e6 });
  a._hu = { cls: 'paladin', level: 30, key: null, agg: null }; a.team = null; a.role = 'solo'; a.player = { x: 0, y: 0 };
  return a;
}
function piece(pid, l) {
  for (let s = 1; s < 3000; s++) {
    const it = { n: 1, id: G.armorId('heavy', 12), r: 3, t: 12, a: s, f: { id: pid, v: 0.001 } };
    const p = F.perks(it); if (p && p.length === 1 && p[0].id === pid) { it.f = { id: pid, v: p[0].v }; if (l > 1) it.f.l = l; return it; }
  }
  return null;
}
const st = (Rx, pid, l) => { const s = arena(Rx, [piece(pid, l)])._calcStats({ eqOverride: {} }); return { hp: s.maxHp, guard: s.guard }; };

// ---- ceilings ----
const kn = R.rmLvKnee;
check('rmLvKnee: identity to the knee, strictly rising, never above the ceiling, junk -> 0', !!kn && kn(0.5, 0.75, 1.25) === 0.5 && kn(0.75, 0.75, 1.25) === 0.75 && kn(1, 0.75, 1.25) > 0.75 && kn(1e6, 0.75, 1.25) <= 1.25 && kn(2, 0.75, 1.25) > kn(1, 0.75, 1.25) && kn(NaN, 1, 2) === 0);
const LV = [1, 5, 10, 25, 50], V = LV.map((l) => st(R, 'vital', l).hp), W = LV.map((l) => st(R, 'ward', l).guard);
check('vital levels still strictly raise HP (Lv 1 < 5 < 10 < 25 < 50)', V.every((v, i) => i === 0 || v > V[i - 1]), J(V));
check('ward levels still strictly raise guard (Lv 1 < 5 < 10 < 25 < 50)', W.every((v, i) => i === 0 || v > W[i - 1]), J(W));
// the level excess is added to the (1 + vital) multiplier, so HP(Lv 50) / HP(Lv 1) < (1 + v1 + 1.25) / (1 + v1) (v1 = the Lv 1 forged vital, about +11%)
check('vital: Lv 50 HP is at most x2.2 of Lv 1 (856 vs 403) (was x3.6 uncapped: +300%), Lv 25 -> 50 gains under 8%', V[4] / V[0] < 2.2 && (V[4] - V[3]) / V[3] < 0.08, J(V));
check('ward: guard gained by levels never exceeds 18 (Lv 50 - Lv 1), Lv 25 -> 50 under +3', W[4] - W[0] <= 18 + 1e-6 && W[4] - W[3] < 3, J(W));
check('below the knee nothing changes: Lv 5 ward gain is under 12 and positive', W[1] - W[0] < 12 && W[1] > W[0]);
check('?stack=0: a stored Lv 50 equals Lv 1 (stacking contract kept)', st(R0, 'vital', 50).hp === st(R0, 'vital', 1).hp);
check('no forge (plain armour): finite stats, guard > 0', (() => { const s = arena(R, [{ n: 1, id: G.armorId('heavy', 12), r: 3, t: 12 }])._calcStats({ eqOverride: {} }); return Number.isFinite(s.maxHp) && s.guard > 0; })());

// ---- damage floor ----
check('MMStats floor is 33%: 10 vs guard 50 = 4, 37 vs guard 50 = 13, 37 vs guard 10 = 27 (above the floor unchanged)', S.damageTaken(10, 50) === 4 && S.damageTaken(37, 50) === 13 && S.damageTaken(37, 10) === 27 && S.GUARD_FLOOR === 0.33);
{ const a = arena(R, []); a.stats = { guard: 60 }; a.player = { _stm: null };
  check('realm _guarded uses the 33% floor (raw 37 -> 13)', a._guarded(37) === 13, a._guarded(37)); }

// ---- leech lock ----
function bare(hurt) {
  const a = Object.create(R.RealmArena.prototype); a.team = null; a.role = 'solo'; a.state = 'play'; a.down = false;
  a.stats = { leech: 1, regen: 0, maxHp: 100 }; a.player = { hp: 10, x: 0, y: 0 }; a._floatText = () => {}; a._syncHud = () => {};
  a._stT = 100; a._gHurtT = hurt; a._leechAcc = 3; a._leechCap = 3; return a;
}
const heal = (hurt) => { const a = bare(hurt); a._gearTick(0.016); return a.player.hp - 10; };
check('leech pays out when never hit and exactly 1.0 s after a hit', heal(undefined) === 3 && heal(99) === 3, J([heal(undefined), heal(99)]));
check('leech is locked 0.99 / 0.5 / 0 s after a hit', heal(99.01) === 0 && heal(99.5) === 0 && heal(100) === 0);
{ const a = bare(99.9); a._gearTick(0.016); const kept = a._leechAcc; a._stT = 101.1; a._gearTick(0.016);
  check('the locked leech bank is kept and paid when the lock ends (<= 3 HP)', kept === 3 && a.player.hp === 13, J([kept, a.player.hp])); }

console.log(`cyc29-a1-armour-ceilings: ${n - bad}/${n}`);
if (bad) process.exit(1);
console.log('ALL PASSED');
