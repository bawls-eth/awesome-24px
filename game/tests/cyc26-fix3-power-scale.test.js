// Cycle 26 fix3 (beta M5: "enemy HP scaling outruns the real forge damage"): enemy HP scales with the REAL damage/s gain of forge levels
// (MMGearStack.threatDps / dpsFactor, the factor realm.js _gearDps and the forge panel's "Damage/s" use), not the power product. Node only.
//  A. API: dpsFactor / threatTotals / threatDps exist; dpsFactor counts swift, crit up to the fire path's cap (incl. its own crit), venom up to 100%.
//  B. The beta tester's case (Lv 20 ranger, T12 Epic Triple Shot bow, crit min(50%, 5% + keen)): Keen levelled past the crit cap adds no threat; a
//     Leech-only build has ratio exactly 1; no forge = ratio 1 (today's numbers).
//  C. Monotonic time-to-kill: hpScale(ratio) / gain strictly falls at every level 1..50 for several classes and two perk sets (gain = the independent
//     power-headroom-sim class-weapon DPS model); the tester's three builds: no forge > Lv 10 > Lv 38 on the Trial boss (the cycle 25 ratio had Lv 38
//     SLOWER than Lv 10: asserted as the "before" so the table stays honest).
//  D. realm.js wiring (source checks): _gearDps reads the fire path's crit (_critCtx), the ratio is MMGearStack.threatTotals of the full / no-level
//     totals, enemyHpScale reads it live; ?scale=0 / ?stack=0 still gate RM_SCALE_ON.
// Run: node game/tests/cyc26-fix3-power-scale.test.js
const fs = require('fs'), path = require('path');
const K = require('../shared/mm-gear-stack.js');
const F = require('../shared/mm-gear-forge.js');
const W = require('../shared/mm-weapons.js');
const LV = require('../design/beta/tools/power-level-sim.js');
const P = require('../design/beta/tools/power-headroom-sim.js');
let n = 0, bad = 0;
function check(name, ok, info) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (info ? ' :: ' + String(info).slice(0, 500) : '')); } }

// ---------- A ----------
const api = ['dpsFactor', 'threatTotals', 'threatDps'].every((k) => typeof K[k] === 'function');
check('module: MMGearStack.dpsFactor / threatTotals / threatDps exist', api);
if (!api) { console.log(`cyc26-fix3-power-scale: ${n - bad}/${n}`); process.exit(1); }
check('dpsFactor: (1 + swift) x (1 + crit) x (1 + venom / 2) with crit <= cap incl. own crit, venom <= 1; leech / reach / pierce / blast ignored',
  Math.abs(K.dpsFactor({ swift: 1, keen: 0.3, venom: 0.4, leech: 9, reach: 9, pierce: 3, blast: 30 }) - 2 * 1.3 * 1.2) < 1e-12 &&
  Math.abs(K.dpsFactor({ keen: 2 }) - 2) < 1e-12 && Math.abs(K.dpsFactor({ keen: 2 }, { crit0: 0.05, critCap: 0.5 }) - 1.5) < 1e-12 &&
  Math.abs(K.dpsFactor({ keen: 0.2 }, { crit0: 0.05, critCap: 0.5 }) - 1.25) < 1e-12 && Math.abs(K.dpsFactor({ venom: 5 }) - 1.5) < 1e-12 && K.dpsFactor({}) === 1);
check('dpsFactor: hostile input -> finite >= 1', [null, undefined, 3, 'x', [], { keen: NaN, swift: Infinity, venom: -1 }].every((t) => { const v = K.dpsFactor(t, { crit0: NaN, critCap: -2 }); return Number.isFinite(v) && v >= 1; }));

// ---------- B: the tester's builds ----------
const SIM = require('../design/beta/tools/power-scale-sim.js');
const CTX = SIM.BETA_CTX, kn = { knee: K.knee([12]) };
check('beta ctx = the bow_triple fire path: own crit 5%, crit cap 50% (realm.js _wShot)', CTX.critCap === 0.5 && CTX.crit0 === W.resolve('ranger', 'bow_triple', 3).crit && CTX.crit0 > 0);
// a T12 Epic Triple Shot with the given forged perks at level l (same builder shape as the tester's cyc26-beta-play.js `ttk` builds)
const VAL = { keen: 0.081, swift: 0.054, leech: 0.032 };
const G = require('../shared/mm-gear.js'), A = require('../shared/mm-gear-affix.js'), S = require('../shared/mm-gear-sets.js');
function bow(ids, l) {
  const w = { n: 1, id: 'wpn_bow_triple', r: 3, t: 12, a: 3 };
  if (ids.length) { w.f = { id: ids[0], v: VAL[ids[0]], l }; w.fx = ids.slice(1).map((id) => ({ id, v: VAL[id], l })); if (l <= 1) { delete w.f.l; w.fx.forEach((x) => { delete x.l; }); } }
  const arm = { n: 2, id: G.armorId('light', 12), r: 3, t: 12, a: 7 };
  const ps = F.perks(w) || [], wl = A.roll(w.id, 'weapon', 12, 3, w.a).slice(); ps.forEach((p) => wl.push({ id: p.id, v: p.base !== undefined ? p.base : p.v }));
  const lv = {}; let any = false; ps.forEach((p) => { if (p.l > 1) { lv[p.id] = (lv[p.id] || 0) + (p.v - p.base); any = true; } });
  const src = [A.sum(wl), A.sum(A.roll(arm.id, 'armor', 12, 3, 7))]; if (any) src.push({ lv });
  const sets = S.active({ weapon: w, armor: arm }, { uncapped: true }); if (sets.length) src.push(S.extras(sets));
  return src;
}
{ const s38 = bow(['keen', 'swift', 'leech'], 38), lf = K.levelFree(s38, kn), want = K.stack(s38.filter((x) => !x.lv), Object.assign({ uncapped: true }, kn)).totals, snap = JSON.stringify(s38);
  check('levelFree: null without a `lv` source, else the uncapped totals of the build without it; inputs never mutated', K.levelFree(bow([], 1), kn) === null && K.levelFree(null) === null && JSON.stringify(lf) === JSON.stringify(want) && JSON.stringify(s38) === snap); }
check('no forge and level-1 perks: threatDps exactly 1, hpScale exactly 1', K.threatDps(bow([], 1), kn, CTX) === 1 && K.threatDps(bow(['keen', 'swift', 'leech'], 1), kn, CTX) === 1 && K.hpScale(1) === 1);
const leech = [2, 10, 38, 50].map((l) => K.threatDps(bow(['leech'], l), kn, CTX));
check('Leech-only build levelled 2..50: threat ratio exactly 1 (no damage, no HP scale); the cycle 25 ratio also 1 here', leech.every((r) => r === 1) && [10, 50].every((l) => K.threat(bow(['leech'], l), kn) === 1), leech.join(' '));
// Keen alone: the bow crits at min(50%, 5% + keen); keen at level 1 = 8.1%, so past ~Lv 7 more Keen adds nothing
const keen = [5, 10, 20, 38, 50].map((l) => K.threatDps(bow(['keen'], l), kn, CTX)), keenOld = [10, 38].map((l) => K.threat(bow(['keen'], l), kn));
check('Keen levelled past the 50% crit cap: the ratio stops rising (Lv 10 = 20 = 38 = 50 = 1.5 / 1.131), and it is far below the cycle 25 power ratio (1.85 at Lv 38)',
  keen[0] > 1 && keen[1] > keen[0] && [2, 3, 4].every((i) => Math.abs(keen[i] - keen[1]) < 1e-12) && Math.abs(keen[1] - 1.5 / (1 + 0.05 + 0.081)) < 1e-9 && keenOld[1] > keen[3] * 1.3,
  JSON.stringify({ keen, keenOld }));
const B = SIM.beta([0, 1, 10, 38]), at = (l) => B.find((b) => b.L === l);
check('tester builds: Trial boss after the fix strictly faster with every step (no forge > Lv 1 > Lv 10 > Lv 38)', at(0).trialAfter > at(1).trialAfter && at(1).trialAfter > at(10).trialAfter && at(10).trialAfter > at(38).trialAfter, B.map((b) => b.trialAfter.toFixed(2)).join(' > '));
check('tester builds BEFORE (cycle 25 power ratio, B 0.7): Lv 38 was slower than Lv 10 (the bug the beta measured)', at(38).trialBefore > at(10).trialBefore, `${at(10).trialBefore.toFixed(2)} vs ${at(38).trialBefore.toFixed(2)}`);
check('tester builds: Lv 38 ratio = the real gain over level-1 perks (gain Lv 38 / gain Lv 1), below the cycle 25 3.84', Math.abs(at(38).rNew - at(38).gain / at(1).gain) < 1e-9 && at(38).rOld > 3.8 && at(38).rNew < 2.8, JSON.stringify(at(38)));
check('tester builds: Godlands kills/min after rise with every step and stay rewards-neutral at no forge', at(0).kpmAfter === at(0).kpmBefore && at(1).kpmAfter < at(10).kpmAfter && at(10).kpmAfter < at(38).kpmAfter);

// ---------- C: monotonic TTK over levels 1..50 ----------
const CLS = ['rogue', 'ranger', 'warlock', 'paladin', 'frostcaller', 'punk'];
const WPN = (a) => ({ n: 1, id: 'sparkwand', r: 3, t: 12, a, sig: 'venom' });
function perked(L, ids) { let w = WPN(5); ids.forEach((id) => { w = F.addPerk(w, id) || w; }); return LV.levelled(w, L); }
const legal = (F.addOptions(WPN(5)) || []).map((x) => x.id);
const SETS = [['swift', 'blast', 'pierce'], ['swift', 'reach']];
check('the perk sets are legal on the T12 sparkwand (sig venom)', SETS.every((ids) => ids.every((id) => legal.indexOf(id) >= 0)), JSON.stringify(legal));
const none = [2, 10, 50].map((L) => K.threatDps(LV.sourcesOf('rogue', perked(L, ['blast', 'pierce', 'reach'])), kn, { crit0: 0.1, critCap: 0.5 }));
check('Blast / Pierce / Reach levelled (no single-target damage): ratio exactly 1, enemy HP untouched', none.every((r) => r === 1), none.join(' '));
const bad1 = [];
CLS.forEach((cls) => SETS.forEach((ids) => {
  const b12 = P.base(cls, 12, 3), ctx = { crit0: W.resolve(cls, 'base', 0).crit || 0, critCap: 0.5 };
  const d1 = P.singleDps(cls, b12, LV.stackedLv(cls, perked(1, ids)).totals);
  let prev = Infinity;
  for (let L = 1; L <= 50; L++) {
    const w = perked(L, ids), src = LV.sourcesOf(cls, w), gain = P.singleDps(cls, b12, K.stack(src, Object.assign({ uncapped: true }, kn)).totals) / d1;
    const ttk = K.hpScale(K.threatDps(src, kn, ctx)) / gain;
    if (!(ttk < prev - 1e-12)) bad1.push(`${cls}/${ids.join('+')}/L${L}: ${ttk.toFixed(5)} >= ${prev.toFixed(5)}`);
    prev = ttk;
  }
}));
// the tester's ranger bow with Keen / Swift / Leech: gain = real dpsFactor with the bow's crit (an independent check of the same factor)
{ let prev = Infinity; const d1 = K.dpsFactor(K.stack(bow(['keen', 'swift', 'leech'], 1), Object.assign({ uncapped: true }, kn)).totals, CTX);
  for (let L = 1; L <= 50; L++) { const src = bow(['keen', 'swift', 'leech'], L), g = K.dpsFactor(K.stack(src, Object.assign({ uncapped: true }, kn)).totals, CTX) / d1, ttk = K.hpScale(K.threatDps(src, kn, CTX)) / g;
    if (!(ttk < prev - 1e-12)) bad1.push(`ranger bow keen+swift+leech/L${L}: ${ttk.toFixed(5)} >= ${prev.toFixed(5)}`); prev = ttk; } }
check('time-to-kill strictly falls at every forge level 1..50 (6 classes x 2 perk sets on the sparkwand, class-weapon DPS model; the beta ranger bow Keen + Swift + Leech)', bad1.length === 0, bad1.slice(0, 6).join(' | '));
// the plain bolt (crit cap 100%, crit0 0) on the same builds: the ratio IS the factor gain, so TTK = r^(B - 1) strictly falls while r rises
const bad2 = [];
SETS.forEach((ids) => { let prev = Infinity; for (let L = 1; L <= 50; L++) { const src = LV.sourcesOf('rogue', perked(L, ids)); const r = K.threatDps(src, kn, { crit0: 0, critCap: 1 });
  const g = K.dpsFactor(K.stack(src, Object.assign({ uncapped: true }, kn)).totals) / K.dpsFactor(K.stack(LV.sourcesOf('rogue', perked(1, ids)), Object.assign({ uncapped: true }, kn)).totals);
  const ttk = K.hpScale(r) / g; if (!(ttk < prev - 1e-12) || Math.abs(r - g) > 1e-9) bad2.push(`L${L} r ${r} g ${g}`); prev = ttk; } });
check('plain bolt: ratio = the real gain over level 1 and time-to-kill strictly falls 1..50', bad2.length === 0, bad2.slice(0, 4).join(' | '));
SIM.setGame(false);
const LVLS = [0, 1, 5, 10, 25, 50], rows = SIM.run(10, LVLS), row = (c, L) => rows.find((r) => r.cls === c && r.L === L), all = Object.keys(SIM.BOSS);
const fast50 = Math.min(...all.map((c) => row(c, 50).bossAfter));
check('sim, class-weapon crit model: Lv 50 zone 3 boss solo for the fastest class in 45-60 s, every class strictly faster per level', fast50 >= 45 && fast50 <= 60 && all.every((c) => LVLS.every((L, i) => i < 2 || row(c, L).bossAfter < row(c, LVLS[i - 1]).bossAfter)), fast50.toFixed(2));

// ---------- D: realm.js wiring ----------
const realm = fs.readFileSync(path.join(__dirname, '..', 'realm.js'), 'utf8');
check('realm: _gearDps reads the fire path crit (_critCtx) and caps venom at 100%', /_gearDps\(st\) \{ if \(!st\) return 0; const c = this\._critCtx\(\);[^\n]*Math\.min\(c\.critCap, c\.crit0 \+ \(st\.crit \|\| 0\)\)[^\n]*Math\.min\(1, st\.venom \|\| 0\)/.test(realm));
check('realm: _critCtx = 50% cap with the weapon style / class volley crit, else the plain bolt', /_wpnOn\(\)\) return \{ crit0: this\.weapon\.crit > 0 \? this\.weapon\.crit : 0, critCap: 0\.5 \}/.test(realm) && /critCap: RM_STACK_ON \? 1 : 0\.5/.test(realm));
check('realm: the ratio is MMGearStack.threatTotals(full, no-level totals, _critCtx()), read live in enemyHpScale and refreshed with the weapon',
  /MMGearStack\.threatTotals\(t\.full, t\.ref, this\._critCtx\(\)\)/.test(realm) && /let r = this\._threatR = this\._threatNow\(\);/.test(realm) && /this\.weapon = w;[^\n]*this\._threatR = this\._threatNow\(\);/.test(realm) && !/MMGearStack\.threat\(src/.test(realm));
check('realm: _threatNow is 1 without RM_SCALE_ON (?scale=0 / ?stack=0) or without levels', /const t = this\._thrT; if \(!RM_SCALE_ON \|\| !t \|\|/.test(realm) && /const RM_SCALE_ON = RM_STACK_ON && !rmFlagOff\('scale'\)/.test(realm));

console.log(`cyc26-fix3-power-scale: ${n - bad}/${n}`);
if (bad) process.exit(1);
