// Cycle 29 A11 (game modes): the Lantern's Start link carries ?hero=<id>; the Realm page now adopts an owned id as the active hero, so a
// middle-click / new tab / copied link plays the hero that was chosen (before: the previous active hero, because only the click handler stored it).
// Also: a mode switch from the menu (Arena -> Adventure) keeps the chosen hero and the realm save keys.
// Offline: blockDb + every WebSocket closed + Town/hub stubbed; no chat, no Firebase writes. Local mocks only.
// Run: BASE=http://localhost:9311/game/index.html node game/tests/cyc29-a11-modes.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MZ = ORIGIN + '/game/games/mad-maze/index.html';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });

async function open(browser, qs, active) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await page.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, s); },
    [MM, prof([hero('h-a', 'ranger', 5), hero('h-b', 'bruiser', 9)]), ACTIVE, JSON.stringify({ v: 1, heroId: active }),
      SAVE, JSON.stringify({ realm: { level: 3, xp: 4, shards: 123, bestWave: 2, deaths: 0, items: [], nextUid: 1, eq: {} } })]);
  await page.goto(MZ + qs);
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 });
  return { ctx, page, errors };
}
const act = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), ACTIVE);
const shards = (page) => page.evaluate((k) => ((JSON.parse(localStorage.getItem(k) || '{}').realm) || {}).shards, SAVE);

(async () => {
  const browser = await chromium.launch();
  let s = await open(browser, '?test=1&hero=h-b', 'h-a');
  check('?hero=<owned id> makes that hero active', (await act(s.page)).heroId === 'h-b', JSON.stringify(await act(s.page)));
  await s.ctx.close();
  s = await open(browser, '?test=1&hero=nope', 'h-a');
  check('?hero=<unknown id> leaves the active hero alone', (await act(s.page)).heroId === 'h-a');
  await s.ctx.close();
  s = await open(browser, '?test=1&hero=__proto__', 'h-a');
  check('?hero=__proto__ leaves the active hero alone', (await act(s.page)).heroId === 'h-a');
  await s.ctx.close();
  s = await open(browser, '?test=1', 'h-b');
  check('no ?hero: the stored active hero stays', (await act(s.page)).heroId === 'h-b');
  await s.ctx.close();
  s = await open(browser, '?test=1&hero=h-b', 'h-a');
  await s.page.evaluate(() => { const a = window.__mm.arena; a.setPaused(false); a.setMenu(true); });
  await s.page.locator('#realm-modes > summary').click();
  await Promise.all([s.page.waitForURL(/mode=world/, { timeout: 15000 }), s.page.locator('#realm-modes a.rm-mode').first().click()]);
  check('switch Arena -> Adventure: hero and shards survive', (await act(s.page)).heroId === 'h-b' && (await shards(s.page)) === 123, JSON.stringify([await act(s.page), await shards(s.page)]));
  check('switch lands on the Adventure page (no stale ?hero in the link)', !/hero=/.test(s.page.url()), s.page.url());
  check('no page errors', s.errors.length === 0, s.errors.join('|'));
  await s.ctx.close();
  await browser.close();
  done();
})();
