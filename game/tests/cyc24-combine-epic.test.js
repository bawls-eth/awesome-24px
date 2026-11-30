// Cycle 24 S (owner: "3 cursed robes should combine and add more stats from rare to epic" + "Also add rings and charms that do the same"). Node only.
//  A. rmCombinePlan: three Rare Cursed Robes T9 + T9 + T10 (band 5) plan a combine whose survivor takes tier 10; a different armour id of another tier
//     never joins; weapons keep the same-tier rule; ?stack=0 (perType false) keeps the old identical same-tier rule; hostile input.
//  B. Charms and rings: 3 Rare charms (mixed ids) -> Epic charm; 3 Rare rings -> Epic ring; a charm and rings never mix.
//  C. MMGear.armorStats opts.epic: Epic guard and resist above Rare for every family at T5 / T9 / T12, HP keeps Q, resist <= 40%; without opts (every
//     other caller, ?stack=0) the old numbers exactly.
//  D. realm.js rmArmorStats / rmEpicExtra: on with stacking, off (old numbers, no extra) with ?stack=0 (no MMGearStack in the page).
// Run: node game/tests/cyc24-combine-epic.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const A = require('../shared/mm-gear-affix.js');
const G = require('../shared/mm-gear.js');
const K = require('../shared/mm-gear-stack.js');
let n = 0, bad = 0;
function check(name, ok, info) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (info ? ' :: ' + String(info).slice(0, 400) : '')); } }
const J = JSON.stringify;
const src = fs.readFileSync(path.join(__dirname, '../realm.js'), 'utf8');
function load(withStack) {
  const sb = { MMGear: G, MMGearAffix: A, console, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  if (withStack) sb.MMGearStack = K;
  vm.createContext(sb);
  vm.runInContext(src.slice(0, src.indexOf('\nclass RealmArena')) + '\n;globalThis.__R = { rmCombinePlan, rmArmorStats: typeof rmArmorStats === "function" ? rmArmorStats : null, rmEpicExtra: typeof rmEpicExtra === "function" ? rmEpicExtra : null, RM_STACK_ON };', sb, { filename: 'realm.js(top)' });
  return sb.__R;
}
const R = load(true), R0 = load(false);
check('setup: stacking on in the first sandbox, off (?stack=0 equivalent) in the second', R.RM_STACK_ON === true && R0.RM_STACK_ON === false);

// ---------- A. armour combine ----------
const robes = [{ n: 1, id: 'arm_robe_cursed', r: 2, t: 9, a: 11 }, { n: 2, id: 'arm_robe_cursed', r: 2, t: 9, a: 12 }, { n: 3, id: 'arm_robe_cursed', r: 2, t: 10, a: 13 }];
check('setup: the Cursed Robe is band 5 (T9 and T10)', G.band(9) === 5 && G.band(10) === 5 && G.clean({ n: 1, id: 'arm_robe_cursed', r: 2, t: 10, a: 1 }).t === 10);
const p1 = R.rmCombinePlan(robes, 1, [], true);
check('three Rare Cursed Robes T9 + T9 + T10 plan a combine (tapped T9), the survivor takes tier 10', p1 && p1.keep.n === 1 && p1.spend.length === 2 && p1.tier === 10, J(p1));
const p3 = R.rmCombinePlan(robes, 3, [], true);
check('tapping the T10 robe plans it too (tier 10)', p3 && p3.keep.n === 3 && p3.tier === 10, J(p3 && p3.tier));
const pe = R.rmCombinePlan(robes, 2, [1], true);
check('the equipped robe survives (and still takes tier 10)', pe && pe.keep.n === 1 && pe.tier === 10, J(pe && { k: pe.keep.n, t: pe.tier }));
const mixedId = [robes[0], robes[1], { n: 4, id: 'arm_robe_twilight', r: 2, t: 10, a: 9 }];
check('another robe id of the other tier never joins (T9 + T9 Cursed + T10 Twilight: no combine)', R.rmCombinePlan(mixedId, 1, [], true) === null && R.rmCombinePlan(mixedId, 4, [], true) === null);
const otherBand = [robes[0], robes[1], { n: 5, id: 'arm_robe_cursed', r: 2, t: 8, a: 5 }];
check('a tier outside the band never joins', R.rmCombinePlan(otherBand, 1, [], true) === null);
check('?stack=0 (perType false): mixed tiers do not combine (old same-tier rule)', R.rmCombinePlan(robes, 1, [], false) === null && R0.rmCombinePlan(robes, 1, [], false) === null);
const sameT = [robes[0], robes[1], { n: 6, id: 'arm_robe_cursed', r: 2, t: 9, a: 14 }];
check('three T9 robes still combine (tier 9, unchanged)', R.rmCombinePlan(sameT, 1, [], true).tier === 9 && R.rmCombinePlan(sameT, 1, [], false).tier === 9);
const wpns = [{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 1 }, { n: 2, id: 'sparkwand', r: 2, t: 9, a: 2 }, { n: 3, id: 'sparkwand', r: 2, t: 10, a: 3 }];
check('weapons keep the same-tier rule (T9 + T9 + T10 wands: no combine)', R.rmCombinePlan(wpns, 1, [], true) === null);
const epicRobes = robes.map((x) => Object.assign({}, x, { r: 3 }));
check('Epic never combines; hostile input', R.rmCombinePlan(epicRobes, 1, [], true) === null && R.rmCombinePlan(null, 1, [], true) === null && R.rmCombinePlan([null, 5, 'x', {}], 1, [], true) === null && R.rmCombinePlan(robes, 99, [], true) === null);

// ---------- B. charms and rings ----------
const charms = [{ n: 1, id: 'heartcharm', r: 2 }, { n: 2, id: 'swiftcharm', r: 2 }, { n: 3, id: 'heartcharm', r: 2 }];
const pc = R.rmCombinePlan(charms, 1, [], true);
check('3 Rare charms (Hearty + Swift + Hearty) plan one Epic charm', pc && pc.keep.n === 1 && pc.spend.length === 2 && pc.keep.r === 2, J(pc));
const rings = [{ n: 1, id: 'luckring', r: 2 }, { n: 2, id: 'scholarring', r: 2 }, { n: 3, id: 'wardring', r: 2 }];
check('3 Rare rings (Lucky + Scholar + Warding) plan one Epic ring', !!R.rmCombinePlan(rings, 3, [], true));
const cr = [{ n: 1, id: 'heartcharm', r: 2 }, { n: 2, id: 'swiftcharm', r: 2 }, { n: 3, id: 'luckring', r: 2 }, { n: 4, id: 'wardring', r: 2 }];
check('a charm and rings never mix (2 charms + 2 rings: no combine)', R.rmCombinePlan(cr, 1, [], true) === null && R.rmCombinePlan(cr, 3, [], true) === null);

// ---------- C. Epic armour stats ----------
const rows = [];
G.FAMILY_KEYS.forEach((fam) => [5, 9, 12].forEach((t) => {
  const id = G.armorId(fam, t), rare = G.armorStats(id, t, 2), ep0 = G.armorStats(id, t, 3), ep = G.armorStats(id, t, 3, { epic: true });
  rows.push({ fam, t, rare, ep0, ep });
}));
check('without opts every armour piece keeps the old numbers (Epic guard = Rare guard, resist = Rare resist)', rows.every((r) => r.ep0.guard === r.rare.guard && r.ep0.res === r.rare.res));
check('opts.epic: Epic guard > Rare guard and Epic resist > Rare resist (when the family has a resist), HP = the Q curve, resist <= 40%, every family at T5 / T9 / T12',
  rows.every((r) => r.ep.guard > r.rare.guard && (r.rare.res === 0 || r.ep.res > r.rare.res) && r.ep.hp === r.ep0.hp && r.ep.hp > r.rare.hp && r.ep.res <= 0.4), J(rows.map((r) => [r.fam, r.t, r.rare.guard, r.ep.guard, r.rare.res, r.ep.res])));
check('opts.epic changes nothing below Epic', G.FAMILY_KEYS.every((fam) => [0, 1, 2].every((r) => J(G.armorStats(G.armorId(fam, 9), 9, r, { epic: true })) === J(G.armorStats(G.armorId(fam, 9), 9, r)))));
check('hostile opts are ignored', J(G.armorStats('arm_robe_cursed', 10, 3, { epic: 1 })) === J(G.armorStats('arm_robe_cursed', 10, 3)) && J(G.armorStats('arm_robe_cursed', 10, 3, 'epic')) === J(G.armorStats('arm_robe_cursed', 10, 3)));

// ---------- D. realm gates ----------
check('stacking on: rmArmorStats gives the Epic extras', J(R.rmArmorStats('arm_robe_cursed', 10, 3)) === J(G.armorStats('arm_robe_cursed', 10, 3, { epic: true })));
check('?stack=0: rmArmorStats gives the old numbers', J(R0.rmArmorStats('arm_robe_cursed', 10, 3)) === J(G.armorStats('arm_robe_cursed', 10, 3)));
const ids = ['heartcharm', 'swiftcharm', 'luckring', 'scholarring', 'wardring'];
check('stacking on: every Epic charm / ring has an extra stat; Rare and below have none', ids.every((id) => R.rmEpicExtra({ n: 1, id, r: 3 }) && R.rmEpicExtra({ n: 1, id, r: 3 }).v > 0 && !R.rmEpicExtra({ n: 1, id, r: 2 })));
check('?stack=0: no Epic extra', ids.every((id) => R0.rmEpicExtra({ n: 1, id, r: 3 }) === null));
check('hostile: weapons / tiered items / junk get no extra', R.rmEpicExtra({ n: 1, id: 'sparkwand', r: 3 }) === null && R.rmEpicExtra({ n: 1, id: 'heartcharm', r: 3, t: 5 }) === null && R.rmEpicExtra(null) === null && R.rmEpicExtra({ id: '__proto__', r: 3 }) === null);

console.log('armour Rare -> Epic (stacking on): ' + rows.map((r) => `${r.fam} T${r.t} HP ${r.rare.hp}->${r.ep.hp} guard ${r.rare.guard}->${r.ep.guard} resist ${r.rare.res}->${r.ep.res}`).join('; '));
console.log(`cyc24-combine-epic: ${n - bad}/${n}`);
if (bad) process.exit(1);
console.log('ALL PASSED');
