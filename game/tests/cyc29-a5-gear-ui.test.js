// Cycle 29 A5 (gear UI): (1) a type chip with no pieces of that type says so (the list used to be blank, with no word why);
// (2) the Combine preview says why THIS piece survives (best = rarity, tier, perk levels, worn or not), so the player knows unequipping first changes nothing.
// Offline: blockDb + every WebSocket closed, town/hub stubbed, no chat, no Firebase writes (db.attempts() === 0).
// Run: BASE=http://localhost:8440/game/index.html node game/tests/cyc29-a5-gear-ui.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1&forge=1';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (items, eq) => ({ shards: 100, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items, nextUid: 100, eq, gc: ['combine', 'forge', 'epic'] });

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  const db = await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  const items = [{ n: 11, id: 'heartcharm', r: 0 }, { n: 12, id: 'heartcharm', r: 1 }, { n: 13, id: 'sparkwand', r: 0 }, { n: 14, id: 'quickwand', r: 0 }, { n: 15, id: 'sparkwand', r: 1 }];
  await page.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, s); },
    [MM, prof([hero('h-1', 'bruiser', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, JSON.stringify({ realm: realm(items, { weapon: 13 }) })]);
  await page.goto(MAZE);
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a._calcStats(); a.setPaused(true); });

  // (1) the Ring chip: no ring in the pack
  await page.waitForSelector('.rm-bp26-view [data-bp-type="ring"]', { timeout: 5000 });
  const none0 = await page.evaluate(() => document.querySelectorAll('#realm-bp-list [data-bp-none]').length);
  check('1a. on the All chip no "empty type" line shows', none0 === 0, String(none0));
  await page.click('.rm-bp26-view [data-bp-type="ring"]');
  const ring = await page.evaluate(() => { const n = document.querySelector('#realm-bp-list [data-bp-none]'); const vis = Array.from(document.querySelectorAll('#realm-bp-list li[data-uid]')).filter((l) => !l.hidden).length; return { txt: n ? n.textContent : null, vis }; });
  check('1b. the Ring chip with no ring says so and shows no piece', ring.txt && /No pieces of this type/.test(ring.txt) && ring.vis === 0, JSON.stringify(ring));
  await page.click('.rm-bp26-view [data-bp-type="charm"]');
  const charm = await page.evaluate(() => ({ none: document.querySelectorAll('#realm-bp-list [data-bp-none]').length, vis: Array.from(document.querySelectorAll('#realm-bp-list li[data-uid]')).filter((l) => !l.hidden).length }));
  check('1c. the Charm chip (2 charms) shows them and no empty line', charm.none === 0 && charm.vis === 2, JSON.stringify(charm));
  await page.click('.rm-bp26-view [data-bp-type="all"]');

  // (2) the combine preview of the three weapons names the survivor rule
  const hint = '#realm-bp-list li[data-uid="13"] .rm-cb-hint';
  await page.waitForSelector(hint, { timeout: 5000 });
  await page.click(hint);
  const ba = await page.evaluate(() => { const e = document.querySelector('#realm-bp-list li[data-uid="13"] .rm-cb-ba'); return e ? { t: e.textContent, vis: getComputedStyle(e).display !== 'none', fs: parseFloat(getComputedStyle(e).fontSize) } : null; });
  check('2. the Combine preview says the best piece survives by rarity / tier / perk levels, worn or not (12 px, visible)', ba && ba.vis && ba.fs >= 12 && /Best = highest rarity, tier and perk levels, worn or not/.test(ba.t) && /^Before 3 items: /.test(ba.t), JSON.stringify(ba));
  check('no page errors', errors.length === 0, errors.join(' | '));
  check('no DB traffic (db.attempts() === 0)', db.attempts() === 0);
  await ctx.close(); await browser.close();
  done();
})();
