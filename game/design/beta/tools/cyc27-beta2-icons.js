// re-check the "broken icon" counts the class sweep showed for punk / rogue / warlock / bruiser: wait up to 6 s, list the ids that stay broken.
const L = require('./cyc27-beta2-lib');
(async () => {
  const browser = await L.chromium.launch();
  for (const cls of ['punk', 'warlock', 'rogue', 'bruiser']) {
    const A = await L.wopen(browser, { width: 390, height: 844 }, cls, 20, { shards: 100000, dust: 100, items: [], nextUid: 1, eq: {}, gc: ['combine', 'forge', 'epic'] });
    const p = A.page; await p.waitForTimeout(1000);
    await p.evaluate(() => window.__mm.arena.setShop(true));
    const t0 = Date.now(); let res = null;
    for (let i = 0; i < 12; i++) { await p.waitForTimeout(500); res = await p.evaluate(() => [...document.querySelectorAll('#realm-shop-body .nm img')].filter((i) => !(i.complete && i.naturalWidth > 0)).map((i) => i.dataset.item + ' ' + i.src.slice(0, 60))); if (!res.length) break; }
    L.log(cls, { stillBrokenAfterMs: Date.now() - t0, broken: res.slice(0, 6), n: res.length });
    await A.ctx.close();
  }
  await browser.close();
})();
