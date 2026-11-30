// rapid input on the real UI: dblclick Combine with two trios, 100 real clicks hammered on the first Combine button of a 60-charm pack, tap during re-render, Sell hammer.
// Run: NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-beta2-rapid.js [1280|390]
const L = require('./cyc27-beta2-lib');
const ONLY = process.argv[2] || '';
const census = (page) => page.evaluate(() => { const a = window.__mm.arena; const c = {}; a.save.items.forEach((x) => { const k = x.id + ':r' + x.r; c[k] = (c[k] || 0) + 1; }); const uids = a.save.items.map((x) => x.n); return { n: uids.length, uniq: new Set(uids).size, census: c, shards: a.save.shards }; });
async function run(browser, vp) {
  const tag = vp.width; const touch = vp.width < 500;
  const mk = (ids) => { const out = []; let n = 1; ids.forEach(([id, r, k]) => { for (let i = 0; i < k; i++) out.push({ n: n++, id, r }); }); return out; };
  const open = async (items) => { const A = await L.wopen(browser, vp, 'ranger', 20, { shards: 1000, dust: 100, items, nextUid: 200, eq: {}, gc: ['combine', 'forge', 'epic'] }); await A.page.waitForTimeout(1200); if (touch) await A.page.tap('#realm-bp-btn'); else await A.page.keyboard.press('b'); await A.page.waitForTimeout(700); return A; };
  // 1. two trios of commons + dblclick on the first Combine
  { const A = await open(mk([['heartcharm', 0, 6]])); const p = A.page; await p.waitForTimeout(500);
    const c = await p.evaluate(() => { const b = document.querySelector('#realm-bp-list button[data-combine]'); b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, t: b.textContent, dis: b.disabled }; });
    L.log(tag + ' combine-dbl pre', c); await p.mouse.dblclick(c.x, c.y); await p.waitForTimeout(700);
    L.log(tag + ' combine-dbl post (6 commons: one combine = 4 items; two = 2)', await census(p)); L.log(tag + ' errs', A.errors); await A.ctx.close(); }
  // 2. hammer: 60 commons, 100 real clicks at the first Combine button position, 15 ms apart (re-renders under the pointer)
  { const A = await open(mk([['heartcharm', 0, 30], ['luckring', 0, 30]])); const p = A.page; await p.waitForTimeout(500);
    await p.evaluate(() => { document.querySelector('#realm-bp-list button[data-combine]').scrollIntoView({ block: 'center' }); });
    let clicks = 0, last = null; const n0 = (await census(p)).n;
    for (let i = 0; i < 100; i++) { const c = await p.evaluate(() => { const b = document.querySelector('#realm-bp-list button[data-combine]:not([disabled])'); if (!b) return null; const r = b.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) { b.scrollIntoView({ block: 'center' }); } const r2 = b.getBoundingClientRect(); return { x: r2.x + r2.width / 2, y: r2.y + r2.height / 2 }; }); if (!c) { const ok = await p.waitForFunction(() => document.querySelector('#realm-bp-list button[data-combine]:not([disabled])'), null, { timeout: 1500 }).then(() => true, () => false); if (!ok) break; continue; } await p.mouse.click(c.x, c.y); clicks++; await p.waitForTimeout(15); }
    await p.waitForTimeout(600);
    const s = await census(p); L.log(tag + ' hammer-combine', { clicks, before: n0, after: s.n, uniq: s.uniq, census: s.census, shards: s.shards, sure: await p.evaluate(() => !!document.querySelector('.rm-cb-sure')) });
    // hammer Sell on the first row
    let sells = 0; const sh0 = s.shards; const n1 = s.n;
    for (let i = 0; i < 40; i++) { const c = await p.evaluate(() => { const b = document.querySelector('#realm-bp-list button.dc'); if (!b) return null; b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); if (!c) break; await p.mouse.click(c.x, c.y); sells++; await p.waitForTimeout(10); }
    await p.waitForTimeout(500); const s2 = await census(p); L.log(tag + ' hammer-sell', { clicks: sells, itemsBefore: n1, itemsAfter: s2.n, shardGain: s2.shards - sh0, uniq: s2.uniq === s2.n });
    L.log(tag + ' errs', A.errors); await A.ctx.close(); }
}
(async () => {
  const browser = await L.chromium.launch();
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) { if (ONLY && String(vp.width) !== ONLY) continue; try { await run(browser, vp); } catch (e) { console.log('FAIL ' + vp.width + ' ' + e.message.split('\n')[0]); } }
  await browser.close();
})();
