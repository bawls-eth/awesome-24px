// full-card layout audit (every row, not only the first screen): text < 12 px, targets < 44 px, horizontal overflow; backpack, forge open, select mode, shop.
// Run: NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-beta2-layout.js [1280|390|195]
const L = require('./cyc27-beta2-lib');
const G = require('../../../shared/mm-gear.js');
const ONLY = process.argv[2] || '';
const AUD = `(sel) => { const root = document.querySelector(sel); if (!root) return null;
  const vis = (e) => { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return false; for (let p = e; p && p !== root.parentNode; p = p.parentElement) { if (p.hidden) return false; } const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const tiny = {}; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let t = w.nextNode(); t; t = w.nextNode()) { if (!t.textContent.trim()) continue; const e = t.parentElement; if (!e || !vis(e)) continue; const fs = parseFloat(getComputedStyle(e).fontSize); if (fs < 12) { const k = (e.className || e.tagName) + ' ' + fs + 'px'; tiny[k] = (tiny[k] || 0) + 1; } }
  const small = {}; [...root.querySelectorAll('button,[role=button],a[href],input,select')].filter(vis).forEach((b) => { const r = b.getBoundingClientRect(); if (r.width < 44 || r.height < 44) { const k = (b.className || b.tagName) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' "' + b.textContent.trim().slice(0, 16) + '"'; small[k] = (small[k] || 0) + 1; } });
  const card = root.closest('.realm-bp-card') || root; const cr = card.getBoundingClientRect(); const over = [];
  [...root.querySelectorAll('li,button,div,span')].filter(vis).forEach((e) => { const r = e.getBoundingClientRect(); if (r.right > cr.right + 1 || r.left < cr.left - 1) over.push((e.className || e.tagName) + ' ' + Math.round(r.left) + '..' + Math.round(r.right) + ' card ' + Math.round(cr.left) + '..' + Math.round(cr.right)); });
  return { tiny, small, over: over.slice(0, 6), sw: card.scrollWidth, cw: card.clientWidth }; }`;
const aud = (page, sel) => page.evaluate(`(${AUD})(${JSON.stringify(sel)})`);
async function run(browser, vp) {
  const tag = vp.width; const touch = vp.width < 500;
  const items = [
    { n: 1, id: 'wpn_bow_longshot', r: 2, t: 9, a: 3, f: { id: 'keen', v: 0.2, l: 5 }, fx: [{ id: 'swift', v: 0.1, l: 3 }, { id: 'venom', v: 0.3 }] },
    { n: 2, id: G.armorId('light', 9), r: 2, t: 9, a: 4, f: { id: 'resist', v: 0.1, l: 4 } },
    { n: 3, id: 'wpn_bow_triple', r: 3, t: 12, a: 5 }, { n: 4, id: 'heartcharm', r: 3 }, { n: 5, id: 'heartcharm', r: 0 }, { n: 6, id: 'heartcharm', r: 0 }, { n: 7, id: 'luckring', r: 1 },
    { n: 8, id: G.armorId('heavy', 9), r: 1, t: 9, a: 4 }, { n: 9, id: G.armorId('light', 12), r: 3, t: 12, a: 7 },
  ];
  const A = await L.wopen(browser, vp, 'ranger', 20, { shards: 500000, dust: 90000, items, nextUid: 50, eq: { weapon: 1 }, gc: [] });
  const page = A.page; await page.waitForTimeout(1500);
  if (touch) await page.tap('#realm-bp-btn'); else await page.keyboard.press('b');
  await page.waitForTimeout(700);
  L.log(tag + ' bp', await aud(page, '#realm-backpack'));
  // open forge on item 1 by clicking its Forge button
  await page.waitForTimeout(500);
  const sel = '#realm-bp-list li[data-uid="1"] button[data-forge-open]';
  const has = await page.evaluate((s) => !!document.querySelector(s), sel);
  L.log(tag + ' forge-btn', has);
  if (has) { await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), sel); await page.click(sel); await page.waitForTimeout(500);
    await L.shot(page, 'layout-forge-' + tag); L.log(tag + ' forge', await aud(page, '#realm-bp-forge'));
    L.log(tag + ' forge-text', await page.evaluate(() => document.getElementById('realm-bp-forge').innerText.replace(/\s+/g, ' ').slice(0, 1800))); }
  L.log(tag + ' errors', A.errors);
  await A.ctx.close();
}
(async () => {
  const browser = await L.chromium.launch();
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 195, height: 422 }]) { if (ONLY && String(vp.width) !== ONLY) continue; try { await run(browser, vp); } catch (e) { console.log('FAIL ' + vp.width + ' ' + e.message.split('\n')[0]); } }
  await browser.close();
})();
