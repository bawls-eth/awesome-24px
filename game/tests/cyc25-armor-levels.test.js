// Cycle 25 S (cyc25-gear), owner: "Fix armour upgrade levels". Node only, no browser, no network.
// Forged ARMOUR perks now level like weapon perks (optional `l` 2..50 on f / fx, v(n) = v1 x n^0.85, cost x1.25^l, 3 distinct perks) with gear stacking on.
//  A. MMGearForge: without the new { armor: true } option every old caller keeps "armour never levels"; with it armour levelOptions / levelUp work and
//     addPerk / replacePerk keep the other perks' levels.
//  B. realm.js (loaded whole, a bare arena): each armour perk level visibly adds its stat (vital -> HP, ward -> guard, fleet -> speed, resist -> resist,
//     mend -> regen), monotonic over Lv 1 / 5 / 10 / 25 / 50; the limits stay (resist <= 40%, regen within the mend ceiling, finite, no stat < 0).
//  C. forgeLevelOptions gives armour real before -> after defensive stats; forgeLevelUp charges the shown cost and raises the level.
//  D. saves: rmCleanSave keeps an armour l; rmMergeSave keeps the higher one; the realmLv mirror restores a stripped armour level.
//  E. ?stack=0: a stored armour level is ignored (stats = level 1 exactly) and no level options exist.
// Prints the Lv 1/5/10/25/50 table (three families, T7 / T9 / T12, Epic). T5 cannot be forged (the forge opens at T7).
// Run: node game/tests/cyc25-armor-levels.test.js     (REALM_SRC / FORGE_SRC=path run it against other copies)
const fs = require('fs'), path = require('path'), vm = require('vm');
const G = require('../shared/mm-gear.js'), A = require('../shared/mm-gear-affix.js'), K = require('../shared/mm-gear-stack.js'), U = require('../shared/mm-unlocks.js');
const F = process.env.FORGE_SRC ? (() => { const m = { exports: {} }; vm.runInNewContext(fs.readFileSync(process.env.FORGE_SRC, 'utf8'), { module: m, exports: m.exports, require: (x) => require(path.join(__dirname, '../shared', path.basename(x))), MMGear: G, MMGearAffix: A, globalThis: {} }); return m.exports; })() : require('../shared/mm-gear-forge.js');
let n = 0, bad = 0;
function check(name, ok, info) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (info ? ' :: ' + String(info).slice(0, 500) : '')); } }
const J = JSON.stringify;
const src = fs.readFileSync(process.env.REALM_SRC || path.join(__dirname, '../realm.js'), 'utf8');
function load(stack) {
  const sb = { console, MMGear: G, MMGearAffix: A, MMGearForge: F, MMUnlocks: U, location: { search: '' }, URLSearchParams, setTimeout, clearTimeout, Math, JSON,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  if (stack) sb.MMGearStack = K;
  vm.createContext(sb);
  vm.runInContext(src + '\n;globalThis.__R = { RealmArena, rmCleanSave, rmMergeSave, RM_STACK_ON, rmLvRestore: typeof rmLvRestore === "function" ? rmLvRestore : null, rmLvKeepOf: typeof rmLvKeep === "function" ? rmLvKeep : null };', sb, { filename: 'realm.js' });
  return sb.__R;
}
const R = load(true), R0 = load(false);
const FAM_CLS = { light: 'ranger', robe: 'frostcaller', heavy: 'paladin' };
function arena(Rx, items, eq, cls) {
  const a = Object.create(Rx.RealmArena.prototype);
  a.save = Rx.rmCleanSave({ level: 30, items: JSON.parse(J(items)), eq: Object.assign({}, eq), nextUid: 100, shards: 1e6, dust: 1e6 });
  a._hu = { cls, level: 30, key: null, agg: null }; a.team = null; a.role = 'solo';
  a.player = { x: 0, y: 0 }; a._snd = () => {}; a._itemText2 = () => {}; a._afterGearChange = () => {}; a.onSave = () => {}; a.resyncSave = () => {};
  a._dustTxnStart = () => null; a._dustTxnCommit = () => true; a.renderBackpack = () => {};
  return a;
}
// an armour piece with ONE forged perk `pid` (a seed where it is forgeable) at level l
function piece(fam, t, pid, l, r = 3) {
  for (let s = 1; s < 3000; s++) {
    const it = { n: 1, id: G.armorId(fam, t), r, t, a: s, f: { id: pid, v: 0.001 } };
    const p = F.perks(it); if (p && p.length === 1 && p[0].id === pid) { it.f = { id: pid, v: p[0].v }; if (l > 1) it.f.l = l; return it; }
  }
  return null;
}
const stat = (a) => { const st = a._calcStats({ eqOverride: {} }); return { hp: st.maxHp, guard: st.guard, speed: st.speed, resist: st.resist, regen: st.regen, all: st }; };

// ---------- A. module ----------
const arm9 = piece('robe', 9, 'vital', 4);
check('setup: a T9 Epic robe with a forged vital', !!arm9, J(arm9));
check('module, no option (every old caller): armour levelOptions [] and the stored l reads 1', J(F.levelOptions(arm9)) === '[]' && F.levelUp(arm9, 0) === null && F.perks(arm9)[0].l === undefined);
const lo = F.levelOptions(arm9, { armor: true });
check('module, { armor: true }: armour levelOptions at Lv 4 -> 5 with the x1.25^l cost', lo && lo.length === 1 && lo[0].l === 4 && lo[0].next === 5 && J(lo[0].cost) === J(F.levelCost(9, 3, 4)), J(lo));
const up = F.levelUp(arm9, 0, { armor: true });
check('module: levelUp keeps the level-1 v and stores l 5', up && up.f.l === 5 && up.f.v === arm9.f.v, J(up));
const ad = F.addPerk(arm9, (F.addOptions(arm9) || [])[0] && F.addOptions(arm9)[0].id, { armor: true });
check('module: addPerk with the option keeps the armour perk level', ad && ad.f.l === 4 && ad.fx && ad.fx.length === 1, J(ad));

// ---------- B. each perk level adds its stat ----------
const LV = [1, 5, 10, 25, 50];
const KEY = { vital: 'hp', ward: 'guard', fleet: 'speed', resist: 'resist', mend: 'regen' };
const table = [];
['light', 'robe', 'heavy'].forEach((fam) => [7, 9, 12].forEach((t) => {
  const row = { fam, t };
  Object.keys(KEY).forEach((pid) => {
    const vals = LV.map((l) => { const it = piece(fam, t, pid, l); if (!it) return null; return stat(arena(R, [it], { armor: 1 }, FAM_CLS[fam]))[KEY[pid]]; });
    const v0 = (() => { const it = piece(fam, t, pid, 1); return it ? stat(arena(R0, [Object.assign({}, it, { f: Object.assign({}, it.f, { l: 25 }) })], { armor: 1 }, FAM_CLS[fam]))[KEY[pid]] : null; })();
    row[pid] = vals; row[pid + '0'] = v0;
  });
  table.push(row);
}));
table.forEach((r) => {
  const tag = `${r.fam} T${r.t}`;
  check(`${tag}: vital levels raise HP at every step (Lv 1 < 5 < 10 < 25 < 50)`, r.vital.every((v, i) => v !== null && (i === 0 || v > r.vital[i - 1])), J(r.vital));
  check(`${tag}: ward levels raise guard (Lv 1 < 5 < 10 < 25 < 50)`, r.ward.every((v, i) => v !== null && (i === 0 || v > r.ward[i - 1])), J(r.ward));
  check(`${tag}: fleet levels raise speed (Lv 1 < 5 < 10 < 25 < 50)`, r.fleet.every((v, i) => v !== null && (i === 0 || v > r.fleet[i - 1])), J(r.fleet));
  check(`${tag}: resist levels raise resist until the 40% limit, never above it`, r.resist.every((v, i) => v !== null && v <= 0.4 + 1e-12 && (i === 0 || v > r.resist[i - 1] || v >= 0.4 - 1e-12)) && r.resist[4] >= 0.4 - 1e-12, J(r.resist));
  check(`${tag}: mend levels raise regen up to the mend ceiling (${K.CURVES.mend.C}/s), never above it unless already there`, r.mend.every((v, i) => v !== null && Number.isFinite(v) && v <= Math.max(K.CURVES.mend.C, r.mend[0]) + 1e-9 && (i === 0 || v >= r.mend[i - 1])) && r.mend[1] > r.mend[0], J(r.mend));
  check(`${tag}: ?stack=0 ignores a stored Lv 25 (the stat equals level 1 on that page)`, ['vital', 'ward', 'fleet', 'resist', 'mend'].every((pid) => { const it = piece(r.fam, r.t, pid, 1); const one = stat(arena(R0, [it], { armor: 1 }, FAM_CLS[r.fam]))[KEY[pid]]; return one === r[pid + '0']; }));
});
{ const it = piece('heavy', 12, 'vital', 50); const s = stat(arena(R, [it], { armor: 1 }, 'paladin'));
  check('Lv 50 armour: every stat finite, none below 0', Object.keys(s.all).every((k) => typeof s.all[k] !== 'number' || (Number.isFinite(s.all[k]) && s.all[k] >= 0)), J(s.all)); }

// ---------- C. forge options / level up through the arena ----------
{ const it = piece('robe', 12, 'ward', 3); const a = arena(R, [it], { armor: 1 }, 'frostcaller');
  const o = a.forgeLevelOptions(1);
  check('forgeLevelOptions on armour: real before -> after defensive stats (guard rises), Lv 3 -> 4, cost = levelCost', o && o.length === 1 && o[0].arm && o[0].l === 3 && o[0].next === 4 && o[0].defNext.guard > o[0].def.guard && J(o[0].cost) === J(F.levelCost(12, 3, 3)) && o[0].def.guard === Math.round(stat(a).guard * 10) / 10, J(o));
  const d0 = a.save.dust; const nu = a.forgeLevelUp(1, 0); const ni = a.save.items.find((x) => x.n === nu);
  check('forgeLevelUp on armour: charged exactly, level 4 stored, still worn, guard = the shown after', nu && ni.f.l === 4 && a.save.dust === d0 - o[0].cost.dust && a.save.eq.armor === nu && Math.round(stat(a).guard * 10) / 10 === o[0].defNext.guard, J({ nu, ni, d: d0 - a.save.dust })); }
{ const a0 = arena(R0, [piece('robe', 12, 'ward', 3)], { armor: 1 }, 'frostcaller');
  check('?stack=0: no level options for armour', !a0.forgeLevelOptions(1)); }

// ---------- D. saves ----------
{ const it = piece('light', 9, 'fleet', 6); const sv = { level: 30, items: [it], eq: { armor: 1 }, nextUid: 5 };
  const c = R.rmCleanSave(sv);
  check('rmCleanSave keeps the armour level', c.items[0].f.l === 6, J(c.items[0]));
  const lo2 = Object.assign({}, it, { f: Object.assign({}, it.f, { l: 3 }) });
  const m = R.rmMergeSave({ level: 30, items: [lo2], eq: { armor: 1 }, nextUid: 5 }, sv);
  const mi = m && m.items && m.items.find((x) => x.n === 1);
  check('rmMergeSave keeps the higher armour level', mi && mi.f.l === 6, J(m && m.items));
  if (R.rmLvRestore) { const stripped = { level: 30, items: [Object.assign({}, it, { f: { id: it.f.id, v: it.f.v } })], eq: { armor: 1 }, nextUid: 5 };
    const keep = { v: 1, m: {} }; let key = null; try { key = vm.runInContext('rmFxKey', vm.createContext({})); } catch (e) { key = null; }
    const out = (() => { try { const sb = { console, MMGear: G, MMGearAffix: A, MMGearForge: F, MMGearStack: K, MMUnlocks: U, location: { search: '' }, URLSearchParams, setTimeout, clearTimeout, Math, JSON, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
      vm.createContext(sb); vm.runInContext(src + '\n;globalThis.__k = rmFxKey;', sb); keep.m[sb.__k(R.rmCleanSave(sv).items[0])] = { p: { [it.f.id]: 6 } }; return R.rmLvRestore(stripped, keep); } catch (e) { return { err: e.message }; } })();
    check('the realmLv mirror restores a stripped armour level', out && out.items && out.items[0].f.l === 6, J(out)); }
}

console.log('armour perk levels, Epic, hero class wearing that family (value at Lv 1 / 5 / 10 / 25 / 50):');
table.forEach((r) => console.log(`  ${r.fam} T${r.t}: HP(vital) ${r.vital.join('/')} · guard(ward) ${r.ward.map((x) => Math.round(x * 10) / 10).join('/')} · speed(fleet) ${r.fleet.map(Math.round).join('/')} · resist ${r.resist.map((x) => Math.round(x * 1000) / 10 + '%').join('/')} · regen(mend) ${r.mend.map((x) => Math.round(x * 100) / 100).join('/')}`));
console.log(`cyc25-armor-levels: ${n - bad}/${n}`);
if (bad) process.exit(1);
console.log('ALL PASSED');
