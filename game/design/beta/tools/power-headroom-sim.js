// Cycle 23 S (owner: "weapon power cap: raise it" -> "Raise it."): the stacked-power DPS sim behind the MMGearStack headroom choice.
// gear-balance-sim pins "DPS T12 Epic / old Epic Spark Wand <= 1.9" per class on the MEAN affixes of ONE rolled T12 Epic weapon (per-item cap 1.14,
// MMGearAffix.roll), so it never sees what the stacking path adds: forged perks (MMGearForge, up to 3) and the Dread pair boost summed by MMGearStack.
// This sim runs that stacked path (the same sources and knee realm.js _calcStatsNow builds) through the gear-balance-sim single-target DPS model
// (hero() / spec() / singleDps() mirrored below, same constants: world mode, L20, class profile x MMUnlocks x MMDifficulty.heroScale, sparkwand bolt).
// For each class, seed (T12 Epic sparkwand, sig venom, a = 1..SEEDS), forged-perk count N (0..3; the best N-subset of the legal weapon perks for that
// class, i.e. the worst case for power creep) and headroom h it reports the ratio to the old Epic Spark Wand: the MEAN over seeds (the pin's
// statistic) and the MAX over seeds (the luckiest roll). Loadouts: 'banded' (family T12 Epic armour, knee 1.14), 'dread' (arm_sig_dread relic + the
// Dread pair boost, knee 1.14 x 1.14), 'oracle' (arm_sig_oracle venom relic, knee 1.14 x 1.14).
// Pure, deterministic, no DOM / clock / Math.random. Run: node game/design/beta/tools/power-headroom-sim.js [h ...]
const W = require('../../../shared/mm-weapons.js');
const C = require('../../../shared/mm-classes.js');
const U = require('../../../shared/mm-unlocks.js');
const G = require('../../../shared/mm-gear.js');
const A = require('../../../shared/mm-gear-affix.js');
const S = require('../../../shared/mm-gear-sets.js');
const F = require('../../../shared/mm-gear-forge.js');
const K = require('../../../shared/mm-gear-stack.js');
const DF = require('../../../shared/mm-difficulty.js');

// ---- gear-balance-sim mirrors (keep in step with game/tests/gear-balance-sim.test.js) ----
const FIRE = 7.5, BOSS_R = 34, BOSS_DIST = 150;
const V = { slowed: 0.3, weak: 0.15, dazed: 0.15, armorBroken: 0.25, curse: 0.2, bleed: 0.3, rooted: 0.3, marked: 0.1 };
const CLASSES = Object.keys(W.CLASS_FAMILY);
function base(cls, t, r) { // dmg / rate / unlock status factor before the weapon affixes (gear-balance-sim hero())
  const prof = C.arenaProfile(cls), hs = DF.heroScale();
  let dmg = 1 + (t ? G.weaponBonus(0.5, t, r) : 0.5 * [1, 1.6, 2.4, 3.6][r]), rate = FIRE, uExtra = 1, mD = 1, mR = 1;
  U.forLevel(cls, 20).forEach((nd) => nd.mods.forEach((m) => {
    if (m.op === 'mul' && m.stat === 'dmg') mD *= m.v;
    if (m.op === 'mul' && m.stat === 'rate') mR *= m.v;
    if (m.op === 'onHit' && V[m.status]) uExtra *= (m.chance * V[m.status]) * 0.5 + 1;
  }));
  return { dmg: dmg * prof.dmg * mD * hs.dmg, rate: rate * prof.rate * mR * hs.rate, uExtra };
}
function singleDps(cls, b, ax) { // ax = affix totals { keen, swift, venom, pierce } (gear-balance-sim singleDps with hero() folded in)
  const g = (k) => (ax && ax[k]) || 0;
  const s = W.resolve(cls, 'base', 0);
  const crit = Math.min(0.5, s.crit + Math.min(0.5, g('keen')));
  const statusMul = (s.onHit && s.onHit.status && V[s.onHit.status] ? 1 + s.onHit.chance * V[s.onHit.status] : 1) * (1 + 0.5 * g('venom')) * b.uExtra;
  let hits = 0;
  for (let i = 0; i < s.count; i++) { const a = s.count > 1 ? (i / (s.count - 1) - 0.5) * s.spread : 0; if (Math.abs(BOSS_DIST * Math.sin(a)) <= BOSS_R + 4 + s.size * 2) hits++; }
  return b.dmg * s.dmg * (1 + crit) * statusMul * hits * s.burst.n * b.rate * (1 + g('swift')) * s.rate;
}

// ---- the stacked build (realm.js _calcStatsNow with stacking on) ----
const WPN = (a) => ({ n: 1, id: 'sparkwand', r: 3, t: 12, a: a, sig: 'venom' });
const LOADOUTS = ['banded', 'dread', 'oracle'];
function armourOf(load, cls) {
  if (load === 'dread') return { n: 2, id: 'arm_sig_dread', r: 0, t: 12, a: 1 };
  if (load === 'oracle') return { n: 2, id: 'arm_sig_oracle', r: 0, t: 12, a: 1 };
  return { n: 2, id: G.armorId(G.armorFamilyOf(cls), 12), r: 3, t: 12, a: 1 };
}
const subsets = (l, n) => (n === 0 ? [[]] : l.length < n ? [] : subsets(l.slice(1), n - 1).map((x) => [l[0]].concat(x)).concat(subsets(l.slice(1), n)));
// stacked(cls, a, load, perkIds, h) -> MMGearStack.stack(...) for the weapon with those forged perks
function stacked(cls, a, load, perkIds, h) {
  let w = WPN(a); perkIds.forEach((id) => { w = F.addPerk(w, id) || w; });
  const arm = armourOf(load, cls);
  const wl = A.roll(w.id, 'weapon', 12, 3, a, 'venom').slice(); (F.perks(w) || []).forEach((p) => wl.push(p));
  const src = [A.sum(wl), A.sum(A.roll(arm.id, 'armor', arm.t, arm.r, arm.a))];
  const sets = S.active({ weapon: w, armor: arm }, { uncapped: true }); if (sets.length) src.push(S.extras(sets));
  const tiers = [12]; if (G.isSig(arm.id)) tiers.push(12);
  return K.stack(src, { knee: K.knee(tiers), headroom: h });
}
// run(h, opts) -> { rows: [{ cls, fam, load, n, mean, max, power }], seeds }
function run(h, opts) {
  const o = opts || {}, SEEDS = o.seeds || 200, loads = o.loads || LOADOUTS, counts = o.counts || [0, 1, 2, 3], classes = o.classes || CLASSES;
  const rows = [];
  classes.forEach((cls) => {
    const b12 = base(cls, 12, 3), dOld = singleDps(cls, base(cls, 0, 3), null);
    loads.forEach((load) => counts.forEach((n) => {
      let sum = 0, max = 0, pw = 0;
      for (let a = 1; a <= SEEDS; a++) {
        const legal = (F.addOptions(WPN(a)) || []).map((x) => x.id);
        let best = 0, bp = 1;
        subsets(legal, n).forEach((ids) => { const r = stacked(cls, a, load, ids, h); const d = singleDps(cls, b12, r.totals); if (d > best) { best = d; bp = r.power.eff; } });
        sum += best / dOld; max = Math.max(max, best / dOld); pw += bp / SEEDS;
      }
      rows.push({ cls, fam: G.armorFamilyOf(cls), load, n, mean: sum / SEEDS, max, power: pw });
    }));
  });
  return { rows, seeds: SEEDS };
}
// worst(rows) -> the highest mean ratio per armour family { heavy, light, robe, all } (and the class it comes from)
function worst(rows, key) {
  const k = key || 'mean', out = {};
  rows.forEach((r) => { [r.fam, 'all'].forEach((f) => { if (!out[f] || r[k] > out[f].v) out[f] = { v: r[k], cls: r.cls, load: r.load, n: r.n }; }); });
  return out;
}
module.exports = { CLASSES, LOADOUTS, base, singleDps, stacked, run, worst };

if (require.main === module) {
  const hs = process.argv.slice(2).map(Number).filter((x) => Number.isFinite(x));
  (hs.length ? hs : [0, 0.1, 0.15, 0.2, 0.25]).forEach((h) => {
    const R = run(h);
    console.log(`headroom ${h} (T12 hard cap ${(1.14 + 0.14 * h).toFixed(4)}, relic-pair hard cap ${(1.2996 + 0.2996 * h).toFixed(4)}), ${R.seeds} seeds`);
    LOADOUTS.forEach((load) => [0, 1, 2, 3].forEach((n) => {
      const sub = R.rows.filter((r) => r.load === load && r.n === n), wm = worst(sub, 'mean'), wx = worst(sub, 'max');
      const pw = sub.reduce((s, r) => s + r.power, 0) / sub.length;
      console.log(`  ${load.padEnd(6)} perks ${n}: mean power ${pw.toFixed(4)}  pin ratio (mean) heavy ${wm.heavy.v.toFixed(3)} light ${wm.light.v.toFixed(3)} robe ${wm.robe.v.toFixed(3)} (top ${wm.all.cls})  max-seed ${wx.all.v.toFixed(3)} (${wx.all.cls})`);
    }));
  });
}
