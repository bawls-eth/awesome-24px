// UI probe: 60-slot pack, chips/sort, layout, quick salvage, multi-select (incl. filter-while-selected), double taps. Real clicks.
// Run: NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-beta2-ui.js [1280|390|195]
const L = require('./cyc27-beta2-lib');
const G = require('../../../shared/mm-gear.js');
const ONLY = process.argv[2] || '';
const st = (page) => page.evaluate(() => { const a = window.__mm.arena, s = a.save; return { n: s.items.length, shards: s.shards, dust: s.dust || 0, eq: Object.assign({}, s.eq), uids: s.items.map((x) => x.n) }; });
const settle = async (page) => { await page.waitForFunction(() => !document.querySelector('#realm-bp-list button[data-arm]'), null, { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(450); };
const mk60 = () => {
  const out = []; let n = 1; const ids = ['sparkwand', 'quickwand', 'heartcharm', 'swiftcharm', 'luckring', 'scholarring', 'wardring', 'wpn_bow_triple', 'wpn_bow_longshot'];
  for (let i = 0; i < 60; i++) { const t = 1 + (i % 12); const k = i % 4; if (k === 0) out.push({ n: n++, id: G.armorId('light', t), r: i % 3, t, a: 1 }); else if (k === 1) out.push({ n: n++, id: 'wpn_bow_triple', r: i % 3, t: Math.max(1, t), a: 2 }); else out.push({ n: n++, id: ids[i % 7], r: i % 3 }); }
  return out;
};
async function run(browser, vp) {
  const tag = vp.width + 'x' + vp.height; const touch = vp.width < 500; const S = (n) => 'ui-' + n + '-' + vp.width;
  const A = await L.wopen(browser, vp, 'ranger', 20, { shards: 500, dust: 400, items: mk60(), nextUid: 100, eq: {} });
  const page = A.page; await page.waitForTimeout(1500);
  if (touch) await page.tap('#realm-bp-btn'); else await page.keyboard.press('b');
  await page.waitForTimeout(700);
  L.log(tag + ' open', await page.evaluate(() => ({ open: !document.getElementById('realm-backpack').classList.contains('hidden'), count: (document.querySelector('.realm-bp-count') || {}).textContent, rows: document.querySelectorAll('#realm-bp-list li').length })));
  await L.shot(page, S('open'));
  L.log(tag + ' layout', await L.layout(page, '#realm-backpack'));
  // scrolling: card scrollHeight vs client, can the last row's buttons be reached?
  L.log(tag + ' scroll', await page.evaluate(() => { const c = document.querySelector('#realm-backpack .realm-bp-card'); return { sh: c.scrollHeight, ch: c.clientHeight, ov: getComputedStyle(c).overflowY }; }));
  // chips
  const chip = (t) => `.rm-bp26-view [data-bp-type="${t}"]`;
  await settle(page); await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), chip('weapon'));
  await page.click(chip('weapon')); await page.waitForTimeout(300);
  L.log(tag + ' chip-weapon', await page.evaluate(() => ({ vis: [...document.querySelectorAll('#realm-bp-list li')].filter((l) => !l.hidden).length, chipText: document.querySelector('[data-bp-type="weapon"]').textContent })));
  await page.click(chip('all'));
  // multi-select with the filter: tick 2 weapons, switch the filter to Charm, check count and what Salvage takes
  await settle(page);
  await page.evaluate(() => document.querySelector('[data-ms-toggle]').scrollIntoView({ block: 'center' }));
  await page.click('button[data-ms-toggle]'); await page.waitForTimeout(400);
  await L.shot(page, S('ms-on'));
  L.log(tag + ' ms-layout', await L.layout(page, '#realm-bp-ms'));
  await page.click(chip('weapon')); await settle(page);
  await page.click('button[data-ms-all]'); await page.waitForTimeout(300);
  const c1 = await page.evaluate(() => ({ count: document.querySelector('.rm-ms-count').textContent, sel: [...window.__mm.arena._msSel] }));
  await page.click(chip('charm')); await page.waitForTimeout(300);
  const c2 = await page.evaluate(() => ({ count: document.querySelector('.rm-ms-count').textContent, sel: [...window.__mm.arena._msSel], visibleTicked: [...document.querySelectorAll('#realm-bp-list li:not([hidden]) [aria-pressed="true"],#realm-bp-list li:not([hidden]).ms-on')].length, goBtn: (document.querySelector('.rm-ms-go') || {}).textContent }));
  L.log(tag + ' ms-filter-hidden-selected', { before: c1, afterSwitchToCharm: c2 });
  await L.shot(page, S('ms-hidden'));
  const s0 = await st(page);
  await settle(page);
  await page.click('button[data-ms-go]'); await page.waitForTimeout(150);
  // double tap on confirm
  const ask = await page.evaluate(() => (document.querySelector('.rm-ms-q') || {}).textContent);
  await page.waitForTimeout(80);
  const yesSel = 'button[data-ms-yes]';
  const yesDisabled = await page.evaluate((s) => { const b = document.querySelector(s); return b ? b.disabled : null; }, yesSel);
  L.log(tag + ' ms-ask', { ask, yesDisabled });
  await page.waitForTimeout(900);
  await page.click(yesSel); await page.waitForTimeout(500);
  const s1 = await st(page);
  L.log(tag + ' ms-result', { itemsBefore: s0.n, itemsAfter: s1.n, dustBefore: s0.dust, dustAfter: s1.dust, removedWhileFilterWasCharm: s0.uids.filter((u) => s1.uids.indexOf(u) < 0).length });
  L.log(tag + ' errors', A.errors);
  await A.ctx.close();
}
(async () => {
  const browser = await L.chromium.launch();
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 195, height: 422 }]) { if (ONLY && String(vp.width) !== ONLY) continue; try { await run(browser, vp); } catch (e) { console.log('FAIL ' + vp.width + ' ' + e.message.split('\n')[0]); } }
  await browser.close();
})();
