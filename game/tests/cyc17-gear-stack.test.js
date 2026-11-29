// Run: node game/tests/cyc17-gear-stack.test.js
// Cycle 17 (owner: "Realm should stack armour and weapon upgrades"): MMGearStack.stack sums every gear source additively and order-independently, floors
// every stat at 0 (speed may be negative), keeps the old hard caps and soft-caps the weapon power affixes over the whole build with the old per-item power
// cap as the knee, so a forged affix / the Dread pair boost is no longer trimmed to 0. Old saves (no f / sig) give exactly the old sums; ?stack=0 is off.
const fs = require('fs'), path = require('path');
const K = require('../shared/mm-gear-stack.js');
const A = require('../shared/mm-gear-affix.js');
const F = require('../shared/mm-gear-forge.js');
const S = require('../shared/mm-gear-sets.js');
const G = require('../shared/mm-gear.js');
let n = 0, bad = 0;
function check(name, ok, extra) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (extra !== undefined ? ' ' + extra : '')); } }
let seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

// ---- shape ----
check('module frozen, pure (no clock, DOM or Math.random)', Object.isFrozen(K) && Object.isFrozen(K.stack([]).totals) && (() => { const src = fs.readFileSync(path.join(__dirname, '../shared/mm-gear-stack.js'), 'utf8').replace(/\/\/.*$/gm, ''); return !/Math\.random|Date\.now|new Date|setTimeout|document\.|window\./.test(src); })());
check('the knee reuses the existing power cap table (MMGearAffix.CAPS / cap(t))', K.CAPS.join() === A.CAPS.join() && [0, 1, 6, 7, 8, 9, 10, 11, 12, 13].every((t) => K.capOf(t) === A.cap(t)) && K.knee([]) === 1 && Math.abs(K.knee([9, 12]) - 1.10 * 1.14) < 1e-12);
check('hostile input: junk sources skipped, inputs never mutated', (() => { const s = [{ hp: 5 }, null, 7, [1], { hp: NaN, guard: Infinity, __proto__x: 3 }, { hp: 'x' }]; const c = JSON.stringify(s); const r = K.stack(s); return r.totals.hp === 5 && r.totals.guard === 0 && JSON.stringify(s) === c; })());

// ---- additive ----
const two = K.stack([{ hp: 36, guard: 4, speed: -2, status: 0 }, { vital: 0.05, ward: 1 }, { hp: 12 }, { vital: 0.04, ward: 1 }]);
check('additive: two armor-side sources add (HP 36+12, guard 4, ward 1+1, vital .05+.04)', two.totals.hp === 48 && two.totals.guard === 4 && two.totals.ward === 2 && Math.abs(two.totals.vital - 0.09) < 1e-12 && two.totals.speed === -2, JSON.stringify(two.totals));
check('additive: every weapon upgrade adds power (rolled + forged + set boost)', (() => { const a = K.stack([{ keen: 0.03 }], { knee: 1.06 }).power.eff, b = K.stack([{ keen: 0.03 }, { swift: 0.02 }], { knee: 1.06 }).power.eff, c = K.stack([{ keen: 0.03 }, { swift: 0.02 }, { swift: 0.025 }], { knee: 1.06 }).power.eff; return a < b && b < c; })());
check('no stat below 0 (only speed is signed)', (() => { const r = K.stack([{ hp: -50, guard: -3, keen: -0.2, speed: -6 }]); return r.totals.hp === 0 && r.totals.guard === 0 && r.totals.keen === 0 && r.totals.speed === -6; })());

// ---- order independence ----
check('order-independent: 300 random shuffles of 7 float sources give identical totals (===)', (() => {
  for (let i = 0; i < 300; i++) {
    const srcs = []; for (let j = 0; j < 7; j++) { const o = {}; K.KEYS.forEach((k) => { if (rnd() < 0.4) o[k] = Math.round((rnd() * 0.3 - (k === 'speed' ? 0.1 : 0)) * 1e6) / 1e6 + rnd() * 1e-7; }); srcs.push(o); }
    const a = K.stack(srcs, { knee: 1.1 }); const sh = srcs.slice().sort(() => rnd() - 0.5); const b = K.stack(sh, { knee: 1.1 });
    if (!K.KEYS.every((k) => a.totals[k] === b.totals[k]) || a.power.eff !== b.power.eff) return false;
  }
  return true;
})());

// ---- caps ----
check('at or below the knee nothing changes (scale 1, totals = raw)', (() => { const r = K.stack([{ keen: 0.04 }, { venom: 0.03 }], { knee: 1.10 }); return r.power.scale === 1 && r.totals.keen === 0.04 && r.totals.venom === 0.03 && r.power.eff === r.power.raw; })());
// cycle 23 (owner "Raise it."): the default power headroom is 0.14 (was 0); this check now pins the new cap with the same strictness (closed form).
check('default (cycle 23: power headroom 0.14): the summed power product is raw up to the knee, then knee + room x (1 - exp(-(raw - knee) / room)), room = 0.1 x 0.14, monotonic, never above the hard cap 1.114', (() => {
  let prev = 0; const room = 0.10 * 0.14;
  for (let x = 0; x <= 2; x += 0.01) { const r = K.stack([{ keen: 0.06 }, { swift: x }], { knee: 1.10 }); const e = r.power.eff; const want = r.power.raw <= 1.10 ? r.power.raw : 1.10 + room * (1 - Math.exp(-(r.power.raw - 1.10) / room)); if (e + 1e-12 < prev || e >= 1.10 + room || Math.abs(r.power.hard - (1.10 + room)) > 1e-12 || Math.abs(e - want) > 1e-9) return false; prev = e; }
  return K.HEADROOM === 0.14 && prev > 1.1139;
})());
check('with a headroom (opts): diminishing returns above the knee, strictly below the hard cap, monotonic', (() => {
  let prev = 0;
  for (let x = 0; x <= 2; x += 0.01) { const r = K.stack([{ keen: 0.06 }, { swift: x }], { knee: 1.10, headroom: 0.2 }); const e = r.power.eff; if (e + 1e-12 < prev || e >= r.power.hard || (r.power.raw > 1.10 && e < 1.10 - 1e-12)) return false; prev = e; }
  return prev > 1.119 && prev < 1.12;
})());
check('the scaled affixes stay at or under the cap (within 1% of it) when the summed list is over it (cycle 23: the cap is the hard cap 1.1596, was 1.14)', (() => { const r = K.stack([{ keen: 0.09, swift: 0.06 }, { venom: 0.12, blast: 12 }], { knee: 1.14 }); const p = K.power(r.totals), cap = 1.14 + 0.14 * 0.14; return r.power.raw > cap && Math.abs(r.power.hard - cap) < 1e-12 && p <= cap + 1e-9 && p > cap * 0.99 && r.totals.blast === Math.round(r.totals.blast); })());
check('hard caps kept: crit (keen) <= 50%, resist <= 40%, pierce <= 3', (() => { const r = K.stack([{ keen: 0.4, resist: 0.3, pierce: 2 }, { keen: 0.4, resist: 0.3, pierce: 2 }], { knee: 99 }); return r.totals.keen === 0.5 && r.totals.resist === 0.4 && r.totals.pierce === 3; })());

// ---- D's per-stat knee-and-ceiling curves (beta/cycle17-stacking.md 2.2) ----
check('curves: the H / C table is D\'s (HP 112/128.8, vital .16/.184, guard 11/12.65, speed 24/27.6 floor -12, mend 1.2/1.38); power headroom keeps the 1.9 DPS pin (hard < 1.168 at T12)', K.CURVES.hp.H === 112 && K.CURVES.hp.C === 128.8 && K.CURVES.vital.H === 0.16 && K.CURVES.guard.H === 11 && K.CURVES.guard.C === 12.65 && K.CURVES.speed.H === 24 && K.CURVES.speed.floor === -12 && K.CURVES.mend.C === 1.38 && K.stack([], { knee: 1.14 }).power.hard < 1.1681 && 1.84 * (K.stack([], { knee: 1.14 }).power.hard / 1.14) < 1.9);
check('curves: identity up to H, monotonic, always < C above it', Object.keys(K.CURVES).every((k) => { const c = K.CURVES[k]; let prev = -Infinity; for (let i = 0; i <= 400; i++) { const x = (c.floor || 0) + (c.H * 3 - (c.floor || 0)) * i / 400; const e = K.eff(k, x); if (x <= c.H && e !== x && !(c.floor !== undefined && x < c.floor)) return false; if (e < prev - 1e-12 || e >= c.C) return false; prev = e; } return true; }));
check('curves: speed floor -12 (three heavy pieces at -6 each stop at -12)', K.stack([{ speed: -6 }, { speed: -6 }, { speed: -6 }]).totals.speed === -12 && K.eff('speed', -40) === -12);
check('curves: two T12 Epic heavy armours (2 x 112 HP, 2 x 9 guard) stack above one but stay under C', (() => { const r = K.stack([{ hp: 112, guard: 9 }, { hp: 112, guard: 9 }]); return r.totals.hp > 112 && r.totals.hp < 128.8 && r.totals.guard > 9 && r.totals.guard < 12.65; })());
check('curves: guard + ward share one curve, pro rata (both shrink, sum = eff)', (() => { const r = K.stack([{ guard: 10, ward: 2 }, { guard: 2 }]); return Math.abs(r.totals.guard + r.totals.ward - K.eff('guard', 14)) < 1e-9 && r.totals.ward < 2 && r.totals.guard < 12; })());
check('resist map: additive per status across two armours, 40% cap per status, order-independent', (() => {
  const a = { res: { bleed: 0.3, slowed: 0.3 } }, b = { res: { slowed: 0.05, curse: 0.2 } };
  const r = K.stack([a, b]), r2 = K.stack([b, a]);
  return r.resMap.bleed === 0.3 && r.resMap.slowed === 0.35 && r.resMap.curse === 0.2 && JSON.stringify(r.resMap) === JSON.stringify(r2.resMap) && K.stack([a, a]).resMap.bleed === 0.4;
})());
check('N pieces: stack() takes any list of pieces (6 sources sum like 1 + 5)', (() => { const l = [{ hp: 5 }, { hp: 6 }, { hp: 7 }, { hp: 8 }, { hp: 9 }, { hp: 10 }]; return K.stack(l).totals.hp === 45; })());

// ---- old saves: the old in-place sums, exactly (no f, no sig) ----
check('old saves: 400 random T7-T12 weapon + armor pairs without f / sig stack to the old per-key sums, power untouched', (() => {
  const fams = G.FAMILY_KEYS;
  for (let i = 0; i < 400; i++) {
    const t = 7 + Math.floor(rnd() * 6), r = Math.floor(rnd() * 4), a = 1 + Math.floor(rnd() * 1e6), fam = fams[i % 3], at = t;
    const aid = G.armorId(fam, at); const as = G.armorStats(aid, at, r);
    const wl = A.roll('sparkwand', 'weapon', t, r, a), al = A.roll(aid, 'armor', at, r, a + 1);
    const sets = S.extras(S.active({ weapon: { id: 'sparkwand', r, t, a }, armor: { id: aid, r, t: at } }));
    const res = K.stack([{ hp: as.hp, guard: as.guard, speed: as.speed, status: as.statusChance }, A.sum(wl), A.sum(al), sets], { knee: K.knee([t]) });
    const old = Object.assign({}, A.sum(wl)); Object.keys(A.sum(al)).forEach((k) => { old[k] = (old[k] || 0) + A.sum(al)[k]; }); Object.keys(sets).forEach((k) => { old[k] = (old[k] || 0) + sets[k]; });
    if (res.power.scale !== 1 || res.totals.hp !== as.hp || res.totals.guard !== as.guard || res.totals.speed !== as.speed) return false;
    if (!Object.keys(old).every((k) => Math.abs(res.totals[k] - old[k]) < 1e-12)) return false;
  }
  return true;
})());

// ---- the lost upgrades, before / after (numbers reported in beta/cycle17-systems.md) ----
const roll57 = A.roll('sparkwand', 'weapon', 9, 2, 57); const sw = F.reforgeOptions({ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57 }).find((o) => o.id === 'swift');
const oldTrim = (() => { let v = sw.v, g = 0; while (v > 0 && A.value(roll57.concat([{ id: 'swift', v }])) > A.cap(9) + 1e-9 && g++ < 2000) v = Math.round((v - 0.001) * 1000) / 1000; return v; })();
const st57 = K.stack([A.sum(roll57), { swift: sw.v }], { knee: K.knee([9]) });
check('forge: T9 Rare wand (a 57) + forged Swift 3.7%: the old cap trim left 0 of it; stacked: it counts in the summed list, power 1.0991 -> 1.1132 (cycle 23: the T9 soft cap, hard 1.114; was 1.1000) and swift > 0', oldTrim <= 0 && Math.abs(A.value(roll57) - 1.099142) < 1e-6 && Math.abs(st57.power.eff - (1.10 + 0.014 * (1 - Math.exp(-(st57.power.raw - 1.10) / 0.014)))) < 1e-9 && st57.power.eff > 1.113 && st57.power.eff < 1.114 && st57.totals.swift > 0.02, JSON.stringify({ oldTrim, p: st57.power }));
const W20 = { n: 1, id: 'sparkwand', r: 0, t: 12, a: 20, sig: 'blast' }, D20 = { n: 2, id: 'arm_heavy_dread', r: 0, t: 12 };
check('Dread pair: the default (capped) call is unchanged (a 20: no Dread pair), uncapped gives the full +25% blast', !S.active({ weapon: W20, armor: D20 }).some((x) => x.id === 'dread') && (S.active({ weapon: W20, armor: D20 }, { uncapped: true }).find((x) => x.id === 'dread') || { bonus: {} }).bonus.blast === 2);

check('blast stays whole pixels on the soft cap (T12 a 1 sig blast wand + Dread pair: 8 + 2 = 10 px, product still = the soft cap)', (() => { const l = A.roll('sparkwand', 'weapon', 12, 0, 1, 'blast'); const r = K.stack([A.sum(l), S.extras(S.active({ weapon: { id: 'sparkwand', r: 0, t: 12, a: 1, sig: 'blast' }, armor: { id: 'arm_heavy_dread', r: 0, t: 12 } }, { uncapped: true }))], { knee: 1.14 }); return r.totals.blast === 10 && r.power.raw > 1.14 && Math.abs(r.power.eff - K.soft(r.power.raw, 1.14)) < 1e-9; })());

// ---- ?stack=0 ----
check('?stack=0 switch: isOn false for stack=0 (a duplicate 0 wins), true otherwise', K.isOn('') && K.isOn('?stack=1') && !K.isOn('?stack=0') && !K.isOn('?stack=1&stack=0') && !K.isOn('?stack=%200'));
check('realm.js: RM_STACK_ON reads ?stack=0 and every stacking path is gated by it (old trim kept, sets capped, old in-place sums)', (() => {
  const s = fs.readFileSync(path.join(__dirname, '../realm.js'), 'utf8');
  return /const RM_STACK_ON = RM_GEAR_ON && !rmFlagOff\('stack'\)/.test(s) && /if \(out && !raw && it\.id\.indexOf\('arm_'\)/.test(s) && /this\._forgedOf\(it, !!src\)/.test(s) && /RM_STACK_ON \? \{ uncapped: true \} : undefined/.test(s) && /const src = RM_STACK_ON \? \[\] : null;/.test(s)
    && /if \(!RM_STACK_ON \|\| !this\.save/.test(s) && !/pixeltown-save-v1[^\n]*stack/.test(s);
})());

console.log(`${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
