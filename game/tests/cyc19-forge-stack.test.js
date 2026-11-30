// Cycle 19 S (owner: "Realm forge works but doesn't stack perks. Perks should stack also combine should be per type of item"). Node only, no browser.
//  A. MMGearForge stacked perks: up to 3 forged perks (f + fx[0..1]), distinct ids, never a rolled affix or the signature, cost x (k + 1) for the k-th
//     extra perk, replace ONE chosen perk keeps the others, the cap, hostile input, an old item with only `f`, inputs never mutated, the old reforge unchanged.
//  B. realm.js rmCleanSave / rmMergeSave keep `fx` (valid entries only) and drop hostile values; an item without fx stays byte-identical.
//  C. realm.js rmCombinePlan: per slot TYPE (same rarity + tier) with perType, identical items only without it (?stack=0), the survivor / spend order.
//  D. Economy (report + guard): bags opened per first Epic before / after per-type combine, and the dust / shard cost of the extra perks vs the power
//     they add through MMGearStack (the power cap is never exceeded). Numbers are printed; an out-of-line result FAILS (it is flagged, never re-tuned here).
// Run: node game/tests/cyc19-forge-stack.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const F = require('../shared/mm-gear-forge.js');
const A = require('../shared/mm-gear-affix.js');
const G = require('../shared/mm-gear.js');
const K = require('../shared/mm-gear-stack.js');
let n = 0, bad = 0;
function check(name, ok, info) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (info ? ' :: ' + String(info).slice(0, 400) : '')); } }
const J = JSON.stringify;

// ---------------- A. forge maths ----------------
check('module: MAX_PERKS 3 and the new API exist', F.MAX_PERKS === 3 && ['perks', 'addOptions', 'replaceOptions', 'addPerk', 'replacePerk'].every((k) => typeof F[k] === 'function'));
const w9 = { n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 0.037 } }; // an OLD item: only f
const snap = J(w9);
const rolled9 = A.roll('sparkwand', 'weapon', 9, 2, 57, null).map((e) => e.id);
const base9 = { dust: 20 * 3 + 10 * 2, shards: 25 * 3 };
check('old item with only f reads as one perk (canonical value)', J(F.perks(w9)) === J([{ id: 'swift', v: F.reforgeOptions(w9).find((o) => o.id === 'swift').v }]), J(F.perks(w9)));
const add1 = F.addOptions(w9);
check('addOptions: every legal affix minus rolled and minus forged; cost = base x 2 for the first extra perk', add1.length > 0 && add1.every((o) => rolled9.indexOf(o.id) < 0 && o.id !== 'swift' && o.k === 1 && o.cost.dust === base9.dust * 2 && o.cost.shards === base9.shards * 2), J(add1));
const w9b = F.addPerk(w9, add1[0].id);
check('addPerk: f kept, the new perk appended in fx, input untouched, output frozen', w9b && w9b.f.id === 'swift' && w9b.fx.length === 1 && w9b.fx[0].id === add1[0].id && J(w9) === snap && Object.isFrozen(w9b) && Object.isFrozen(w9b.fx), J(w9b));
const add2 = F.addOptions(w9b);
check('the second extra perk costs base x 3 and never offers a forged id', add2.length > 0 && add2.every((o) => o.cost.dust === base9.dust * 3 && o.cost.shards === base9.shards * 3 && o.id !== 'swift' && o.id !== add1[0].id), J(add2));
const w9c = F.addPerk(w9b, add2[0].id);
check('three perks: distinct ids, values = the per-affix rule', w9c && F.perks(w9c).length === 3 && new Set(F.perks(w9c).map((p) => p.id)).size === 3 && F.perks(w9c).every((p) => { const rg = A.rangeOf(p.id, 9); return p.v >= rg[0] && p.v <= rg[1]; }), J(w9c));
check('cap: no fourth perk (addOptions [] and addPerk null)', F.addOptions(w9c).length === 0 && F.addPerk(w9c, 'pierce') === null && F.addPerk(w9c, 'leech') === null);
check('a duplicate perk is refused (the id already forged)', F.addPerk(w9b, 'swift') === null && F.addPerk(w9b, add1[0].id) === null);
check('a rolled affix is refused', rolled9.every((id) => F.addPerk(w9, id) === null));
const rep = F.replaceOptions(w9c, 1);
check('replaceOptions: base cost (the old reforge price), no id already forged', rep && rep.length > 0 && rep.every((o) => o.cost.dust === base9.dust && o.cost.shards === base9.shards && F.perks(w9c).every((p) => p.id !== o.id)), J(rep));
const w9d = rep && rep.length ? F.replacePerk(w9c, 1, rep[0].id) : null;
check('replacePerk: only the chosen perk changes, the other two stay', w9d && w9d.f.id === w9c.f.id && w9d.fx[0].id === rep[0].id && w9d.fx[1].id === w9c.fx[1].id && F.perks(w9d).length === 3, J(w9d));
check('replacePerk refuses a bad index / a forged id / junk', F.replacePerk(w9c, 3, rep[0].id) === null && F.replacePerk(w9c, -1, rep[0].id) === null && F.replacePerk(w9c, 1, w9c.f.id) === null && F.replacePerk(w9c, '1', rep[0].id) === null && F.replacePerk(w9c, 1, '__proto__') === null);
check('first perk of an unforged item costs the base (same as reforge)', (() => { const o = F.addOptions({ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57 }); const r = F.reforgeOptions({ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57 }); return o.length === r.length && o.every((x, i) => x.id === r[i].id && x.v === r[i].v && J(x.cost) === J(r[i].cost) && x.k === 0); })());
check('below T7 / T0 / hostile item: null', F.perks({ n: 1, id: 'sparkwand', r: 0, t: 6 }) === null && F.addOptions({ n: 1, id: 'sparkwand', r: 0 }) === null && F.perks(null) === null && F.perks([]) === null && F.addOptions(JSON.parse('{"__proto__":{"x":1},"id":"sparkwand","t":9}')) === null);
const hostile = { n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 99 }, fx: [{ id: 'swift', v: 1 }, { id: 'nope', v: 1 }, null, 7, { id: 'blast', v: 1e9 }, { id: 'reach', v: 0.1 }, { id: 'leech', v: 0.1 }] };
const hp = F.perks(hostile);
check('hostile fx: duplicates / unknown ids / junk dropped, at most 3, values recomputed (stored v never trusted)', hp.length === 3 && hp[0].id === 'swift' && hp[0].v < 1 && hp[1].id === 'blast' && hp[1].v === F.addOptions(w9).find((o) => o.id === 'blast').v && hp[2].id === 'reach', J(hp));
check('fx not an array: ignored', J(F.perks(Object.assign({}, w9, { fx: { id: 'blast', v: 8 } }))) === J(F.perks(w9)));
const s12 = { n: 1, id: 'sparkwand', r: 0, t: 12, a: 20, sig: 'blast' };
check('signature affix never offered or kept as a perk', F.addOptions(s12).every((o) => o.id !== 'blast') && F.perks(Object.assign({}, s12, { f: { id: 'blast', v: 8 } })).length === 0);
const a12 = { n: 6, id: 'arm_heavy_dread', r: 3, t: 12, a: 777 };
check('armour: perks are armour affixes only', F.addOptions(a12).every((o) => A.SLOTS.armor.indexOf(o.id) >= 0));
check('old reforge() unchanged: replaces f, no fx', (() => { const r = F.reforge(w9c, 'pierce'); return r && r.f.id === 'pierce' && !('fx' in r); })());
check('salvage dust unchanged by perks (soulbound / salvage rules untouched)', F.salvage(w9c).dust === F.salvage({ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57 }).dust && F.salvage({ n: 1, id: 'arm_heavy_dread', r: 0, t: 12, f: { id: 'vital', v: 0.05 }, fx: [{ id: 'mend', v: 1 }] }).soulbound === true);

// ---------------- B + C. realm.js top half in a sandbox ----------------
const realmSrc = fs.readFileSync(path.join(__dirname, '../realm.js'), 'utf8');
const cut = realmSrc.indexOf('\nclass RealmArena');
const sandbox = { MMGear: G, MMGearAffix: A, console };
vm.createContext(sandbox);
vm.runInContext(realmSrc.slice(0, cut) + '\n;globalThis.__R = { rmCleanSave, rmMergeSave, rmCombinePlan: typeof rmCombinePlan === "function" ? rmCombinePlan : null, RM_ITEMS, RM_COMBINE_COUNT };', sandbox, { filename: 'realm.js(top)' });
const R = sandbox.__R;
const cs = (items) => R.rmCleanSave({ items, nextUid: 50, eq: {} }).items;
{
  const it = cs([{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 0.037 }, fx: [{ id: 'blast', v: 8 }, { id: 'reach', v: 0.074 }] }])[0];
  check('rmCleanSave keeps fx (valid entries, copies)', it && J(it.fx) === J([{ id: 'blast', v: 8 }, { id: 'reach', v: 0.074 }]), J(it));
  const h = cs([{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 0.037 }, fx: [{ id: 'swift', v: 1 }, { id: '__proto__', v: 1 }, { id: 'blast', v: -3 }, { id: 'blast', v: 1e9 }, 'x', { id: 'reach', v: 0.07 }, { id: 'leech', v: 0.02 }, { id: 'pierce', v: 1 }] }])[0];
  check('rmCleanSave drops hostile fx entries (dup of f, junk ids, v <= 0 or > 100), keeps at most 2', h && J(h.fx) === J([{ id: 'reach', v: 0.07 }, { id: 'leech', v: 0.02 }]), J(h));
  const nofx = cs([{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, fx: [{ id: 'blast', v: 8 }] }])[0];
  check('fx without a valid f is dropped', nofx && !('fx' in nofx) && !('f' in nofx), J(nofx));
  const old = { n: 3, id: 'sparkwand', r: 1, t: 8, a: 9, f: { id: 'blast', v: 5 } };
  check('old save (only f) stays byte-identical', J(cs([old])[0]) === J(old), J(cs([old])[0]));
  check('fx on T0 / a non-array fx is dropped', !('fx' in cs([{ n: 1, id: 'sparkwand', r: 0, fx: [{ id: 'blast', v: 8 }] }])[0]) && !('fx' in cs([{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 0.037 }, fx: { 0: { id: 'blast', v: 8 } } }])[0]));
  const mine = R.rmCleanSave({ items: [{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 0.037 } }], nextUid: 5, eq: {} });
  const stored = R.rmCleanSave({ items: [{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 0.037 }, fx: [{ id: 'blast', v: 8 }] }], nextUid: 5, eq: {} });
  const m = R.rmMergeSave(mine, stored, { known: new Set([1]) });
  const mi = m.items.find((x) => x.n === 1);
  check('rmMergeSave: a copy stripped of fx takes storage\'s fx for the same item', mi && J(mi.fx) === J([{ id: 'blast', v: 8 }]), J(m.items));
}
check('rmCombinePlan exists', typeof R.rmCombinePlan === 'function');
if (R.rmCombinePlan) {
  const P = R.rmCombinePlan;
  const items = [{ n: 1, id: 'sparkwand', r: 2 }, { n: 2, id: 'quickwand', r: 2 }, { n: 3, id: 'sparkwand', r: 2, t: 9, a: 5 }, { n: 4, id: 'quickwand', r: 2 }, { n: 5, id: 'heartcharm', r: 2 }];
  const p = P(items, 1, new Set(), true);
  // cycle 24 (owner: "Rarity shouldn't matter on combine and should always combine into highest stat"): any tier / rarity of the type joins; the tapped
  // item + the 2 weakest others; the best of the three survives one rarity up (was: same rarity + tier, the T9 wand never joined)
  check('per type (cycle 24 rule): the tapped Rare wand + the 2 weakest weapons (the T9 wand joins the group but is not among the weakest)', p && p.keep.n === 1 && J(p.spend.map((x) => x.n).sort()) === J([2, 4]) && p.group.some((x) => x.t === 9) && p.to === 3, J(p));
  check('identical only (?stack=0): sparkwand + quickwand + quickwand do not combine', P(items, 1, new Set(), false) === null);
  check('cycle 24: the BEST of the three survives (the T9 wand) whoever is tapped; the equipped item is never consumed when unequipped ones exist', (() => { const q = P(items, 2, new Set([4]), true); return q && q.keep.n === 3 && q.spend.every((x) => x.n !== 4) && J(q.spend.map((x) => x.n).sort()) === J([1, 2]); })());
  check('charm alone / a different slot never joins', P(items, 5, new Set(), true) === null);
  const tiered = [{ n: 1, id: 'sparkwand', r: 1, t: 9, a: 5 }, { n: 2, id: 'wpn_triple_shot', r: 1, t: 9, a: 6 }, { n: 3, id: 'sparkwand', r: 1, t: 8, a: 7 }, { n: 4, id: 'wpn_triple_shot', r: 1, t: 9, a: 8, f: { id: 'swift', v: 0.03 } }, { n: 5, id: 'sparkwand', r: 1, t: 9, a: 9 }];
  const known = (id) => R.RM_ITEMS.some((x) => x.id === id);
  if (known('wpn_triple_shot')) {
    const t = P(tiered, 1, new Set(), true);
    check('tiered (cycle 24 rule): any tier joins; the weakest are spent (T8 first), the best survives', t && t.group.length === 5 && t.spend.some((x) => x.n === 3) && t.keep.t === 9, J(t));
  } else {
    const t = P(tiered.filter((x) => x.id === 'sparkwand').concat([{ n: 6, id: 'sparkwand', r: 1, t: 9, a: 10, f: { id: 'swift', v: 0.03 } }, { n: 7, id: 'sparkwand', r: 1, t: 9, a: 11 }]), 1, new Set(), true);
    check('tiered (cycle 24 rule): any tier joins; the weakest (T8, then the highest-uid plain T9) are spent, the tapped T9 survives', t && t.keep.n === 1 && t.group.some((x) => x.t === 8) && J(t.spend.map((x) => x.n)) === J([3, 7]), J(t));
  }
  check('Epic never combines (cycle 24: the plan is blocked, nothing consumed) and junk never combines', (() => { const q = P([{ n: 1, id: 'sparkwand', r: 3 }, { n: 2, id: 'quickwand', r: 3 }, { n: 3, id: 'sparkwand', r: 3 }], 1, new Set(), true); return q && q.blocked === 'epic' && q.to === null; })() && P(null, 1) === null && P([{ n: 1, id: 'nope', r: 0 }, { n: 2, id: 'nope', r: 0 }, { n: 3, id: 'nope', r: 0 }], 1, new Set(), true) === null);
  check('armour of two families (same tier, rarity) combines per type', (() => { const ar = [{ n: 1, id: 'arm_heavy_ember', r: 0, t: 6 }, { n: 2, id: 'arm_light_ember', r: 0, t: 6 }, { n: 3, id: 'arm_robe_ember', r: 0, t: 6 }];
    const ok = ar.every((x) => R.RM_ITEMS.some((y) => y.id === x.id)); if (!ok) return true; const q = P(ar, 2, new Set(), true); return q && q.keep.n === 2 && q.spend.length === 2; })());

  // ---------------- D. economy ----------------
  // Bags opened until the first Epic, arena drops (realm.js rollRarity at wave w, a uniform base item), greedy combine, nothing sold. 2000 seeds.
  const base = R.RM_ITEMS.filter((x) => !x.inert && !x.arm && !x.wpn).map((x) => ({ id: x.id, slot: x.slot }));
  const slotOf = {}; base.forEach((x) => { slotOf[x.id] = x.slot; });
  const prng = (s) => () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  function bagsToEpic(seed, perType, wave) {
    const rnd = prng(seed); const bag = []; let uid = 1;
    for (let k = 1; k <= 5000; k++) {
      const r0 = rnd(); const rare = Math.min(0.2, 0.02 + 0.02 * wave), unc = Math.min(0.4, 0.15 + 0.04 * wave);
      bag.push({ n: uid++, id: base[Math.floor(rnd() * base.length)].id, r: r0 < rare ? 2 : r0 < rare + unc ? 1 : 0 });
      for (let again = true; again;) {
        again = false;
        for (const it of bag) { const p = P(bag, it.n, new Set(), perType); if (!p || p.blocked) continue; const gone = new Set(p.spend.map((x) => x.n)); for (let i = bag.length - 1; i >= 0; i--) if (gone.has(bag[i].n)) bag.splice(i, 1); p.keep.r++; if (p.keep.r === 3) return k; again = true; break; }
      }
    }
    return 5000;
  }
  const stat = (arr) => { const s = arr.slice().sort((a, b) => a - b); return { mean: Math.round(arr.reduce((a, b) => a + b, 0) / arr.length * 10) / 10, median: s[s.length >> 1] }; };
  for (const wave of [2, 8]) {
    const before = [], after = [];
    for (let s = 1; s <= 2000; s++) { before.push(bagsToEpic(s, false, wave)); after.push(bagsToEpic(s, true, wave)); }
    const b = stat(before), a = stat(after);
    console.log(`economy: bags to the first Epic at wave ${wave}: identical-only mean ${b.mean} (median ${b.median}) -> per type mean ${a.mean} (median ${a.median}); ratio ${(a.mean / b.mean).toFixed(2)}`);
    // Items consumed per Epic are the same rule (3 Rares = 9 Uncommons = 27 Commons equivalent); only matching gets easier. Flag (fail) if per-type made
    // the first Epic more than 4x cheaper than before: that would be "trivially cheap" and needs a balance decision, not a silent constant change.
    // cycle 24 (owner: "Rarity shouldn't matter on combine"): the owner chose NOT to restrict it, so the old "not more than 4x cheaper" guard no longer
    // describes the intended rule. Same strictness, new intended value: the first Epic is pinned to the measured cycle 24 cost (mean within 10%), so any
    // further change still fails here and needs a decision. Cycle 19 per-type (3 Rares) was 29.9 (wave 2) / 17.3 (wave 8); identical-only below.
    const want = { 2: 9.3, 8: 7.0 }[wave];
    check(`economy: any-3-of-a-type combine: first Epic at wave ${wave} = the measured ${want} bags (within 10%), cheaper than identical-only`, Math.abs(a.mean - want) <= want * 0.1 && a.mean < b.mean, J({ b, a }));
  }
  // Forge: cost of the extra perks vs the power they add (MMGearStack, knee = the weapon's own cap). INCOME = MMGearForge.INCOME (per Godlands kill).
  const rows = [];
  for (const [t, r] of [[9, 2], [12, 3]]) {
    let addP = 0, cnt = 0, capped = 0, over = 0;
    for (let a = 1; a <= 200; a++) {
      const it0 = { n: 1, id: 'sparkwand', r, t, a };
      const o1 = F.addOptions(it0); if (!o1.length) continue;
      let it = it0; const picks = ['swift', 'keen', 'venom', 'blast', 'reach', 'leech', 'pierce'];
      for (let k = 0; k < 3; k++) { const o = F.addOptions(it); const p = picks.find((id) => o.some((x) => x.id === id)); if (p) it = F.addPerk(it, p); }
      const list = A.roll(it.id, 'weapon', t, r, a, null);
      const one = K.stack([A.sum(list.concat(F.perks(it).slice(0, 1)))], { knee: K.knee([t]) });
      const three = K.stack([A.sum(list.concat(F.perks(it)))], { knee: K.knee([t]) });
      addP += three.power.eff - one.power.eff; cnt++;
      if (three.power.eff >= K.knee([t]) - 1e-9) capped++;
      // cycle 23 (owner "Raise it."): the power cap is now the stack's hard cap (knee + (knee - 1) x 0.14), it was the knee (headroom 0)
      if (three.power.eff > three.power.hard + 1e-9 || !(Math.abs(three.power.hard - (K.knee([t]) + (K.knee([t]) - 1) * 0.14)) < 1e-12) || three.totals.keen > 0.5 + 1e-12 || three.totals.pierce > 3) over++;
    }
    const c = F.addOptions({ n: 1, id: 'sparkwand', r, t, a: 1 })[0].cost; // first perk (base)
    const extra = { dust: c.dust * 2 + c.dust * 3, shards: c.shards * 2 + c.shards * 3 };
    const kills = Math.max(Math.ceil(extra.dust / F.INCOME.dust), Math.ceil(extra.shards / F.INCOME.shards));
    rows.push({ t, r, base: c, extra, kills, addPower: Math.round(addP / cnt * 10000) / 10000, capped: `${capped}/${cnt}` });
    check(`forge T${t} r${r}: three stacked perks never pass the power cap / crit 50% / pierce 3 (MMGearStack)`, over === 0, String(over));
  }
  rows.forEach((x) => console.log(`economy: forge T${x.t} r${x.r}: perk 1 ${x.base.dust} dust + ${x.base.shards} shards; perks 2 + 3 together ${x.extra.dust} dust + ${x.extra.shards} shards (~${x.kills} Godlands kills); mean extra weapon power from perks 2-3 ${x.addPower} (product), power at the cap in ${x.capped} seeds`));
  check('forge: the extra perks cost more than the first (cost x 2, x 3)', rows.every((x) => x.extra.dust === x.base.dust * 5 && x.extra.shards === x.base.shards * 5));
}

console.log(`${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
