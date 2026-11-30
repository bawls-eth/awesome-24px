// real-click flows: shop at full pack, loot at full pack, double-clicks on Quick salvage / Confirm / Combine / Level up / Buy, worn pieces in multi-select. 1280 and 390 (touch).
// Run: NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-beta2-flows.js [1280|390]
const L = require('./cyc27-beta2-lib');
const G = require('../../../shared/mm-gear.js');
const ONLY = process.argv[2] || '';
const st = (page) => page.evaluate(() => { const a = window.__mm.arena, s = a.save; return { n: s.items.length, shards: s.shards, dust: s.dust || 0, eq: Object.assign({}, s.eq), uids: s.items.map((x) => x.n) }; });
const settle = async (page) => { await page.waitForFunction(() => !document.querySelector('#realm-bp-list button[data-arm]'), null, { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(450); };
const center = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, dis: e.disabled, t: e.textContent.trim() }; }, sel);
async function run(browser, vp) {
  const tag = vp.width; const touch = vp.width < 500;
  const open = async (items, realm, lv, eq) => {
    const A = await L.wopen(browser, vp, 'ranger', lv || 20, Object.assign({ shards: 1000, dust: 500, items, nextUid: 200, eq: eq || {}, gc: ['combine', 'forge', 'epic'] }, realm || {}));
    await A.page.waitForTimeout(1200); if (touch) await A.page.tap('#realm-bp-btn'); else await A.page.keyboard.press('b'); await A.page.waitForTimeout(600); return A;
  };
  // 1. quick salvage double click: sells ONE, Sure? step opens, second click of dblclick must not confirm
  { const A = await open([{ n: 1, id: 'wpn_bow_triple', r: 1, t: 8, a: 1 }, { n: 2, id: 'wpn_bow_longshot', r: 1, t: 8, a: 1 }, { n: 3, id: 'wpn_bow_leaf', r: 1, t: 8, a: 1 }]);
    const p = A.page; await settle(p);
    const q = '#realm-bp-list li[data-uid="2"] button.rm-qsalv'; const c = await center(p, q); L.log(tag + ' qs-btn', c);
    const s0 = await st(p);
    await p.mouse.dblclick(c.x, c.y); await p.waitForTimeout(600);
    const s1 = await st(p); L.log(tag + ' qs-dblclick', { before: s0.n, after: s1.n, dust: [s0.dust, s1.dust], asking: await p.evaluate(() => !!document.querySelector('[data-forge-yes="salvage"]')) });
    // confirm double-click
    await p.waitForTimeout(1200); const y = await center(p, '[data-forge-yes="salvage"]'); L.log(tag + ' confirm-btn', y);
    if (y) { await p.mouse.dblclick(y.x, y.y); await p.waitForTimeout(700); const s2 = await st(p); L.log(tag + ' confirm-dblclick', { items: [s1.n, s2.n], dust: [s1.dust, s2.dust] }); }
    L.log(tag + ' errs', A.errors); await A.ctx.close(); }
  // 2. multi-select: worn piece cannot be ticked; double-click on Salvage-N then Confirm
  { const A = await open([{ n: 1, id: 'wpn_bow_triple', r: 1, t: 8, a: 1 }, { n: 2, id: 'wpn_bow_longshot', r: 1, t: 8, a: 1 }, { n: 3, id: 'wpn_bow_leaf', r: 1, t: 8, a: 1 }, { n: 4, id: 'wpn_bow_blast', r: 1, t: 9, a: 1 }], {}, 20, { weapon: 1 });
    const p = A.page; await settle(p);
    let c = await center(p, 'button[data-ms-toggle]'); await p.mouse.click(c.x, c.y); await p.waitForTimeout(500);
    const pickWorn = await center(p, '#realm-bp-list li[data-uid="1"] button[data-ms-pick]'); L.log(tag + ' ms-worn-row-btn', pickWorn);
    if (pickWorn && !pickWorn.dis) { await p.mouse.click(pickWorn.x, pickWorn.y); await p.waitForTimeout(300); }
    L.log(tag + ' ms-after-tick-worn', await p.evaluate(() => ({ sel: [...window.__mm.arena._msSel], count: document.querySelector('.rm-ms-count').textContent })));
    for (const u of [2, 3]) { const b = await center(p, `#realm-bp-list li[data-uid="${u}"] button[data-ms-pick]`); await settle(p); await p.mouse.click(b.x, b.y); await p.waitForTimeout(350); }
    await L.shot(p, 'flows-ms-' + tag);
    c = await center(p, 'button[data-ms-go]'); await settle(p); const s0 = await st(p);
    await p.mouse.dblclick(c.x, c.y); await p.waitForTimeout(500);
    const s1 = await st(p); L.log(tag + ' ms-go-dblclick', { items: [s0.n, s1.n], asking: await p.evaluate(() => !!document.querySelector('[data-ms-yes]')) });
    await p.waitForTimeout(1500); c = await center(p, 'button[data-ms-yes]');
    if (c) { await p.mouse.dblclick(c.x, c.y); await p.waitForTimeout(600); const s2 = await st(p); L.log(tag + ' ms-yes-dblclick', { items: [s1.n, s2.n], dust: [s0.dust, s2.dust], eq: s2.eq, uids: s2.uids }); }
    L.log(tag + ' errs', A.errors); await A.ctx.close(); }
  // 3. shop at full pack + loot at full pack
  { const junk = []; for (let i = 0; i < 60; i++) junk.push({ n: i + 1, id: 'wpn_bow_triple', r: 0, t: 1 + (i % 5), a: 1 });
    const A = await open(junk, { shards: 5000 }, 20);
    const p = A.page;
    const r = await p.evaluate(() => { const a = window.__mm.arena; const o = {}; o.buy = a.buy('sparkwand', 0); o.n = a.save.items.length; a.setShop(true); return o; });
    await p.waitForTimeout(500); L.log(tag + ' shop-full', Object.assign(r, await p.evaluate(() => ({ top: document.querySelector('.rm-shop-top').innerText.replace(/\s+/g, ' ').slice(0, 200), btns: [...document.querySelectorAll('#realm-shop-body button[data-buy]')].slice(0, 2).map((b) => b.textContent.trim() + '|' + b.disabled) }))));
    await L.shot(p, 'flows-shop-full-' + tag);
    // click Buy on the first row for real
    const b = await center(p, '#realm-shop-body button[data-buy]'); if (b) { await p.mouse.click(b.x, b.y); await p.waitForTimeout(400); L.log(tag + ' shop-full-click', { n: (await st(p)).n, msg: await p.evaluate(() => (document.getElementById('realm-shop-msg') || {}).textContent) }); }
    await p.evaluate(() => window.__mm.arena.setShop(false));
    const col = await p.evaluate((gid) => { const a = window.__mm.arena; const out = {}; const sh0 = a.save.shards;
      out.t12 = a.collectItem(gid, 3, { t: 12, a: 1 }); out.n12 = a.save.items.length; out.toast12 = a.lastFullToast;
      out.t3 = a.collectItem(gid, 0, { t: 3, a: 1 }); out.sold3 = a.lastFullSale; out.shardDelta = a.save.shards - sh0; out.n = a.save.items.length;
      out.charm = a.collectItem('heartcharm', 3); out.charmSale = a.lastFullSale; return out; }, 'wpn_bow_leaf');
    L.log(tag + ' loot-full', col);
    L.log(tag + ' errs', A.errors); await A.ctx.close(); }
}
(async () => {
  const browser = await L.chromium.launch();
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) { if (ONLY && String(vp.width) !== ONLY) continue; try { await run(browser, vp); } catch (e) { console.log('FAIL ' + vp.width + ' ' + e.message.split('\n')[0]); } }
  await browser.close();
})();
