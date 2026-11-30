// economy / exploit probe through the game's own arena API (no UI). Observation script.
const L = require('./cyc27-beta2-lib');
(async () => {
  const browser = await L.chromium.launch();
  const A = await L.wopen(browser, { width: 1280, height: 720 }, 'ranger', 20, { shards: 100000, dust: 0, items: [], nextUid: 1, eq: {} });
  const p = A.page; await p.waitForTimeout(1500);
  const r = await p.evaluate(() => {
    const a = window.__mm.arena; const out = {};
    out.stock = a.shopStock().map((o) => o.id + ':' + o.r + ':' + o.price + (o.t ? ':t' + o.t : ''));
    const sh0 = a.save.shards; const loops = [];
    a.shopStock().forEach((o) => { const s = a.save.shards; const ok = a.buy(o.id, o.r); const it = a.save.items[a.save.items.length - 1]; const pay = s - a.save.shards; if (ok) { const s2 = a.save.shards; a.discard(it.n); loops.push([o.id, o.r, pay, a.save.shards - s2]); } });
    out.rtAll = loops.length; out.maxRatio = Math.max.apply(null, loops.map((l) => l[3] / l[2])); out.minRatio = Math.min.apply(null, loops.map((l) => l[3] / l[2]));
    out.sample = loops.filter((l, i) => i % 6 === 0);
    out.shardsDelta = a.save.shards - sh0;
    return out;
  });
  L.log('econ', r);
  await A.ctx.close(); await browser.close();
})();
