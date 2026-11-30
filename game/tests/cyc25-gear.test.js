// Cycle 25 S (cyc25-gear): the open items of cycle 24 (design/beta/cycle24-systems.md, Unresolved). Node only, no browser, no network.
// realm.js is loaded WHOLE in a sandbox with the real gear modules (stacking on) and again without MMGearStack (= ?stack=0); the arena is a bare
// RealmArena prototype object (no DOM).
//  1. Epic Swift Charm: dash cooldown x0.95; Epic Scholar Ring: every other skill x0.95, ON TOP of the cycle 24 extras. Hard floors: the Dash never
//     below 1 s (2.4 s for a co-op guest), a skill never below 1 s nor (guest) the host-enforced cooldown. Rare charms / rings, duels and ?stack=0
//     unchanged. The row text, the gear total (gearTotal().epic + _gearTotText) and statsRows() show them.
//  2. forgeLevelLoss(uid, index): the level a Replace throws away and what its levels cost (MMGearForge.levelCostTotal); null for a Lv 1 perk.
//  3. rmCombinePlan + canWear: an unwearable best loses to the best wearable piece within one rarity step; two steps keep the best (the old rule);
//     none wearable -> wear 'none'; combineText says so. Without canWear / ?stack=0 the old plans exactly.
// Run: node game/tests/cyc25-gear.test.js     (REALM_SRC=path runs it against another realm.js, e.g. the pre-cycle-25 one)
const fs = require('fs'), path = require('path'), vm = require('vm');
const G = require('../shared/mm-gear.js'), A = require('../shared/mm-gear-affix.js'), K = require('../shared/mm-gear-stack.js');
const F = require('../shared/mm-gear-forge.js'), U = require('../shared/mm-unlocks.js');
let n = 0, bad = 0;
function check(name, ok, info) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (info ? ' :: ' + String(info).slice(0, 400) : '')); } }
const J = JSON.stringify, near = (a, b) => Math.abs(a - b) < 1e-9;
const src = fs.readFileSync(process.env.REALM_SRC || path.join(__dirname, '../realm.js'), 'utf8');
function load(stack) {
  const sb = { console, MMGear: G, MMGearAffix: A, MMGearForge: F, MMUnlocks: U, location: { search: '' }, URLSearchParams, setTimeout, clearTimeout, Math, JSON,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  if (stack) sb.MMGearStack = K;
  vm.createContext(sb);
  vm.runInContext(src + '\n;globalThis.__R = { RealmArena, rmCleanSave, rmCombinePlan, RM_STACK_ON, RM_ABILITIES };', sb, { filename: 'realm.js' });
  return sb.__R;
}
const R = load(true), R0 = load(false);
check('setup: stacking on / off sandboxes', R.RM_STACK_ON === true && R0.RM_STACK_ON === false);
const AB = (id) => R.RM_ABILITIES.find((a) => a.id === id);
function arena(Rx, { items = [], eq = {}, level = 20, role = 'solo', team = null, build1 } = {}) {
  const a = Object.create(Rx.RealmArena.prototype);
  a.save = Rx.rmCleanSave({ level, items, eq, nextUid: 100, shards: 9999, dust: 9999, build1 });
  a._hu = null; a.team = team; a.role = role;
  return a;
}
const has = (k) => typeof R.RealmArena.prototype[k] === 'function';

// ---------- 1. cooldown extras ----------
const IT = [{ n: 1, id: 'swiftcharm', r: 3 }, { n: 2, id: 'scholarring', r: 3 }, { n: 3, id: 'swiftcharm', r: 2 }, { n: 4, id: 'scholarring', r: 2 }, { n: 5, id: 'heartcharm', r: 3 }];
const both = arena(R, { items: IT, eq: { charm: 1, ring: 2 } }), none = arena(R, { items: IT, eq: {} }), rare = arena(R, { items: IT, eq: { charm: 3, ring: 4 } });
check('epicCdMul exists', has('epicCdMul'));
const cdOf = (a, id) => a._abCd(AB(id));
check('Epic Swift Charm worn: Dash 3 s -> 2.85 s', near(cdOf(both, 'dash'), 2.85), cdOf(both, 'dash'));
check('Epic Scholar Ring worn: Nova 8 -> 7.6, Shield 14 -> 13.3, Overdrive 20 -> 19', near(cdOf(both, 'nova'), 7.6) && near(cdOf(both, 'shield'), 13.3) && near(cdOf(both, 'overdrive'), 19), J(['nova', 'shield', 'overdrive'].map((x) => cdOf(both, x))));
check('no Epic worn / Rare ones worn: every cooldown exactly as before', ['dash', 'nova', 'shield', 'overdrive'].every((x) => cdOf(none, x) === AB(x).cd && cdOf(rare, x) === AB(x).cd));
const onlyCharm = arena(R, { items: IT, eq: { charm: 1 } });
check('the charm cuts only the Dash, the ring only the skills', near(cdOf(onlyCharm, 'dash'), 2.85) && cdOf(onlyCharm, 'nova') === 8 && cdOf(arena(R, { items: IT, eq: { ring: 2 } }), 'dash') === 3);
check('an Epic Hearty Charm has no cooldown extra', cdOf(arena(R, { items: IT, eq: { charm: 5 } }), 'dash') === 3);
const qb = arena(R, { items: IT, eq: { charm: 1 }, build1: 'b' });
check('stacks with the quick Dash build (3 x 0.9 x 0.95)', near(cdOf(qb, 'dash'), 3 * 0.9 * 0.95), cdOf(qb, 'dash'));
check('hard floor: a Dash already at the 1 s floor stays 1 s', cdOf(arena(R, { items: IT, eq: { charm: 1 }, build1: 'b' }), 'dash') > 0 && arena(R, { items: IT, eq: { charm: 1 }, build1: 'b' })._abCd({ id: 'dash', cd: 1.05 }) === 1);
check('hard floor: a skill never below 1 s', both._abCd({ id: 'nova', cd: 1.02 }) === 1);
const guest = arena(R, { items: IT, eq: { charm: 1, ring: 2 }, role: 'guest', team: { isPvp: false } });
check('co-op guest: Dash floored at 2.4 s (3 x 0.95 = 2.85 stays), skills never below the host-enforced cooldown', near(cdOf(guest, 'dash'), 2.85) && guest._abCd({ id: 'dash', cd: 2.45 }) === 2.4 && guest._abCd({ id: 'nova', cd: 6.5 }) === 6.4 && near(cdOf(guest, 'nova'), 7.6), J([cdOf(guest, 'dash'), guest._abCd({ id: 'nova', cd: 6.5 })]));
const duel = arena(R, { items: IT, eq: { charm: 1, ring: 2 }, team: { isPvp: true } });
check('duel: no cooldown extra', cdOf(duel, 'dash') === 3 && cdOf(duel, 'nova') === 8);
const off = arena(R0, { items: IT, eq: { charm: 1, ring: 2 } });
check('?stack=0: no cooldown extra (exact old cooldowns)', ['dash', 'nova', 'shield', 'overdrive'].every((x) => off._abCd(AB(x)) === AB(x).cd));
check('row text names both Epic extras', /Epic: \+0\.05 s safe time, -5% dash cooldown/.test(both._itemText(IT[0])) && /Epic: \+5% shard bonus, -5% skill cooldown/.test(both._itemText(IT[1])), J([both._itemText(IT[0]), both._itemText(IT[1])]));
check('row text: other Epic extras unchanged; ?stack=0 no Epic text', /Epic: \+0\.3 HP\/s regen$/.test(both._itemText(IT[4])) && !/Epic/.test(off._itemText(IT[0])));
let gt = null; try { gt = both.gearTotal(); } catch (e) { gt = { err: e.message }; }
check('gearTotal().epic lists the worn Epic extras', gt && J(gt.epic) === J(['Swift Charm: +0.05 s safe time, -5% dash cooldown', 'Scholar Ring: +5% shard bonus, -5% skill cooldown']), J(gt));
check('the gear total line ends with them', gt && /· Epic: Swift Charm: \+0\.05 s safe time, -5% dash cooldown; Scholar Ring: \+5% shard bonus, -5% skill cooldown$/.test(both._gearTotText(gt)), gt && both._gearTotText(gt));
const gn = none.gearTotal();
check('no Epic worn: the gear total line has no Epic part', gn && !/Epic/.test(none._gearTotText(gn)));
let rows = []; try { rows = both.statsRows(); } catch (e) { rows = [{ err: e.message }]; }
const rk = (k) => rows.find((r) => r.key === k);
check('Stats panel: "Dash cooldown cut" 5% and "Skill cooldown cut" 5% rows', rk('dashCd') && rk('dashCd').total === '5%' && rk('skillCd') && rk('skillCd').total === '5%' && rk('skillCd').delta === '+5%', J(rows.slice(-3)));
check('Stats panel: no cooldown rows without an Epic Swift Charm / Scholar Ring (old table)', !none.statsRows().some((r) => /Cd$/.test(r.key)) && !off.statsRows().some((r) => /Cd$/.test(r.key)));

// ---------- 2. forge Replace loses levels ----------
const wItem = (a) => ({ n: 7, id: 'sparkwand', r: 2, t: 9, a, f: { id: 'swift', v: 0.037, l: 4 }, fx: [{ id: 'keen', v: 0.02 }] });
let seed = 1; while (seed < 500) { const pp = F.perks(wItem(seed)); if (pp && pp.length === 2 && pp[0].l === 4) break; seed++; } // a seed where swift and keen are both forgeable
check('setup: a T9 Rare Spark Wand with a Lv 4 swift + a Lv 1 keen forged', seed < 500, seed);
const W = [wItem(seed)];
const fa = arena(R, { items: W, eq: { weapon: 7 } });
check('forgeLevelLoss exists', has('forgeLevelLoss'));
const loss = has('forgeLevelLoss') ? fa.forgeLevelLoss(7, 0) : null, tot = F.levelCostTotal(9, 2, 1, 4);
check('a Lv 4 perk: loses Lv 4 and the summed level cost 1 -> 4', loss && loss.l === 4 && loss.dust === tot.dust && loss.shards === tot.shards && tot.dust > 0, J({ loss, tot }));
check('a Lv 1 perk: nothing lost (null)', has('forgeLevelLoss') && fa.forgeLevelLoss(7, 1) === null);
check('?stack=0: no level loss info', !has('forgeLevelLoss') || arena(R0, { items: W, eq: { weapon: 7 } }).forgeLevelLoss(7, 0) === null);

// ---------- 3. combine: wearability ----------
const heavy = G.armorId('heavy', 6), robe = G.armorId('robe', 6);
const wear = (x) => x.id !== heavy; // a robe wearer cannot wear heavy armour
const ar1 = [{ n: 1, id: heavy, r: 2, t: 6 }, { n: 2, id: robe, r: 1, t: 6 }, { n: 3, id: robe, r: 0, t: 6 }];
const p1 = R.rmCombinePlan(ar1, 3, [], true, { canWear: wear });
check('Rare heavy cuirass (unwearable) + Uncommon robe + Common robe: the Uncommon robe survives (within one rarity step) -> Rare, wear "pref"', p1 && p1.keep.n === 2 && p1.to === 2 && p1.wear === 'pref' && J(p1.spend.map((x) => x.n).sort()) === J([1, 3]), J(p1));
const p1b = R.rmCombinePlan(ar1, 3, [], true);
check('the same trio without canWear: the old rule (the Rare cuirass survives)', p1b && p1b.keep.n === 1 && !p1b.wear, J(p1b));
const ar2 = [{ n: 1, id: heavy, r: 2, t: 6 }, { n: 2, id: robe, r: 0, t: 6 }, { n: 3, id: robe, r: 0, t: 9 }];
const p2 = R.rmCombinePlan(ar2, 2, [], true, { canWear: wear });
check('two rarity steps apart: the best (unwearable) still survives, no "pref"', p2 && p2.keep.n === 1 && p2.to === 3 && !p2.wear, J(p2));
const ar3 = [{ n: 1, id: heavy, r: 1, t: 6 }, { n: 2, id: heavy, r: 0, t: 6 }, { n: 3, id: heavy, r: 0, t: 7, a: 3 }];
const p3 = R.rmCombinePlan(ar3, 2, [], true, { canWear: wear });
check('none wearable: the best survives, wear "none"', p3 && p3.keep.n === 1 && p3.wear === 'none', J(p3));
const ar4 = [{ n: 1, id: robe, r: 2, t: 6 }, { n: 2, id: heavy, r: 2, t: 9 }, { n: 3, id: robe, r: 0, t: 6 }];
const p4 = R.rmCombinePlan(ar4, 3, [], true, { canWear: wear });
check('same rarity, the unwearable has the higher tier: the wearable Rare robe survives', p4 && p4.keep.n === 1 && p4.wear === 'pref', J(p4));
const ar5 = [{ n: 1, id: robe, r: 2, t: 6 }, { n: 2, id: robe, r: 1, t: 6 }, { n: 3, id: heavy, r: 0, t: 6 }];
const p5 = R.rmCombinePlan(ar5, 3, [], true, { canWear: wear });
check('the best is wearable: unchanged (no wear flag)', p5 && p5.keep.n === 1 && !p5.wear, J(p5));
const p6 = R.rmCombinePlan([{ n: 1, id: heavy, r: 3, t: 6 }, { n: 2, id: robe, r: 2, t: 6 }, { n: 3, id: robe, r: 0, t: 6 }], 3, [], true, { canWear: wear });
check('an unwearable Epic + a wearable Rare: the Rare robe survives -> Epic (not blocked)', p6 && p6.keep.n === 2 && p6.to === 3 && !p6.blocked && p6.wear === 'pref', J(p6));
check('?stack=0 (perType false): the identical-item rule exactly, canWear ignored', R0.rmCombinePlan(ar1, 3, [], false, { canWear: wear }) === null);
// combineText through a bare arena
const ca = arena(R, { items: ar1, eq: {} });
const t1 = ca.combineText(p1), t3 = ca.combineText(p3);
check('hint: "keeps the best one you can wear (Uncommon T6 ...)"', /keeps the best one you can wear \(Uncommon T6 /.test(t1) && /→ Rare$/.test(t1), t1);
check('hint: none wearable is said', /Your hero cannot wear any of these 3 armour pieces\.$/.test(t3), t3);
check('hint: an ordinary trio keeps the cycle 24 text', /^Combine 3 armour pieces: keeps the best \(Rare T6 .*\), uses the 2 weakest \(.*\) → Epic$/.test(ca.combineText(p5)), ca.combineText(p5));

console.log(`cyc25-gear: ${n - bad}/${n}`);
if (bad) process.exit(1);
console.log('ALL PASSED');
