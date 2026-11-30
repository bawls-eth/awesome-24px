// DOM check: what the hover / long-press compare line of a heavily forged weapon row literally says next to the plain worn copy.
const L = require('./cyc27-beta2-lib');
(async () => {
  const browser = await L.chromium.launch();
  const items = [{ n: 1, id: 'wpn_bow_triple', r: 2, t: 9, a: 1 }, { n: 2, id: 'wpn_bow_triple', r: 2, t: 9, a: 1, f: { id: 'keen', v: 0.3, l: 20 }, fx: [{ id: 'venom', v: 0.3, l: 20 }, { id: 'reach', v: 0.1, l: 10 }] }];
  const A = await L.wopen(browser, { width: 1280, height: 720 }, 'ranger', 40, { shards: 100, dust: 0, items, nextUid: 100, eq: { weapon: 1 } });
  const p = A.page; await p.waitForTimeout(1500); await p.keyboard.press('b'); await p.waitForTimeout(700);
  const sel = '#realm-bp-list li[data-uid="2"]'; await p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), sel);
  await p.hover(sel + ' .nm'); await p.waitForTimeout(400);
  L.log('hover compare line row2', await p.evaluate((s) => { const c = document.querySelector(s + ' .rm-cmp'); return c ? c.textContent : null; }, sel));
  await L.shot(p, 'compare-hover');
  await A.ctx.close(); await browser.close();
})();
