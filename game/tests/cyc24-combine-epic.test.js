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

// ---------- A. combine rule (cycle 24 owner refinement: any 3 of a type, any rarity / tier, the best survives one rarity up) ----------
const robes = [{ n: 1, id: 'arm_robe_cursed', r: 2, t: 9, a: 11 }, { n: 2, id: 'arm_robe_cursed', r: 2, t: 9, a: 12 }, { n: 3, id: 'arm_robe_cursed', r: 2, t: 10, a: 13 }];
check('setup: the Cursed Robe is band 5 (T9 and T10)', G.band(9) === 5 && G.band(10) === 5 && G.clean({ n: 1, id: 'arm_robe_cursed', r: 2, t: 10, a: 1 }).t === 10);
[1, 2, 3].forEach((tap) => { const p = R.rmCombinePlan(robes, tap, [], true);
  check(`three Rare Cursed Robes T9 + T9 + T10, tapping #${tap}: the T10 robe survives, the result is Epic`, p && p.keep.n === 3 && p.to === 3 && J(p.spend.map((x) => x.n).sort()) === J([1, 2]), J(p)); });
const mix = [{ n: 1, id: 'sparkwand', r: 0, t: 5 }, { n: 2, id: 'quickwand', r: 2 }, { n: 3, id: 'sparkwand', r: 1, t: 9, a: 4 }];
[1, 2, 3].forEach((tap) => { const p = R.rmCombinePlan(mix, tap, [], true);
  check(`mixed rarities and tiers (Common T5 + Rare T0 + Uncommon T9), tapping #${tap}: the Uncommon T9 survives (cycle 25: stat first, sell 23 > 15 > 13) -> Rare`, p && p.keep.n === 3 && p.to === 2, J(p)); });
const tie = [{ n: 7, id: 'heartcharm', r: 1 }, { n: 4, id: 'swiftcharm', r: 1 }, { n: 9, id: 'heartcharm', r: 1 }];
check('tie (same rarity, tier, stat): the lowest uid survives, whichever is tapped (deterministic)', [7, 4, 9].every((tap) => { const p = R.rmCombinePlan(tie, tap, [], true); return p && p.keep.n === 4 && p.to === 2; }));
check('tier breaks a rarity tie (Rare T9 beats Rare T5 and Rare T0)', R.rmCombinePlan([{ n: 1, id: 'sparkwand', r: 2 }, { n: 2, id: 'sparkwand', r: 2, t: 9, a: 3 }, { n: 3, id: 'quickwand', r: 2, t: 5 }].filter((x) => x.id !== 'quickwand' || true), 1, [], true).keep.n === 2);
check('forge levels break a rarity + tier tie (the levelled wand survives)', R.rmCombinePlan([{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 3 }, { n: 2, id: 'sparkwand', r: 2, t: 9, a: 4, f: { id: 'swift', v: 0.037, l: 3 } }, { n: 3, id: 'sparkwand', r: 2, t: 9, a: 5 }], 1, [], true).keep.n === 2);
check('canWear breaks a full tie (prefer the piece the hero can wear)', (() => { const ar = [{ n: 1, id: G.armorId('robe', 6), r: 1, t: 6 }, { n: 2, id: G.armorId('heavy', 6), r: 1, t: 6 }, { n: 3, id: G.armorId('light', 6), r: 1, t: 6 }];
  const p = R.rmCombinePlan(ar, 1, [], true, { canWear: (x) => x.id === ar[1].id }); const q = R.rmCombinePlan(ar, 1, [], true); return p && p.keep.n === 2 && q && q.keep.n === 1; })());
const ep = [{ n: 1, id: 'sparkwand', r: 3, t: 9, a: 1 }, { n: 2, id: 'quickwand', r: 0 }, { n: 3, id: 'sparkwand', r: 1 }];
check('best already Epic: the plan is blocked (nothing consumed), whichever is tapped', [1, 2, 3].every((tap) => { const p = R.rmCombinePlan(ep, tap, [], true); return p && p.blocked === 'epic' && p.to === null && p.keep.n === 1; }));
const four = ep.concat([{ n: 4, id: 'quickwand', r: 1 }]);
check('with a 4th weapon, tapping a weak one leaves the Epic out (tapped + 2 weakest)', (() => { const p = R.rmCombinePlan(four, 2, [], true); return p && !p.blocked && p.keep.r === 1 && p.spend.every((x) => x.n !== 1); })());
check('the equipped item is consumed last (unequipped weakest first)', (() => { const g = [{ n: 1, id: 'heartcharm', r: 2 }, { n: 2, id: 'heartcharm', r: 0 }, { n: 3, id: 'swiftcharm', r: 0 }, { n: 4, id: 'swiftcharm', r: 1 }]; const p = R.rmCombinePlan(g, 1, [2], true); return p && p.keep.n === 1 && J(p.spend.map((x) => x.n).sort()) === J([3, 4]); })());
const cr = [{ n: 1, id: 'heartcharm', r: 2 }, { n: 2, id: 'swiftcharm', r: 0 }, { n: 3, id: 'luckring', r: 2 }, { n: 4, id: 'wardring', r: 0 }];
check('per type only: 2 charms + 2 rings never combine', R.rmCombinePlan(cr, 1, [], true) === null && R.rmCombinePlan(cr, 3, [], true) === null);
check('3 Rare charms -> one Epic charm; 3 Rare rings -> one Epic ring', R.rmCombinePlan([{ n: 1, id: 'heartcharm', r: 2 }, { n: 2, id: 'swiftcharm', r: 2 }, { n: 3, id: 'heartcharm', r: 2 }], 3, [], true).to === 3 && R.rmCombinePlan([{ n: 1, id: 'luckring', r: 2 }, { n: 2, id: 'scholarring', r: 2 }, { n: 3, id: 'wardring', r: 2 }], 1, [], true).to === 3);
check('hostile input: null / junk / unknown uid / bad rarity', R.rmCombinePlan(null, 1, [], true) === null && R.rmCombinePlan([null, 5, 'x', {}], 1, [], true) === null && R.rmCombinePlan(robes, 99, [], true) === null &&
  R.rmCombinePlan([{ n: 1, id: 'sparkwand', r: 9 }, { n: 2, id: 'sparkwand', r: 0 }, { n: 3, id: 'sparkwand', r: 0 }], 1, [], true) === null && R.rmCombinePlan([{ n: 1, id: 'sparkwand', r: 0 }, { n: 2, id: 'sparkwand', r: -1 }, { n: 3, id: 'sparkwand', r: 'x' }], 1, [], true) === null);
check('?stack=0 (perType false): the old identical rule (same id, rarity, tier): mixed robes / mixed rarities never combine, three identical do (survivor = tapped)',
  R.rmCombinePlan(robes, 1, [], false) === null && R0.rmCombinePlan(mix, 1, [], false) === null && (() => { const p = R0.rmCombinePlan([robes[0], robes[1], { n: 6, id: 'arm_robe_cursed', r: 2, t: 9, a: 14 }], 2, [], false); return p && p.keep.n === 2 && p.to === 3; })());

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
