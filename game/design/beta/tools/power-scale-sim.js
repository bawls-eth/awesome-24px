// Cycle 25 L (late-game difficulty for uncapped DPS): what MMGearStack.hpScale does to time-to-kill. Same build and DPS model as power-level-sim.js
// (cycle 24): T12 Epic sparkwand (sig venom), banded armour, the BEST 3 legal perks per class, every perk at level L. For each class and level:
//  - gain  = single-target DPS(L) / DPS(L0) (the player's power: unchanged by this cycle);
//  - ratio = MMGearStack.threat(sources) (the level ratio the game computes), scale = hpScale(ratio) (enemy / boss HP multiplier);
//  - boss  = the gear-balance-sim zone 3 boss solo T12 Epic time for that class (sets on, measured this cycle) / gain, before (x1) and after (x scale);
//  - mobs  = zone 3 creature kills per minute: 60 / (AIM_S + ttk), ttk = the gear-balance-sim z3 creature median 2.80 s / gain (x scale after).
// Rewards (shards / XP / loot per kill) are not modelled here: realm.js pays them from the enemy type and zone multipliers, never from its HP.
// Pure, deterministic. Run: node game/design/beta/tools/power-scale-sim.js [seeds]
const P = require('./power-headroom-sim.js');
const L = require('./power-level-sim.js');
const F = require('../../../shared/mm-gear-forge.js');
const K = require('../../../shared/mm-gear-stack.js');
const W = require('../../../shared/mm-weapons.js');
// The cycle 23 / 24 DPS model caps crit at 50%; the game (cycle 24, stacking on) allows 100%. GAME = 1 folds the game's crit back in:
// dps x (1 + min(1, c0 + keen)) / (1 + min(0.5, c0 + min(0.5, keen))), c0 = the class weapon's own crit. Both are reported.
let GAME = 1;
// cycle 26 fix3: RATIO 'dps' (the game now) = MMGearStack.threatDps, the real damage/s gain with the fire path's crit cap (class weapon: 50% incl. its own
// crit; GAME = 1 models a 100% cap); RATIO 'power' = the cycle 25 power-product ratio (before the fix), kept for the before / after tables.
let RATIO = 'dps';
const ctxOf = (cls) => ({ crit0: W.resolve(cls, 'base', 0).crit || 0, critCap: GAME ? 1 : 0.5 });
function dpsOf(cls, b12, tot) {
  const d = P.singleDps(cls, b12, tot); if (!GAME) return d;
  const c0 = W.resolve(cls, 'base', 0).crit || 0, k = (tot && tot.keen) || 0;
  return d * (1 + Math.min(1, c0 + k)) / (1 + Math.min(0.5, c0 + Math.min(0.5, k)));
}
// gear-balance-sim.test.js, "sets on  <class> z3 boss solo T12 Epic" (cycle 25 run, unchanged code path)
const BOSS = { ranger: 84.13, frostcaller: 99.19, graveTender: 93.78, warlock: 67.02, druid: 84.14, necromancer: 80.07, herald: 81.26, punk: 75.79, paladin: 140, berserker: 67.66, bruiser: 68.08, rogue: 62.76, shadowPaw: 66.63, trickster: 76.88 };
const MOB_TTK = 2.80, AIM_S = 0.7;
const WPN = (a) => ({ n: 1, id: 'sparkwand', r: 3, t: 12, a: a, sig: 'venom' });
const subsets = (l, n) => (n === 0 ? [[]] : l.length < n ? [] : subsets(l.slice(1), n - 1).map((x) => [l[0]].concat(x)).concat(subsets(l.slice(1), n)));
function run(seeds, levels) {
  const SEEDS = seeds || 30, rows = [];
  P.CLASSES.forEach((cls) => {
    const b12 = P.base(cls, 12, 3);
    const acc = {}; levels.forEach((lv) => { acc[lv] = { gain: 0, ratio: 0, scale: 0 }; });
    for (let a = 1; a <= SEEDS; a++) {
      const d0 = dpsOf(cls, b12, L.stackedLv(cls, WPN(a)).totals);
      const legal = (F.addOptions(WPN(a)) || []).map((x) => x.id);
      levels.forEach((lv) => {
        let best = d0, br = 1;
        if (lv > 0) subsets(legal, 3).forEach((ids) => { let w = WPN(a); ids.forEach((id) => { w = F.addPerk(w, id) || w; }); w = L.levelled(w, lv); const src = L.sourcesOf(cls, w); const d = dpsOf(cls, b12, K.stack(src, { knee: K.knee([12]), uncapped: true }).totals); if (d > best) { best = d; br = RATIO === 'power' ? K.threat(src, { knee: K.knee([12]) }) : K.threatDps(src, { knee: K.knee([12]) }, ctxOf(cls)); } });
        const e = acc[lv]; e.gain += best / d0 / SEEDS; e.ratio += br / SEEDS; e.scale += ((RATIO === 'power' ? (br > 1 ? Math.pow(br, B_OLD) : 1) : K.hpScale(br)) - 1) / SEEDS; // 'power' = the whole cycle 25 rule (B 0.7) // the excess is averaged, so an all-1 level reads exactly 1
      });
    }
    levels.forEach((lv) => { const e = acc[lv]; e.scale += 1; const b = BOSS[cls] || NaN;
      rows.push({ cls, L: lv, gain: e.gain, ratio: e.ratio, scale: e.scale, bossBefore: b / e.gain, bossAfter: b / e.gain * e.scale,
        kpmBefore: 60 / (AIM_S + MOB_TTK / e.gain), kpmAfter: 60 / (AIM_S + MOB_TTK / e.gain * e.scale) }); });
  });
  return rows;
}
// ---------- cycle 26 fix3: the beta tester's three Lv 20 ranger builds (cyc26-beta-play.js `ttk`: T12 Epic Triple Shot bow + T12 light armour) ----------
// mid = no forge, l10 / l38 = Keen / Swift / Leech forged and levelled to 10 / 38 (the tester's perk values). The ranger fires the bow_triple style:
// crit = min(50%, 5% own + keen) (realm.js _wShot). gain = dpsFactor(build) / dpsFactor(mid); TTK = base x hpScale(ratio) / gain with base = the tester's
// measured mid numbers (Trial of Six boss 23 s, Godlands 61 kills / 60 s = 0.98 s per kill = AIM_S + mob TTK); 'before' = the cycle 25 power ratio.
const G = require('../../../shared/mm-gear.js'), A = require('../../../shared/mm-gear-affix.js'), S = require('../../../shared/mm-gear-sets.js');
function betaSources(l) {
  const w = { n: 1, id: 'wpn_bow_triple', r: 3, t: 12, a: 3 };
  if (l > 0) { w.f = { id: 'keen', v: 0.081, l }; w.fx = [{ id: 'swift', v: 0.054, l }, { id: 'leech', v: 0.032, l }]; if (l <= 1) { delete w.f.l; w.fx.forEach((x) => { delete x.l; }); } }
  const arm = { n: 2, id: G.armorId('light', 12), r: 3, t: 12, a: 7 };
  const ps = F.perks(w) || [], wl = A.roll(w.id, 'weapon', 12, 3, w.a).slice(); ps.forEach((p) => wl.push({ id: p.id, v: p.base !== undefined ? p.base : p.v }));
  const lv = {}; let any = false; ps.forEach((p) => { if (p.l > 1) { lv[p.id] = (lv[p.id] || 0) + (p.v - p.base); any = true; } });
  const src = [A.sum(wl), A.sum(A.roll(arm.id, 'armor', 12, 3, 7))]; if (any) src.push({ lv });
  const sets = S.active({ weapon: w, armor: arm }, { uncapped: true }); if (sets.length) src.push(S.extras(sets));
  return src;
}
const B_OLD = 0.7; // the cycle 25 exponent, for the 'before' column (cycle 25 power ratio x B 0.7 = what the tester played)
const BETA_CTX = { crit0: W.resolve('ranger', 'bow_triple', 3).crit || 0, critCap: 0.5 }, TRIAL_S = 23, KILL_S = 60 / 61;
function beta(levels) {
  const kn = { knee: K.knee([12]) }, tot = (src) => K.stack(src, Object.assign({ uncapped: true }, kn)).totals;
  const d0 = K.dpsFactor(tot(betaSources(0)), BETA_CTX), mobT = KILL_S - AIM_S;
  return (levels || [0, 1, 10, 38]).map((l) => {
    const src = betaSources(l), gain = K.dpsFactor(tot(src), BETA_CTX) / d0;
    const rOld = K.threat(src, kn), rNew = K.threatDps(src, kn, BETA_CTX), sOld = rOld > 1 ? Math.pow(rOld, B_OLD) : 1, sNew = K.hpScale(rNew);
    return { L: l, gain, rOld, rNew, sOld, sNew, trialBefore: TRIAL_S * sOld / gain, trialAfter: TRIAL_S * sNew / gain,
      kpmBefore: 60 / (AIM_S + mobT * sOld / gain), kpmAfter: 60 / (AIM_S + mobT * sNew / gain) };
  });
}
module.exports = { run, beta, betaSources, BETA_CTX, BOSS, setGame: (g) => { GAME = g ? 1 : 0; }, setRatio: (r) => { RATIO = r === 'power' ? 'power' : 'dps'; } };
if (require.main === module) {
  const seeds = Number(process.argv[2]) || 30, levels = [0, 1, 5, 10, 25, 50];
  GAME = process.argv[3] === 'game' ? 1 : 0; // cycle 26 fix3: default = the class weapon model (crit <= 50%, what _wShot rolls); 'game' = a 100% cap
  RATIO = process.argv[4] === 'power' ? 'power' : 'dps';
  console.log('beta tester builds (Lv 20 ranger, T12 Epic Triple Shot bow): gain, ratio before -> after, HP x before -> after, Trial boss s before -> after, Godlands kills/min before -> after');
  beta().forEach((b) => console.log(`${b.L === 0 ? 'no forge' : 'perks Lv ' + b.L}: gain ${b.gain.toFixed(3)}x, ratio ${b.rOld.toFixed(3)} -> ${b.rNew.toFixed(3)}, HP x ${b.sOld.toFixed(3)} -> ${b.sNew.toFixed(3)}, Trial ${b.trialBefore.toFixed(1)} -> ${b.trialAfter.toFixed(1)} s, kills/min ${b.kpmBefore.toFixed(1)} -> ${b.kpmAfter.toFixed(1)}`));
  console.log('');
  const rows = run(seeds, levels);
  console.log(`THREAT_B ${K.THREAT_B}, ${seeds} seeds, ratio ${RATIO}, crit model: ${GAME ? '<= 100% (plain bolt)' : 'class weapon (<= 50%, as _wShot)'}. zone 3 boss solo s before -> after (hp x scale), per class`);
  console.log('class'.padEnd(13) + levels.map((lv) => `L${lv}`.padEnd(15)).join(''));
  P.CLASSES.forEach((cls) => console.log(cls.padEnd(13) + levels.map((lv) => { const r = rows.find((x) => x.cls === cls && x.L === lv); return `${r.bossBefore.toFixed(1)}->${r.bossAfter.toFixed(1)}`.padEnd(15); }).join('')));
  console.log('\nper level (rogue = fastest class): gain, ratio, hp scale, rogue boss s before -> after, class median boss after, z3 mob kills/min before -> after (class median)');
  const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
  levels.forEach((lv) => { const sub = rows.filter((r) => r.L === lv), ro = sub.find((r) => r.cls === 'rogue');
    console.log(`L${lv}: gain ${ro.gain.toFixed(2)}x, ratio ${ro.ratio.toFixed(3)}, scale ${ro.scale.toFixed(3)}, rogue ${ro.bossBefore.toFixed(1)} -> ${ro.bossAfter.toFixed(1)} s, median ${med(sub.map((r) => r.bossBefore)).toFixed(1)} -> ${med(sub.map((r) => r.bossAfter)).toFixed(1)} s, min after ${Math.min(...sub.map((r) => r.bossAfter)).toFixed(1)} s, kills/min ${med(sub.map((r) => r.kpmBefore)).toFixed(1)} -> ${med(sub.map((r) => r.kpmAfter)).toFixed(1)}`); });
}
