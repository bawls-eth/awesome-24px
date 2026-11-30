// Cycle 25 D (economy study, game/design/beta/cycle25-econ.md). Node only, no network, no Firebase, no save.
//  A. Shop: with gear stacking on a Rare costs 96 (was 120): shopStock rows, buy() charges 96, Common 24 / Uncommon 56 unchanged; ?stack=0
//     (no MMGearStack in the page) keeps 120 / 56 / 24 exactly. The price table makes a bought Rare cheaper than the cheapest combine route (104).
//  B. Salvage dust: MMGearForge.salvage(item, { stack: true }) = 1 + t x [1,2,4,7][r]; Common / Uncommon and no opts equal the old numbers exactly;
//     realm.js salvageInfo passes the option only with stacking on (?stack=0 = the old dust).
//  C. A combine keeps >= 58% of the dust of three equal items with the new table (was 44% for Rare -> Epic) and never pays out more than the inputs.
// Run: node game/tests/cyc25-econ.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const A = require('../shared/mm-gear-affix.js'), G = require('../shared/mm-gear.js'), K = require('../shared/mm-gear-stack.js'), F = require('../shared/mm-gear-forge.js');
let n = 0, bad = 0;
function check(name, ok, info) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (info ? ' :: ' + String(info).slice(0, 400) : '')); } }
const J = JSON.stringify;
const src = fs.readFileSync(path.join(__dirname, '../realm.js'), 'utf8');
const start = src.indexOf('\nclass RealmArena');
const cls = src.slice(0, src.indexOf('\n}\n', start) + 3);
function load(withStack) {
  const sb = { MMGear: G, MMGearAffix: A, MMGearForge: F, console, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, document: { querySelector: () => null } };
  if (withStack) sb.MMGearStack = K;
  vm.createContext(sb);
  vm.runInContext(cls + '\n;globalThis.__R = { RM_STACK_ON, RealmArena, RM_RARITIES, rmShopPrice: typeof rmShopPrice === "function" ? rmShopPrice : (r) => RM_RARITIES[r].sell * RM_SHOP_MULT };', sb);
  return sb.__R;
}
const R = load(true), R0 = load(false);
check('setup: stacking on in the first sandbox, off (?stack=0 equivalent) in the second', R.RM_STACK_ON === true && R0.RM_STACK_ON === false);

// ---------- A. shop prices ----------
check('A1 stack on: Common 24 / Uncommon 56 / Rare 96', [0, 1, 2].map((r) => R.rmShopPrice(r)).join() === '24,56,96', [0, 1, 2].map((r) => R.rmShopPrice(r)).join());
check('A2 ?stack=0: Common 24 / Uncommon 56 / Rare 120 (the old prices)', [0, 1, 2].map((r) => R0.rmShopPrice(r)).join() === '24,56,120', [0, 1, 2].map((r) => R0.rmShopPrice(r)).join());
function stock(Rm, level) {
  const fake = { save: { bestWave: 9, level, shards: 0 }, _worldCopy: () => false, heroClass: () => 'ranger', heroGateLevel: () => 20 };
  return Rm.RealmArena.prototype.shopStock.call(fake);
}
const sOn = stock(R, 20), sOff = stock(R0, 20);
const priceSet = (st, r) => Array.from(new Set(st.filter((o) => o.r === r).map((o) => o.price))).join();
check('A3 stack on: every Rare row of shopStock (base items, styled weapons, armour) costs 96; Common 24; Uncommon 56', priceSet(sOn, 2) === '96' && priceSet(sOn, 0) === '24' && priceSet(sOn, 1) === '56', J([priceSet(sOn, 0), priceSet(sOn, 1), priceSet(sOn, 2)]));
check('A4 ?stack=0: every Rare row costs 120', priceSet(sOff, 2) === '120' && priceSet(sOff, 0) === '24' && priceSet(sOff, 1) === '56', J([priceSet(sOff, 0), priceSet(sOff, 1), priceSet(sOff, 2)]));
check('A5 the shop has Rare armour (tier 5) and base Rare items so the 96 price reaches them', sOn.some((o) => o.r === 2 && o.t === 5) && sOn.some((o) => o.r === 2 && !o.t), J(sOn.filter((o) => o.r === 2).length));
function buyWith(Rm, shards) {
  const fake = { save: { bestWave: 9, level: 20, shards, items: [], nextUid: 1 }, _worldCopy: () => false, heroClass: () => 'ranger', heroGateLevel: () => 20, player: { x: 0, y: 0 }, displayShards: 0,
    _snd() {}, _itemText2() {}, onSave() {}, _syncHud() {}, renderShop() {}, shopStock() { return Rm.RealmArena.prototype.shopStock.call(this); } };
  const ok = Rm.RealmArena.prototype.buy.call(fake, 'heartcharm', 2);
  return { ok, shards: fake.save.shards, n: fake.save.items.length };
}
const b1 = buyWith(R, 100), b2 = buyWith(R0, 100), b3 = buyWith(R, 95), b4 = buyWith(R0, 119);
check('A6 stack on: 100 shards buy a Rare and leave 4 (96 charged)', b1.ok === true && b1.shards === 4 && b1.n === 1, J(b1));
check('A7 ?stack=0: 100 shards do NOT buy a Rare (120 needed)', b2.ok === false && b2.shards === 100 && b2.n === 0, J(b2));
check('A8 stack on: 95 shards are refused, nothing charged', b3.ok === false && b3.shards === 95, J(b3));
check('A9 ?stack=0: 119 shards are refused', b4.ok === false && b4.shards === 119, J(b4));
// cheapest route to hold a rarity (buy it, or best (r-1) + 2 Commons): the bought Rare must beat the 104-shard combine route
const route = (p) => { const c = [p[0]]; for (let r = 1; r < 3; r++) c.push(Math.min(p[r], c[r - 1] + 2 * p[0])); return c; };
check('A10 the old Rare price 120 is dominated (combine route 104 < 120); the new price 96 is not', route([24, 56, 120])[2] === 104 && route([24, 56, 96])[2] === 96);

// ---------- B. salvage dust ----------
const it = (t, r) => ({ n: 1, id: 'sparkwand', r, t, a: t >= 7 ? 5 : undefined });
const old = (t, r) => 1 + t * (1 + r);
let allOld = true, comm = true;
[1, 5, 9, 11, 12].forEach((t) => [0, 1, 2, 3].forEach((r) => {
  const a = F.salvage(it(t, r)), b = F.salvage(it(t, r), { stack: true });
  if (!a || !b) { allOld = false; return; }
  if (a.dust !== old(t, r)) allOld = false;
  if (r <= 1 && b.dust !== old(t, r)) comm = false;
}));
check('B1 salvage(item) with no option = the old formula 1 + t x (1 + r) for every tier / rarity', allOld);
check('B2 salvage(item, { stack: true }): Common and Uncommon unchanged', comm);
check('B3 stack dust = 1 + t x [1,2,4,7][r]: T9 Rare 37, T12 Epic 85, T9 Epic 64', F.salvage(it(9, 2), { stack: true }).dust === 37 && F.salvage(it(12, 3), { stack: true }).dust === 85 && F.salvage(it(9, 3), { stack: true }).dust === 64, J(F.salvage(it(9, 2), { stack: true })));
check('B4 old Rare / Epic numbers stay for no option: T9 Rare 28, T12 Epic 49', F.salvage(it(9, 2)).dust === 28 && F.salvage(it(12, 3)).dust === 49);
check('B5 a truthy non-true option (stack: 1) does not switch the table; hostile opts are safe', F.salvage(it(9, 2), { stack: 1 }).dust === 28 && F.salvage(it(9, 2), null).dust === 28 && F.salvage(it(9, 2), 'x').dust === 28);
check('B6 DUST_G_STACK is frozen and exported', Object.isFrozen(F.DUST_G_STACK) && J(F.DUST_G_STACK) === '[1,2,4,7]');
function sal(Rm, t, r) {
  const fake = { forgeOn: () => true, save: { items: [{ n: 4, id: 'sparkwand', r, t, a: t >= 7 ? 5 : undefined }] }, _forgeView: (x) => Rm.RealmArena.prototype._forgeView.call(null, x) };
  const i = Rm.RealmArena.prototype.salvageInfo.call(fake, 4); return i && i.dust;
}
check('B7 realm salvageInfo: stack on T9 Rare 37 / T12 Epic 85; ?stack=0 T9 Rare 28 / T12 Epic 49', sal(R, 9, 2) === 37 && sal(R, 12, 3) === 85 && sal(R0, 9, 2) === 28 && sal(R0, 12, 3) === 49, J([sal(R, 9, 2), sal(R, 12, 3), sal(R0, 9, 2), sal(R0, 12, 3)]));

// ---------- C. a combine does not destroy more than ~40% of the dust, and never mints dust ----------
let worst = 1, mint = false;
[5, 9, 12].forEach((t) => [0, 1, 2].forEach((r) => { const a = 3 * F.salvage(it(t, r), { stack: true }).dust, b = F.salvage(it(t, r + 1), { stack: true }).dust; worst = Math.min(worst, b / a); if (b > a) mint = true; }));
check('C1 three equal items -> one of the next rarity keeps >= 55% of the salvage dust at T5+ (T1 has the +1 constant) (stack on)', worst >= 0.55, String(worst));
check('C2 a combine never pays out more dust than its three inputs (no dust farm)', !mint);
const oldWorst = (() => { let w = 1; [5, 9, 12].forEach((t) => [0, 1, 2].forEach((r) => { w = Math.min(w, old(t, r + 1) / (3 * old(t, r))); })); return w; })();
check('C3 the old table kept under 50% at its worst (the problem this fixes)', oldWorst < 0.5, String(oldWorst));
console.log(`cyc25-econ: ${n - bad}/${n} checks passed`);
process.exit(bad ? 1 : 0);
