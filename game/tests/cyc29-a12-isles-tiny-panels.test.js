// cycle 29 A12: Hearthvale Isles at 200% zoom (195x422, touch, offline). Regression for two layout defects:
//  1 the sea chart row for a locked island ("<island> needs a raft" + "Craft it") put its label in a ~34 px column (one word per line);
//  3 the shared nav (compass) button covered the panel's title ("Sea chart" read "A CHART"): the panel head must clear it.
//  2 the four Pack tabs were 31 px wide (< 44 px target).
// Both rows/tabs must be >= 44 px in each dimension, on screen, and the locked row's label wide enough to read (>= 100 px).
// Page offline: blockDb (0 DB requests, no sockets). Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc29-a12-isles-tiny-panels.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const PAGE = ORIGIN + '/game/games/isles/index.html?test=1&seed=123&isle=meadow&launch=0';
const PROFILE = { v: 1, heroes: [{ id: 'h1', name: 'Fern', cls: 'druid', level: 7, xp: 10, items: [] }], stash: [], fame: 0, mode: 'classic', hall: [] };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 195, height: 422 }, hasTouch: true, isMobile: true });
  const db = await blockDb(ctx);
  await ctx.addInitScript((p) => { try { localStorage.setItem('pixeltown-mm-v1', p); localStorage.setItem('pixeltown-mm-active-v1', JSON.stringify({ v: 1, heroId: 'h1' })); } catch (e) { /* blocked */ } }, JSON.stringify(PROFILE));
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto(PAGE);
  await page.waitForFunction(() => window.__isles && window.__isles.world, null, { timeout: 30000 });
  await page.evaluate(() => { const I = window.__isles; I.god(true); I.clearCreatures(); const d = I.world.dock; I.teleport(d.x, d.y); I.step(0, 0, 0.1); });
  await page.waitForFunction(() => { const b = document.getElementById('btn-sail'); return b && !b.hidden && b.getBoundingClientRect().width > 0; }, null, { timeout: 10000 });
  await page.locator('#btn-sail').tap();
  await page.waitForFunction(() => !document.getElementById('panel').hidden && document.querySelector('#panel .dest-row'), null, { timeout: 10000 });
  const rows = await page.evaluate(() => [...document.querySelectorAll('#panel .dest-row')].map((r) => {
    const d = r.querySelector('.dest').getBoundingClientRect(), c = r.querySelector('.craft-it').getBoundingClientRect();
    return { dw: Math.round(d.width), dh: Math.round(d.height), cw: Math.round(c.width), ch: Math.round(c.height), right: Math.round(Math.max(d.right, c.right)), left: Math.round(Math.min(d.left, c.left)) };
  }));
  check('1 sea chart: at least one locked-island row (dest + Craft it) is listed', rows.length >= 1, JSON.stringify(rows));
  check('1 sea chart: the locked label is >= 100 px wide (not a one-word column) and the Craft it button is >= 44 px both ways',
    rows.every((r) => r.dw >= 100 && r.dh >= 44 && r.cw >= 44 && r.ch >= 44), JSON.stringify(rows));
  check('1 sea chart: the rows stay inside the 195 px screen', rows.every((r) => r.left >= 0 && r.right <= 195), JSON.stringify(rows));
  const head = await page.evaluate(() => { const t = document.getElementById('panel-title').getBoundingClientRect(), n = document.getElementById('mm-nav-btn');
    const nb = n ? n.getBoundingClientRect() : null; const hit = document.elementFromPoint(t.left + 4, t.top + t.height / 2);
    return { title: [t.left, t.top, t.right, t.bottom].map(Math.round), nav: nb && [nb.left, nb.top, nb.right, nb.bottom].map(Math.round), hit: hit && (hit.id || hit.className) }; });
  check('3 sea chart: the panel title is not under the nav button (its left edge is hit-testable as the title)', head.nav && head.hit === 'panel-title' || head.hit === 'panel-head', JSON.stringify(head));
  await page.locator('#panel-close').tap();
  await page.locator('#btn-pack').tap();
  await page.waitForFunction(() => !document.getElementById('pack-tabs').hidden && document.getElementById('pack-tabs').getBoundingClientRect().height > 0, null, { timeout: 10000 });
  const tabs = await page.evaluate(() => [...document.querySelectorAll('#pack-tabs button')].map((b) => { const r = b.getBoundingClientRect(); return { id: b.id, w: Math.round(r.width), h: Math.round(r.height), l: Math.round(r.left), r: Math.round(r.right) }; }));
  check('2 Pack: four tabs, each >= 44 x 44 px and on screen', tabs.length === 4 && tabs.every((t) => t.w >= 44 && t.h >= 44 && t.l >= 0 && t.r <= 195), JSON.stringify(tabs));
  check('page: no console errors or page errors', errs.length === 0, JSON.stringify(errs.slice(0, 3)));
  check('page: 0 database requests, 0 sockets', db.attempts() === 0, JSON.stringify(db.http.slice(0, 2)));
  await browser.close();
  done();
})().catch((e) => { console.error(e); process.exit(1); });
