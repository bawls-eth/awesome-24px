// Cycle 25 D (economy and balance study after cycles 19-24). Node only, REAL shared modules, no browser, no network, no save, no Firebase.
// Run: node game/design/beta/tools/cyc25-economy.js [killsPerZone=20000] [--json]
// Sections: (1) shop value of Rare / Epic, (2) dust + shard faucets vs sinks per hour and the forge level timeline (ratio 1.25 and alternatives),
// (3) duplicate loot under the any-rarity combine (event sim with a greedy combine policy), (4) soulbound / T11+ interplay, (5) candidate constants.
// ASSUMPTIONS (all editable below): kills per hour typical 600 / grinder 2000; one elite per ELITE_EVERY kills in zone 3 only; bosses, dungeons, events
// and chests are NOT counted (they only add), so every income number is a floor. Enemy tier mix 70 / 20 / 10 (as economy-sim.js).
const path = require('path');
const S = path.join(__dirname, '..', '..', '..', 'shared');
const Z = require(path.join(S, 'mm-zones.js')), GD = require(path.join(S, 'mm-gear-drops.js')), GF = require(path.join(S, 'mm-gear-forge.js'));
const G = require(path.join(S, 'mm-gear.js')), RNG = require(path.join(S, 'rng.js'));
const N = +process.argv.find((a) => /^\d+$/.test(a)) || 20000;
const JSON_OUT = process.argv.includes('--json');
const T = Z.TABLES;
const KPH = { typical: 600, grinder: 2000 }, ELITE_EVERY = 100;
const RAR = ['Common', 'Uncommon', 'Rare', 'Epic'], SELL = [3, 7, 15, 30], MULT = [1, 1.6, 2.4, 3.6];
const SHOP_MULT = 8;
const out = {};
const f1 = (v) => (Math.round(v * 10) / 10), f2 = (v) => (Math.round(v * 100) / 100);
const log = (...a) => { if (!JSON_OUT) console.log(...a); };

// ---------- slot of an item id (realm.js RM_ITEMS + MMGear ids) ----------
function slotOf(id) { return id.indexOf('arm_') === 0 ? 'armor' : /charm$/.test(id) ? 'charm' : /ring$/.test(id) ? 'ring' : 'weapon'; }

// ---------- (A) item stream per kill (the same rolls the game makes) ----------
// returns [{ id, r, t (0 = classic), slot }] for a kill in `zone` (elite = the giant_spider_queen group). gear = tiered item, classic otherwise.
function dropsFor(zone, elite, i) {
  const tierIdx = [0, 0, 0, 0, 0, 0, 0, 1, 1, 2][i % 10];
  const sm = T.ZONE_MUL.shard[zone] * T.TIER_MUL.shard[tierIdx] * (elite ? T.ELITE.shard : 1);
  const info = { zone, tier: tierIdx, shardMul: sm };
  if (!elite && RNG.create('dc:' + zone + ':' + i).next() >= Z.dropChance(info)) return null;
  const bag = Z.rollDrop(info, 'c25:' + zone + elite + ':' + i).bag;
  const items = [];
  bag.items.forEach((it, k) => {
    const g = GD.rollGear({ src: elite ? 'elite' : 'mob', zone, boss: elite ? 'giant_spider_queen' : '', r: it.r, bagTier: bag.tierIndex, k, cls: 'ranger' }, 'c25g:' + zone + elite + ':' + i + ':' + k);
    if (g) items.push({ id: g.id, r: g.r, t: g.t, slot: slotOf(g.id) });
    else items.push({ id: it.id, r: it.r, t: 0, slot: slotOf(it.id) });
  });
  return { shards: bag.shards, items };
}
const sellOf = (x) => (x.t ? G.sellValue(x.r, x.t) : SELL[x.r]);
const dustOf = (x) => (x.t ? GF.salvage({ n: 1, id: x.id, r: x.r, t: x.t, a: x.t >= 7 ? 1 : undefined }).dust : 0); // classic items are sold, not salvaged
// zone income if the player SELLS classic items and SALVAGES every tiered item (the dust-max policy "A"), no combining
const inc = [];
for (let z = 0; z <= 3; z++) {
  const o = { kills: N, bags: 0, shards: 0, soldShards: 0, dust: 0, items: 0, gear: 0, byR: [0, 0, 0, 0], byRgear: [0, 0, 0, 0], tSum: 0, sellAllShards: 0 };
  for (let i = 0; i < N; i++) {
    const d = dropsFor(z, 0, i); if (!d) continue;
    o.bags++; o.shards += d.shards;
    d.items.forEach((x) => { o.items++; o.byR[x.r]++; o.sellAllShards += sellOf(x); if (x.t) { o.gear++; o.byRgear[x.r]++; o.tSum += x.t; o.dust += dustOf(x); } else o.soldShards += sellOf(x); });
  }
  inc.push(o);
}
const el = { kills: N, shards: 0, dust: 0, soldShards: 0, items: 0 };
for (let i = 0; i < N; i++) { const d = dropsFor(3, 1, i); if (!d) continue; el.shards += d.shards; d.items.forEach((x) => { el.items++; if (x.t) el.dust += dustOf(x); else el.soldShards += sellOf(x); }); }
const perKill = (o, k) => o[k] / o.kills;
// blended zone-3 income with one elite per ELITE_EVERY kills (an elite kill counts as a kill: mob rate for the rest)
const blend = (z) => { const m = inc[z], f = z === 3 ? 1 / ELITE_EVERY : 0; const g = (k) => (1 - f) * perKill(m, k) + f * (z === 3 ? el[k] / el.kills : 0); return { dust: g('dust'), shards: g('shards') + g('soldShards'), bagShards: g('shards'), items: g('items') }; };

// =====================================================================================================================
// (1) SHOP: value of Rare and Epic
// =====================================================================================================================
function shopPath(prices) { // cheapest cost to HOLD an item of rarity r: buy it, or best (r-1) item + the 2 cheapest (Common) items (cycle 24 any-rarity combine)
  const c = [prices[0]]; for (let r = 1; r < 4; r++) c.push(Math.min(prices[r] === undefined ? Infinity : prices[r], c[r - 1] + 2 * Math.min(...prices.filter((v) => v !== undefined))));
  return c;
}
const price0 = SELL.map((s, r) => (r < 3 ? s * SHOP_MULT : undefined));
const paths = shopPath(price0);
log('\n=== (1) SHOP: sells Common / Uncommon / Rare at sell x 8; Epic is never sold ===');
log('rarity   price  shards per x-stat (classic mult)  cheapest way to HOLD one (buy or combine best + 2 Commons)');
for (let r = 0; r < 4; r++) log(RAR[r].padEnd(9), String(price0[r] === undefined ? '-' : price0[r]).padEnd(6), price0[r] === undefined ? '-' : String(f1(price0[r] / MULT[r])).padEnd(34), paths[r]);
log('=> Rare costs 120 but Uncommon (56) + 2 Commons (48) = 104 gives the same rarity: Rare is dominated on every T0 slot (weapon / charm / ring). Epic: 152 via the shop (was 360 = 3 Rares, 648 = 27 Commons).');
// armour: the shop Rare is T5, the combine route stays at the survivor's tier (T3 Uncommon survivor)
const armT = [1, 3, 5].map((t, r) => { const id = G.armorId('robe', t); const s = G.armorStats(id, t, r), e = r === 2 ? G.armorStats(id, t, 3, { epic: true }) : null; return { r, t, hp: s.hp, guard: s.guard, epicHp: e && e.hp, epicGuard: e && e.guard }; });
log('armour (robe) shop rows T1 Common / T3 Uncommon / T5 Rare: ' + armT.map((a) => `T${a.t} ${RAR[a.r]} hp ${a.hp} grd ${a.guard}`).join(' | ') + ' | T5 Epic (combine) hp ' + armT[2].epicHp + ' grd ' + armT[2].epicGuard);
log('=> on armour the shop Rare buys tier 5 (the combine route from the Uncommon T3 stays at T3), so the Rare row is the only way to a T5 Epic from the shop: Rare 120 + 2 Commons 48 = 168 shards for a T5 Epic.');
const killsFor = (price) => inc.map((o) => { const sh = (o.shards + o.sellAllShards) / o.kills; return Math.ceil(price / sh); });
log('kills to earn shards for: Rare 120 / the 152 Epic path (zones 0..3, bag shards + every drop sold):', killsFor(120).join(' / '), '|', killsFor(152).join(' / '));
out.shop = { price0, paths, armT, killsRare: killsFor(120), killsEpic: killsFor(152) };
// candidate: Rare price P (stack on only)
log('\ncandidate Rare prices (stack on): price -> cheapest Rare (min(P,104)), Epic path, Rare saves vs the 104 combine route');
out.shopCand = [];
[120, 112, 104, 96, 90, 80].forEach((P) => { const pp = shopPath([24, 56, P]); const o = { P, mult: P / 15, rare: pp[2], epic: pp[3], saves: 104 - Math.min(P, 104), epicVsOld360: f1(360 / pp[3]) }; out.shopCand.push(o); log('  P', String(P).padEnd(4), 'x' + f2(P / 15).toString().padEnd(5), 'Rare', String(o.rare).padEnd(4), 'Epic path', String(o.epic).padEnd(4), 'Rare beats the combine route by', o.saves, '| Epic is', o.epicVsOld360 + 'x cheaper than the old 3 Rares (360)');
});

// =====================================================================================================================
// (2) FAUCETS vs SINKS per hour, forge timeline
// =====================================================================================================================
log('\n=== (2) FAUCETS per kill (mobs only, every tiered drop salvaged, classic drops sold; bosses / events / dungeons excluded = floor) ===');
log('zone      bags/kill shards/kill(bag) +sold classic  dust/kill  | per hour typical (600 kills): dust / shards   grinder (2000): dust / shards');
const faucet = [];
for (let z = 0; z <= 3; z++) {
  const b = blend(z); const row = { zone: z, dustPerKill: b.dust, shardsPerKill: b.shards, bagShardsPerKill: b.bagShards, typ: { dust: b.dust * KPH.typical, shards: b.shards * KPH.typical }, grd: { dust: b.dust * KPH.grinder, shards: b.shards * KPH.grinder } };
  faucet.push(row);
  log(('zone ' + z + (z === 3 ? '*' : '')).padEnd(9), String(f2(perKill(inc[z], 'bags'))).padEnd(9), String(f2(b.bagShards)).padEnd(17), String(f2(b.shards - b.bagShards)).padEnd(12), String(f2(b.dust)).padEnd(10), '|', String(Math.round(row.typ.dust)).padStart(6), '/', String(Math.round(row.typ.shards)).padEnd(8), String(Math.round(row.grd.dust)).padStart(6), '/', Math.round(row.grd.shards));
}
log('(* zone 3 includes one elite per ' + ELITE_EVERY + ' kills.) Dust per kill 0.1 (shore) to 4.9 (godlands): dust is 40x scarcer in the early zones; shards run ahead of dust 2:1 in zone 3 and 6:1 in zone 0.');
out.faucet = faucet;

log('\nFORGE SINKS (costFor(t, r) = 20 x (t - 6) + 10 r dust AND 25 x (t - 6) shards; perk k costs x k; level l -> l+1 costs costFor x ratio^l, dust AND shards):');
const base = (t, r) => ({ dust: 20 * (t - 6) + 10 * r, shards: 25 * (t - 6) });
function lvTotal(t, r, to, ratio) { const b = base(t, r); let d = 0, s = 0; for (let l = 1; l < to; l++) { const m = Math.pow(ratio, l); d += Math.round(b.dust * m); s += Math.round(b.shards * m); } return { dust: d, shards: s }; }
// sanity: our closed form agrees with the game's own levelCostTotal at ratio 1.25
[5, 10, 25].forEach((L) => { const a = lvTotal(12, 3, L, 1.25), g = GF.levelCostTotal(12, 3, 1, L); if (a.dust !== g.dust || a.shards !== g.shards) throw new Error('levelCostTotal mismatch at ' + L + ' ' + JSON.stringify([a, g])); });
const hoursFor = (cost, f, kph) => Math.max(cost.dust / (f.dustPerKill * kph), cost.shards / (f.shardsPerKill * kph)); // the scarcer currency decides
const z2 = faucet[2], z3 = faucet[3];
log('time to reach level L on ONE perk and on 3 perks (cost = dust and shards; hours at zone 3 / zone 2, typical 600 and grinder 2000 kills per hour)');
log('item        levels   dust(1 perk)  shards   | hours ONE perk: z3 typ / z3 grd / z2 grd   | hours THREE perks: z3 typ / z3 grd');
out.levels = [];
[[12, 3, 'T12 Epic'], [9, 2, 'T9 Rare']].forEach(([t, r, nm]) => [5, 10, 25, 50].forEach((L) => {
  const c = lvTotal(t, r, L, 1.25), c3 = { dust: c.dust * 3, shards: c.shards * 3 };
  const h = { z3typ: hoursFor(c, z3, KPH.typical), z3grd: hoursFor(c, z3, KPH.grinder), z2grd: hoursFor(c, z2, KPH.grinder), p3z3typ: hoursFor(c3, z3, KPH.typical), p3z3grd: hoursFor(c3, z3, KPH.grinder) };
  out.levels.push({ item: nm, L, cost: c, h });
  log(nm.padEnd(11), ('Lv ' + L).padEnd(8), String(c.dust).padEnd(13), String(c.shards).padEnd(8), '|', [h.z3typ, h.z3grd, h.z2grd].map((v) => f1(v).toString().padStart(9)).join(' '), '   |', [h.p3z3typ, h.p3z3grd].map((v) => f1(v).toString().padStart(9)).join(' '));
}));
log('(Lv 50 needs 4.2e7 dust: not reachable. A grinder in the Godlands makes about ' + Math.round(z3.grd.dust) + ' dust and ' + Math.round(z3.grd.shards) + ' shards an hour.)');
// the first-perk price (not the levels): one T12 Epic fully forged with 3 perks
const perks3 = { dust: base(12, 3).dust * (1 + 2 + 3), shards: base(12, 3).shards * (1 + 2 + 3) };
log('three forged perks on a T12 Epic: ' + perks3.dust + ' dust + ' + perks3.shards + ' shards = ' + f1(hoursFor(perks3, z3, KPH.grinder)) + ' h grinder, ' + f1(hoursFor(perks3, z3, KPH.typical)) + ' h typical (zone 3).');

log('\nratio sensitivity (3 perks at the SAME level on a T12 Epic, zone 3, grinder 2000 kills/h; typical in brackets); gain = n^0.85 DPS multiplier of the levelled part');
const ratios = [1.10, 1.15, 1.20, 1.25, 1.30, 1.35];
log('ratio    h to Lv5          h to Lv10          h to Lv25           h to Lv50          highest Lv in 20h / 100h / 500h (grinder)');
out.ratios = [];
ratios.forEach((q) => {
  const cell = (L) => { const c = lvTotal(12, 3, L, q); const c3 = { dust: c.dust * 3, shards: c.shards * 3 }; return hoursFor(c3, z3, KPH.grinder); };
  const reach = (H) => { let best = 1; for (let L = 2; L <= 50; L++) { const c = lvTotal(12, 3, L, q); if (hoursFor({ dust: c.dust * 3, shards: c.shards * 3 }, z3, KPH.grinder) <= H) best = L; } return best; };
  const row = { q, h5: cell(5), h10: cell(10), h25: cell(25), h50: cell(50), r20: reach(20), r100: reach(100), r500: reach(500) };
  out.ratios.push(row);
  const fmt = (v) => (v < 1000 ? f1(v) : v.toExponential(1));
  log(String(q).padEnd(8), [row.h5, row.h10, row.h25, row.h50].map((v) => (fmt(v) + '').padEnd(18)).join(''), row.r20 + ' / ' + row.r100 + ' / ' + row.r500);
});
// marginal return: dust per +1% of the levelled-part DPS (one perk, T12 Epic)
log('marginal cost of +1% of a perk\'s level-1 value (one perk, T12 Epic, dust) at level l -> l+1 for ratio 1.25 (value gain = (l+1)^0.85 - l^0.85 in level-1 units):');
out.marginal = [];
[1, 5, 10, 25, 40].forEach((l) => { const b = base(12, 3), cost = Math.round(b.dust * Math.pow(1.25, l)), gain = Math.pow(l + 1, 0.85) - Math.pow(l, 0.85); out.marginal.push({ l, cost, gain, dustPerUnit: cost / gain }); log('  Lv ' + l + ' -> ' + (l + 1) + ': ' + cost + ' dust for +' + f2(gain) + ' x level-1 value = ' + Math.round(cost / gain) + ' dust per level-1 unit'); });

// =====================================================================================================================
// (3) DUPLICATE LOOT under the any-rarity combine
// =====================================================================================================================
// Event sim, per zone: items arrive per kill; the player keeps per slot type a hold list. Policy "combine": whenever a type has >= 3 non-Epic items,
// combine (best + 2 weakest by rarity, tier) one rarity up; an Epic is KEPT while it is the best tier owned for the type, anything of a tier at or below
// the kept Epic's tier that cannot improve it is salvaged / sold at once (what a sane player does). Policy "salvage": every tiered drop salvaged.
const rank = (a, b) => (a.r - b.r) || ((a.t || 0) - (b.t || 0));
function simCombine(zone, kills, dustFn) {
  const hold = { weapon: [], armor: [], charm: [], ring: [] }, kept = { weapon: null, armor: null, charm: null, ring: null };
  const FODDER = 4; // a sane player keeps up to 4 low items per type as combine fodder and salvages the rest
  const st = { drops: 0, consumed: 0, upgrades: 0, epics: 0, tierUps: 0, dust: 0, shards: 0, junk: 0, firstEpic: {}, dropShards: 0, keptT: {} };
  const dispose = (x) => { if (x.t) st.dust += dustFn(x); else st.shards += SELL[x.r]; };
  for (let i = 0; i < kills; i++) {
    const d = dropsFor(zone, zone === 3 && i % ELITE_EVERY === 0 ? 1 : 0, i); if (!d) continue;
    st.dropShards += d.shards;
    d.items.forEach((x) => {
      st.drops++;
      const sl = x.slot, H = hold[sl];
      H.push(Object.assign({}, x));
      for (;;) {
        H.sort(rank);
        if (!H.length) break;
        const best = H[H.length - 1], ke = kept[sl];
        const improves = best.r < 3 && (!ke || (best.t || 0) > (ke.t || 0)); // only a higher-tier piece is worth building into an Epic
        if (H.length >= 3 && improves) {
          H.splice(0, 2); st.consumed += 2; st.upgrades++; best.r++;
          if (best.r === 3) { H.pop(); st.epics++; if (ke) { st.tierUps++; dispose(ke); } kept[sl] = best; if (st.firstEpic[sl] === undefined) st.firstEpic[sl] = i; }
          continue;
        }
        break;
      }
      while (H.length > FODDER) { st.junk++; dispose(H.shift()); }
    });
  }
  Object.keys(hold).forEach((k) => hold[k].forEach(dispose)); // what is left at the end is cashed in
  Object.keys(kept).forEach((k) => { st.keptT[k] = kept[k] ? kept[k].t : null; });
  return st;
}
log('\n=== (3) DUPLICATE LOOT: any 3 items of a type combine (best survives, one rarity up); simulated per zone over ' + N + ' kills ===');
log('zone  drops/h(600)  upgrades/h  Epics/h  consumed as fodder  junk salvaged  | dust/h combine vs salvage-all (typ 600)  | kills to first Epic (w/a/c/r) | Epic tier-ups in the run / final kept tier w a c r');
out.dup = [];
for (let z = 0; z <= 3; z++) {
  const c = simCombine(z, N, dustOf), k = KPH.typical / N;
  const salv = inc[z].dust / inc[z].kills * KPH.typical + (z === 3 ? 0 : 0);
  const fe = ['weapon', 'armor', 'charm', 'ring'].map((s) => (c.firstEpic[s] === undefined ? '-' : c.firstEpic[s]));
  const row = { zone: z, dropsH: c.drops * k, upgradesH: c.upgrades * k, epicsH: c.epics * k, tierUps: c.tierUps, keptT: c.keptT, consumedFrac: c.consumed / Math.max(1, c.drops), dustCombineH: c.dust * k, dustSalvageH: salv, firstEpic: fe, junkFrac: c.junk / Math.max(1, c.drops) };
  out.dup.push(row);
  log(('z' + z).padEnd(5), String(Math.round(row.dropsH)).padEnd(13), String(f1(row.upgradesH)).padEnd(11), String(f1(row.epicsH)).padEnd(8), (Math.round(row.consumedFrac * 100) + '% of drops').padEnd(19), (Math.round(row.junkFrac * 100) + '%').padEnd(14), '|', (Math.round(row.dustCombineH) + ' vs ' + Math.round(row.dustSalvageH)).padEnd(40), '|', fe.join(' / ').padEnd(22), '|', row.tierUps + ' / ' + ['weapon', 'armor', 'charm', 'ring'].map((q) => row.keptT[q]).join(' '));
}
// value of one drop: salvage dust vs the first level it buys
log('\nvalue of ONE drop in forge terms (T12 Epic perk, level 1 -> 2 costs ' + GF.levelCost(12, 3, 1).dust + ' dust + ' + GF.levelCost(12, 3, 1).shards + ' shards):');
out.dropValue = [];
[[1, 0], [5, 1], [9, 2], [10, 1], [11, 2]].forEach(([t, r]) => { const d = GF.salvage({ n: 1, id: 'sparkwand', t, r, a: t >= 7 ? 1 : undefined }).dust; out.dropValue.push({ t, r, dust: d, perLv2: GF.levelCost(12, 3, 1).dust / d }); log('  T' + t + ' ' + RAR[r] + ': ' + d + ' dust (' + f1(GF.levelCost(12, 3, 1).dust / d) + ' such drops for the first level of one perk)'); });
// does combining lose dust? equal items
log('\nsalvage dust of the three inputs vs the combined item (equal tier): combining destroys dust value');
out.combineLoss = [];
[1, 5, 9, 12].forEach((t) => [0, 1, 2].forEach((r) => { const a = 3 * (1 + t * (1 + r)), b = 1 + t * (2 + r); out.combineLoss.push({ t, r, inputs: a, output: b }); }));
[9, 12].forEach((t) => [0, 1, 2].forEach((r) => { const e = out.combineLoss.find((o) => o.t === t && o.r === r); log('  T' + t + ' ' + RAR[r] + ' x3 = ' + e.inputs + ' dust -> one ' + RAR[r + 1] + ' = ' + e.output + ' dust (' + Math.round(e.output / e.inputs * 100) + '% kept)'); }));

// candidate dust tables (stack on only): dust(t, r) = 1 + t x g[r]
function dustTable(g) { return (x) => (x.t ? 1 + x.t * g[x.r] : 0); }
const G_OLD = [1, 2, 3, 4];
const cands = { old: G_OLD, 'x1.5': [1, 2, 3.5, 6], 'CHOSEN 1/2/4/7': [1, 2, 4, 7], 'x2': [1, 2, 4, 8], 'x3 (value conserving)': [1, 3, 9, 27] };
log('\ncandidate dust curves g[r] (dust = 1 + t x g[r]): equal-tier 3 -> 1 keeps what share; T12 Epic salvage; dust/h of a zone 3 combiner (typ 600) vs zone 3 salvage-all');
out.dustCands = [];
Object.keys(cands).forEach((nm) => {
  const g = cands[nm], keep = [0, 1, 2].map((r) => g[r + 1] / (3 * g[r]));
  const c = simCombine(3, N, dustTable(g)), k = KPH.typical / N;
  let salvAll = 0; // salvage-all with this curve in zone 3: need the item stream again
  for (let i = 0; i < N; i++) { const d = dropsFor(3, i % ELITE_EVERY === 0 ? 1 : 0, i); if (d) d.items.forEach((x) => { salvAll += dustTable(g)(x); }); }
  const row = { name: nm, g, keep, t12Epic: 1 + 12 * g[3], t9Rare: 1 + 9 * g[2], combineH: c.dust * k, salvAllH: salvAll * k };
  out.dustCands.push(row);
  log('  ' + nm.padEnd(22), 'keeps', keep.map((v) => Math.round(v * 100) + '%').join(' / ').padEnd(14), 'T12 Epic ' + String(row.t12Epic).padEnd(4), 'T9 Rare ' + String(row.t9Rare).padEnd(4), '| combiner dust/h ' + String(Math.round(row.combineH)).padEnd(6), 'salvage-all dust/h ' + Math.round(row.salvAllH));
});

// =====================================================================================================================
// (4) SOULBOUND / T11+ interplay with the any-rarity combine
// =====================================================================================================================
log('\n=== (4) SOULBOUND / T11+ with the any-rarity combine ===');
// real rank rule copied from realm.js rmCombineRank: rarity, then tier, then stat total. Real stats: weaponBonus(0.5, t, r)
const wpn = (t, r) => G.weaponBonus(0.5, t, r);
const sample = [[3, 2, 12, 0], [5, 2, 12, 0], [9, 3, 12, 0], [3, 2, 11, 1]];
out.sb = [];
log('weapon damage bonus (T x rarity): T12 Common ' + f2(wpn(12, 0)) + ' | T12 Uncommon ' + f2(wpn(12, 1)) + ' | T11 Rare ' + f2(wpn(11, 2)) + ' | T3 Rare ' + f2(wpn(3, 2)) + ' | T5 Rare ' + f2(wpn(5, 2)) + ' | T9 Rare ' + f2(wpn(9, 2)) + ' | T9 Epic ' + f2(wpn(9, 3)));
sample.forEach(([ta, ra, tb, rb]) => { const a = wpn(ta, ra), b = wpn(tb, rb); const winner = ra !== rb ? (ra > rb ? 'A' : 'B') : (ta > tb ? 'A' : 'B'); const stat = a >= b ? 'A' : 'B'; out.sb.push({ ta, ra, tb, rb, a, b, winner, stat }); log(`  trio best-of rule picks ${winner} (T${winner === 'A' ? ta : tb} ${RAR[winner === 'A' ? ra : rb]}) ; the stronger STAT is ${stat}: A = T${ta} ${RAR[ra]} (${f2(a)}), B = T${tb} ${RAR[rb]} (${f2(b)})${winner !== stat ? '   <-- the weaker stat survives, the stronger one is spent' : ''}`); });
log('soulbound tiers: T' + G.TIERS.filter((t) => t.soulbound).map((t) => t.t).join(', T') + ' (MMGear.soulbound). Combine never checks it: the output keeps the survivor\'s tier, so a soulbound survivor stays soulbound and non-soulbound fodder never becomes soulbound (no laundering).');
log('Hazard: the hint names the pieces, but the Combine tap runs at once with no Sure? step; a Common T12 (stat ' + f2(wpn(12, 0)) + ') in a trio with Rare T3 pieces is the FIRST thing spent because rarity ranks above tier (rmCombineRank).');
out.sbNote = 'soulbound T11+ / signature pieces can be spent as fodder by rank (rarity first); no confirm';

// =====================================================================================================================
// (5) summary of recommended constants
// =====================================================================================================================
log('\n=== (5) recommended constants ===');
const rec = [
  ['Shop Rare price (stack on only)', '120 -> 96 (x6.4 of sell 15); Epic path 152 -> 144; a bought Rare now beats the 104-shard combine route (Uncommon + 2 Commons) by 8; IMPLEMENTED (realm.js RM_SHOP_RARE_STACK, ?stack=0 keeps 120)'],
  ['Salvage dust curve (stack on only)', 'dust = 1 + t x g[r], g 1/2/3/4 -> 1/2/4/7: combine keeps 67 / 67 / 58% of the inputs (was 67 / 50 / 44%); T12 Epic 49 -> 85, T9 Rare 28 -> 37; IMPLEMENTED (mm-gear-forge.js DUST_G_STACK, salvage(item, { stack: true }), ?stack=0 keeps the old dust)'],
  ['LEVEL_COST_RATIO', 'keep 1.25 for Lv <= 20; propose a softer 1.18 only if the owner wants Lv 30+ reachable (see the ratio table); not changed (boss scaling is cyc25-scale)'],
];
rec.forEach(([a, b]) => log(' - ' + a + ': ' + b));
out.rec = rec;
if (JSON_OUT) console.log(JSON.stringify(out));
