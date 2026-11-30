// Cycle 24 S (owner: "realm bullet weapons should have stacked perks so you can max weapons to very high levels stacking perks of the same to add
// more dps"): the forge-level DPS sim. Same build and DPS model as power-headroom-sim.js (cycle 23): T12 Epic sparkwand (sig venom), banded armour,
// the BEST 3-subset of legal weapon perks per class (worst case), every perk at level L (0 = no perks, 1 = three level-1 perks = cycle 23).
// The level excess goes into the MMGearStack `lv` source (its own ceiling MMGearStack.LEVEL_CEIL).
// Reports per class: ratio to the old Epic Spark Wand (the 1.9 pin's statistic) and to the UNINVESTED same-tier weapon (L 0).
// Pure, deterministic. Run: node game/design/beta/tools/power-level-sim.js [seeds]
const P = require('./power-headroom-sim.js');
const G = require('../../../shared/mm-gear.js');
const A = require('../../../shared/mm-gear-affix.js');
const S = require('../../../shared/mm-gear-sets.js');
const F = require('../../../shared/mm-gear-forge.js');
const K = require('../../../shared/mm-gear-stack.js');
const WPN = (a) => ({ n: 1, id: 'sparkwand', r: 3, t: 12, a: a, sig: 'venom' });
const subsets = (l, n) => (n === 0 ? [[]] : l.length < n ? [] : subsets(l.slice(1), n - 1).map((x) => [l[0]].concat(x)).concat(subsets(l.slice(1), n)));
// levelled(w, L) -> the weapon with every perk raised to level L
function levelled(w, L) { let x = w; const n = (F.perks(x) || []).length; for (let i = 0; i < n; i++) for (let l = 1; l < L; l++) x = F.levelUp(x, i) || x; return x; }
// the realm.js sources for a weapon (level-1 values in the normal list, the excess in `lv`), banded armour
function sourcesOf(cls, w) {
  const arm = { n: 2, id: G.armorId(G.armorFamilyOf(cls), 12), r: 3, t: 12, a: 1 };
  const ps = F.perks(w) || [];
  const wl = A.roll(w.id, 'weapon', 12, 3, w.a, 'venom').slice(); ps.forEach((p) => wl.push({ id: p.id, v: p.base !== undefined ? p.base : p.v }));
  const lv = {}; let any = false; ps.forEach((p) => { if (p.l > 1) { lv[p.id] = (lv[p.id] || 0) + (p.v - p.base); any = true; } });
  const src = [A.sum(wl), A.sum(A.roll(arm.id, 'armor', arm.t, arm.r, arm.a))];
  if (any) src.push({ lv });
  const sets = S.active({ weapon: w, armor: arm }, { uncapped: true }); if (sets.length) src.push(S.extras(sets));
  return src;
}
// cycle 24 owner "There shouldn't be a cap on dps": the game passes uncapped (no power ceiling; crit <= 100%, pierce 3, resist 40% stay)
function stackedLv(cls, w, capped) { return K.stack(sourcesOf(cls, w), capped ? { knee: K.knee([12]) } : { knee: K.knee([12]), uncapped: true }); }
function run(seeds, levels) {
  const SEEDS = seeds || 60, rows = [];
  P.CLASSES.forEach((cls) => {
    const b12 = P.base(cls, 12, 3), dOld = P.singleDps(cls, P.base(cls, 0, 3), null);
    const acc = {}; levels.forEach((L) => { acc[L] = { sum: 0, max: 0, inv: 0, pw: 0 }; });
    for (let a = 1; a <= SEEDS; a++) {
      const d0 = P.singleDps(cls, b12, stackedLv(cls, WPN(a)).totals);
      const legal = (F.addOptions(WPN(a)) || []).map((x) => x.id);
      levels.forEach((L) => {
        let best = d0, bp = 1;
        if (L > 0) subsets(legal, 3).forEach((ids) => { let w = WPN(a); ids.forEach((id) => { w = F.addPerk(w, id) || w; }); w = levelled(w, L); const r = stackedLv(cls, w); const d = P.singleDps(cls, b12, r.totals); if (d > best) { best = d; bp = r.power.eff; } });
        const e = acc[L]; e.sum += best / dOld; e.max = Math.max(e.max, best / dOld); e.inv += best / d0; e.pw += bp / SEEDS;
      });
    }
    levels.forEach((L) => { const e = acc[L]; rows.push({ cls, L, pin: e.sum / SEEDS, max: e.max, vsInv: e.inv / SEEDS, power: e.pw }); });
  });
  return rows;
}
module.exports = { run, levelled, sourcesOf, stackedLv };
if (require.main === module) {
  const seeds = Number(process.argv[2]) || 60, levels = [0, 1, 5, 10, 25, 50];
  const rows = run(seeds, levels);
  console.log(`uncapped (game path), ${seeds} seeds, T12 Epic sparkwand (sig venom), banded armour, best 3 perks per class, all perks at level L`);
  console.log('class'.padEnd(13) + levels.map((L) => `L${L} pin/vsInv`.padEnd(15)).join(''));
  P.CLASSES.forEach((cls) => console.log(cls.padEnd(13) + levels.map((L) => { const r = rows.find((x) => x.cls === cls && x.L === L); return `${r.pin.toFixed(3)}/${r.vsInv.toFixed(2)}x`.padEnd(15); }).join('')));
  const T1 = { rogue: 61.3 }; // cycle 23: zone 3 boss solo, fastest class (rogue), T12 Epic + 3 level-1 perks (gear-balance-sim time x the stacked gain)
  const r1 = rows.find((r) => r.cls === 'rogue' && r.L === 1).pin;
  levels.forEach((L) => { const sub = rows.filter((r) => r.L === L); const w = sub.reduce((m, r) => (r.pin > m.pin ? r : m)); const rr = rows.find((r) => r.cls === 'rogue' && r.L === L).pin;
    const c = L > 1 ? F.levelCostTotal(12, 3, 1, L) : { dust: 0, shards: 0 };
    console.log(`L${L}: worst pin ratio ${w.pin.toFixed(3)} (${w.cls}), luckiest seed ${Math.max(...sub.map((r) => r.max)).toFixed(3)}, vs uninvested ${Math.min(...sub.map((r) => r.vsInv)).toFixed(2)}x..${Math.max(...sub.map((r) => r.vsInv)).toFixed(2)}x, mean power ${(sub.reduce((s, r) => s + r.power, 0) / sub.length).toFixed(3)}; rogue z3 boss ~${(T1.rogue * r1 / rr).toFixed(1)} s; cost per perk T12 Epic ${c.dust} dust + ${c.shards} shards (x3 perks ~${Math.ceil(3 * c.dust / F.INCOME.dust)} Godlands kills)`); });
}
