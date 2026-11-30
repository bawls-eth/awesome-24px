// every class: shop stock (weapon family + armour family), buy, equip, icons (img loaded / glyph), prices, a rendered shop + backpack text/NaN scan. Hero level 20 world mode.
const L = require('./cyc27-beta2-lib');
const I = require('../../../shared/mm-items.js');
(async () => {
  const browser = await L.chromium.launch();
  for (const cls of Object.keys(I.CLASS_DEFS)) {
    const A = await L.wopen(browser, { width: 390, height: 844 }, cls, 20, { shards: 100000, dust: 100, items: [], nextUid: 1, eq: {}, gc: ['combine', 'forge', 'epic'] });
    const p = A.page; await p.waitForTimeout(1000);
    const r = await p.evaluate(() => {
      const a = window.__mm.arena; const out = { stock: 0, fam: {}, bad: [], noEquip: [], prices: {} };
      a.shopStock().forEach((o) => { out.stock++; const ok = a.buy(o.id, o.r); if (!ok) out.bad.push('buy fail ' + o.id); out.prices[o.r] = o.price; });
      a.save.items.forEach((it) => { const d = window.__mm_def ? null : null; const e = a.equip(it.n); const def = a.save.eq; if (!e) out.noEquip.push(it.id + ' r' + it.r + (it.t ? ' T' + it.t : '')); });
      a.save.eq = {}; a._afterGearChange();
      a.setShop(true); const html = document.getElementById('realm-shop-body').innerText;
      out.shopNaN = /NaN|undefined|null|Infinity/.test(html); out.shopRows = document.querySelectorAll('#realm-shop-body li').length;
      out.icons = [...document.querySelectorAll('#realm-shop-body .nm')].map((n) => { const im = n.querySelector('img'); return im ? (im.complete && im.naturalWidth > 0 ? 'img' : 'IMG-BROKEN') : (n.textContent.trim().split(' ')[0] || 'EMPTY'); }).filter((x, i, arr) => arr.indexOf(x) === i).slice(0, 14);
      return out;
    });
    await p.waitForTimeout(700);
    r.icons = await p.evaluate(() => { const imgs = [...document.querySelectorAll('#realm-shop-body .nm img')]; const g = [...document.querySelectorAll('#realm-shop-body .nm')].filter((n) => !n.querySelector('img')).length; return ['imgs ' + imgs.length, 'broken ' + imgs.filter((i) => !(i.complete && i.naturalWidth > 0)).length, 'glyph-only ' + g]; });
    await p.evaluate(() => { window.__mm.arena.setShop(false); window.__mm.arena.setBackpack && window.__mm.arena.setBackpack(true); });
    await p.waitForTimeout(500);
    const bp = await p.evaluate(() => { const t = (document.getElementById('realm-backpack') || {}).innerText || ''; return { nan: /NaN|undefined|null|Infinity|\[object/.test(t), len: t.length, broken: [...document.querySelectorAll('#realm-backpack img')].filter((i) => i.complete && i.naturalWidth === 0).length }; });
    L.log(cls, { stock: r.stock, bad: r.bad, noEquipCount: r.noEquip.length, noEquip: r.noEquip.slice(0, 5), prices: r.prices, shopNaN: r.shopNaN, rows: r.shopRows, icons: r.icons.join(','), bp, errs: A.errors.length ? A.errors : 0 });
    await A.ctx.close();
  }
  await browser.close();
})();
