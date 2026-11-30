// invariant fuzz through the real arena API: random buy / sell / combine / salvage / multi-salvage / forge add|level|replace / equip, 6000 ops.
// Checks after every op: unique uids, nextUid above all uids, eq points at an item of that slot, no NaN / negative shards or dust, pack <= 60,
// dust accounting (dust only grows by salvage, only shrinks by forge cost), item count accounting. Observation script (prints violations).
const L = require('./cyc27-beta2-lib');
(async () => {
  const browser = await L.chromium.launch();
  const G = require('../../../shared/mm-gear.js');
  const items = []; let n = 1;
  for (let t = 7; t <= 12; t++) for (let r = 0; r <= 2; r++) { items.push({ n: n++, id: G.armorId('light', t), r, t, a: 1 }); items.push({ n: n++, id: 'wpn_bow_triple', r, t, a: 2 }); }
  const A = await L.wopen(browser, { width: 1280, height: 720 }, 'ranger', 40, { shards: 3000000, dust: 2000000, items, nextUid: n, eq: {} });
  const p = A.page; await p.waitForTimeout(1500);
  const r = await p.evaluate(() => {
    const a = window.__mm.arena; const viol = []; let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296; const pick = (x) => x[Math.floor(rnd() * x.length)];
    const SL = (id) => (window.__mm.arena.constructor && null) || id;
    const ops = {}; const bump = (k, ok) => { ops[k] = ops[k] || [0, 0]; ops[k][ok ? 0 : 1]++; };
    const chk = (what) => {
      const sv = a.save; const seen = new Set(); let mx = 0;
      sv.items.forEach((x) => { if (seen.has(x.n)) viol.push(what + ' DUP uid ' + x.n); seen.add(x.n); mx = Math.max(mx, x.n); if (!Number.isInteger(x.r) || x.r < 0 || x.r > 3) viol.push(what + ' bad r ' + JSON.stringify(x)); });
      if (!(sv.nextUid > mx)) viol.push(what + ' nextUid ' + sv.nextUid + ' <= max uid ' + mx);
      Object.keys(sv.eq).forEach((k) => { if (!seen.has(sv.eq[k])) viol.push(what + ' eq ' + k + ' -> missing ' + sv.eq[k]); });
      const vals = new Set(Object.values(sv.eq)); if (vals.size !== Object.values(sv.eq).length) viol.push(what + ' same uid in 2 slots');
      if (!Number.isFinite(sv.shards) || sv.shards < 0) viol.push(what + ' shards ' + sv.shards);
      if (!Number.isFinite(sv.dust || 0) || (sv.dust || 0) < 0) viol.push(what + ' dust ' + sv.dust);
      if (sv.items.length > 60) viol.push(what + ' pack ' + sv.items.length);
      if (JSON.stringify(sv).match(/NaN|null,|Infinity/)) { if (/NaN|Infinity/.test(JSON.stringify(sv))) viol.push(what + ' NaN/Inf in save'); }
      const st = a._calcStats(); Object.keys(st).forEach((k) => { if (typeof st[k] === 'number' && !Number.isFinite(st[k])) viol.push(what + ' stat ' + k + '=' + st[k]); });
    };
    const base = [{ id: 'sparkwand', r: 0 }, { id: 'heartcharm', r: 0 }, { id: 'luckring', r: 0 }];
    for (let i = 0; i < 6000 && viol.length < 25; i++) {
      const sv = a.save; const it = sv.items.length ? pick(sv.items) : null; const op = pick(['buy', 'sell', 'combine', 'combine', 'combine', 'salv', 'many', 'fadd', 'fadd', 'fadd', 'fadd', 'flv', 'flv', 'flv', 'flv', 'flv', 'flv', 'frep', 'frep', 'equip', 'equip']);
      const d0 = sv.dust || 0, s0 = sv.shards, n0 = sv.items.length; let ok = false;
      try {
        if (op === 'buy') { const st = a.shopStock(); const o = pick(st); ok = a.buy(o.id, o.r); if (ok && sv.shards !== s0 - o.price) viol.push('buy price mismatch ' + (s0 - sv.shards) + ' vs ' + o.price); if (ok && sv.items.length !== n0 + 1) viol.push('buy count'); }
        else if (op === 'sell' && it) { const val = a.save.items.length; ok = a.discard(it.n); if (ok && (sv.items.length !== n0 - 1)) viol.push('sell count'); if (ok && sv.shards <= s0) viol.push('sell paid nothing: ' + JSON.stringify(it)); }
        else if (op === 'combine' && it) { const c = a.combinable(it.n); ok = a.combine(it.n); if (ok && sv.items.length !== n0 - 2) viol.push('combine count ' + n0 + '->' + sv.items.length); if (ok && ((sv.dust || 0) !== d0 || sv.shards !== s0)) viol.push('combine moved currency'); if (!ok && c && !c.blocked && !c.eqTake) { /* refused though plan open */ viol.push('combine refused with open plan ' + JSON.stringify({ r: it.r, why: c.wear })); } }
        else if (op === 'salv' && it) { const info = a.salvageInfo(it.n); const got = a.salvage(it.n); ok = got > 0; if (info && got !== info.dust) viol.push('salvage dust mismatch'); if (ok && (sv.dust || 0) !== d0 + got) viol.push('salvage dust delta'); }
        else if (op === 'many') { const l = sv.items.filter(() => rnd() < 0.25).map((x) => x.n); const w = new Set(Object.values(sv.eq)); const res = a.salvageMany(l); ok = res.n > 0; if (ok && (sv.dust || 0) !== d0 + res.dust) viol.push('many dust delta'); if (l.some((u) => w.has(u)) && Object.keys(sv.eq).some((k) => !sv.items.some((x) => x.n === sv.eq[k]))) viol.push('many took worn'); }
        else if (op === 'fadd' && it) { const o = a.forgeAddOptions(it.n); if (o && o.opts.length) { const ch = pick(o.opts); const nn = a.forgeAdd(it.n, ch.id); ok = !!nn; if (ok && ((sv.dust || 0) !== d0 - ch.cost.dust || sv.shards !== s0 - ch.cost.shards)) viol.push('forgeAdd charge ' + (d0 - sv.dust) + ' vs ' + ch.cost.dust); if (ok && sv.items.length !== n0) viol.push('forgeAdd count'); } }
        else if (op === 'flv' && it) { const o = a.forgeLevelOptions(it.n); if (o && o.length) { const ch = pick(o); const before = ch.l; const nn = a.forgeLevelUp(it.n, ch.index); ok = !!nn; if (ok) { if ((sv.dust || 0) !== d0 - ch.cost.dust) viol.push('level charge'); const ni = sv.items.find((x) => x.n === nn); const pl = [ni.f].concat(ni.fx || [])[ch.index]; if (!pl || (pl.l || 1) !== before + 1) viol.push('level not +1 ' + before + ' -> ' + (pl && pl.l)); } } }
        else if (op === 'frep' && it) { const ps = a.forgePerks(it.n); if (ps && ps.length) { const idx = Math.floor(rnd() * ps.length); const o = a.forgeReplaceOptions(it.n, idx); if (o && o.length) { const ch = pick(o); ok = !!a.forgeReplace(it.n, idx, ch.id); } } }
        else if (op === 'equip' && it) { ok = a.equip(it.n); }
      } catch (e) { viol.push('EXC ' + op + ' ' + e.message); }
      bump(op, ok); chk(op + '#' + i);
      if (sv.items.length < 40) { const GG = window.MMGear; for (let k = 0; k < 8; k++) { const t = 7 + Math.floor(rnd() * 6), rr = Math.floor(rnd() * 4); a.save.items.push(rnd() < 0.5 ? { n: a.save.nextUid++, id: GG.armorId('light', t), r: rr, t, a: 1 } : { n: a.save.nextUid++, id: 'wpn_bow_triple', r: rr, t, a: 2 }); } }
      if (sv.items.length < 15) { for (let k = 0; k < 10; k++) { const o = pick(a.shopStock()); a.buy(o.id, o.r); } }
      if (a.save.shards < 100000) a.save.shards += 1000000;
    }
    return { viol: viol.slice(0, 25), ops, items: a.save.items.length, dust: a.save.dust, shards: a.save.shards };
  });
  L.log('fuzz', r);
  L.log('errors', A.errors);
  await A.ctx.close(); await browser.close();
})();
