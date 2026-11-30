// Cycle 25 S (cyc25-gear), owner bug: "I had weapon disappear upon combine and stats were lost". Node only, no browser, no network.
// Since cycle 24 the combine survivor is the BEST of three; when the WORN item was a weaker one it was spent, the survivor stayed in the bag and the
// slot ended EMPTY. Runs the REAL RealmArena.prototype.combinable / combine / combineText (realm.js loaded whole, a bare arena, no DOM):
//  A. every slot (weapon / armour / charm / ring), a combine started from EACH of the three rows, the worn item the weakest: the slot is never empty,
//     the survivor (fresh uid + UR tag, one rarity up) is worn, the hint says the worn item is used and who takes its place;
//  B. an unwearable best with only 3 items: class family -> the best WEARABLE piece survives and is worn (wear 'equip'); level gate only (cycle 26) -> blocked;
//  C. the same with a 4th unworn item: the worn item is NOT spent (eqKept) and stays worn;
//  D. nothing wearable would remain worn: blocked 'wear', combine() changes nothing, the hint says why;
//  E. the survivor keeps f / fx and every perk level; _forgeUid follows the survivor;
//  F. ?stack=0 (identical items): the worn copy survives and stays worn from every row.
// Run: node game/tests/cyc25-combine-keep.test.js     (REALM_SRC=path runs it against another realm.js)
const fs = require('fs'), path = require('path'), vm = require('vm');
const G = require('../shared/mm-gear.js'), A = require('../shared/mm-gear-affix.js'), K = require('../shared/mm-gear-stack.js');
const F = require('../shared/mm-gear-forge.js'), U = require('../shared/mm-unlocks.js');
let n = 0, bad = 0;
function check(name, ok, info) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (info ? ' :: ' + String(info).slice(0, 500) : '')); } }
const J = JSON.stringify;
const src = fs.readFileSync(process.env.REALM_SRC || path.join(__dirname, '../realm.js'), 'utf8');
function load(stack) {
  const sb = { console, MMGear: G, MMGearAffix: A, MMGearForge: F, MMUnlocks: U, location: { search: '' }, URLSearchParams, setTimeout, clearTimeout, Math, JSON,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  if (stack) sb.MMGearStack = K;
  vm.createContext(sb);
  vm.runInContext(src + '\n;globalThis.__R = { RealmArena, rmCleanSave, RM_STACK_ON };', sb, { filename: 'realm.js' });
  return sb.__R;
}
const R = load(true), R0 = load(false);
check('setup', R.RM_STACK_ON === true && R0.RM_STACK_ON === false);
function arena(Rx, items, eq, { level = 20, cls = null } = {}) {
  const a = Object.create(Rx.RealmArena.prototype);
  a.save = Rx.rmCleanSave({ level, items: JSON.parse(J(items)), eq: Object.assign({}, eq), nextUid: 100, shards: 50, dust: 0 });
  a._hu = cls ? { cls, level, key: null, agg: null } : null; a.team = null; a.role = 'solo';
  a.player = { x: 0, y: 0 }; a._snd = () => {}; a._itemText2 = () => {}; a._afterGearChange = () => {};
  return a;
}
const slotOf = { weapon: 'weapon', armor: 'armor', charm: 'charm', ring: 'ring' };
const robe = (t) => G.armorId('robe', t), heavy = (t) => G.armorId('heavy', t);

// ---------- A. the worn item is the weakest, every slot, every row ----------
const SETS = {
  weapon: { items: [{ n: 1, id: 'quickwand', r: 0 }, { n: 2, id: 'sparkwand', r: 2, t: 9, a: 7 }, { n: 3, id: 'sparkwand', r: 1 }], worn: 1, best: 2, cls: null },
  armor: { items: [{ n: 1, id: robe(6), r: 0, t: 6 }, { n: 2, id: robe(9), r: 2, t: 9, a: 5 }, { n: 3, id: robe(6), r: 1, t: 6 }], worn: 1, best: 2, cls: 'frostcaller' },
  charm: { items: [{ n: 1, id: 'heartcharm', r: 0 }, { n: 2, id: 'swiftcharm', r: 2 }, { n: 3, id: 'heartcharm', r: 1 }], worn: 1, best: 2, cls: null },
  ring: { items: [{ n: 1, id: 'luckring', r: 0 }, { n: 2, id: 'scholarring', r: 2 }, { n: 3, id: 'wardring', r: 1 }], worn: 1, best: 2, cls: null },
};
Object.keys(SETS).forEach((sl) => {
  const S = SETS[sl];
  [1, 2, 3].forEach((tap) => {
    const a = arena(R, S.items, { [sl]: S.worn }, { cls: S.cls });
    const plan = a.combinable(tap); const hint = a.combineText(plan);
    const ok = a.combine(tap);
    const sv = a.save, wornNow = sv.items.find((x) => x.n === sv.eq[sl]);
    check(`${sl}, tap row #${tap}: the worn (weakest) item is used, the slot is NOT empty, the survivor (best, now Epic, fresh uid + tag) is worn`,
      ok && wornNow && wornNow.id === S.items[S.best - 1].id && wornNow.r === 3 && wornNow.n >= 100 && Number.isInteger(wornNow.u) && wornNow.u > 0 && sv.items.length === 1, J({ ok, eq: sv.eq, items: sv.items }));
    check(`${sl}, tap row #${tap}: the hint says the worn item is used and who takes its place`, plan && plan.eqTake === S.worn && / Your equipped Common .* will be used and the Epic .* takes its place\.$/.test(hint), hint);
  });
});

// ---------- B. unwearable best (level gate), only 3 items ----------
{ const items = [{ n: 1, id: 'quickwand', r: 0 }, { n: 2, id: 'sparkwand', r: 2, t: 12, a: 9 }, { n: 3, id: 'sparkwand', r: 0 }];
  [1, 2, 3].forEach((tap) => {
    // cycle 26 (beta M3, intentional change): a piece locked only by the hero LEVEL is no longer spent to keep the worn slot filled. With no unworn third
    // wand the combine is blocked ('wear', later), combine() changes nothing (the worn wand stays worn, the T12 wand stays), the hint names it and the level.
    const a = arena(R, items, { weapon: 1 }, { level: 1 }); const before = J(a.save); const plan = a.combinable(tap); const hint = a.combineText(plan); const ok = a.combine(tap);
    const w = a.save.items.find((x) => x.n === a.save.eq.weapon);
    check(`level-gated T12 Rare wand + worn Common wand + Common wand (tap #${tap}): blocked (the T12 wand is never spent, the worn wand stays worn, nothing changes; the hint names the T12 wand and its level)`,
      ok === false && plan && plan.blocked === 'wear' && plan.later === 1 && J(a.save) === before && w && w.n === 1 && /^Cannot combine yet: /.test(hint) && /T12 Spark Wand/.test(hint) && /Lv 20/.test(hint), J({ hint, eq: a.save.eq, items: a.save.items }));
  }); }
{ const items = [{ n: 1, id: robe(6), r: 0, t: 6 }, { n: 2, id: heavy(6), r: 2, t: 6 }, { n: 3, id: robe(6), r: 0, t: 6 }];
  const a = arena(R, items, { armor: 1 }, { cls: 'frostcaller' }); const plan = a.combinable(2); const ok = a.combine(2); const w = a.save.items.find((x) => x.n === a.save.eq.armor);
  check('robe wearer: Rare heavy cuirass (cannot wear) + worn Common robe + Common robe: a robe survives and is worn', ok && w && w.id === robe(6) && w.r === 1 && plan.wear === 'equip', J({ plan: plan && { keep: plan.keep, wear: plan.wear }, eq: a.save.eq, items: a.save.items })); }

// ---------- C. the worn item is never spent for an unwearable survivor when unworn items can be used ----------
{ const items = [{ n: 1, id: robe(6), r: 0, t: 6 }, { n: 2, id: heavy(6), r: 2, t: 6 }, { n: 3, id: robe(6), r: 0, t: 6 }, { n: 4, id: robe(6), r: 0, t: 6 }];
  [1, 2, 3, 4].forEach((tap) => {
    const a = arena(R, items, { armor: 1 }, { cls: 'frostcaller' }); const ok = a.combine(tap); const w = a.save.items.find((x) => x.n === a.save.eq.armor);
    check(`4 armour pieces, unwearable best, tap #${tap}: a robe is still worn (the worn one, or it survived and is worn)`, ok && w && w.id === robe(6) && (a.save.eq.armor === 1 || w.r === 1), J({ eq: a.save.eq, items: a.save.items }));
  });
  // tap the worn robe: the two weakest unworn are the heavies, so the worn robe would be used for the unwearable Rare cuirass; instead the trio is
  // rebuilt from unworn items only (the Rare T9 robe then ranks best) and the worn robe stays worn
  const it2 = [{ n: 1, id: robe(6), r: 0, t: 6 }, { n: 2, id: heavy(6), r: 2, t: 6 }, { n: 3, id: heavy(6), r: 0, t: 6 }, { n: 4, id: robe(9), r: 2, t: 9, a: 4 }];
  const a = arena(R, it2, { armor: 1 }, { cls: 'frostcaller' }); const plan = a.combinable(1); const hint = a.combineText(plan); const ok = a.combine(1);
  check('tap the worn robe with an unwearable Rare cuirass among the 2 weakest: the worn robe is NOT used and stays worn, the hint says so', ok && plan.eqKept === 1 && a.save.eq.armor === 1 && a.save.items.some((x) => x.n === 1) && / Your equipped Common T6 .* stays equipped \(not used\)\.$/.test(hint), J({ plan: plan && { keep: plan.keep, spend: plan.spend }, hint, eq: a.save.eq, items: a.save.items })); }

// ---------- D. nothing wearable would remain worn: blocked ----------
{ const items = [{ n: 1, id: heavy(6), r: 0, t: 6 }, { n: 2, id: heavy(6), r: 2, t: 6 }, { n: 3, id: heavy(6), r: 0, t: 6 }];
  const a = arena(R, items, { armor: 1 }, { cls: 'frostcaller' }); const before = J(a.save);
  const plan = a.combinable(2); const hint = a.combineText(plan); const ok = a.combine(2);
  check('robe wearer wearing a heavy (old class) + 2 heavies: blocked "wear", combine() changes nothing, the hint says why', plan && plan.blocked === 'wear' && ok === false && J(a.save) === before && /^Cannot combine: your equipped Common T6 .* would be used/.test(hint), J({ plan, hint })); }

// ---------- E. the survivor keeps every forged perk and level; _forgeUid follows ----------
{ let seed = 1; const mk = (a) => ({ n: 2, id: 'sparkwand', r: 1, t: 9, a, f: { id: 'swift', v: 0.037, l: 5 }, fx: [{ id: 'keen', v: 0.02, l: 3 }] });
  while (seed < 500) { const p = F.perks(mk(seed)); if (p && p.length === 2) break; seed++; }
  const items = [{ n: 1, id: 'quickwand', r: 0 }, mk(seed), { n: 3, id: 'sparkwand', r: 0 }];
  const a = arena(R, items, { weapon: 1 }); a._forgeUid = 2; const ok = a.combine(1); const w = a.save.items.find((x) => x.n === a.save.eq.weapon);
  check('the survivor keeps f / fx with their levels, is worn, and _forgeUid follows its fresh uid', ok && w && w.f && w.f.l === 5 && w.fx && w.fx[0].l === 3 && w.fx[0].id === 'keen' && a._forgeUid === w.n && w.r === 2, J({ w, fu: a._forgeUid })); }

// ---------- F. ?stack=0 ----------
{ const items = [{ n: 1, id: 'sparkwand', r: 0 }, { n: 2, id: 'sparkwand', r: 0 }, { n: 3, id: 'sparkwand', r: 0 }];
  check('?stack=0: the worn copy survives and stays worn from every row', [1, 2, 3].every((tap) => { const a = arena(R0, items, { weapon: 2 }); const ok = a.combine(tap); const w = a.save.items.find((x) => x.n === a.save.eq.weapon); return ok && w && w.r === 1 && a.save.items.length === 1; })); }

// ---------- G. (D econ P1) stat first: {T3 Rare, T3 Rare, T12 Common} -> the T12 Common survives ----------
{ const items = [{ n: 1, id: 'sparkwand', r: 2, t: 3 }, { n: 2, id: 'sparkwand', r: 2, t: 3 }, { n: 3, id: 'sparkwand', r: 0, t: 12, a: 6 }];
  [1, 2, 3].forEach((tap) => { const a = arena(R, items, {}); const p = a.combinable(tap);
    check(`stat first (tap #${tap}): T3 Rare + T3 Rare + T12 Common: the T12 Common (the highest stat) survives -> Uncommon T12`, p && p.keep.n === 3 && p.to === 1, J(p && { keep: p.keep, spend: p.spend })); });
  check('?stack=0 keeps the identical-item rule (these three never combine there)', arena(R0, items, {}).combinable(1) === null); }
// ---------- H. (P3) forged / levelled pieces are not fodder while plain ones exist ----------
{ const items = [{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 4 }, { n: 2, id: 'sparkwand', r: 0, t: 8, a: 2, f: { id: 'swift', v: 0.02 } }, { n: 3, id: 'sparkwand', r: 1, t: 8, a: 5 }, { n: 4, id: 'quickwand', r: 1 }];
  const a = arena(R, items, {}); const p = a.combinable(1);
  check('the weakest piece is forged: the two PLAIN pieces are spent instead, the forged one is kept', p && p.keep.n === 1 && J(p.spend.map((x) => x.n).sort()) === J([3, 4]), J(p && p.spend));
  const b = arena(R, items.slice(0, 3), {}); const q = b.combinable(1);
  check('only one plain piece left: the forged one is spent, and the combine asks first (forged)', q && q.spend.some((x) => x.n === 2) && J(b.combineNeedsConfirm(1)) === J([{ n: 2, why: ['forged'] }]) && /^Sure\? This combine uses Common T8 Spark Wand \(forged\)/.test(b.combineSureText(1)), J({ s: q && q.spend, c: b.combineNeedsConfirm(1) })); }
// ---------- I. (P2) the "Sure?" step names worn / forged / soulbound / best-tier pieces; plain junk is one tap ----------
{ const a = arena(R, SETS.weapon.items, { weapon: 1 }); const c = a.combineNeedsConfirm(2);
  check('the worn Common wand would be used: the confirm names it (equipped)', J(c) === J([{ n: 1, why: ['equipped'] }]) && /Common Quickfire Wand \(equipped\)|Common .*Wand \(equipped\)/.test(a.combineSureText(2)), J(c));
  const j = arena(R, [{ n: 1, id: 'heartcharm', r: 0 }, { n: 2, id: 'heartcharm', r: 0 }, { n: 3, id: 'swiftcharm', r: 0 }], {});
  check('plain junk (3 unworn Common charms): no confirm', J(j.combineNeedsConfirm(1)) === '[]' && j.combineSureText(1) === '');
  const sb = arena(R, [{ n: 1, id: 'sparkwand', r: 2, t: 12, a: 3 }, { n: 2, id: 'sparkwand', r: 0, t: 11, a: 4 }, { n: 3, id: 'sparkwand', r: 0, t: 11, a: 5 }], {});
  check('soulbound (T11+) pieces spent: the confirm names them', sb.combineNeedsConfirm(1).length === 2 && sb.combineNeedsConfirm(1).every((e) => e.why.indexOf('soulbound') >= 0), J(sb.combineNeedsConfirm(1)));
  const bt = arena(R, [{ n: 1, id: 'sparkwand', r: 2, t: 5 }, { n: 2, id: 'sparkwand', r: 0, t: 9, a: 4 }, { n: 3, id: 'sparkwand', r: 0 }], {});
  const btp = bt.combinable(3);
  check('the best tier you own would be spent (survivor keeps a lower tier): the confirm says "your best tier"', btp && btp.keep.n === 1 && bt.combineNeedsConfirm(3).some((e) => e.n === 2 && e.why.indexOf('your best tier') >= 0), J({ keep: btp && btp.keep, c: bt.combineNeedsConfirm(3) })); }

console.log(`cyc25-combine-keep: ${n - bad}/${n}`);
if (bad) process.exit(1);
console.log('ALL PASSED');
