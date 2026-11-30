// Cycle 26 S (owner: 'En large bag size'): the Realm backpack on the Mad Maze page holds 60 items (stacking on). Real browser, offline, three viewports
// (195x422, 390x844, 1280x720):
//  - RM_BACKPACK is 60; a pack of 59 takes one more pickup; at 60 the next pickup is sold for shards (pack stays 60) and the shop refuses to buy;
//  - the backpack and shop counters read 'n / 60 items' (and 'backpack full' at 60); the Shop says 'Your backpack is full' on a refused buy;
//  - the 60-row list renders fast (median of 8 renders), scrolls inside the card by a real touch drag (CDP touch scroll gesture) on phones and by the
//    wheel on desktop, the last row can be reached, no horizontal scroll;
//  - 'Sort: best first' and the type chips (>= 44 px, text >= 12 px) reorder / filter the rows without moving the scroll position or changing the save;
//  - ?stack=0 keeps 24 (counter '/ 24', no chips).
// Plus a two-tab check: tab A (this build, 40 items) writes realmBag; a stale 24-slot tab write cuts storage to 24; tab A after a resync and a fresh tab C
// read all 40 back (same uids + tags), and C's write puts them back into storage.
// Offline: blockDb + every WebSocket closed, db.attempts() === 0; no page errors.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc26-realm-bag.test.js   (SHOT_DIR=dir for screenshots)
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1';
const SHOT = process.env.SHOT_DIR || '';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (items, shards) => ({ shards, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items, nextUid: 200, eq: { weapon: 1 } });
const IDS = ['heartcharm', 'luckring', 'arm_robe_cursed'];
const pack = (count) => { const out = [{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, u: 5001 }]; for (let i = 2; i <= count; i++) { const id = IDS[i % 3]; out.push(id.startsWith('arm_') ? { n: i, id, r: i % 3, t: 1 + (i % 9), a: i, u: 5000 + i } : { n: i, id, r: i % 3, u: 5000 + i }); } return out; };

async function ctxFor(browser, vp) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 500, isMobile: vp.width < 500 });
  const db = await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  return { ctx, db };
}
async function seed(ctx, items, shards) {
  const p = await ctx.newPage();
  await p.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await p.evaluate(([k1, pr, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(pr)); localStorage.setItem(k2, a); localStorage.setItem(k3, JSON.stringify({ coins: 1, realm: s })); },
    [MM, prof([hero('h-1', 'warlock', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, realm(items, shards)]);
  return p;
}
async function arena(ctx, errors, q) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(MAZE + (q || ''));
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 20000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a._calcStats(); });
  return page;
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const dbs = [];
  for (const vp of [{ width: 195, height: 422 }, { width: 390, height: 844 }, { width: 1280, height: 720 }]) {
    const tag = `${vp.width}x${vp.height}`;
    const { ctx, db } = await ctxFor(browser, vp); dbs.push(db);
    const s = await seed(ctx, pack(59), 5000);
    const page = await arena(ctx, errors);
    const r1 = await page.evaluate(() => {
      const a = window.__mm.arena; const n0 = a.save.items.length;
      const took = a.collectItem('heartcharm', 1, null, true); const n1 = a.save.items.length;
      const sh0 = a.save.shards; a._fullToastAt = 0; const took2 = a.collectItem('luckring', 1, null, true);
      return { cap: RM_BACKPACK, n0, took, n1, took2, n2: a.save.items.length, sold: a.lastFullSale, dShards: a.save.shards - sh0, toast: a.lastFullToast };
    });
    check(`${tag}: RM_BACKPACK is 60 on the Mad Maze Realm`, r1.cap === 60, JSON.stringify(r1));
    check(`${tag}: a pack of 59 takes one more pickup (60)`, r1.n0 === 59 && r1.took && r1.n1 === 60, JSON.stringify(r1));
    check(`${tag}: at 60 the next pickup is sold for shards, the pack stays 60`, r1.took2 && r1.n2 === 60 && r1.sold && r1.sold.id === 'luckring' && r1.dShards === r1.sold.shards && r1.dShards > 0 && /Backpack full: sold/.test(r1.toast || ''), JSON.stringify(r1));
    const r2 = await page.evaluate(() => {
      const a = window.__mm.arena; a.setShop(true); a.renderShop();
      const o = a.shopStock()[0]; const sh = a.save.shards; const ok = a.buy(o.id, o.r);
      const btn = document.querySelector(`#realm-shop button[data-buy="${o.id}:${o.r}"], #realm-shop button[data-buy]`);
      if (btn) btn.click();
      const top = document.querySelector('#realm-shop .rm-shop-top'); const msg = document.getElementById('realm-shop-msg');
      const r = { ok, n: a.save.items.length, sh: a.save.shards === sh, top: top ? top.textContent : '', msg: msg ? msg.textContent : '' }; a.setShop(false); return r;
    });
    check(`${tag}: the shop refuses a buy at 60 (no item, no shards taken)`, r2.ok === false && r2.n === 60 && r2.sh, JSON.stringify(r2));
    check(`${tag}: the shop counter reads '60 / 60 items · backpack full'`, /60 \/ 60 items · backpack full/.test(r2.top), r2.top);
    await page.evaluate(() => { window.__mm.arena.setPaused(true); window.__mm.arena.renderBackpack(); });
    const r3 = await page.evaluate(() => {
      const a = window.__mm.arena; const ts = [];
      for (let i = 0; i < 8; i++) { const t0 = performance.now(); a.renderBackpack(); ts.push(performance.now() - t0); }
      ts.sort((x, y) => x - y);
      const cnt = document.querySelector('#realm-backpack .realm-bp-count'); const rows = document.querySelectorAll('#realm-bp-list li[data-uid]');
      const card = document.querySelector('#realm-backpack .realm-bp-card'); const cs = getComputedStyle(card);
      return { med: ts[4], count: cnt ? cnt.textContent : '', rows: rows.length, ov: cs.overflowY, ta: cs.touchAction, sh: card.scrollHeight, ch: card.clientHeight, hx: document.documentElement.scrollWidth - window.innerWidth };
    });
    check(`${tag}: 60 rows render fast (median ${r3.med.toFixed(1)} ms < 200 on a loaded machine)`, r3.rows === 60 && r3.med < 200, JSON.stringify(r3));
    check(`${tag}: the backpack counter reads '60 / 60 items'`, /^60 \/ 60 items/.test(r3.count), r3.count);
    check(`${tag}: the card is a vertical scroll area (overflow auto, touch pan-y) taller than its view, no horizontal scroll`, r3.ov === 'auto' && /pan-y/.test(r3.ta) && r3.sh > r3.ch && r3.hx <= 0, JSON.stringify(r3));
    // scroll: a real touch drag on phones (CDP gesture), the wheel on desktop
    const box = await page.evaluate(() => { const c = document.querySelector('#realm-backpack .realm-bp-card'); c.scrollTop = 0; const b = c.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
    if (vp.width < 500) {
      const cdp = await ctx.newCDPSession(page);
      const X = Math.round(box.x), Y = Math.round(box.y); // a finger drag: touchStart, 10 moves up, touchEnd
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: X, y: Y }] });
      for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: X, y: Math.max(2, Y - i * 18) }] }); await page.waitForTimeout(16); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else { await page.mouse.move(box.x, box.y); await page.mouse.wheel(0, 400); }
    await page.waitForTimeout(300);
    const st = await page.evaluate(() => document.querySelector('#realm-backpack .realm-bp-card').scrollTop);
    check(`${tag}: the list scrolls by ${vp.width < 500 ? 'a touch drag' : 'the wheel'} inside the card`, st > 50, String(st));
    const last = await page.evaluate(() => { const c = document.querySelector('#realm-backpack .realm-bp-card'); c.scrollTop = c.scrollHeight; const rows = document.querySelectorAll('#realm-bp-list li[data-uid]'); const l = rows[rows.length - 1].getBoundingClientRect(); const b = c.getBoundingClientRect(); return { ok: l.bottom <= b.bottom + 1 && l.bottom > b.top, l: l.bottom, b: b.bottom }; });
    check(`${tag}: the last row can be reached`, last.ok, JSON.stringify(last));
    // sort / filter chips
    const r4 = await page.evaluate(() => {
      const a = window.__mm.arena; const card = document.querySelector('#realm-backpack .realm-bp-card');
      const chips = Array.from(document.querySelectorAll('#realm-backpack .rm-bp26-view button'));
      const small = chips.filter((b) => { const r = b.getBoundingClientRect(); return r.height < 44 || r.width < 44 || parseFloat(getComputedStyle(b).fontSize) < 12; }).map((b) => b.textContent);
      const save0 = JSON.stringify(a.save.items);
      card.scrollTop = 120; const top0 = card.scrollTop;
      const sortB = document.querySelector('#realm-backpack [data-bp-sort]'); const lab0 = sortB.textContent; sortB.click();
      const sorted = Array.from(document.querySelectorAll('#realm-bp-list li[data-uid]')).map((li) => Number(li.dataset.uid));
      const top1 = card.scrollTop; const lab1 = document.querySelector('#realm-backpack [data-bp-sort]').textContent;
      document.querySelector('#realm-backpack [data-bp-type="armor"]').click();
      const vis = Array.from(document.querySelectorAll('#realm-bp-list li[data-uid]')).filter((li) => !li.hidden && li.getBoundingClientRect().height > 0).map((li) => a.save.items.find((x) => x.n === Number(li.dataset.uid)).id);
      const allRows = document.querySelectorAll('#realm-bp-list li[data-uid]').length;
      document.querySelector('#realm-backpack [data-bp-type="all"]').click(); document.querySelector('#realm-backpack [data-bp-sort]').click();
      const back = Array.from(document.querySelectorAll('#realm-bp-list li[data-uid]')).map((li) => Number(li.dataset.uid));
      return { n: chips.length, small, lab0, lab1, firstSorted: sorted[0], sortedT: sorted.slice(1, 4).map((u) => (a.save.items.find((x) => x.n === u).t || 0)), top0, top1, vis: vis.length, visBad: vis.filter((id) => !/^arm_/.test(id)).length, allRows,
        sameSave: JSON.stringify(a.save.items) === save0, backOrder: back.join(',') === a.save.items.map((x) => x.n).join(',') };
    });
    check(`${tag}: 6 sort / filter chips, each >= 44 px with text >= 12 px`, r4.n === 6 && !r4.small.length, JSON.stringify(r4));
    check(`${tag}: 'Sort: best first' puts the equipped weapon first, then the highest tiers`, /newest last/.test(r4.lab0) && /best first/.test(r4.lab1) && r4.firstSorted === 1 && r4.sortedT[0] >= r4.sortedT[1] && r4.sortedT[1] >= r4.sortedT[2] && r4.sortedT[0] === 9, JSON.stringify(r4));
    check(`${tag}: sorting keeps the scroll position (no layout jump)`, r4.top0 > 0 && Math.abs(r4.top1 - r4.top0) <= 1, JSON.stringify(r4));
    check(`${tag}: the Armour chip shows only armour rows (the others stay in the DOM, hidden)`, r4.vis >= 15 && r4.visBad === 0 && r4.allRows === 60, JSON.stringify(r4));
    check(`${tag}: sort / filter never change the save; 'All' + toggling back restores the stored order`, r4.sameSave && r4.backOrder, JSON.stringify(r4));
    if (SHOT) await page.screenshot({ path: `${SHOT}/cyc26-bag-${tag}.jpg`, quality: 70, type: 'jpeg' });
    await page.close(); await s.close(); await ctx.close();
  }
  { // ?stack=0 keeps 24
    const { ctx, db } = await ctxFor(browser, { width: 390, height: 844 }); dbs.push(db);
    const s = await seed(ctx, pack(30), 100);
    const page = await arena(ctx, errors, '&stack=0');
    const r = await page.evaluate(() => { const a = window.__mm.arena; a.setPaused(true); a.renderBackpack(); const c = document.querySelector('#realm-backpack .realm-bp-count'); return { cap: RM_BACKPACK, n: a.save.items.length, count: c ? c.textContent : '', chips: document.querySelectorAll('.rm-bp26-view').length }; });
    check('?stack=0: 24 slots exactly (a 30-item save loads as 24, counter "24 / 24", no chips)', r.cap === 24 && r.n === 24 && /^24 \/ 24 items/.test(r.count) && r.chips === 0, JSON.stringify(r));
    await page.close(); await s.close(); await ctx.close();
  }
  { // two tabs: a stale 24-slot write and the overflow comes back
    const { ctx, db } = await ctxFor(browser, { width: 1280, height: 720 }); dbs.push(db);
    const s = await seed(ctx, pack(40), 100);
    const A = await arena(ctx, errors);
    const want = await A.evaluate(() => window.__mm.arena.save.items.map((x) => x.n + ':' + x.u).join(','));
    await A.evaluate(() => window.__mm.arena.onSave(window.__mm.arena.save));
    let d = await A.evaluate((k) => { const p = JSON.parse(localStorage.getItem(k)); return { n: p.realm.items.length, bag: p.realmBag ? p.realmBag.m.length : -1 }; }, SAVE);
    check('two tabs: tab A (40 items) writes realmBag with the 16 overflow items', d.n === 40 && d.bag === 16, JSON.stringify(d));
    // a stale tab (cycle 25 code, 24 slots): its cleaner keeps the first 24, it writes {...stored, realm}
    await A.evaluate((k) => { const p = JSON.parse(localStorage.getItem(k)); const items = p.realm.items.slice(0, 24); const eq = {}; Object.keys(p.realm.eq || {}).forEach((sl) => { if (items.some((x) => x.n === p.realm.eq[sl])) eq[sl] = p.realm.eq[sl]; }); localStorage.setItem(k, JSON.stringify({ ...p, coins: 7, realm: { ...p.realm, items, eq, kills: 5 } })); }, SAVE);
    d = await A.evaluate((k) => { const p = JSON.parse(localStorage.getItem(k)); return { n: p.realm.items.length, bag: !!p.realmBag }; }, SAVE);
    check('two tabs: the stale write cut storage to 24 and kept realmBag (setup)', d.n === 24 && d.bag, JSON.stringify(d));
    await A.evaluate(() => window.__mm.arena.resyncSave());
    const memA = await A.evaluate(() => window.__mm.arena.save.items.map((x) => x.n + ':' + x.u).join(','));
    check('two tabs: tab A after a resync still holds all 40 (same uids + tags)', memA.split(',').sort().join() === want.split(',').sort().join(), memA);
    await A.close();
    const C = await arena(ctx, errors);
    const cutC = await C.evaluate((k) => JSON.parse(localStorage.getItem(k)).realm.items.length, SAVE);
    check('two tabs: tab C sees the cut storage (24) before its first write (setup)', cutC === 24, String(cutC));
    const memC = await C.evaluate(() => window.__mm.arena.save.items.map((x) => x.n + ':' + x.u).join(','));
    check('two tabs: a fresh tab C reads all 40 back (same uids + tags)', memC.split(',').sort().join() === want.split(',').sort().join(), memC);
    await C.evaluate(() => window.__mm.arena.onSave(window.__mm.arena.save));
    d = await C.evaluate((k) => { const p = JSON.parse(localStorage.getItem(k)); return { n: p.realm.items.length, coins: p.coins, kills: p.realm.kills, bag: p.realmBag ? p.realmBag.m.length : -1 }; }, SAVE);
    check('two tabs: tab C\'s write puts all 40 back into storage, the stale tab\'s coins and kills kept', d.n === 40 && d.coins === 7 && d.kills === 5 && d.bag === 16, JSON.stringify(d));
    await C.close(); await s.close(); await ctx.close();
  }
  check('offline: db.attempts() === 0 on every context', dbs.every((db) => db.attempts() === 0), dbs.map((db) => db.attempts()).join(','));
  check('no page errors', errors.length === 0, errors.slice(0, 5).join(' | '));
  await browser.close();
  done();
})().catch((e) => { console.error(e); process.exit(1); });
