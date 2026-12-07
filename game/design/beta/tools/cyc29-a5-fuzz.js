// Cycle 29 A5: gear fuzz v2 through the real arena API. Low funds, equip/unequip, collectItem (also on a full pack), combine of worn items, reforge,
// salvage / salvageMany, buy / sell, page reloads between chunks. Asserts item + currency conservation per op.
// Run: BASE=http://localhost:9305/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc29-a5-fuzz.js [chunks] [opsPerChunk] [seed]
process.env.BASE = process.env.BASE || 'http://localhost:9305/game/index.html';
const L = require('./cyc26-beta-lib');
const CH = +process.argv[2] || 6, OPS = +process.argv[3] || 500, SEED = +process.argv[4] || 777;
const G = require('../../../shared/mm-gear.js');
const FN = `(function(OPS, SEED){
  const a = window.__mm.arena; const viol = []; let seed = SEED; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296; const pick = (x) => x[Math.floor(rnd() * x.length)];
  const ops = {}; const bump = (k, ok) => { ops[k] = ops[k] || [0, 0]; ops[k][ok ? 0 : 1]++; };
  const chk = (what) => {
    const sv = a.save; const seen = new Set(); let mx = 0;
    sv.items.forEach((x) => { if (seen.has(x.n)) viol.push(what + ' DUP uid ' + x.n); seen.add(x.n); mx = Math.max(mx, x.n); if (!Number.isInteger(x.r) || x.r < 0 || x.r > 3) viol.push(what + ' bad r ' + JSON.stringify(x)); });
    if (!(sv.nextUid > mx)) viol.push(what + ' nextUid ' + sv.nextUid + ' <= ' + mx);
    Object.keys(sv.eq).forEach((k) => { const it = sv.items.find((x) => x.n === sv.eq[k]); if (!it) viol.push(what + ' eq ' + k + ' -> missing ' + sv.eq[k]); });
    const vals = Object.values(sv.eq); if (new Set(vals).size !== vals.length) viol.push(what + ' same uid in 2 slots');
    if (!Number.isFinite(sv.shards) || sv.shards < 0) viol.push(what + ' shards ' + sv.shards);
    if (!Number.isFinite(sv.dust || 0) || (sv.dust || 0) < 0) viol.push(what + ' dust ' + sv.dust);
    if (sv.items.length > 60) viol.push(what + ' pack ' + sv.items.length);
    if (/NaN|Infinity/.test(JSON.stringify(sv))) viol.push(what + ' NaN/Inf in save');
    const st = a._calcStats(); Object.keys(st).forEach((k) => { if (typeof st[k] === 'number' && !Number.isFinite(st[k])) viol.push(what + ' stat ' + k + '=' + st[k]); });
  };
  let low = 0; const uids = () => new Set(a.save.items.map((x) => x.n));
  for (let i = 0; i < OPS && viol.length < 20; i++) {
    const sv = a.save; const it = sv.items.length ? pick(sv.items) : null;
    const op = pick(['buy','sell','combine','combine','combine','salv','many','fadd','fadd','flv','flv','flv','frep','reforge','equip','equip','equip','unequip','collect','collect','collectfull']);
    const d0 = sv.dust || 0, s0 = sv.shards, n0 = sv.items.length, u0 = uids(), eq0 = JSON.stringify(sv.eq); let ok = false;
    try {
      if (op === 'buy') { const o = pick(a.shopStock()); ok = a.buy(o.id, o.r); if (ok && sv.shards !== s0 - o.price) viol.push('buy price ' + (s0 - sv.shards) + ' vs ' + o.price); if (!ok && (sv.shards !== s0 || sv.items.length !== n0)) viol.push('failed buy changed state'); if (!ok && s0 >= o.price && n0 < 60) viol.push('buy refused though affordable and room: ' + o.id + ' r' + o.r); }
      else if (op === 'sell' && it) { const wasEq = Object.values(sv.eq).includes(it.n); ok = a.discard(it.n); if (ok && (sv.items.length !== n0 - 1 || sv.shards <= s0)) viol.push('sell acct'); if (ok && wasEq && Object.values(sv.eq).includes(it.n)) viol.push('sold item still worn'); }
      else if (op === 'combine' && it) { ok = a.combine(it.n); if (ok) { if (sv.items.length !== n0 - 2) viol.push('combine count ' + n0 + '->' + sv.items.length); if ((sv.dust || 0) !== d0 || sv.shards !== s0) viol.push('combine moved currency'); const worn = JSON.parse(eq0); Object.keys(worn).forEach((sl) => { if (!sv.eq[sl]) viol.push('combine emptied worn slot ' + sl); }); } else if (sv.items.length !== n0 || (sv.dust||0) !== d0 || sv.shards !== s0 || eq0 !== JSON.stringify(sv.eq)) viol.push('failed combine changed state'); }
      else if (op === 'salv' && it) { const info = a.salvageInfo(it.n); const got = a.salvage(it.n); ok = got > 0; if (info && got !== info.dust) viol.push('salv mismatch'); if (ok && (sv.dust || 0) !== d0 + got) viol.push('salv delta'); if (!ok && (sv.items.length !== n0)) viol.push('failed salv changed items'); }
      else if (op === 'many') { const l = sv.items.filter(() => rnd() < 0.2).map((x) => x.n); const res = a.salvageMany(l); ok = res.n > 0; if (ok && ((sv.dust || 0) !== d0 + res.dust || sv.items.length !== n0 - res.n)) viol.push('many acct'); if (JSON.stringify(sv.eq) !== eq0) viol.push('many changed eq'); }
      else if (op === 'fadd' && it) { const o = a.forgeAddOptions(it.n); if (!(o && o.opts && o.opts.length)) bump('fadd_noopts_t' + (it.t || 0), true); if (o && o.opts && o.opts.length) { const ch = pick(o.opts); const nn = a.forgeAdd(it.n, ch.id); ok = !!nn; if (!ok) bump('fadd_refused_afford' + ch.afford, true); if (ok && ((sv.dust || 0) !== d0 - ch.cost.dust || sv.shards !== s0 - ch.cost.shards)) viol.push('fadd charge'); if (!ok && (sv.dust||0) !== d0) viol.push('fadd failed but charged'); if (sv.items.length !== n0) viol.push('fadd count'); if (ok && Object.values(JSON.parse(eq0)).includes(it.n) && !Object.values(sv.eq).includes(nn)) viol.push('fadd lost worn'); } }
      else if (op === 'flv' && it) { const o = a.forgeLevelOptions(it.n); if (o && o.length) { const ch = pick(o); const nn = a.forgeLevelUp(it.n, ch.index); ok = !!nn; if (ok && ((sv.dust || 0) !== d0 - ch.cost.dust || sv.shards !== s0 - ch.cost.shards)) viol.push('level charge ' + (d0 - sv.dust) + '/' + (s0 - sv.shards) + ' vs ' + JSON.stringify(ch.cost)); if (!ok && (sv.dust || 0) !== d0) viol.push('level failed but charged'); if (ok && Object.values(JSON.parse(eq0)).includes(it.n) && !Object.values(sv.eq).includes(nn)) viol.push('level lost worn'); } }
      else if (op === 'frep' && it) { const ps = a.forgePerks(it.n); if (ps && ps.length) { const idx = Math.floor(rnd() * ps.length); const o = a.forgeReplaceOptions(it.n, idx); if (o && o.length) { const ch = pick(o); const nn = a.forgeReplace(it.n, idx, ch.id); ok = !!nn; if (ok && (sv.dust || 0) !== d0 - ch.cost.dust) viol.push('replace charge'); if (ok && Object.values(JSON.parse(eq0)).includes(it.n) && !Object.values(sv.eq).includes(nn)) viol.push('replace lost worn'); } } }
      else if (op === 'reforge' && it) { const o = a.reforgeOptions(it.n); if (o && o.length) { const ch = pick(o); const nn = a.reforge(it.n, ch.id); ok = !!nn; if (ok && ((sv.dust || 0) !== d0 - ch.cost.dust || sv.shards !== s0 - ch.cost.shards)) viol.push('reforge charge'); } }
      else if (op === 'equip' && it) { ok = a.equip(it.n); }
      else if (op === 'unequip') { const k = Object.keys(sv.eq); if (k.length) { const u = sv.eq[pick(k)]; ok = a.equip(u); if (Object.values(sv.eq).includes(u)) viol.push('unequip left worn'); if (sv.items.length !== n0) viol.push('unequip count'); } }
      else if (op === 'collect' || op === 'collectfull') { if (op === 'collectfull') { while (sv.items.length < 60) sv.items.push({ n: sv.nextUid++, id: 'heartcharm', r: 0 }); } const nb = sv.items.length, sh = sv.shards; const o = pick(a.shopStock()); const t = rnd() < 0.2 ? 0 : 7 + Math.floor(rnd() * 6); const gear = t ? { t, a: 1 + Math.floor(rnd() * 3) } : undefined; const r = a.collectItem(o.id, o.r, gear, true); ok = r === true; if (r === true && sv.items.length === nb && sv.shards <= sh) viol.push('collect neither stored nor sold'); if (r === true && sv.items.length === nb + 1 && sv.shards !== sh) viol.push('collect stored AND paid'); if (r === false && (sv.items.length !== nb || sv.shards !== sh)) viol.push('collect waited but changed state'); if (sv.items.length > 60) viol.push('collect over 60'); }
    } catch (e) { viol.push('EXC ' + op + ' ' + e.message); }
    bump(op, ok); chk(op + '#' + i);
    if (sv.items.length < 12) { const GG = window.MMGear; for (let k = 0; k < 14; k++) { const t = 7 + Math.floor(rnd() * 6), rr = Math.floor(rnd() * 4); sv.items.push(rnd() < 0.5 ? { n: sv.nextUid++, id: GG.armorId(pick(['light','medium','heavy']), t), r: rr, t, a: 1 } : { n: sv.nextUid++, id: pick(['wpn_bow_triple','sparkwand','quickwand','heartcharm','luckring']), r: rr }); } }
    if (low > 0) low--; else if (sv.shards < 150000 || (sv.dust || 0) < 80000) { sv.shards = Math.max(sv.shards, 600000); sv.dust = Math.max(sv.dust || 0, 300000); } // rich most of the time so the forge ops run
    if (!low && rnd() < 0.04) { sv.shards = Math.floor(rnd() * 300); sv.dust = Math.floor(rnd() * 300); low = 4; } // short broke phases: nothing may go negative or be charged on failure
  }
  a.onSave(a.save); // the harness edits shards / dust / items directly: persist before the reload comparison
  return { viol: viol.slice(0, 20), ops };
})`;
(async () => {
  const browser = await L.chromium.launch();
  const items = []; let n = 1;
  for (let t = 7; t <= 12; t++) for (let r = 0; r <= 3; r++) { items.push({ n: n++, id: G.armorId('light', t), r, t, a: 1 }); items.push({ n: n++, id: 'wpn_bow_triple', r, t, a: 2 }); }
  const seedOpts = { shards: 500000, dust: 300000, items, nextUid: n, eq: {} };
  const A = await L.open(browser, { storage: L.seeded('ranger', 40, seedOpts), query: '?test=1&offline=1&mode=world&seed=12345' });
  const p = A.page; await p.waitForTimeout(1200);
  const total = {}, bad = [];
  const snap = () => p.evaluate(() => { const s = window.__mm.arena.save; return JSON.stringify({ items: s.items, eq: s.eq, shards: s.shards, dust: s.dust || 0, nextUid: s.nextUid }); });
  for (let c = 0; c < CH; c++) {
    const r = await p.evaluate(`(${FN})(${OPS}, ${SEED + c * 7919})`);
    Object.keys(r.ops).forEach((k) => { total[k] = total[k] || [0, 0]; total[k][0] += r.ops[k][0]; total[k][1] += r.ops[k][1]; });
    r.viol.forEach((v) => bad.push('chunk' + c + ' ' + v));
    const before = await snap();
    await p.reload(); await p.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 }); await p.waitForTimeout(600);
    const after = await snap();
    if (before !== after) { const b = JSON.parse(before), a2 = JSON.parse(after); bad.push('chunk' + c + ' reload differs: items ' + b.items.length + '->' + a2.items.length + ' eq ' + JSON.stringify(b.eq) + '->' + JSON.stringify(a2.eq) + ' shards ' + b.shards + '->' + a2.shards + ' dust ' + b.dust + '->' + a2.dust + ' nextUid ' + b.nextUid + '->' + a2.nextUid); }
    if (bad.length > 15) break;
  }
  console.log('ops', JSON.stringify(total)); console.log('viol', JSON.stringify(bad.slice(0, 20))); console.log('errors', JSON.stringify(A.errors.slice(0, 5)));
  await A.ctx.close(); await browser.close();
})();
