// Cycle 24 S (owner: "Need changes to relm bullet weapons should have stacked perks so you can max weapons to very high levels stacking perks of the
// same to add more dps"): forge levels on WEAPON perks. Node only, no browser.
// Owner decision (later in cycle 24): "There shouldn't be a cap on dps".
//  A. MMGearForge level maths: the curve v(n) = v1 x n^0.85 (no finite limit), max level 50 (a save bound), geometric cost x1.25 per level, the
//     3-distinct-perk limit, an old item = level 1, hostile levels read 1, armour never levels, inputs never mutated, the stored v stays the level-1 value.
//  B. MMGearStack: opts.uncapped (the game path) has no weapon power ceiling; only crit <= 100%, pierce 3, resist 40% and numeric safety stay; the capped
//     path (no opts.uncapped) is still exactly cycle 23 (headroom 0.14) plus LEVEL_CEIL for the level excess; order independence; no stat below 0.
//  C. realm.js save code: rmCleanSave keeps `l` (weapons only, 2..50; hostile values dropped); rmMergeSave keeps the higher level of the same item;
//     the realmLv mirror puts a level an old tab stripped back onto the same item (and never onto a different one); a save without levels is byte-identical.
//  D. The pins: weapons with no forge perks keep the pin (T12 Epic / old Epic Spark Wand <= 1.9, every class, every seed); with perks / levels there is
//     no ceiling, so the test is monotonic: more levels = strictly more DPS for every class, finite numbers, up to Lv 50.
//  E. ?stack=0: realm.js only sends levels to MMGearStack on the stacking path (the _forgedListOf / _affixInto guards).
// Run: node game/tests/cyc24-forge-levels.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const A = require('../shared/mm-gear-affix.js');
const G = require('../shared/mm-gear.js');
const F = require('../shared/mm-gear-forge.js');
const K = require('../shared/mm-gear-stack.js');
const SIM = require('../design/beta/tools/power-level-sim.js');
const HS = require('../design/beta/tools/power-headroom-sim.js');
let n = 0, bad = 0;
function check(name, ok, info) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (info ? ' :: ' + String(info).slice(0, 400) : '')); } }
const J = JSON.stringify;
const near = (a, b, e) => Math.abs(a - b) <= (e || 1e-9);

// ---------- A. level maths ----------
check('module: MAX_LEVEL 50, LEVEL_EXP 0.85, LEVEL_COST_RATIO 1.25, levelOptions / levelUp exist', F.MAX_LEVEL === 50 && F.LEVEL_EXP === 0.85 && F.LEVEL_COST_RATIO === 1.25 && typeof F.levelOptions === 'function' && typeof F.levelUp === 'function');
if (typeof F.levelUp !== 'function') { console.log(`cyc24-forge-levels: ${n - bad}/${n}`); process.exit(1); }
const L50 = Array.from({ length: 50 }, (_, k) => k + 1);
check('curve: levelMul(n) = n^0.85, strictly rising at EVERY level to 50, each step a little smaller, no finite limit (Lv 50 > 25x)', L50.every((k) => near(F.levelMul(k), Math.pow(k, 0.85))) &&
  L50.slice(1).every((k) => F.levelMul(k) > F.levelMul(k - 1) && (k < 3 || F.levelMul(k) - F.levelMul(k - 1) < F.levelMul(k - 1) - F.levelMul(k - 2))) && F.levelMul(50) > 25 && F.levelMul(50) - F.levelMul(49) > 0.4);
check('curve: levels past the save bound read 50, hostile levels read 1', near(F.levelMul(99), F.levelMul(50)) && near(F.levelMul(0), 1) && near(F.levelMul(2.5), 1) && near(F.levelMul('3'), 1));
const W0 = Object.freeze({ n: 1, id: 'sparkwand', r: 3, t: 12, a: 5, sig: 'venom' });
let w = F.addPerk(W0, 'swift');
const v1 = F.perks(w)[0].v;
check('setup: a T12 Epic wand with a forged Swift (level 1)', v1 === 0.054 && !('l' in F.perks(w)[0]), J(F.perks(w)));
const lo = F.levelOptions(w);
check('levelOptions: Lv 1 -> 2, value v1 x levelMul(2), cost = base x 1.25 (rounded)', lo.length === 1 && lo[0].l === 1 && lo[0].next === 2 && lo[0].max === 50 && near(lo[0].vNext, Math.round(v1 * F.levelMul(2) * 1000) / 1000) &&
  lo[0].cost.dust === 188 && lo[0].cost.shards === 188, J(lo));
const snapW = J(w);
const w2 = F.levelUp(w, 0);
check('levelUp: a new frozen item, the input is not mutated, f gets l = 2 and keeps the level-1 v', J(w) === snapW && Object.isFrozen(w2) && w2.f.l === 2 && w2.f.v === v1 && w2.f.id === 'swift', J(w2));
check('perks(): the levelled value, l and base', F.perks(w2)[0].l === 2 && near(F.perks(w2)[0].v, Math.round(v1 * F.levelMul(2) * 1000) / 1000) && F.perks(w2)[0].base === v1, J(F.perks(w2)));
let wm = w; const costs = [];
for (let l = 1; l < 50; l++) { costs.push(F.levelOptions(wm)[0].cost.dust); wm = F.levelUp(wm, 0); }
check('save bound: 49 level-ups reach Lv 50, then levelUp returns null and next / cost are null', wm.f.l === 50 && F.levelUp(wm, 0) === null && F.levelOptions(wm)[0].next === null && F.levelOptions(wm)[0].cost === null, J(wm.f));
check('cost growth: each level costs ~1.25x the previous one (geometric, rounding only), finite at Lv 49 -> 50', costs.every((c, i) => i === 0 || Math.abs(c / costs[i - 1] - 1.25) < 0.01) && costs[0] === 188 && costs.every((c) => Number.isFinite(c) && c > 0), J(costs.slice(0, 5)));
check('cost total = base x sum 1.25^l: Lv 1 -> 10 = 4 838 dust (T12 Epic)', J(F.levelCostTotal(12, 3, 1, 10)) === J({ dust: 4838, shards: 4838 }) && costs.slice(0, 9).reduce((s, c) => s + c, 0) === 4838);
check('the value at Lv 50 is v1 x 50^0.85 on the 0.001 grid (Swift > +140%)', near(F.perks(wm)[0].v, Math.round(v1 * F.levelMul(50) * 1000) / 1000) && F.perks(wm)[0].v > 1.4, J(F.perks(wm)));
// 3-perk limit: levels never add a perk; levelling perk 2 keeps the others
let w3 = F.addPerk(F.addPerk(w2, 'blast'), 'reach');
w3 = F.levelUp(F.levelUp(w3, 1), 1);
check('3-perk limit: 3 distinct perks, levels on 2 of them, addOptions is empty', F.perks(w3).length === 3 && F.addOptions(w3).length === 0 && J(F.perks(w3).map((p) => [p.id, p.l || 1])) === J([['swift', 2], ['blast', 3], ['reach', 1]]), J(F.perks(w3)));
check('the same perk id is never added twice (a level is the only way to stack it)', F.addPerk(w2, 'swift') === null);
check('replacePerk: the other perks keep their levels, the new perk is level 1', (() => { const r = F.replacePerk(w3, 2, 'pierce'); const p = F.perks(r); return J(p.map((x) => [x.id, x.l || 1])) === J([['swift', 2], ['blast', 3], ['pierce', 1]]); })());
check('an old item (no l) is level 1: perks() is exactly the cycle 19 shape', J(F.perks({ n: 1, id: 'sparkwand', r: 3, t: 12, a: 5, sig: 'venom', f: { id: 'swift', v: 0.054 } })) === J([{ id: 'swift', v: 0.054 }]));
const hostile = [99, 0, -3, 2.5, '4', null, 1e9, NaN, { x: 1 }, 51];
check('hostile stored levels read 1 (value = level-1 value)', hostile.every((l) => { const p = F.perks({ n: 1, id: 'sparkwand', r: 3, t: 12, a: 5, sig: 'venom', f: { id: 'swift', v: 9, l: l } }); return p && p[0].v === 0.054 && !('l' in p[0]); }));
const ARM0 = { n: 1, id: G.armorId('robe', 12), r: 3, t: 12, a: 3 }; const arm = F.addPerk(ARM0, (F.addOptions(ARM0) || [{}])[0].id);
check('armour perks never level: levelOptions [] and levelUp null; a stored l on armour reads 1', arm && J(F.levelOptions(arm)) === '[]' && F.levelUp(arm, 0) === null &&
  !('l' in F.perks(Object.assign({}, arm, { f: { id: arm.f.id, v: arm.f.v, l: 5 } }))[0]), J(arm));
check('hostile levelUp input: bad index / non-forged / junk -> null', F.levelUp(w2, 3) === null && F.levelUp(w2, -1) === null && F.levelUp(w2, '0') === null && F.levelUp(W0, 0) === null && F.levelUp(null, 0) === null && F.levelUp({ id: 'nope' }, 0) === null);

// ---------- B. MMGearStack ----------
const rolled = A.sum(A.roll('sparkwand', 'weapon', 12, 3, 17, 'venom').slice().concat([{ id: 'swift', v: 0.054 }]));
const base = K.stack([rolled, { hp: 50 }], { knee: K.knee([12]) });
check('capped path (no opts.uncapped), no lv source: still exactly cycle 23 (power hard 1.1596)', near(base.power.hard, 1.14 + 0.14 * 0.14) && base.power.lv === null && base.power.eff <= base.power.hard + 1e-9 && base.power.uncapped === false);
const unc = K.stack([rolled, { hp: 50 }], { knee: K.knee([12]), uncapped: true });
check('uncapped (the game path): every power affix adds fully (totals = raw for keen / swift / venom / blast), no hard power ceiling', ['keen', 'swift', 'venom', 'blast'].every((k) => unc.totals[k] === unc.raw[k]) && unc.power.hard === Infinity && near(unc.power.eff, unc.power.raw) && unc.power.eff > base.power.eff, J(unc.power));
const withLv = K.stack([rolled, { hp: 50 }, { lv: { swift: 0.27 } }], { knee: K.knee([12]), uncapped: true });
check('uncapped + lv source: the excess adds fully on top', near(withLv.totals.swift, unc.totals.swift + 0.27, 1e-9) && withLv.power.lv && withLv.power.lv.scale === 1 && J(withLv.raw) === J(unc.raw), J(withLv.power));
const huge = K.stack([rolled, { lv: { swift: 50, keen: 3, venom: 40, blast: 900 } }], { knee: K.knee([12]), uncapped: true });
check('uncapped: a huge excess is NOT held (power > 100), crit stays a chance (<= 100%), blast whole pixels, every total finite', huge.power.eff > 100 && huge.totals.keen === 1 && huge.totals.blast === Math.round(huge.totals.blast) && Object.keys(huge.totals).every((k) => Number.isFinite(huge.totals[k])), J(huge.totals));
const absurd = K.stack([{ swift: 1e300 }, { swift: 1e300 }, { lv: { venom: 1e308 } }], { knee: 1.14, uncapped: true });
check('numeric safety: absurd values are clamped at SAFE_MAX 1e9, never Infinity / NaN', absurd.totals.swift <= K.SAFE_MAX && absurd.totals.venom <= K.SAFE_MAX && Object.keys(absurd.totals).every((k) => Number.isFinite(absurd.totals[k])) && Number.isFinite(absurd.power.eff), J(absurd.totals));
const capLv = K.stack([rolled, { lv: { swift: 5, keen: 3, venom: 4, blast: 90 } }], { knee: K.knee([12]) });
check('capped path keeps LEVEL_CEIL 1.9 for the level excess (module behaviour, not used by the game)', capLv.power.lv.eff <= K.LEVEL_CEIL + 1e-9 && capLv.totals.keen <= 0.5);
const pier = K.stack([{ pierce: 1 }, { lv: { pierce: 5, reach: 0.4, leech: 0.2 } }], { knee: 1, uncapped: true });
check('uncapped: pierce stays hard-capped at 3 (a mechanic limit)', pier.totals.pierce === 3 && near(pier.totals.reach, 0.4) && near(pier.totals.leech, 0.2), J(pier.totals));
const s1 = K.stack([rolled, { lv: { swift: 0.2 } }, { lv: { blast: 20, keen: 0.1 } }], { knee: 1.14 }), s2 = K.stack([{ lv: { keen: 0.1, blast: 20 } }, { lv: { swift: 0.2 } }, rolled], { knee: 1.14 });
check('order independence with lv sources', J(s1) === J(s2));
const neg = K.stack([rolled, { lv: { swift: -1, keen: -5, venom: NaN, blast: Infinity } }], { knee: 1.14 });
check('hostile lv values are skipped (no stat below 0, same as no lv source)', J(neg.totals) === J(K.stack([rolled], { knee: 1.14 }).totals) && Object.keys(neg.totals).every((k) => k === 'speed' || neg.totals[k] >= 0));

// ---------- C. realm.js save code ----------
const store = new Map();
const fakeLS = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); }, clear: () => store.clear() };
const realmSrc = fs.readFileSync(path.join(__dirname, '../realm.js'), 'utf8');
const sandbox = { MMGear: G, MMGearAffix: A, console, localStorage: fakeLS };
vm.createContext(sandbox);
let R = null;
try {
  vm.runInContext(realmSrc.slice(0, realmSrc.indexOf('\nclass RealmArena')) + '\n;globalThis.__R = { rmCleanSave, rmMergeSave, rmReadStoredRealm, rmLvKeepOf, rmLvRestore, rmWriteFxKeep, RM_LV_KEEP_KEY, RM_PERK_LV_MAX };', sandbox, { filename: 'realm.js(top)' });
  R = sandbox.__R;
} catch (e) { check('realm.js exposes rmLvKeepOf / rmLvRestore / RM_LV_KEEP_KEY', false, e.message); }
if (R) {
  const realm = (items) => ({ shards: 100, bestWave: 3, kills: 9, deaths: 1, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 9, xp: 0, items, nextUid: 20, eq: { weapon: 7 }, dust: 40 });
  const WL = { n: 7, id: 'sparkwand', r: 3, t: 12, a: 5, sig: 'venom', u: 515151, f: { id: 'swift', v: 0.054, l: 4 }, fx: [{ id: 'blast', v: 11, l: 7 }, { id: 'reach', v: 0.097 }] };
  const cl = R.rmCleanSave(realm([WL]));
  check('rmCleanSave keeps l on f and fx entries of a weapon (and no l on a level-1 perk)', J(cl.items[0].f) === J({ id: 'swift', v: 0.054, l: 4 }) && J(cl.items[0].fx) === J([{ id: 'blast', v: 11, l: 7 }, { id: 'reach', v: 0.097 }]), J(cl.items[0]));
  const bad = R.rmCleanSave(realm(hostile.map((l, i) => ({ n: 30 + i, id: 'sparkwand', r: 3, t: 12, a: 5, f: { id: 'swift', v: 0.054, l } }))));
  check('rmCleanSave drops hostile levels (99, 0, -3, 2.5, "4", null, 1e9, NaN, object, 11)', bad.items.length === hostile.length && bad.items.every((it) => it.f && !('l' in it.f)), J(bad.items.map((x) => x.f)));
  const armL = R.rmCleanSave(realm([{ n: 9, id: G.armorId('robe', 12), r: 3, t: 12, a: 3, f: { id: 'vital', v: 0.1, l: 5 } }]));
  check('rmCleanSave: armour perks keep l (cycle 25 armour levels; was "never keep l")', armL.items[0].f && armL.items[0].f.l === 5 && J(armL.items[0].f) === J({ id: 'vital', v: 0.1, l: 5 }), J(armL.items[0]));
  const old = realm([{ n: 7, id: 'sparkwand', r: 3, t: 12, a: 5, sig: 'venom', f: { id: 'swift', v: 0.054 } }, { n: 8, id: 'sparkwand', r: 1, t: 5 }]);
  check('an old save (no levels) is byte-identical through rmCleanSave and has no realmLv mirror', J(R.rmCleanSave(old)) === J(R.rmCleanSave(R.rmCleanSave(old))) && R.rmLvKeepOf(old) === null && !J(R.rmCleanSave(old)).includes('"l"'));
  const strip = (sv) => JSON.parse(J(sv, (k, v) => (k === 'l' ? undefined : v)));
  const keep = R.rmLvKeepOf(cl);
  check('rmLvKeepOf: one entry for the levelled item, perk -> level, with the UR tag', keep && keep.v === 1 && Object.keys(keep.m).length === 1 && J(Object.values(keep.m)[0]) === J({ p: { swift: 4, blast: 7 }, u: 515151 }), J(keep));
  const back = R.rmLvRestore(strip(cl), keep);
  check('rmLvRestore: an old tab stripped the levels -> they come back on the same item', J(back.items[0].f) === J(cl.items[0].f) && J(back.items[0].fx) === J(cl.items[0].fx), J(back.items[0]));
  const diffTag = strip(cl); diffTag.items[0].u = 616161;
  check('rmLvRestore: never onto a different item (other UR tag, other first perk, other seed)', R.rmLvRestore(diffTag, keep) === diffTag &&
    (() => { const x = strip(cl); x.items[0].a = 6; return R.rmLvRestore(x, keep) === x; })() && (() => { const x = strip(cl); x.items[0].f.id = 'keen'; return R.rmLvRestore(x, keep) === x; })());
  check('rmLvRestore: never lowers a level and ignores a hostile mirror', (() => { const hi = JSON.parse(J(cl)); hi.items[0].f.l = 9; const r = R.rmLvRestore(hi, keep); return r === hi; })() &&
    [null, 5, [], { v: 2, m: {} }, { v: 1, m: [] }, { v: 1, m: { [Object.keys(keep.m)[0]]: { p: { swift: 99 } } } }].every((k) => { const x = strip(cl); const r = R.rmLvRestore(x, k); return r === x; }));
  // merge: the same item, one copy lost its levels (an old tab), the higher level wins; this tab's own higher level wins too
  const m1 = R.rmMergeSave(strip(cl), cl, { base: 100, known: new Set([7]) });
  check('rmMergeSave: storage holds the levels, this tab lost them (old code) -> merged copy keeps them', J(m1.items.find((x) => x.n === 7).f) === J(cl.items[0].f) && J(m1.items.find((x) => x.n === 7).fx) === J(cl.items[0].fx), J(m1.items));
  const m2 = R.rmMergeSave(cl, strip(cl), { base: 100, known: new Set([7]) });
  check('rmMergeSave: this tab holds the levels, storage lost them -> kept', J(m2.items.find((x) => x.n === 7).f) === J(cl.items[0].f));
  // storage flow: modern write -> old-tab write (l stripped, top-level keys kept, realmFx rebuilt without l) -> modern read
  store.clear();
  store.set('pixeltown-save-v1', J({ other: 1, realm: cl })); R.rmWriteFxKeep();
  const top = JSON.parse(store.get('pixeltown-save-v1'));
  check('rmWriteFxKeep writes the realmLv mirror next to realmFx', top[R.RM_LV_KEEP_KEY] && J(top[R.RM_LV_KEEP_KEY]) === J(keep) && top.realmFx && top.other === 1, J(Object.keys(top)));
  top.realm = strip(top.realm); top.realmFx = JSON.parse(J(top.realmFx, (k, v) => (k === 'l' ? undefined : v))); store.set('pixeltown-save-v1', J(top)); // a cycle 21-23 tab's write
  const read = R.rmReadStoredRealm();
  check('stale tab: a modern read puts the levels back (rmReadStoredRealm)', read && J(read.items[0].f) === J(cl.items[0].f) && J(read.items[0].fx) === J(cl.items[0].fx), J(read && read.items[0]));
  store.clear(); store.set('pixeltown-save-v1', J({ realm: R.rmCleanSave(old) })); R.rmWriteFxKeep();
  check('rmWriteFxKeep: a save without levels never gets realmLv', !(R.RM_LV_KEEP_KEY in JSON.parse(store.get('pixeltown-save-v1'))));
}

// ---------- D. pins (power-level-sim, the cycle 23 DPS model) ----------
const LV = [0, 1, 5, 10, 25, 50];
const rows = SIM.run(20, LV);
const at = (L) => rows.filter((r) => r.L === L);
check('pin (unchanged): with no forge perks T12 Epic / old Epic <= 1.9 for every class (mean) and every seed', at(0).every((r) => r.pin <= 1.9 && r.max <= 1.9), J(at(0).map((r) => [r.cls, r.pin.toFixed(3), r.max.toFixed(3)])));
check('pin (unchanged): the capped module path still reproduces cycle 23 (power-headroom-sim best 3 perks <= 1.9 for every class and seed)', (() => { const h = HS.run(K.HEADROOM, { seeds: 20, loads: ['banded'], counts: [3], classes: ['ranger', 'rogue', 'warlock'] }).rows; return h.every((x) => x.mean <= 1.9 && x.max <= 1.9); })());
check('no ceiling, monotonic: L0 < L1 < L5 < L10 < L25 < L50 for every class, all finite', at(0).every((r0) => { const c = (L) => rows.find((x) => x.cls === r0.cls && x.L === L).pin; return LV.every((L, i) => Number.isFinite(c(L)) && (i === 0 || c(L) > c(LV[i - 1]))); }));
check('no ceiling: Lv 50 is far past every old cap (>= 2x the uninvested weapon for every class)', at(50).every((r) => r.vsInv >= 2), J(at(50).map((r) => [r.cls, r.vsInv.toFixed(2)])));
check('levels 49 -> 50 still add DPS (no asymptote)', (() => { const r49 = SIM.run(5, [49, 50]); return r49.filter((r) => r.L === 50).every((r) => r.pin > r49.find((x) => x.cls === r.cls && x.L === 49).pin); })());

// ---------- E. ?stack=0 ----------
check('?stack=0: _forgedListOf returns only f (no levels) unless RM_STACK_ON; the lv source is only pushed on the stacking path', /if \(!RM_STACK_ON \|\| !it \|\| \(!fxs\.length && !lvd\)/.test(realmSrc) && /if \(src\) \{ \/\/ cycle 25[^\n]*\n\s*src\.push\(sm\);\n\s*if \(sm\._lv\) \{[^\n]*if \(wa\) src\.push\(\{ lv: w \}\); \}\n\s*return;\n\s*\}/.test(realmSrc));
check('?stack=0: the level-up UI needs forgeStackOn (RM_STACK_ON)', /forgeLevelOn\(\) \{ return this\.forgeStackOn\(\)/.test(realmSrc) && /forgeStackOn\(\) \{ return this\.forgeOn\(\) && RM_STACK_ON/.test(realmSrc));

LV.forEach((L) => console.log(`cyc24 levels L${L}: pin ratio worst ${Math.max(...at(L).map((r) => r.pin)).toFixed(3)} mean, ${Math.max(...at(L).map((r) => r.max)).toFixed(3)} luckiest seed; vs uninvested ${Math.min(...at(L).map((r) => r.vsInv)).toFixed(2)}x..${Math.max(...at(L).map((r) => r.vsInv)).toFixed(2)}x`));
console.log(`cyc24-forge-levels: ${n - bad}/${n}`);
if (bad) process.exit(1);
console.log('ALL PASSED');
