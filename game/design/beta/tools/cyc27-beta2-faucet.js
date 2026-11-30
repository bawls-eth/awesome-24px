// shards -> dust conversion through shop junk + combine + salvage (is the dust wall bypassable?). API only, observation.
const L = require('./cyc27-beta2-lib');
(async () => {
  const browser = await L.chromium.launch();
  const A = await L.wopen(browser, { width: 1280, height: 720 }, 'ranger', 40, { shards: 100000, dust: 0, items: [], nextUid: 1, eq: {}, gc: [] });
  const p = A.page; await p.waitForTimeout(1200);
  const r = await p.evaluate(() => {
    const a = window.__mm.arena; const out = {};
    const run = (t, r0) => { a.save.items = []; a.save.eq = {}; a.save.dust = 0; a.save.shards = 100000;
      const n = a.save.nextUid++; a.save.items.push({ n, id: 'wpn_bow_triple', r: r0, t, a: 1 }); const d0 = a.salvageInfo(n).dust; let spent = 0;
      let guard = 0; while (guard++ < 40) { const keep = a.save.items.find((x) => x.t === t); if (keep.r === 3) break; const s0 = a.save.shards; a.buy('wpn_bow_leaf', 0); a.buy('wpn_bow_leaf', 0); spent += s0 - a.save.shards; const ok = a.combine(keep.n); if (!ok) break; }
      const fin = a.save.items.find((x) => x.t === t); const d1 = a.salvageInfo(fin.n).dust; return { t, from: 'r' + r0, dustBefore: d0, dustAfter: d1, gain: d1 - d0, shardsSpent: spent, shardsPerDust: +(spent / Math.max(1, d1 - d0)).toFixed(2), rarityNow: fin.r, left: a.save.items.length }; };
    out.rows = [run(7, 0), run(9, 0), run(12, 0), run(9, 2), run(12, 2)];
    return out;
  });
  L.log('faucet', r); L.log('errors', A.errors);
  await A.ctx.close(); await browser.close();
})();
