// Run: node game/tests/cyc23-power-headroom.test.js
// Cycle 23 S (owner, answering "weapon power cap: raise it or keep it?": "Raise it."). MMGearStack.HEADROOM 0 -> 0.14: above the knee (the old per-item
// power cap product) the summed weapon power now climbs a soft curve to knee + (knee - 1) x 0.14 (T12: 1.14 -> 1.1596, T9-10: 1.10 -> 1.114,
// T7-8: 1.06 -> 1.0684) instead of stopping dead at the knee, so a forged power perk (keen / swift / venom / blast) or the Dread boost on a capped
// weapon adds something. 0.14 is the largest headroom (0.01 grid) whose stacked T12 Epic DPS ratio stays at least 0.02 under the 1.9 pin for every
// class on the non-relic build with 1, 2 and 3 forged perks (beta/cycle23-systems.md; 0.2 left the luckiest seed at 1.904).
// Every per-stat hard cap / curve, the floor at 0, order independence and ?stack=0 (realm.js never calls the module) are unchanged.
const fs = require('fs'), path = require('path');
const K = require('../shared/mm-gear-stack.js');
const A = require('../shared/mm-gear-affix.js');
const F = require('../shared/mm-gear-forge.js');
const P = require('../design/beta/tools/power-headroom-sim.js');
let n = 0, bad = 0;
function check(name, ok, extra) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (extra !== undefined ? ' ' + extra : '')); } }
const J = JSON.stringify;

// ---- the cap is the new value ----
check('HEADROOM is 0.14 (was 0): the default hard cap is knee + (knee - 1) x 0.14 at every band', K.HEADROOM === 0.14 &&
  [[1.06, 1.06 + 0.06 * 0.14], [1.10, 1.10 + 0.10 * 0.14], [1.14, 1.14 + 0.14 * 0.14]].every(([k, h]) => Math.abs(K.stack([], { knee: k }).power.hard - h) < 1e-12), J([1.06, 1.10, 1.14].map((k) => K.stack([], { knee: k }).power.hard)));
check('default soft cap: monotonic, identity at or below the knee, strictly under the new hard cap (T12 1.1596), approaches it', (() => {
  let prev = 0;
  for (let x = 0; x <= 3; x += 0.01) {
    const r = K.stack([{ keen: 0.09 }, { swift: x }], { knee: 1.14 }), e = r.power.eff;
    if (e + 1e-12 < prev || e >= r.power.hard || (r.power.raw <= 1.14 && Math.abs(e - r.power.raw) > 1e-9) || (r.power.raw > 1.14 && e < 1.14 - 1e-9)) return false;
    prev = e;
  }
  return prev > 1.1595 && prev < 1.1596;
})());

// ---- a second power source now adds ----
const w = { n: 1, id: 'sparkwand', r: 3, t: 12, a: 17, sig: 'venom' };
const rolled = A.roll(w.id, 'weapon', 12, 3, 17, 'venom');
const eff = (perkIds) => { let it = w; perkIds.forEach((id) => { it = F.addPerk(it, id) || it; }); const l = rolled.slice(); (F.perks(it) || []).forEach((p) => l.push(p)); return K.stack([A.sum(l)], { knee: K.knee([12]) }).power; };
const legalPow = (F.addOptions(w) || []).map((o) => o.id).filter((id) => K.POWER_IDS.indexOf(id) >= 0);
check('the T12 Epic test weapon is at the old cap on its own rolls (1.1393: before this cycle a forged power perk added at most +0.0007)', A.value(rolled) > 1.139 && legalPow.length >= 1, J({ p: A.value(rolled), legalPow }));
check('a second power source now adds: one forged power perk lifts the stacked power above the old cap 1.14', legalPow.every((id) => eff([id]).eff > 1.14 + 0.005), J(legalPow.map((id) => eff([id]))));
check('every further forged power perk adds more (diminishing, never past the new hard cap)', (() => { const a = eff([]).eff, b = eff(legalPow.slice(0, 1)).eff, c = eff(legalPow.slice(0, 2)).eff; return legalPow.length >= 2 && b > a + 0.005 && c > b + 0.001 && c < 1.1596 && c - b <= b - a + 1e-12; })(), J([eff([]), eff(legalPow.slice(0, 1)), eff(legalPow.slice(0, 2))]));
check('the Dread boost on a capped T12 weapon now adds too (knee 1.14, sig venom + 25%)', (() => { const v = rolled.find((e) => e.id === 'venom'); const r0 = K.stack([A.sum(rolled)], { knee: 1.14 }).power.eff, r1 = K.stack([A.sum(rolled), { venom: Math.floor(v.v * 0.25 * 1000) / 1000 }], { knee: 1.14 }).power.eff; return r1 > r0 + 0.001; })());
check('below the knee nothing changed: an uncapped build keeps scale 1 and totals = raw', (() => { const r = K.stack([{ keen: 0.04 }, { venom: 0.03 }], { knee: 1.14 }); return r.power.scale === 1 && r.totals.keen === 0.04 && r.power.eff === r.power.raw; })());

// ---- every per-stat cap, floor and order independence kept ----
check('hard caps unchanged: crit 50%, resist 40%, pierce 3, and the curve table is D\'s', (() => { const r = K.stack([{ keen: 0.4, resist: 0.3, pierce: 2 }, { keen: 0.4, resist: 0.3, pierce: 2 }], { knee: 99 }); return r.totals.keen === 0.5 && r.totals.resist === 0.4 && r.totals.pierce === 3 && K.CURVES.hp.C === 128.8 && K.CURVES.guard.C === 12.65 && K.CURVES.speed.floor === -12 && K.HARD.keen === 0.5; })());
check('no stat below 0 over the new soft cap (300 heavy power stacks)', (() => { for (let i = 1; i <= 300; i++) { const r = K.stack([{ keen: 0.09, swift: 0.06 * (i % 5), venom: 0.12, blast: i % 13 }, { keen: 0.081, venom: 0.108 }], { knee: 1.14 }); if (K.KEYS.some((k) => k !== 'speed' && !(r.totals[k] >= 0)) || r.totals.blast !== Math.round(r.totals.blast) || r.power.eff > r.power.hard) return false; } return true; })());
check('order independence over the soft region (200 shuffles, identical totals ===)', (() => {
  let s = 99; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  for (let i = 0; i < 200; i++) { const src = [{ keen: 0.09, venom: 0.11 }, { swift: 0.054 }, { venom: 0.108 }, { blast: 11 }, { keen: 0.03 * rnd() }]; const a = K.stack(src, { knee: 1.14 }), b = K.stack(src.slice().sort(() => rnd() - 0.5), { knee: 1.14 }); if (!K.KEYS.every((k) => a.totals[k] === b.totals[k])) return false; }
  return true;
})());

// ---- ?stack=0 exactly the old behaviour ----
const realm = fs.readFileSync(path.join(__dirname, '../realm.js'), 'utf8');
// cycle 24 edit (owner "There shouldn't be a cap on dps"): the game's stacking path now passes uncapped: true (no weapon power ceiling); the module's
// capped behaviour (knee + headroom 0.14) is still pinned by every other check in this file. Was: "with no headroom argument (the default)".
check('?stack=0: realm.js calls MMGearStack.stack only on the stacking path (src = RM_STACK_ON ? [] : null); the game passes uncapped: true (cycle 24)', (() => {
  const calls = realm.match(/MMGearStack\.stack\(/g) || [];
  return calls.length === 1 && /const src = RM_STACK_ON \? \[\] : null;/.test(realm) && /if \(src\) \{[^\n]*\n\s*const tiers[^\n]*\n\s*try \{ stk = MMGearStack\.stack\(src, \{ knee: MMGearStack\.knee\(tiers\), uncapped: true \}\); \}/.test(realm) && /powerAtCap\(\) \{\s*if \(!RM_STACK_ON\) return false;/.test(realm) && K.isOn('?stack=0') === false && K.isOn('') === true;
})());
check('headroom 0 (opts) is still exactly the old cap: min(raw, knee)', (() => { for (let x = 0; x <= 2; x += 0.02) { const r = K.stack([{ keen: 0.06 }, { swift: x }], { knee: 1.10, headroom: 0 }); if (r.power.hard !== 1.10 || Math.abs(r.power.eff - Math.min(r.power.raw, 1.10)) > 1e-9) return false; } return true; })());

// ---- the pin: stacked T12 Epic / old Epic Spark Wand <= 1.9 per class (gear-balance-sim DPS model, banded build, 1 / 2 / 3 forged perks) ----
const R = P.run(K.HEADROOM, { loads: ['banded'], counts: [0, 1, 2, 3], seeds: 120 }), R0 = P.run(0, { loads: ['banded'], counts: [1], seeds: 120 });
const famW = P.worst(R.rows, 'mean'), famX = P.worst(R.rows, 'max'), w0 = P.worst(R0.rows, 'mean');
console.log('cyc23 pin (mean over 120 seeds, worst class): heavy ' + famW.heavy.v.toFixed(3) + ' light ' + famW.light.v.toFixed(3) + ' robe ' + famW.robe.v.toFixed(3) + ' (' + famW.all.cls + ', ' + famW.all.n + ' perks); luckiest seed ' + famX.all.v.toFixed(3) + '; headroom 0 with 1 perk ' + w0.all.v.toFixed(3));
check('pin: every class, 0-3 forged perks, mean ratio <= 1.9 - 0.02 (heavy / light / robe)', R.rows.every((r) => r.mean <= 1.88), J(famW));
check('pin: even the luckiest seed stays <= 1.9', R.rows.every((r) => r.max <= 1.9), J(famX));
check('the raise is real: the worst class mean ratio with forged perks went up from headroom 0', famW.all.v > w0.all.v + 0.01, J({ now: famW.all, before: w0.all }));
const RR = P.run(K.HEADROOM, { loads: ['dread', 'oracle'], counts: [3], seeds: 60, classes: ['ranger', 'graveTender', 'druid'] }), RR0 = P.run(0, { loads: ['dread', 'oracle'], counts: [3], seeds: 60, classes: ['ranger', 'graveTender', 'druid'] });
check('relic builds (knee 1.14 x 1.14, pre-existing, see the report): the raise adds at most +0.005 to their ratio', RR.rows.every((r, i) => r.mean - RR0.rows[i].mean <= 0.005), J(RR.rows.map((r, i) => [r.cls, r.load, r.mean.toFixed(4), RR0.rows[i].mean.toFixed(4)])));

console.log(bad ? `${n - bad}/${n} passed` : `${n}/${n} passed`);
if (bad) process.exitCode = 1;
