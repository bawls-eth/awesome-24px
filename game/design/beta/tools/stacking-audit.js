// Cycle 17 D: stacking audit (node, deterministic, read-only, no game code touched, no balance constant changed).
// Run: node game/design/beta/tools/stacking-audit.js [json]
// Uses the REAL shared modules (MMGear, MMGearAffix, MMGearSets, MMClasses, MMUnlocks, MMDifficulty, MMZones) to mirror the gear part of realm.js
// _calcStatsNow, then evaluates (a) today's single weapon + single armor, (b) K stacked weapons + K stacked armors (every piece at the same tier,
// own affix seed), (c) a cumulative "ladder" (one weapon + one armor that keep every lower tier row), each RAW (plain sum) and through the PROPOSED cap.
// The proposed cap is a model only: nothing in the game calls it.
//   soft(x) = x up to H (today's best single weapon + armor SET), then H + (C - H)(1 - exp(-(x - H)/(C - H))), never above C = H x (1 + headroom).
//   The DPS affixes (keen, swift, venom, blast) instead go through the EXISTING power-product cap (MMGearAffix.cap(12) = 1.14) with the same
//   pro-rata scaling MMGearAffix.roll uses. So every loadout reachable today is unchanged by construction.
const path = require('path');
const S = path.join(__dirname, '..', '..', '..', 'shared');
const G = require(path.join(S, 'mm-gear.js')), A = require(path.join(S, 'mm-gear-affix.js')), GS = require(path.join(S, 'mm-gear-sets.js'));
const C = require(path.join(S, 'mm-classes.js')), U = require(path.join(S, 'mm-unlocks.js')), DF = require(path.join(S, 'mm-difficulty.js')), Z = require(path.join(S, 'mm-zones.js'));

const HP_L1 = 100, HP_PER_LEVEL = 8, BOLT = 8, SPEED0 = 235;
const SEEDS = 400;
const FAM_CLASS = { heavy: 'bruiser', light: 'rogue', robe: 'warlock' };
const STATS = ['hp', 'guard', 'speed', 'dmg', 'keen', 'swift', 'venom', 'blast', 'reach', 'leech', 'pierce', 'resist', 'regen', 'status', 'vital'];
const POWER = ['keen', 'swift', 'venom', 'blast'];
const AFF = ['keen', 'swift', 'venom', 'blast', 'reach', 'leech', 'pierce'];
const zero = () => Object.fromEntries(STATS.map((k) => [k, 0]));

// ---- one piece -> additive contributions (the terms _armorInto / _affixInto / the weapon branch of realm.js add) ----
function armorPiece(fam, t, r, seed, id0) {
  const id = id0 || G.armorId(fam, t), s = G.armorStats(id, t, r), c = zero();
  c.hp = s.hp; c.guard = s.guard; c.speed = s.speed; c.resist = s.res; c.status = s.statusChance;
  const ax = t >= 7 ? A.sum(A.roll(id, 'armor', s.t, r, seed)) : {};
  AFF.forEach((k) => { c[k] += ax[k] || 0; }); // a signature relic can carry a weapon affix
  c.guard += ax.ward || 0; c.speed += ax.fleet || 0; c.resist += ax.resist || 0; c.regen += ax.mend || 0; c.vital += ax.vital || 0;
  return c;
}
function weaponPiece(t, r, seed, sig) {
  const c = zero(); c.dmg = G.weaponBonus(0.5, t, r);
  const ax = t >= 7 ? A.sum(A.roll('sparkwand', 'weapon', t, r, seed, sig)) : {};
  AFF.forEach((k) => { c[k] = ax[k] || 0; });
  return c;
}
const seedOf = (k, i) => 1000 + k * 7919 + i * 104729;
const sumPieces = (ps) => { const g = zero(); ps.forEach((p) => STATS.forEach((k) => { g[k] += p[k] || 0; })); return g; };
const powerOf = (g) => A.value(POWER.map((k) => ({ id: k, v: g[k] })));
// the existing pro-rata power cap (MMGearAffix.roll): scale the DPS affixes so their product sits at the cap
function powerCap(g, cap) {
  const P = powerOf(g); if (P <= cap) return g;
  const out = Object.assign({}, g), sc = (cap - 1) / (P - 1);
  POWER.forEach((k) => { out[k] = A.get(k).unit === 'int' ? Math.floor(g[k] * sc) : Math.floor(g[k] * sc * 1000) / 1000; });
  return out;
}

// BiS today = the best 1 weapon + 1 armor SET (with the set bonuses) over SEEDS seeds x 3 families (+ relics) x 6 signatures. H = that, per stat.
function bis() {
  const H = zero(); H.power = 1; H.speedMin = 0;
  for (let i = 0; i < SEEDS; i++) {
    const sd = seedOf(0, i);
    ['', 'venom', 'ward', 'blast', 'leech', 'pierce'].forEach((sig) => {
      const w = weaponPiece(12, 3, sd, sig || undefined);
      ['heavy', 'light', 'robe'].forEach((f) => [G.armorId(f, 12)].concat(G.SIG_BY_FAMILY[f]).forEach((id) => {
        const a = armorPiece(f, 12, 3, sd, id), g = sumPieces([w, a]);
        const sx = GS.extras({ weapon: { id: 'sparkwand', r: 3, t: 12, a: sd, sig: sig || undefined }, armor: { id: id, r: 3, t: 12, a: sd } });
        g.vital += sx.vital; g.guard += sx.ward; ['keen', 'blast', 'venom', 'swift', 'reach', 'leech', 'pierce'].forEach((k) => { g[k] += sx[k]; });
        STATS.forEach((k) => { H[k] = Math.max(H[k], g[k]); }); H.power = Math.max(H.power, powerOf(g)); H.speedMin = Math.min(H.speedMin, g.speed);
      }));
    });
  }
  return H;
}
// proposed headroom over H (fraction): defence 15%, flat weapon damage 1% (keeps the pinned DPS ratios), sustain 0 (leech also has its 3 HP/s budget)
const HEAD = { hp: 0.15, guard: 0.15, dmg: 0.01, reach: 0, leech: 0, pierce: 0, resist: 0, regen: 0.15, status: 0, vital: 0.15 };
const HARD = { resist: 0.4, pierce: 3, reach: 0.5 }; // today's pipeline caps (realm.js: _resistFor .4, pierce min 3, reach min .5; keen min .5 is checked in final())
const ceil = (H, k) => Math.min(H[k] * (1 + HEAD[k]), HARD[k] === undefined ? 1e9 : HARD[k]);
const softK = (x, H, Cc) => (x <= H || Cc <= H ? Math.min(x, Math.max(H, Cc)) : H + (Cc - H) * (1 - Math.exp(-(x - H) / (Cc - H))));
function capGear(raw, H) {
  const g = Object.assign({}, powerCap(raw, A.cap(12)));
  Object.keys(HEAD).forEach((k) => { const Cc = ceil(H, k); g[k] = softK(raw[k], Math.min(H[k], Cc), Cc); });
  g.speed = raw.speed < H.speed ? Math.max(H.speedMin * 2, raw.speed) : softK(raw.speed, H.speed, H.speed * 1.15); // heavy armor is negative: floor at twice today's worst
  return g;
}

// ---- final-stat evaluation (realm.js _calcStatsNow order: gear -> class profile -> unlock mul -> hero scale -> vital) ----
function final(cls, level, g) {
  const prof = C.arenaProfile(cls), hs = DF.heroScale();
  const um = U.forLevel(cls, level); let mH = 1, mD = 1, mR = 1;
  um.forEach((nd) => nd.mods.forEach((m) => { if (m.op === 'mul') { if (m.stat === 'hp') mH *= m.v; if (m.stat === 'dmg') mD *= m.v; if (m.stat === 'rate') mR *= m.v; } }));
  const hp0 = HP_L1 + HP_PER_LEVEL * (level - 1) + g.hp;
  const maxHp = Math.max(1, Math.round(Math.max(1, Math.round(hp0 * prof.hp)) * mH * (1 + g.vital)));
  const dmg = (1 + g.dmg) * prof.dmg * mD * hs.dmg, rate = 7.5 * prof.rate * mR * hs.rate * (1 + g.swift);
  const crit = Math.min(0.5, g.keen);
  const dm = Z.statMultipliers(3, 3).dmgMul * DF.zoneScale(3, NaN, { ttk: true }).dmg, raw = Math.round(BOLT * dm);
  const took = Math.max(Math.ceil(raw * 0.25), raw - Math.min(50, g.guard));
  const dps = dmg * rate * (1 + crit) * (1 + 0.5 * (g.venom + g.status));
  return { maxHp, htd: Math.ceil(maxHp / took), dps, speed: (SPEED0 + g.speed) * prof.speed, crit, resist: Math.min(0.4, g.resist), leech: g.leech, regen: g.regen, guard: g.guard };
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
function run() {
  const H = bis(), res = { H, rows: [], viol: [] };
  const tiers = [{ t: 1, lvl: 1 }, { t: 4, lvl: 6 }, { t: 8, lvl: 14 }, { t: 12, lvl: 20 }];
  [3, 0].forEach((r) => tiers.forEach(({ t, lvl }) => ['heavy', 'light', 'robe'].forEach((fam) => {
    [{ k: 1, name: 'today 1W+1A' }, { k: 2, name: 'stack 2W+2A' }, { k: 3, name: 'stack 3W+3A' }, { k: 'L', name: 'ladder T1..T' + t }].forEach((sc) => {
      const N = t >= 7 ? 60 : 1, acc = { raw: [], soft: [] };
      let over = 0, neg = 0;
      for (let i = 0; i < N; i++) {
        const ps = [];
        if (sc.k === 'L') { // one weapon + one armor that keep every lower tier row (HP / GRD / weapon dmg / armor speed + resist); only the top piece rolls affixes
          for (let u = 1; u < t; u++) { const la = armorPiece(fam, u, r, 1); ['status', 'regen', 'vital'].forEach((k) => { la[k] = 0; }); ps.push(weaponPiece(u, r, 1), la); }
          ps.push(weaponPiece(t, r, seedOf(0, i), t === 12 ? 'venom' : undefined), armorPiece(fam, t, r, seedOf(0, i)));
        } else for (let k = 0; k < sc.k; k++) ps.push(weaponPiece(t, r, seedOf(k, i), t === 12 ? 'venom' : undefined), armorPiece(fam, t, r, seedOf(k, i)));
        const rawG = sumPieces(ps), softG = capGear(rawG, H);
        acc.raw.push(final(FAM_CLASS[fam], lvl, rawG)); acc.soft.push(final(FAM_CLASS[fam], lvl, softG));
        if (powerOf(rawG) > A.cap(12) + 1e-9 || rawG.resist > 0.4 + 1e-9 || rawG.keen > 0.5 + 1e-9 || rawG.pierce > 3) over++;
        Object.keys(HEAD).forEach((k) => { if (softG[k] > ceil(H, k) + 1e-6) res.viol.push(`T${t} ${fam} ${sc.name} ${k} ${softG[k]} > ${ceil(H, k)}`); if (softG[k] < -1e-9) { neg++; res.viol.push('NEG ' + k + ' ' + softG[k]); } });
        if (powerOf(softG) > A.cap(12) + 1e-9) res.viol.push(`T${t} ${fam} ${sc.name} power ${powerOf(softG)}`);
        if (final(FAM_CLASS[fam], lvl, softG).speed <= 0) neg++;
      }
      const m = (arr, k) => mean(arr.map((x) => x[k]));
      const pick = (arr) => ({ hp: m(arr, 'maxHp'), htd: m(arr, 'htd'), dps: m(arr, 'dps'), guard: m(arr, 'guard'), speed: m(arr, 'speed'), resist: m(arr, 'resist'), crit: m(arr, 'crit'), leech: m(arr, 'leech'), regen: m(arr, 'regen') });
      res.rows.push({ r, t, lvl, fam, sc: sc.name, raw: pick(acc.raw), soft: pick(acc.soft), over, neg });
    });
  })));
  return res;
}
const out = run();
if (process.argv[2] === 'json') { console.log(JSON.stringify(out)); process.exit(0); }
const f = (v, d) => (typeof v === 'number' ? v.toFixed(d === undefined ? 2 : d) : v);
console.log('H = best single weapon + armor set today (T12 Epic, ' + SEEDS + ' seeds x 3 families x 6 signatures, sets on); C = H x (1 + headroom)');
STATS.concat(['power', 'speedMin']).forEach((k) => console.log('  ' + k.padEnd(9) + 'H ' + f(out.H[k], 3).padStart(8) + '   C ' + (HEAD[k] === undefined ? '' : f(ceil(out.H, k), 3)).padStart(8)));
console.log('violations of the proposed caps in the capped column: ' + out.viol.length + (out.viol.length ? ' e.g. ' + out.viol.slice(0, 3).join(' | ') : ''));
console.log('\nr  T  fam   scenario        | RAW: HP   htd  GRD  spd  res  crit leech regen DPSidx | CAPPED: HP   htd  GRD  spd  res  crit DPSidx | rawOverCap/neg');
out.rows.forEach((x) => {
  console.log(`${x.r}  ${String(x.t).padEnd(2)} ${x.fam.padEnd(5)} ${x.sc.padEnd(15)}| ${f(x.raw.hp, 0).padStart(5)} ${f(x.raw.htd, 1).padStart(5)} ${f(x.raw.guard, 1).padStart(5)} ${f(x.raw.speed, 0).padStart(4)} ${f(x.raw.resist, 2)} ${f(x.raw.crit, 2)} ${f(x.raw.leech, 3)} ${f(x.raw.regen, 1)} ${f(x.raw.dps, 2).padStart(7)} | ${f(x.soft.hp, 0).padStart(5)} ${f(x.soft.htd, 1).padStart(5)} ${f(x.soft.guard, 1).padStart(5)} ${f(x.soft.speed, 0).padStart(4)} ${f(x.soft.resist, 2)} ${f(x.soft.crit, 2)} ${f(x.soft.dps, 2).padStart(7)} | ${x.over}/${x.neg}`);
});

// ---- the pinned DPS ratio (gear-balance-sim "DPS T12 Epic / old Epic Spark Wand" <= 1.9, today 1.80-1.81 with sets) on this proxy ----
const base = (cls) => final(cls, 20, Object.assign(zero(), { dmg: 0.5 * 3.6 })).dps;
['heavy', 'light', 'robe'].forEach((fam) => {
  const cls = FAM_CLASS[fam], row = (name) => out.rows.find((x) => x.r === 3 && x.t === 12 && x.fam === fam && x.sc === name);
  const b = base(cls), t0 = row('today 1W+1A'), s2 = row('stack 2W+2A'), s3 = row('stack 3W+3A'), lad = row('ladder T1..T12');
  console.log(`DPS ratio vs T0 Epic Spark Wand (${fam}, ${cls}, L20, T12 Epic): today ${f(t0.raw.dps / b)} | 2W+2A raw ${f(s2.raw.dps / b)} capped ${f(s2.soft.dps / b)} | 3W+3A raw ${f(s3.raw.dps / b)} capped ${f(s3.soft.dps / b)} | ladder raw ${f(lad.raw.dps / b)} capped ${f(lad.soft.dps / b)}   (pin <= 1.90)`);
});
// relic leak: a T12 signature relic carries a weapon affix outside the weapon power cap
{
  const w = weaponPiece(12, 3, seedOf(0, 3), 'venom'), a = armorPiece('robe', 12, 3, seedOf(0, 3), 'arm_sig_oracle');
  console.log('relic leak: T12 Epic weapon (sig venom) + arm_sig_oracle: weapon-only power ' + f(powerOf(w), 3) + ', with the relic ' + f(powerOf(sumPieces([w, a])), 3) + ' (weapon cap ' + A.cap(12) + ')');
}
