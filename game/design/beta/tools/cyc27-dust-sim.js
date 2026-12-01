// Cycle 27 dust study (CYCLE-BACKLOG items 4 and 5). Node only, REAL shared modules (zones, drops, forge), no browser, no save, no Firebase.
// Run: node game/design/beta/tools/cyc27-dust-sim.js [killsPerZone=6000] [--json]
// (1) dust income per hour of play for a normal player (mob kills with real drops + salvage policy, altar bosses, dungeon floors, Trial of Six, camp
//     chests, daily quest), BEFORE (today: salvage only) and AFTER (the faucet in mm-gear-forge.js FAUCET), cumulative by hour of play;
// (2) the cumulative dust cost of the forge milestones (first perk, 3 perks, perk Lv 10 / 25 / 50, armour perks use the same table) and the hours to each;
// (3) the shard -> dust exchange of combine fodder (beta 2 F6) in dust per hour at the normal drop flow, versus the faucet;
// (4) the loop check as a table of the best single-step and round-trip gain of every currency operation (the test fuzzes the same claim in the game).
// ASSUMPTIONS (editable below): a normal human = 600 kills / hour (cyc25-economy: typical; the beta bot made about 1250), 3 altar boss kills / hour
// once zone 1 is open, 1.5 dungeon runs / hour with 1.4 floors a run from hour 1, 0.5 Trial runs / hour from hour 3 (hero Lv 20), 2 daily quests a day,
// a play day of 3 hours (the daily soft caps reset), camp chests one-time (1 / 3 / 3 / 1 per world). Salvage policy s = share of TIERED drops the
// player salvages instead of selling: 0 (sells all), 0.35 (normal: salvages what is clearly junk and sells the rest), 1 (dust-max).
const path = require('path');
const S = path.join(__dirname, '..', '..', '..', 'shared');
const Z = require(path.join(S, 'mm-zones.js')), GD = require(path.join(S, 'mm-gear-drops.js')), GF = require(path.join(S, 'mm-gear-forge.js'));
const G = require(path.join(S, 'mm-gear.js')), RNG = require(path.join(S, 'rng.js'));
const N = +process.argv.find((a) => /^\d+$/.test(a)) || 6000;
const JSON_OUT = process.argv.includes('--json');
const T = Z.TABLES;
const log = (...a) => { if (!JSON_OUT) console.log(...a); };
const f1 = (v) => Math.round(v * 10) / 10, f0 = (v) => Math.round(v);
const out = {};
const slotOf = (id) => (id.indexOf('arm_') === 0 ? 'armor' : /charm$/.test(id) ? 'charm' : /ring$/.test(id) ? 'ring' : 'weapon');
const SELL = [3, 7, 15, 30];

// ---------- item stream per kill: the same rolls the game makes (cyc25-economy.js dropsFor) ----------
function dropsFor(zone, elite, i) {
  const tierIdx = [0, 0, 0, 0, 0, 0, 0, 1, 1, 2][i % 10];
  const sm = T.ZONE_MUL.shard[zone] * T.TIER_MUL.shard[tierIdx] * (elite ? T.ELITE.shard : 1);
  const info = { zone, tier: tierIdx, shardMul: sm };
  if (!elite && RNG.create('dc:' + zone + ':' + i).next() >= Z.dropChance(info)) return null;
  const bag = Z.rollDrop(info, 'c27:' + zone + elite + ':' + i).bag; const items = [];
  bag.items.forEach((it, k) => {
    const g = GD.rollGear({ src: elite ? 'elite' : 'mob', zone, boss: elite ? 'giant_spider_queen' : '', r: it.r, bagTier: bag.tierIndex, k, cls: 'ranger' }, 'c27g:' + zone + elite + ':' + i + ':' + k);
    if (g) items.push({ id: g.id, r: g.r, t: g.t, slot: slotOf(g.id) }); else items.push({ id: it.id, r: it.r, t: 0, slot: slotOf(it.id) });
  });
  return { shards: bag.shards, items };
}
const sellOf = (x) => (x.t ? G.sellValue(x.r, x.t) : SELL[x.r]);
const dustOf = (x, r) => (x.t ? GF.salvage({ n: 1, id: x.id, r: r === undefined ? x.r : r, t: x.t, a: x.t >= 7 ? 1 : undefined }, { stack: true }).dust : 0);

// per-zone per-kill income from real drops
const Zn = [];
for (let z = 0; z <= 3; z++) {
  const o = { kills: N, shards: 0, soldShards: 0, tieredShards: 0, dustAll: 0, tiered: 0, bases7: 0, fodderGain: 0, fodderShards: 0 };
  for (let i = 0; i < N; i++) {
    const d = dropsFor(z, 0, i); if (!d) continue;
    o.shards += d.shards;
    d.items.forEach((x) => {
      if (x.t) { o.tiered++; o.dustAll += dustOf(x); o.tieredShards += sellOf(x); } else o.soldShards += sellOf(x);
      if (x.t >= 7 && x.r < 3) { o.bases7++; o.fodderGain += dustOf(x, 3) - dustOf(x); o.fodderShards += 2 * (3 - x.r) * 24; } // 2 Commons (24 shards each) per rarity step
    });
  }
  Zn.push(o);
}
const pk = (z, k) => Zn[z][k] / Zn[z].kills;
out.perKill = Zn.map((o, z) => ({ zone: z, tieredPerKill: f1(pk(z, 'tiered') * 100) / 100, dustAllPerKill: f1(pk(z, 'dustAll') * 100) / 100, shardsPerKill: f1((pk(z, 'shards') + pk(z, 'soldShards') + pk(z, 'tieredShards')) * 10) / 10, bases7PerKill: pk(z, 'bases7') }));

// ---------- normal player timeline ----------
const KPH = 600, BOSS_PH = 3, DRUN_PH = 1.5, FLOORS_PER_RUN = 1.4, TRIAL_PH = 0.5, QUEST_PER_DAY = 2, DAY_H = 3;
const CAMPS = [1, 3, 3, 1]; // one-time chests per world
// zone share of each hour of play (the player moves up as the levels come: recLv 1 / 5 / 10 / 15)
function zoneMix(h) { return h < 0.5 ? [1, 0, 0, 0] : h < 1 ? [0.2, 0.8, 0, 0] : h < 1.5 ? [0, 0.6, 0.4, 0] : h < 2.5 ? [0, 0, 1, 0] : h < 3 ? [0, 0, 0.5, 0.5] : [0, 0, 0, 1]; }
const dayOf = (h) => Math.floor(h / DAY_H);
// dust per minute-slice step (dh hours); returns { salvage, faucet } and bumps the daily counters held in st
function stepIncome(h, dh, st, s, after) {
  const mix = zoneMix(h + dh / 2); let salv = 0, mob = 0, boss = 0, dung = 0, trial = 0, chest = 0, quest = 0;
  for (let z = 0; z <= 3; z++) {
    const w = mix[z]; if (!w) continue;
    const k = KPH * dh * w; salv += s * pk(z, 'dustAll') * k;
    if (after) mob += k * GF.faucetMobChance(z) * GF.faucetDust('mob', z);
    if (after && z === 3) mob += k * 0.01 * GF.faucetDust('elite', 3); // one elite per ~100 zone 3 kills
    if (after && z >= 1) boss += BOSS_PH * dh * w * GF.faucetDust('boss', z);
    if (after) { const c = Math.min(CAMPS[z] - st.camps[z], CAMPS[z] * Math.min(1, k / 180)); st.camps[z] += c; chest += c * GF.faucetDust('chest', z); } // a camp is opened per ~180 kills spent in the zone
  }
  if (after && h >= 1) {
    const runs = DRUN_PH * dh;
    for (let r = 0; r < 1; r++) { /* expected values: floors are mixed 1 / 2 / 3 by depth, 1 chest per floor */ }
    const fl = runs * FLOORS_PER_RUN; // floors cleared this step
    const depth = h < 2 ? [1, 0, 0] : h < 4 ? [0.6, 0.3, 0.1] : [0.35, 0.35, 0.3];
    for (let f = 1; f <= 3; f++) {
      const n = fl * depth[f - 1];
      for (let q = 0; q < Math.round(n * 1000) / 1000;) { const take = Math.min(1, n - q); if (take <= 0) break; const done = st.dboss; dung += take * GF.faucetDust('dboss', f, { done: Math.floor(done) }); st.dboss += take; q += take; }
      dung += n * GF.faucetDust('dchest', f);
    }
  }
  if (after && h >= 3) { // Trial: a run is 6 steps + the completion bonus; the first of the day pays in full
    let n = TRIAL_PH * dh;
    while (n > 1e-9) { const take = Math.min(1, n); const o = { done: Math.floor(st.trial) }; trial += take * (6 * GF.faucetDust('trialStep', 3, o) + GF.faucetDust('trialDone', 3, o)); st.trial += take; n -= take; }
  }
  if (after) quest += (QUEST_PER_DAY / DAY_H) * dh * GF.faucetDust('quest', 0);
  return { salv, mob, boss, dung, trial, chest, quest };
}
function timeline(s, after, hoursMax) {
  const st = { camps: [0, 0, 0, 0], dboss: 0, trial: 0, day: 0 }; const cum = [0]; const parts = { salv: 0, mob: 0, boss: 0, dung: 0, trial: 0, chest: 0, quest: 0 }; const byHour = [];
  let tot = 0; const dh = 0.05;
  for (let h = 0, steps = 0; h < hoursMax - 1e-9; h += dh, steps++) {
    if (dayOf(h) !== st.day) { st.day = dayOf(h); st.dboss = 0; st.trial = 0; }
    const r = stepIncome(h, dh, st, s, after); let sum = 0; for (const k in r) { parts[k] += r[k]; sum += r[k]; } tot += sum;
    if (Math.abs(h + dh - Math.round(h + dh)) < 1e-6) { cum.push(tot); byHour.push(Object.assign({}, parts)); }
  }
  return { cum, parts, byHour };
}

// ---------- milestone costs (dust) ----------
const lc = (t, r, a, b) => GF.levelCostTotal(t, r, a, b).dust;
const cost = (t, r) => { const c0 = 20 * (t - 6) + 10 * r; return { first: c0, three: c0 * (1 + 2 + 3), lv10: lc(t, r, 1, 10), lv25: lc(t, r, 1, 25), lv50: lc(t, r, 1, 50) }; };
const MS = { 'T7 Rare': cost(7, 2), 'T9 Rare': cost(9, 2), 'T12 Epic': cost(12, 3) };
out.milestones = MS;

// hours to reach `need` cumulative dust (continues past the timeline with the last hour's rate)
function hoursTo(tl, need) {
  const c = tl.cum; if (need <= 0) return 0;
  for (let i = 1; i < c.length; i++) if (c[i] >= need) return f1(i - 1 + (need - c[i - 1]) / (c[i] - c[i - 1]) * 1);
  const rate = c[c.length - 1] - c[c.length - 2]; return f1(c.length - 1 + (need - c[c.length - 1]) / Math.max(1e-9, rate));
}
const HMAX = 60;
const policies = [['sells all (s=0)', 0], ['normal (s=0.35)', 0.35], ['dust-max (s=1)', 1]];
log('=== (1) dust per kill from REAL drops (salvage-all upper bound), per zone ===');
out.perKill.forEach((r) => log('zone ' + r.zone, 'tiered drops/kill', r.tieredPerKill, '| dust/kill if every tiered drop is salvaged', r.dustAllPerKill, '| T7+ bases/kill', f1(r.bases7PerKill * 1000) / 1000));
out.timeline = {};
log('\n=== (2) cumulative dust by end of hour h of play (normal player, 600 kills/h) ===');
log('policy                  | h:   1      2      3      4      6      8     12     20     40');
policies.forEach(([name, s]) => {
  [false, true].forEach((after) => {
    const tl = timeline(s, after, HMAX); out.timeline[name + (after ? ' AFTER' : ' BEFORE')] = tl;
    log((name + (after ? ' AFTER ' : ' BEFORE')).padEnd(24) + '|     ' + [1, 2, 3, 4, 6, 8, 12, 20, 40].map((h) => String(f0(tl.cum[h])).padStart(6)).join(' '));
  });
});
log('\ncomponents of the AFTER normal player over the first 4 / 8 / 20 hours (dust):');
{ const tl = timeline(0.35, true, HMAX); [4, 8, 20].forEach((h) => { const p = tl.byHour[h - 1]; log('  h' + String(h).padEnd(3), Object.keys(p).map((k) => k + ' ' + f0(p[k])).join(' | ')); }); }

log('\n=== (3) forge milestones: dust cost and hours of normal play (s=0.35) BEFORE -> AFTER ===');
const t0a = timeline(0, true, 4000), tb = timeline(0.35, false, 4000), ta = timeline(0.35, true, 4000), tbx = timeline(1, false, 4000), tax = timeline(1, true, 4000);
out.hours = {};
Object.keys(MS).forEach((nm) => {
  const m = MS[nm]; out.hours[nm] = {};
  [['first perk', m.first], ['3 perks', m.three], ['perk Lv 10 (1)', m.first + m.lv10], ['3 perks Lv 10', m.three + 3 * m.lv10], ['perk Lv 25 (1)', m.first + m.lv25], ['perk Lv 50 (1)', m.first + m.lv50]].forEach(([lab, need]) => {
    const a = hoursTo(tb, need), b = hoursTo(ta, need), c = hoursTo(tbx, need), d = hoursTo(tax, need), e = hoursTo(t0a, need); out.hours[nm][lab] = { dust: need, before: a, after: b, beforeMax: c, afterMax: d, afterSellsAll: e };
    log((nm + ' ' + lab).padEnd(30), String(f0(need)).padStart(10) + ' dust | normal: ' + String(a).padStart(9) + ' h -> ' + String(b).padStart(9) + ' h | dust-max: ' + String(c).padStart(9) + ' h -> ' + String(d).padStart(9) + ' h | sells-all (BEFORE: never) -> ' + String(e).padStart(9) + ' h');
  });
});
const tl4 = timeline(0.35, true, 8); const d4 = (h) => f0(tl4.cum[h]); out.first4 = [1, 2, 3, 4].map(d4);
log('(Lv 25 / Lv 50 are 100s of hours / out of reach at LEVEL_COST_RATIO 1.25; Lv 50 needs 4.2e7 dust and the wallet cap is 9,999,999: see the ratio table below)');
// ratio sensitivity for the owner (NOT changed): hours of AFTER normal play at ~steady state to Lv 25 / Lv 50 of ONE T12 Epic perk
{
  const rate = (ta.cum[40] - ta.cum[30]) / 10; const rateMax = (tax.cum[40] - tax.cum[30]) / 10; out.steadyRate = { normal: f0(rate), dustMax: f0(rateMax) };
  log('\nsteady dust/hour at hour 30-40 AFTER: normal ' + f0(rate) + ' | dust-max ' + f0(rateMax) + ' (BEFORE: normal ' + f0((tb.cum[40] - tb.cum[30]) / 10) + ' | dust-max ' + f0((tbx.cum[40] - tbx.cum[30]) / 10) + ')');
  log('ratio  Lv10      Lv25       Lv50 (one T12 Epic perk, hours at the AFTER steady rate: normal / dust-max)  [days at 3 h/day: normal]');
  out.ratio = {};
  [1.25, 1.18, 1.15, 1.12].forEach((rt) => {
    let a = [0, 0, 0], tot = 0; const b = 150; const need = {};
    for (let l = 1; l < 50; l++) { tot += Math.round(b * Math.pow(rt, l)); if (l + 1 === 10) need[10] = tot; if (l + 1 === 25) need[25] = tot; if (l + 1 === 50) need[50] = tot; }
    out.ratio[rt] = need;
    log(String(rt).padEnd(6), [10, 25, 50].map((L) => (f0(need[L]) + ' dust ' + f1(need[L] / rate) + ' h / ' + f1(need[L] / rateMax) + ' h').padEnd(40)).join(' ') + ' [' + f1(need[25] / rate / 3) + ' d to Lv25, ' + f1(need[50] / rate / 3) + ' d to Lv50]');
  });
}

// dust a zone 3 normal hour earns from the faucet (mob motes + 1% elites + 3 altar bosses + 1.5 dungeon runs + quest share), used by the throughput line
function steadyFaucetZ3() { return KPH * GF.faucetMobChance(3) * GF.faucetDust('mob', 3) + KPH * 0.01 * GF.faucetDust('elite', 3) + BOSS_PH * GF.faucetDust('boss', 3) + DRUN_PH * FLOORS_PER_RUN * (0.35 * (GF.faucetDust('dboss', 1) + GF.faucetDust('dchest', 1)) + 0.35 * (GF.faucetDust('dboss', 2) + GF.faucetDust('dchest', 2)) + 0.3 * (GF.faucetDust('dboss', 3) + GF.faucetDust('dchest', 3))); }
// ---------- (4) combine fodder: shards -> dust ----------
log('\n=== (4) combine fodder (F6): shards -> dust, bounded by the T7+ bases that drop ===');
out.fodder = [];
for (let z = 0; z <= 3; z++) {
  const bases = pk(z, 'bases7') * KPH, gain = pk(z, 'fodderGain') * KPH, shards = pk(z, 'fodderShards') * KPH, income = (pk(z, 'shards') + pk(z, 'soldShards') + pk(z, 'tieredShards')) * KPH;
  const r = { zone: z, basesPerHour: f1(bases), maxExtraDustPerHour: f0(gain), shardsSpentPerHour: f0(shards), shardsPerDust: gain ? f1(shards / gain) : 0, shardIncomePerHour: f0(income), shareOfShardIncome: income ? f1(shards / income * 100) : 0, salvageAllDust: f0(pk(z, 'dustAll') * KPH) };
  out.fodder.push(r); log('zone ' + z, JSON.stringify(r));
}
// forge throughput: every forge step needs dust AND the same number of shards (costFor pays both), so a dust-max player (salvages every tiered drop, sells the classic ones)
// is limited by min(dust, shards). Spending x shards a hour on fodder moves dust up by x / rate and shards down by x: best x where they meet (faucet included, zone 3 normal hour).
{
  const z = 3, rate = pk(z, 'fodderShards') / Math.max(1e-9, pk(z, 'fodderGain')); const dust0 = pk(z, 'dustAll') * KPH + (steadyFaucetZ3());
  const shards0 = (pk(z, 'shards') + pk(z, 'soldShards')) * KPH; const cap = pk(z, 'fodderShards') * KPH;
  let best = { x: 0, units: Math.min(dust0, shards0) };
  for (let x = 0; x <= cap; x += 50) { const u = Math.min(dust0 + x / rate, shards0 - x); if (u > best.units) best = { x, units: u }; }
  out.throughput = { dustHr: f0(dust0), shardsHr: f0(shards0), withoutFodder: f0(Math.min(dust0, shards0)), withFodder: f0(best.units), shardsIntoFodder: best.x, rate: f1(rate) };
  log('forge throughput, zone 3, dust-max player, faucet on: ' + JSON.stringify(out.throughput) + ' (a forge step costs dust AND the same shards)');
}
// single-ladder exchange rates (the beta 2 F6 numbers, stack curve): a T12 / T9 / T7 base from Common or Rare to Epic
log('single ladders, shards per dust (2 Commons x 24 shards per rarity step):');
[[7, 0], [9, 0], [12, 0], [9, 2], [12, 2]].forEach(([t, r0]) => {
  const d0 = GF.salvage({ n: 1, id: 'wpn_bow_triple', r: r0, t, a: 1 }, { stack: true }).dust, d1 = GF.salvage({ n: 1, id: 'wpn_bow_triple', r: 3, t, a: 1 }, { stack: true }).dust;
  const sh = 48 * (3 - r0); log('  T' + t + ' r' + r0 + ' -> Epic: dust ' + d0 + ' -> ' + d1 + ' (+' + (d1 - d0) + ') for ' + sh + ' shards = ' + f1(sh / (d1 - d0)) + ' shards/dust');
});

// ---------- (5) loop check, the table ----------
const sdust = (t, r) => 1 + t * GF.DUST_G_STACK[r]; // = salvage(...).dust with the stack curve (the game default)
log('\n=== (5) loop check: every currency operation, best case gain in (shards + dust) value, items valued at max(sell, salvage) ===');
const rows = [];
const op = (name, gain) => { rows.push({ op: name, bestGain: gain }); log('  ' + name.padEnd(64), gain); };
{
  let worst = -1e9;
  for (let t = 1; t <= 12; t++) for (let r = 0; r <= 3; r++) { const sv = G.sellValue(r, t), du = sdust(t, r); const price = r === 3 ? 1e9 : G.sellValue(r, t) * 8; worst = Math.max(worst, Math.max(sv, du) - price); }
  op('shop buy -> sell/salvage the same piece (price = 8 x sell)', f1(worst) + ' (must be < 0)');
}
{
  let worst = -1e9, where = '';
  for (let t = 7; t <= 12; t++) for (let r0 = 0; r0 <= 2; r0++) { const v = (rr) => Math.max(G.sellValue(rr, t), sdust(t, rr)); const g = v(r0 + 1) - (v(r0) + 2 * v(0)); if (g > worst) { worst = g; where = 'T' + t + ' r' + r0; } }
  op('combine of OWNED pieces (best + 2 Commons -> one rarity up), worst ' + where, f1(worst) + ' (a bounded, one-off, pack-limited conversion of junk into dust: see decision)');
}
{
  let worst = -1e9;
  for (let t = 7; t <= 12; t++) for (let r0 = 0; r0 <= 2; r0++) { const v = (rr) => Math.max(G.sellValue(rr, t), sdust(t, rr)); const buyIn = 2 * G.sellValue(0, t) * 8; const g = v(r0 + 1) - (v(r0) + 2 * v(0)) - buyIn + 2 * v(0); worst = Math.max(worst, g); }
  op('combine WITH the fodder bought from the shop (full round trip)', f1(worst) + ' (must be < 0)');
}
op('Nexus vendor: buy a T1-T3 piece with dust, buy it back / sell it / salvage it', 'buy 4 x sell(Common) dust; buy-back pays 0.5 x sell dust; sell pays 1 x sell shards; salvage pays 1 + t dust: always below the price (< 0)');
op('faucet events (boss, chest, Trial, dungeon, mote, quest)', '+ (a SOURCE by design, bounded: respawn timers, one-time camps, daily soft caps)');
out.loop = rows;

// ---------- (6) the daily ceiling of the repeatable faucets ----------
{
  const day = (nT, nD) => { let tr = 0, dg = 0; for (let i = 0; i < nT; i++) { const o = { done: i }; tr += 6 * GF.faucetDust('trialStep', 3, o) + GF.faucetDust('trialDone', 3, o); } for (let i = 0; i < nD; i++) { dg += GF.faucetDust('dboss', 3, { done: i, lair: true }) + GF.faucetDust('dchest', 3); } return { trial: tr, dungeon: dg }; };
  log('\n=== (6) grind ceiling: dust of the REPEATABLE faucets in one UTC day ===');
  [[1, 4], [4, 12], [10, 30]].forEach(([a, b]) => { const r = day(a, b); log('  ' + a + ' Trial runs + ' + b + ' floor-3 lair dungeon boss clears: ' + r.trial + ' + ' + r.dungeon + ' = ' + (r.trial + r.dungeon) + ' dust'); });
  const alt = [0, 12, 12, 9].map((n, z) => n * GF.faucetDust('boss', z)); log('  altar bosses at their respawn timers, 1 hour, every altar in a zone: ' + alt.map((v, z) => 'z' + z + ' ' + v).join(' | '));
  out.ceiling = { day1: day(1, 4), day10: day(10, 30), altarHour: alt };
}
if (JSON_OUT) console.log(JSON.stringify(out));
