// Cycle 28 late-game study (PROPOSAL ONLY, no game code changed): pure, deterministic models behind game/design/beta/cycle28-lategame.md.
// Uses the real constants of mm-gear-forge / -stack / -affix, mm-gear (armorStats), mm-zones, mm-difficulty, mm-endgame, mm-splash; the rest is mirrored
// from realm.js (cited per block). Run: node game/design/beta/tools/cyc28-lategame-sim.js [a|b|c|d|e|all]
const F = require('../../../shared/mm-gear-forge.js');
const K = require('../../../shared/mm-gear-stack.js');
const A = require('../../../shared/mm-gear-affix.js');
const G = require('../../../shared/mm-gear.js');
const Z = require('../../../shared/mm-zones.js');
const D = require('../../../shared/mm-difficulty.js');
const EG = require('../../../shared/mm-endgame.js');
const SP = require('../../../shared/mm-splash.js');
const EN = require('../../../shared/mm-enemies.js');

const lm = (n) => F.levelMul(n);                 // n^0.85
const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100, r3 = (x) => Math.round(x * 1000) / 1000;
// level-1 forged value of a T12 Epic perk (mm-gear-forge forgedValue: min(range max, mid x RARITY_FACTOR[3] = 1.08))
const v1 = (id) => { const rg = A.rangeOf(id, 12); return Math.min(rg[1], (rg[0] + rg[1]) / 2 * F.RARITY_FACTOR[3]); };

// ============================ (a) + (d): enemy damage vs armour levels ============================
// Player stats at hero Lv 20 (realm.js _calcStatsNow): maxHp = (100 + 8 x 19 + armour hp) x (1 + vital) ; guard = armour guard + ward ;
// enemy bolt = round(8 x dmgMul) (RM_ENEMY_BULLET_DAMAGE, _hitPlayer(_guarded)), MMStats.damageTaken = max(ceil(raw x .25), raw - guard);
// iframes 0.5 s; leech: HP/s = min(3, own damage/s x leech) (budget cap 3 HP/s, _gearTick); mend (regen) only after 3 s without a hit and
// armour levels cannot lift it above max(regen, 1.38) HP/s (realm.js line 1453); resist is a STATUS resist, never a damage cut.
const HERO_HP20 = 100 + 8 * 19;
const FAM = { heavy: G.armorStats(G.armorId('heavy', 12), 12, 3), light: G.armorStats(G.armorId('light', 12), 12, 3), robe: G.armorStats(G.armorId('robe', 12), 12, 3) };
// policy = what a proposal changes: vitalK/vitalC (knee, ceiling of the level excess), wardK/wardC (guard), floor (min share of a bolt), leechLock (s)
const CURRENT = { name: 'current', vitalK: Infinity, vitalC: 0, wardK: Infinity, wardC: 0, floor: 0.25, leechLock: 0, dmgB: 0 };
const knee = (x, K0, C0) => (x <= K0 ? x : K0 + (C0 - K0) * (1 - Math.exp(-(x - K0) / (C0 - K0))));
// n = level of the forged armour perks vital / ward / mend (best case: all three forged and levelled; the same perks at Lv 1 = "no armour levels")
function player(fam, n, pol) {
  const f = FAM[fam], p = pol || CURRENT;
  const vEx = v1('vital') * (lm(n) - 1), wEx = v1('ward') * (lm(n) - 1);
  const vital = v1('vital') + (p.vitalK === Infinity ? vEx : knee(vEx, p.vitalK, p.vitalC));
  const guard = f.guard + v1('ward') + (p.wardK === Infinity ? wEx : knee(wEx, p.wardK, p.wardC));
  return { fam, n, maxHp: Math.round((HERO_HP20 + f.hp) * (1 + vital)), guard, vital, regen: 1.38 };
}
const taken = (raw, guard, floor) => Math.max(Math.ceil(raw * floor), raw - guard);
// enemy bolt damage by source (zone mid-band MMDifficulty.zoneScale x MMZones.statMultipliers; bosses x BOSS.dmg; Trial = rushLadder dmgMul)
function bolts() {
  const out = [];
  [0, 1, 2, 3].forEach((z) => {
    const m = Z.statMultipliers(z, z, false), mb = Z.statMultipliers(z, z, true), s = D.zoneScale(z, [0.825, 0.54, 0.30, 0.10][z]);
    out.push({ id: 'z' + z + ' creature', dm: m.dmgMul * s.dmg, raw: Math.max(1, Math.round(8 * m.dmgMul * s.dmg)) });
    out.push({ id: 'z' + z + ' boss', dm: mb.dmgMul * s.dmg, raw: Math.max(1, Math.round(8 * mb.dmgMul * s.dmg)) });
  });
  const L = EG.rushLadder('cyc28', 20); const dm = L.steps.map((s) => s.dmgMul);
  out.push({ id: 'Trial first', dm: dm[0], raw: Math.round(8 * dm[0]) }); out.push({ id: 'Trial last', dm: dm[5], raw: Math.round(8 * dm[5]) });
  return out;
}
// Monte Carlo survival: Poisson hit attempts at lambda per second (a hit during iframes is lost), leech from `dps` x uptime x leech share, regen after 3 s.
function mc(pl, raw, lambda, o) {
  o = o || {}; const N = o.N || 300, T = o.T || 600, dt = 0.05, pol = o.pol || CURRENT, dps = o.dps || 150, up = 0.8, lee = o.leech === undefined ? 0.1 : o.leech;
  const out = [];
  let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const d = taken(raw, pl.guard, pol.floor);
  for (let k = 0; k < N; k++) {
    let hp = pl.maxHp, t = 0, ifr = 0, cap = 3, acc = 0, since = 99, rg = 0, dead = false;
    for (; t < T; t += dt) {
      ifr -= dt; since += dt; cap = Math.min(3, cap + 3 * dt);
      if (rnd() < lambda * dt && ifr <= 0) { hp -= d; ifr = 0.5; since = 0; if (hp <= 0) { dead = true; break; } }
      if (since >= pol.leechLock) { acc = Math.min(3, acc + dps * up * lee * dt); const n = Math.floor(Math.min(acc, cap)); if (n >= 1 && hp < pl.maxHp) { acc -= n; cap -= n; hp = Math.min(pl.maxHp, hp + n); } else if (n >= 1) { acc -= n; cap -= n; } }
      if (since >= 3 && hp < pl.maxHp) { rg += pl.regen * dt; if (rg >= 1) { const n = Math.floor(rg); rg -= n; hp = Math.min(pl.maxHp, hp + n); } }
    }
    out.push(dead ? t : Infinity);
  }
  out.sort((a, b) => a - b);
  return { median: out[Math.floor(N / 2)], p10: out[Math.floor(N * 0.1)], surv: out.filter((x) => x === Infinity).length / N };
}
const fmtT = (x) => (x === Infinity ? '>600' : String(Math.round(x)));
function partA(pol) {
  pol = pol || CURRENT;
  console.log('--- (a) armour levels vs enemy bolts. policy: ' + pol.name + ' ---');
  ['heavy', 'robe'].forEach((fam) => {
    console.log(`${fam}: base HP ${HERO_HP20} + armour ${FAM[fam].hp}, armour guard ${FAM[fam].guard}`);
    [1, 25, 50].forEach((n) => {
      const pl = player(fam, n, pol);
      console.log(`  perk Lv ${n}: maxHp ${pl.maxHp} (x${r2(pl.maxHp / player(fam, 1, pol).maxHp)} vs Lv 1), guard ${r1(pl.guard)}, vital +${Math.round(pl.vital * 100)}%`);
    });
  });
  const B = bolts();
  console.log('bolt table (raw dmg, after guard, hits to kill) per build; lam* = leech 3 HP/s / dmg after guard (hits/s the build out-heals; max hit rate is 2/s with 0.5 s iframes)');
  ['heavy'].forEach((fam) => B.forEach((b) => {
    const row = [1, 25, 50].map((n) => { const pl = player(fam, n, pol), d = taken(b.raw, pl.guard, pol.floor); return `Lv${n}: ${d} dmg, ${Math.ceil(pl.maxHp / d)} hits, lam* ${r2(3 / d)}`; });
    console.log(`  ${b.id.padEnd(14)} raw ${String(b.raw).padStart(2)}  ${row.join(' | ')}`);
  }));
  console.log('time to death (s, median / P10; ">600" = never in 10 min) heavy armour, leech Lv>=2 (3 HP/s), by hit rate lam hits/s: 0.1 bot Trial, 0.25 dodging bot, 0.6 average, 1.2 stationary');
  [['z1 boss'], ['z2 boss'], ['z3 boss'], ['Trial last']].forEach(([id]) => {
    const b = B.find((x) => x.id === id);
    [1, 25, 50].forEach((n) => {
      const pl = player('heavy', n, pol), cells = [0.1, 0.25, 0.6, 1.2].map((lam) => { const r = mc(pl, b.raw, lam, { pol }); return `${fmtT(r.median)}/${fmtT(r.p10)}`; });
      console.log(`  ${id.padEnd(11)} Lv${String(n).padEnd(2)} (raw ${b.raw}): ${cells.join('  ')}`);
    });
  });
  const none = player('heavy', 1, pol); none.regen = 0;
  console.log('no-armour-levels reference with NO leech: z3 boss: ' + [0.1, 0.25, 0.6, 1.2].map((lam) => { const r = mc(none, B.find((x) => x.id === 'z3 boss').raw, lam, { pol, leech: 0 }); return `${fmtT(r.median)}`; }).join(' / '));
}

// ============================ (b) levelling pace ============================
// realm.js rmXpNeeded(l) = 30 + 20 (l - 1) to the cap 20 (3990 xp in total). Effective xp/s by the zone the bot stood in, measured in beta/cycle26-beta-realm.md:
// Shore Lv1->5 in 60 s (4.0/s), Midlands 5->10 in 170 s (4.4/s), altars/Highlands 10->18 ~ 4.8/s, Godlands 18->20 ~ 6.5/s incl. boss fights (Lv 20 at 819 s).
const RATE = { 0: 4.0, 1: 4.4, 2: 4.8, 3: 6.5 }; const REC = [1, 5, 10, 15];
const zoneOf = (lv) => (lv >= 15 ? 3 : lv >= 10 ? 2 : lv >= 5 ? 1 : 0);
const needNow = (l) => 30 + 20 * (l - 1);
function timeline(need, mul) {
  let t = 0; const at = {}; for (let l = 1; l < 20; l++) { t += need(l) / (RATE[zoneOf(l)] * (mul || 1)); at[l + 1] = t; } return at;
}
// proposal: unchanged to Lv 9 (the first-ten-minutes bot lives there), then x g per level: need(l) = need(9) x g^(l-9), need(9) = 190
const needProp = (g) => (l) => (l < 10 ? needNow(l) : Math.round(190 * Math.pow(g, l - 9)));
function partB() {
  console.log('--- (b) levelling pace: minutes at which a level is reached (bot xp/s from the cycle 26 beta; x2 = an efficient player) ---');
  const show = (name, need, mul) => { const a = timeline(need, mul); console.log(`  ${name.padEnd(34)} Lv5 ${r1(a[5] / 60)}  Lv10 ${r1(a[10] / 60)}  Lv15 ${r1(a[15] / 60)}  Lv20 ${r1(a[20] / 60)} min   total xp ${Array.from({ length: 19 }, (_, i) => need(i + 1)).reduce((s, x) => s + x, 0)}`); };
  show('now (30 + 20 (l-1))', needNow, 1); show('now, x2 player', needNow, 2);
  [1.15, 1.2, 1.25, 1.3].forEach((g) => { show(`g ${g}, bot`, needProp(g), 1); show(`g ${g}, x2 player`, needProp(g), 2); });
  console.log('  per-level need (l = 10..19) now: ' + [10, 11, 12, 13, 14, 15, 16, 17, 18, 19].map(needNow).join(' ') + '  | g 1.25: ' + [10, 11, 12, 13, 14, 15, 16, 17, 18, 19].map(needProp(1.25)).join(' '));
  console.log('  first 10 minutes (levels 1..9 unchanged): Lv 9 reached at ' + r1(timeline(needNow, 1)[9] / 60) + ' min in both curves; gap gate counts any xp event so it does not see the curve.');
}

// ============================ (c) dungeon floors 1..3 ============================
// dungeon.js scaleOf0 = MMDifficulty.dungeonScale(biome, depth, maxDepth, isBoss); the floor (DEEP, mm-endgame.deepRun) only lifts loot tiers: floors 1, 2, 3 have
// IDENTICAL enemy stats. Hero in a dungeon: no x1.6 world dmg (realm _heroWorldScale), so Damage/s = the forge panel number (Lv 20 T12 Epic ranger 61 unforged).
function planStats(biome, depth, rooms, seeds) {
  let n = 0, hp = 0, c = 0;
  for (let s = 1; s <= seeds; s++) {
    const pts = []; for (let i = 0; i < 9; i++) pts.push({ x: 8 + (i % 3) * 8, y: 6 + Math.floor(i / 3) * 6 });
    const p = EN.plan('cyc28:' + s, depth, pts, null).enemies; const sc = D.dungeonScale(biome, depth, rooms, false);
    const m = Math.max(1, Math.min(p.length, Math.round(p.length * sc.count)));
    n += m; hp += p.slice(0, m).reduce((a, e) => a + e.hp * sc.hp, 0); c++;
  }
  return { mobs: n / c, hp: hp / c };
}
const FLOOR_NOW = [{ hp: 1, dmg: 1, count: 1 }, { hp: 1, dmg: 1, count: 1 }, { hp: 1, dmg: 1, count: 1 }];
const FLOOR_PROP = [{ hp: 1, dmg: 1, count: 1 }, { hp: 1.6, dmg: 1.4, count: 1.2 }, { hp: 2.4, dmg: 1.9, count: 1.35 }];
function partC() {
  console.log('--- (c) first dungeon floors. rooms 1..5 of a 6-room run, warren (z1) and crypt (z2+); mean over 40 seeds ---');
  [['warren', 1], ['crypt', 2]].forEach(([biome]) => {
    console.log(biome + ': per room: mobs, enemy HP pool, clear s at Damage/s 61 (T12 Epic Lv 20, unforged) and 20 (Uncommon T4) incl 0.7 s aim per mob');
    [1, 2, 3, 4, 5].forEach((room) => {
      const p = planStats(biome, room, 6, 40), sc = D.dungeonScale(biome, room, 6, false);
      const t = (dps) => r1(p.mobs * 0.7 + p.hp / dps);
      console.log(`  room ${room}: scale hp ${sc.hp} dmg ${sc.dmg} count ${sc.count}; ${r1(p.mobs)} mobs, HP ${Math.round(p.hp)}, clear ${t(61)} s (Epic) / ${t(20)} s (Uncommon)`);
    });
  });
  console.log('floor multiplier (floors 2..3 reuse rooms 1..5 today: identical): proposal hp x[1,1.6,2.4], dmg x[1,1.4,1.9], count x[1,1.2,1.35] on top of dungeonScale (re-clamped by CLAMP hp 4 / dmg 2 / count 1.6)');
  [['warren', 3], ['crypt', 3]].forEach(([biome]) => {
    FLOOR_PROP.forEach((f, i) => {
      const rows = [1, 2, 3, 4, 5].map((room) => { const p = planStats(biome, room, 6, 40), sc = D.dungeonScale(biome, room, 6, false); const hp = Math.min(4, sc.hp * f.hp) / sc.hp, cn = Math.min(1.6, sc.count * f.count) / sc.count; return (p.mobs * cn * 0.7 + p.hp * hp * cn / 61); });
      const boss = 260 * D.dungeonScale(biome, 6, 6, true).hp * f.hp;
      console.log(`  ${biome} floor ${i + 1}: 5 rooms clear ${r1(rows.reduce((a, b) => a + b, 0))} s at 61 dps, boss HP ${Math.round(boss)} (${r1(boss / 61)} s)`);
    });
  });
  const b3 = D.boltDamage(D.dungeonScale('crypt', 3, 6, false).dmg), b3f = D.boltDamage(Math.min(2, D.dungeonScale("crypt", 3, 6, false).dmg * 1.9));
  console.log(`bolt at room 3 crypt floor 1: ${b3}; floor 3 proposal: ${b3f}. Heavy Lv20 Epic (guard 10): ${taken(b3, 10, 0.25)} -> ${taken(b3f, 10, 0.25)} per hit`);
}

// ============================ (e) Blast vs Keen, TTK ============================
// threat ratio (MMGearStack.threatDps) counts Swift, Keen (to the fire path's crit cap) and Venom, never Blast. hpScale(r) = r^0.78. Group gain = MMSplash.groupGain.
function partE() {
  console.log('--- (e) Blast vs Keen: time-to-kill factor relative to the same weapon with the perk at Lv 1 (1.00 = unchanged), class weapon crit cap 50% (c0 = 5%) ---');
  const c0 = 0.05, cap = 0.5, B = K.THREAT_B;
  const keenGain = (n) => (1 + Math.min(cap, c0 + v1('keen') * lm(n))) / (1 + Math.min(cap, c0 + v1('keen')));
  const blastV = (n) => Math.round(v1('blast') * lm(n)); const grp = (n, k) => SP.groupGain(SP.blastSpec(blastV(n)), k);
  const ref1 = (k) => grp(1, k);
  console.log('  Lv | Keen boss/pack-of-3 TTK | Blast boss TTK | Blast pack TTK pair / 3 / 5 : w = 0 (now), 0.25, 0.5, 1 (share of the group gain in the HP threat)');
  [1, 5, 10, 25, 50].forEach((n) => {
    const kg = keenGain(n), ks = K.hpScale(kg), keenT = ks / kg;
    const cell = (w, k) => { const gg = grp(n, k) / ref1(k); const thr = 1 + w * (gg - 1); return r2(K.hpScale(thr) / gg); };
    const bossB = (w) => { const gg = grp(n, 1) / ref1(1); const thr = 1 + w * (gg - 1); return r2(K.hpScale(thr)); };
    console.log(`  ${String(n).padStart(2)} | keen x${r2(keenT)} (gain ${r2(kg)}, HP x${r2(ks)}) | blast boss ${[0, 0.25, 0.5, 1].map((w) => bossB(w)).join('/')} (HP scale) | pack pair ${[0, 0.25, 0.5, 1].map((w) => cell(w, 1)).join('/')}  3: ${[0, 0.25, 0.5, 1].map((w) => cell(w, 3)).join('/')}  5: ${[0, 0.25, 0.5, 1].map((w) => cell(w, 5)).join('/')}  [blast px ${blastV(n)}, share ${r2(SP.blastSpec(blastV(n)).frac)}]`);
  });
  console.log('  note: with w > 0 the boss (single target) gets HP x hpScale but Blast adds no single-target damage, so BOSS TTK = hpScale (>1 = slower than Lv 1). That is the cost of w.');
}

// ---- proposals for (a) / (d): policies compared on the same bolts. dmgB = enemy bolt scaled by (EHP gain over the Lv 1 perks) ^ dmgB (the mirror of hpScale) ----
const POLS = [
  CURRENT,
  { name: 'P1 caps: vital excess knee 1.0 / ceiling 2.0, ward excess knee 20 / ceiling 30', vitalK: 1.0, vitalC: 2.0, wardK: 20, wardC: 30, floor: 0.25, leechLock: 0, dmgB: 0 },
  { name: 'P1 + leech lock 1 s after a hit', vitalK: 1.0, vitalC: 2.0, wardK: 20, wardC: 30, floor: 0.25, leechLock: 1, dmgB: 0 },
  { name: 'P1 + lock + damage floor 25% -> 33%', vitalK: 1.0, vitalC: 2.0, wardK: 20, wardC: 30, floor: 0.33, leechLock: 1, dmgB: 0 },
  { name: 'P3 (recommended) vital excess knee 0.75 / ceiling 1.25, ward excess knee 12 / ceiling 18, leech lock 1 s, floor 33%', vitalK: 0.75, vitalC: 1.25, wardK: 12, wardC: 18, floor: 0.33, leechLock: 1, dmgB: 0 },
  { name: 'P2 enemy bolt x EHP-gain^0.35 (no caps)', vitalK: Infinity, vitalC: 0, wardK: Infinity, wardC: 0, floor: 0.25, leechLock: 0, dmgB: 0.35 },
];
function rawFor(pl, base, raw, pol) { // P2: enemy bolt damage grows with the player's EHP gain over the same armour at Lv 1 perks
  if (!pol.dmgB) return raw;
  const p1 = player(pl.fam, 1, pol), d1 = taken(raw, p1.guard, pol.floor), dN = taken(raw, pl.guard, pol.floor);
  const R = (pl.maxHp / dN) / (p1.maxHp / d1); return Math.max(raw, Math.round(raw * Math.pow(Math.max(1, R), pol.dmgB)));
}
function partAcmp() {
  console.log('--- (a)/(d) policy comparison: median time to death s (">600" never) at lam = 0.25 / 0.6 / 1.2 / 2.0 hits/s; heavy armour, perks Lv 1 / 25 / 50 ---');
  const B = bolts();
  POLS.forEach((pol) => {
    console.log(pol.name);
    ['z2 boss', 'z3 boss', 'Trial last'].forEach((id) => {
      const b = B.find((x) => x.id === id);
      const cells = [1, 25, 50].map((n) => { const pl = player('heavy', n, pol), raw = rawFor(pl, b, b.raw, pol), d = taken(raw, pl.guard, pol.floor); return `Lv${n} [${pl.maxHp} HP, ${raw}->${d}/hit] ` + [0.25, 0.6, 1.2, 2.0].map((lam) => fmtT(mc(pl, raw, lam, { pol, N: 200 }).median)).join('/'); });
      console.log('  ' + id.padEnd(11) + cells.join('  |  '));
    });
  });
  console.log('leech alone: share of z3 boss hits at lam 0.6 offset = ' + r2(3 / (0.6 * taken(37, 63.6, 0.25))) + ' (Lv 50 current), ' + r2(3 / (0.6 * taken(37, 10, 0.25))) + ' (Lv 1 perks)');
}
const which = process.argv[2] || 'all';
if (which === 'all' || which === 'd') partAcmp();
if (which === 'all' || which === 'a') { partA(CURRENT); }
if (which === 'all' || which === 'b') partB();
if (which === 'all' || which === 'c') partC();
if (which === 'all' || which === 'e') partE();
module.exports = { POLS, rawFor, player, taken, bolts, mc, CURRENT, knee, partA, timeline, needNow, needProp, v1 };
