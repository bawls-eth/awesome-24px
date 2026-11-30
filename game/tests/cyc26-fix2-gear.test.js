// Cycle 26 S (cyc26-fix2), from the cycle 26 Fable beta (game/design/beta/cycle26-beta-realm.md on cyc26-beta). Node only, no browser, no network.
// Runs the REAL RealmArena.prototype methods (realm.js loaded whole, a bare arena, no DOM):
//  M3. Combine never throws away a level-gated best piece: the beta tester's exact scenario (Lv 12 ranger wears a Common T1 Scout Jerkin; the bag holds a
//      Rare T5 Ember Cuirass and an Epic T12 Dread Jerkin wearable at Lv 20): from every row nothing is used and the Epic stays. With a 4th unworn piece the
//      level-gated survivor goes up one rarity and waits in the bag while the worn jerkin stays worn; Equip is allowed once the level is reached. When a
//      class-locked best is spent to keep the worn slot filled, the Sure? line says "YOUR HIGHEST-STAT PIECE".
//  M4. Salvage / Sell of a worn, levelled weapon names the worn slot, every forged perk level and about what was spent; Sell of a forged piece asks first.
//  M2. Blocked storage (a localStorage getter that throws): _persist reports not saved (saveOk false) even when the page's onSave returns nothing.
//  m7. A weapon perk level that changes no real stat (Keen past 100% crit) is flagged noGain with its limit; a real level is not.
//  m8. A wallet above 9,999,999 is clipped with a note (lastWalletClip), not silently.
// Run: node game/tests/cyc26-fix2-gear.test.js     (REALM_SRC=path runs it against another realm.js)
const fs = require('fs'), path = require('path'), vm = require('vm');
const G = require('../shared/mm-gear.js'), A = require('../shared/mm-gear-affix.js'), K = require('../shared/mm-gear-stack.js');
const F = require('../shared/mm-gear-forge.js'), U = require('../shared/mm-unlocks.js');
let n = 0, bad = 0;
function check(name, ok, info) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (info ? ' :: ' + String(info).slice(0, 600) : '')); } }
const J = JSON.stringify;
const src = fs.readFileSync(process.env.REALM_SRC || path.join(__dirname, '../realm.js'), 'utf8');
function load(blocked) {
  const sb = { console, MMGear: G, MMGearAffix: A, MMGearForge: F, MMGearStack: K, MMUnlocks: U, location: { search: '' }, URLSearchParams, setTimeout, clearTimeout, Math, JSON };
  // blocked: the throwingStorage helper's shape (a localStorage getter that throws SecurityError), defined before the context is made
  // (on `window`: a node vm context turns a throwing global getter into a ReferenceError, a browser throws the SecurityError from window.localStorage)
  if (blocked) sb.window = Object.defineProperty({}, 'localStorage', { configurable: true, enumerable: true, get() { throw new Error('SecurityError: The operation is insecure.'); } });
  else sb.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  vm.createContext(sb);
  vm.runInContext(src + '\n;globalThis.__R = { RealmArena, rmCleanSave, RM_STACK_ON };', sb, { filename: 'realm.js' });
  return { R: sb.__R, sb };
}
const { R } = load();
check('setup: gear stacking on', R.RM_STACK_ON === true);
function arena(Rx, items, eq, { level = 20, cls = 'ranger' } = {}) {
  const a = Object.create(Rx.RealmArena.prototype);
  a.save = Rx.rmCleanSave({ level, items: JSON.parse(J(items)), eq: Object.assign({}, eq), nextUid: 100, shards: 50, dust: 0 });
  a._hu = cls ? { cls, level, key: null, agg: null } : null; a.team = null; a.role = 'solo';
  a.player = { x: 0, y: 0 }; a._snd = () => {}; a._itemText2 = () => {}; a._afterGearChange = () => {}; a._notice = (t) => { a.notices = (a.notices || []).concat(t); };
  return a;
}
const LT = (t) => G.armorId('light', t), HV = (t) => G.armorId('heavy', t);

// ---------- M3: the beta tester's exact scenario ----------
const BETA = [{ n: 4, id: LT(1), r: 0, t: 1, a: 5 }, { n: 5, id: HV(5), r: 2, t: 5, a: 6 }, { n: 6, id: LT(12), r: 3, t: 12, a: 7 }];
check('setup: Lv 12 ranger, the Epic T12 jerkin needs Lv 20, the T5 cuirass is class-locked', (() => { const a = arena(R, BETA, { armor: 4 }, { level: 12 }); return G.gate(12) === 20 && a._gearWhy(BETA[2]) === 'level' && a._gearWhy(BETA[1]) === 'class' && a._gearOk(BETA[0]); })());
[4, 5, 6].forEach((tap) => {
  const a = arena(R, BETA, { armor: 4 }, { level: 12 }); const before = J(a.save);
  const plan = a.combinable(tap); const hint = a.combineText(plan); const ok = a.combine(tap);
  check(`M3 beta scenario, tap row #${tap}: nothing is used, the Epic T12 Dread Jerkin and the worn Scout Jerkin stay (save byte-identical)`,
    ok === false && J(a.save) === before && a.save.items.some((x) => x.n === 6 && x.r === 3 && x.t === 12) && a.save.eq.armor === 4, J({ ok, plan: plan && { keep: plan.keep && plan.keep.n, blocked: plan.blocked, wear: plan.wear }, items: a.save.items }));
  check(`M3 beta scenario, tap row #${tap}: the plan keeps the Epic (blocked, nothing to upgrade) and the hint names it`, plan && plan.keep.n === 6 && !!plan.blocked && /Epic T12 Dread Jerkin/.test(hint), J({ plan, hint }));
});
// a 4th unworn piece: the level-gated survivor goes one rarity up and waits in the bag, the worn jerkin stays worn
{ const items = [{ n: 1, id: LT(1), r: 0, t: 1, a: 5 }, { n: 2, id: LT(12), r: 2, t: 12, a: 7 }, { n: 3, id: LT(1), r: 0, t: 1, a: 2 }, { n: 7, id: HV(5), r: 1, t: 5, a: 6 }];
  [2, 3, 7].forEach((tap) => {
    const a = arena(R, items, { armor: 1 }, { level: 12 }); const plan = a.combinable(tap); const hint = a.combineText(plan); const ok = a.combine(tap);
    const top = a.save.items.find((x) => x.t === 12);
    check(`M3 + a 4th piece, tap #${tap}: the level-gated T12 survives one rarity up (Epic) and waits in the bag, the worn T1 jerkin stays worn`,
      ok && top && top.r === 3 && a.save.eq.armor === 1 && a.save.items.some((x) => x.n === 1) && a.save.items.length === 2 && plan.wear === 'later' && /you can wear it at hero Lv 20, it waits in your backpack/.test(hint), J({ ok, plan: plan && { keep: plan.keep.n, spend: plan.spend.map((x) => x.n) }, hint, eq: a.save.eq, items: a.save.items }));
    if (tap === 2) { a._hu.level = 20; a.save.level = 20; check('M3: once the hero reaches Lv 20 the survivor can be worn (Equip is offered)', a._gearOk(top), a._gearWhy(top)); }
  });
  const a = arena(R, items, { armor: 1 }, { level: 12 }); const ok = a.combine(1); const w = a.save.items.find((x) => x.n === a.save.eq.armor);
  check('M3 + a 4th piece, tap the worn jerkin: its trio is the weak pieces, the T12 is untouched and a jerkin stays worn', ok && w && w.id === LT(1) && a.save.items.some((x) => x.n === 2 && x.r === 2), J({ eq: a.save.eq, items: a.save.items })); }
// the worn piece would be spent for a level-gated survivor: the trio is rebuilt from unworn pieces (eqKept), the worn one stays worn
{ const items = [{ n: 1, id: LT(1), r: 0, t: 1, a: 5 }, { n: 2, id: LT(12), r: 2, t: 12, a: 7 }, { n: 3, id: LT(12), r: 0, t: 12, a: 1 }, { n: 4, id: LT(1), r: 0, t: 1, a: 2 }];
  const a = arena(R, items, { armor: 1 }, { level: 12 }); const plan = a.combinable(1); const hint = a.combineText(plan); const ok = a.combine(1);
  check('M3: tap the worn jerkin, a level-gated T12 in its trio: the worn one is NOT used (eqKept) and stays worn, the Rare T12 becomes Epic in the bag',
    ok && plan.eqKept === 1 && a.save.eq.armor === 1 && a.save.items.some((x) => x.t === 12 && x.r === 3) && / stays equipped \(not used\)\.$/.test(hint), J({ plan: plan && { keep: plan.keep.n, spend: plan.spend.map((x) => x.n) }, hint, eq: a.save.eq, items: a.save.items })); }
// none worn: the level-gated piece survives and says when it can be worn
{ const items = [{ n: 1, id: LT(12), r: 1, t: 12, a: 7 }, { n: 2, id: LT(2), r: 1, t: 2, a: 2 }, { n: 3, id: LT(2), r: 0, t: 2, a: 3 }];
  const a = arena(R, items, {}, { level: 12 }); const plan = a.combinable(2); const hint = a.combineText(plan);
  check('M3: no worn piece, a level-gated T12 Uncommon is the best: it survives (wear "later"), the hint says when it can be worn', plan && plan.keep.n === 1 && plan.to === 2 && plan.wear === 'later' && /wear it at hero Lv 20/.test(hint), J({ plan, hint }));
  // wearable within one rarity step no longer beats a level-gated best (cycle 25 'pref' was for class locks only)
  const b = arena(R, [{ n: 1, id: LT(12), r: 2, t: 12, a: 7 }, { n: 2, id: LT(2), r: 1, t: 2, a: 2 }, { n: 3, id: LT(2), r: 0, t: 2, a: 3 }], {}, { level: 12 });
  const q = b.combinable(3); check('M3: a level-gated Rare T12 beats a wearable Uncommon T2 (the highest stat survives)', q && q.keep.n === 1 && q.wear === 'later', J(q)); }
// class-locked best spent to keep the worn slot: loud
{ const a = arena(R, [{ n: 1, id: LT(6), r: 0, t: 6 }, { n: 2, id: HV(6), r: 2, t: 6, a: 3 }, { n: 3, id: LT(6), r: 0, t: 6 }], { armor: 1 });
  const c = a.combineNeedsConfirm(3); const t = a.combineSureText(3);
  check('M3: a class-locked Rare cuirass is spent so a jerkin can stay worn: the Sure? line says YOUR HIGHEST-STAT PIECE', c.some((e) => e.n === 2 && e.why.indexOf('YOUR HIGHEST-STAT PIECE') >= 0) && /Rare T6 .*YOUR HIGHEST-STAT PIECE/.test(t), J({ c, t }));
  const j = arena(R, [{ n: 1, id: 'heartcharm', r: 0 }, { n: 2, id: 'heartcharm', r: 0 }, { n: 3, id: 'swiftcharm', r: 0 }], {});
  check('M3: plain junk still combines in one tap (no Sure?)', J(j.combineNeedsConfirm(1)) === '[]'); }

// ---------- M4: Salvage / Sell of a worn, levelled weapon ----------
{ let bow = F.addPerk(F.addPerk(F.addPerk({ n: 1, id: 'sparkwand', r: 3, t: 12, a: 3 }, 'keen'), 'blast'), 'venom'); // the beta tester's levels: Keen 39, Blast 38, Venom 38 (Swift is not legal on this wand)
  for (let l = 1; l < 39; l++) bow = F.levelUp(bow, 0); for (let l = 1; l < 38; l++) { bow = F.levelUp(bow, 1); bow = F.levelUp(bow, 2); }
  bow = JSON.parse(J(bow));
  const a = arena(R, [bow, { n: 2, id: 'sparkwand', r: 0, t: 7, a: 2 }, { n: 3, id: 'sparkwand', r: 0, t: 12, a: 4, f: { id: 'swift', v: 0.05 } }], { weapon: 1 }, { cls: null });
  const t = a.lossText(1); const lv = F.levelCostTotal(12, 3, 1, 39).dust + 2 * F.levelCostTotal(12, 3, 1, 38).dust;
  const sp = a.forgeSpentInfo(1);
  check('M4: the salvage / sell warning names the equipped weapon, all three perk levels and about what was spent (> 9M dust: every level 1 -> 38 / 39 plus the perk adds)', /EQUIPPED weapon/.test(t) && /Keen Lv 39/.test(t) && /Blast Lv 38/.test(t) && /Venom Lv 38/.test(t) && /about [\d.]+M dust \+ [\d.]+M 💎 spent, not refunded/.test(t) && sp.worn === true && sp.dust >= lv && sp.dust > 9e6, J({ t, sp, lv }));
  check('M4: a plain unworn spare has no warning', a.lossText(2) === '' && a.forgeSpentInfo(2) === null);
  check('M4: Sell asks first for a forged (Lv 1) piece that is neither worn nor the best tier', (() => { const b = arena(R, [{ n: 1, id: 'sparkwand', r: 0, t: 12, a: 1 }, { n: 3, id: 'sparkwand', r: 0, t: 8, a: 4, f: { id: 'keen', v: 0.02 } }], {}, { cls: null }); return b.sellNeedsConfirm(3) === true && /1 forged perk \(Keen Lv 1\) is lost/.test(b.lossText(3)); })());
  check('M4: Sell of a plain non-best spare stays one tap', (() => { const b = arena(R, [{ n: 1, id: 'sparkwand', r: 0, t: 12, a: 1 }, { n: 3, id: 'sparkwand', r: 0, t: 8, a: 4 }], {}, { cls: null }); return b.sellNeedsConfirm(3) === false; })()); }

// ---------- M2: blocked storage ----------
{ const { R: Rb } = load(true);
  const a = arena(Rb, [{ n: 1, id: 'heartcharm', r: 0 }], {}); a.saveOk = true; a.saveFails = 0; a._onSave = () => undefined; a._syncSaveWarn = () => {};
  let ok = null; try { ok = a._persist(a.save); } catch (e) { ok = 'threw ' + e.message; }
  check('M2: storage blocked (the getter throws), the page onSave returns nothing: _persist says not saved, saveOk false, saveFails 1', ok === false && a.saveOk === false && a.saveFails === 1, J({ ok, saveOk: a.saveOk, f: a.saveFails }));
  const { R: Rn } = load(); const c = arena(Rn, [{ n: 1, id: 'heartcharm', r: 0 }], {}); c._onSave = () => undefined; c._syncSaveWarn = () => {};
  check('M2: a page with readable (empty) storage and no window is not called blocked', c._persist(c.save) === true && c.saveOk === true); }

// ---------- m7: a perk level past a mechanical limit ----------
{ let bow = F.addPerk(F.addPerk({ n: 1, id: 'sparkwand', r: 3, t: 12, a: 3 }, 'keen'), 'blast'); // real forge calls: Keen to Lv 39, Blast to Lv 3
  for (let l = 1; l < 39; l++) bow = F.levelUp(bow, 0); for (let l = 1; l < 3; l++) bow = F.levelUp(bow, 1);
  const a = arena(R, [JSON.parse(J(bow))], { weapon: 1 }, { cls: null }); a.save.dust = 1e7; a.save.shards = 1e7;
  const lo = a.forgeLevelOptions(1) || []; const keen = lo.find((x) => x.id === 'keen'), blast = lo.find((x) => x.id === 'blast');
  check('m7: Keen Lv 39 -> 40 (crit already 100%) is flagged noGain, limit "crit 100%"', keen && keen.noGain === true && keen.limit === 'crit 100%', J(keen));
  check('m7: Blast Lv 3 -> 4 is a real gain (a bigger splash; not flagged)', blast && blast.noGain === false && !blast.limit, J(blast)); }

// ---------- m8: wallet clip ----------
{ const a = arena(R, [], {}); a.save.shards = 9999990 + 25; a.save.dust = 50;
  const c = a._walletClip();
  check('m8: shards above 9,999,999 are clipped with a note (amount named), dust untouched', c.shards === 16 && c.dust === 0 && a.save.shards === 9999999 && /Wallet full \(9,999,999 max\): 16 💎 did not fit/.test(a.lastWalletClip || '') && (a.notices || []).length === 1, J({ c, s: a.save.shards, t: a.lastWalletClip, nt: a.notices }));
  const b = arena(R, [], {}); b.save.shards = 500; check('m8: a normal wallet is not touched and no note', J(b._walletClip()) === J({ shards: 0, dust: 0 }) && !b.notices); }

console.log(`cyc26-fix2-gear: ${n - bad}/${n}`);
if (bad) process.exit(1);
console.log('ALL PASSED');
