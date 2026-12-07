// Cycle 29 A9: every Realm panel fits the 195x422 phone (a 390x844 phone at 200% zoom) and the 390x844 / 844x390 / 1280x720 sizes.
//  Found at 195x422: the Menu title "Menu · Adventure" was one unbreakable word, so the card scrolled sideways (196 > 167) and its Close
//  button sat OFF SCREEN (x 166..210 of 195); the Backpack's Gear / Stats / Relics tabs overflowed the card (173 > 167); the Settings sheet's 2-column colour-palette row overflowed (188 > 167).
//  Check per panel (Menu, Shop, Backpack gear / stats / relics, Forge, Kill board, Hero picker, Hero stats, Settings sheet, death card), with a 60-item
//  pack, a 9,999,999 wallet and long hero names: no card scrolls sideways, every visible button lies inside the screen, the Close button
//  (or Resume) is the top-most element at its centre, no page-level horizontal scroll.
//  Offline: blockDb + every WebSocket closed + Town / hub stubbed, db.attempts() === 0.
// Run: python3 -m http.server 8440 &  BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc29-a9-realm-panels-195.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const LS = require('./lib/load-scale');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const URL = ORIGIN + '/game/games/mad-maze/index.html?mode=world&test=1&offline=1&seed=12345';
const hero = (id, cls, level, name) => ({ id, name, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const ITEMS = []; for (let i = 1; i <= 60; i++) ITEMS.push({ n: i, id: i % 2 ? 'sparkwand' : 'arm_robe_cursed', r: i % 5, t: 9, a: 10 + i });
const SAVE = { realm: { shards: 9999999, dust: 9999999, bestWave: 0, kills: 9999999, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items: ITEMS, nextUid: 100, eq: { weapon: 1 } } };
const PROF = { v: 1, heroes: [hero('h1', 'warlock', 20, 'Bartholomew the Magnificent Wanderer'), hero('h2', 'druid', 9, 'Fern'), hero('h3', 'druid', 9, 'Wwwwwwwwwwwwwwwwwwww')], stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null };
const VPS = [{ w: 195, h: 422, touch: true }, { w: 390, h: 844, touch: true }, { w: 844, h: 390, touch: true }, { w: 1280, h: 720, touch: false }];
// [name, code run on the arena, dialog selector, the control that must be top-most at its centre]
const PANELS = [
  ['menu', 'a.setMenu(true)', '#realm-pause', '#realm-menu-close'],
  ['shop', 'a.setShop(true)', '#realm-shop', '#realm-shop-close'],
  ['bp-gear', 'a.setPaused(true)', '#realm-backpack', '#realm-bp-close'],
  ['bp-stats', 'document.querySelector("[data-bp-tab=stats]").click()', '#realm-backpack', '#realm-bp-close'],
  ['bp-relics', 'document.querySelector("[data-bp-tab=relics]").click()', '#realm-backpack', '#realm-bp-close'],
  ['forge', 'a.setPaused(false); a.openForge()', '#realm-backpack', '#realm-bp-close'],
  ['board', 'a.setPaused(false); a.setBoard(true)', '#realm-board', '#realm-board-close'],
  ['hero', 'a.setPaused(false); a.openHeroPanel("pick")', '#realm-hero', null],
  ['herostats', 'a.openHeroPanel("stats")', '#realm-hero', null],
  ['settings', 'a.setPaused(false); window.__mmAccess.open()', '#mm-settings', '#mm-settings-x'], // colour-palette row: 2 columns of 64 px at 195 px, "Deuteranopia" is 98 px
  ['death', 'window.__mmAccess.close(); a.setPaused(false); a._showDeath()', '#realm-death', null]
];
const AUDIT = ([rootSel, closeSel]) => {
  const vw = innerWidth, vh = innerHeight, out = [];
  const root = document.querySelector(rootSel);
  if (!root) return ['no ' + rootSel];
  const hid = (e) => { for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden' || n.hidden || parseFloat(cs.opacity) === 0) return true; } return false; };
  if (hid(root)) return [rootSel + ' is not shown'];
  const nm = (e) => e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + String(e.className).split(/\s+/)[0] + '[' + (e.textContent || '').trim().slice(0, 14) + ']';
  root.querySelectorAll('*').forEach((e) => {
    if (hid(e)) return;
    const cs = getComputedStyle(e);
    if (/auto|scroll/.test(cs.overflowX) && e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1) out.push('sideways scroll ' + nm(e) + ' ' + e.scrollWidth + '>' + e.clientWidth);
    if (e.matches('button,a[href],input,select,[role=tab]') && !e.disabled && e.getBoundingClientRect().width > 0 && !e.closest('details:not([open]) ul')) {
      const r = e.getBoundingClientRect();
      if (r.left < -1 || r.right > vw + 1) out.push('off screen sideways ' + nm(e) + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
    }
  });
  if (closeSel) {
    const c = document.querySelector(closeSel);
    if (!c || hid(c)) out.push('no visible ' + closeSel);
    else { const r = c.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!(t === c || c.contains(t))) out.push(closeSel + ' covered by ' + (t ? nm(t) : 'nothing')); }
  }
  if (document.documentElement.scrollWidth > vw + 1) out.push('page scrolls sideways ' + document.documentElement.scrollWidth);
  return out;
};

(async () => {
  const browser = await chromium.launch();
  for (const vp of VPS) {
    const L = `[${vp.w}x${vp.h}]`;
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, hasTouch: vp.touch, isMobile: vp.touch });
    const db = await blockDb(ctx);
    await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
    await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
    await ctx.routeWebSocket(/.*/, (ws) => ws.close());
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
    await page.evaluate(([prof, save]) => { localStorage.clear(); localStorage.setItem('pixeltown-mm-v1', JSON.stringify(prof)); localStorage.setItem('pixeltown-mm-active-v1', JSON.stringify({ v: 1, heroId: 'h1' })); localStorage.setItem('pixeltown-save-v1', JSON.stringify(save)); }, [PROF, SAVE]);
    await page.goto(URL);
    await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: LS.budget(20000) });
    for (const [name, code, root, close] of PANELS) {
      await page.evaluate((c) => { const a = window.__mm.arena; a.state = 'play'; eval(c); }, code);
      await page.waitForFunction((s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; }, root, { timeout: LS.budget(8000) }).catch(() => {});
      // the hero card stays invisible until its portraits are decoded (aria-busy): wait for it to settle
      await page.waitForFunction((s) => { const e = document.querySelector(s); return !!e && !e.hasAttribute('aria-busy'); }, root, { timeout: LS.budget(8000) }).catch(() => {});
      const r = await page.evaluate(AUDIT, [root, close]);
      check(`${L} ${name}: fits the screen, nothing scrolls sideways, Close reachable`, r.length === 0, r.slice(0, 5).join(' | '));
    }
    // the "relics stay" / "new best tier" toast: a left:50% box used to shrink to half the screen (97 px at 195: one word per line, 252 px tall,
    // starting above the top edge and lying over the Heroes header + Close)
    await page.evaluate(() => { const a = window.__mm.arena; a.setPaused(false); a.openHeroPanel('pick'); a.chaseToast('Wwwwwwwwwwwwwwwwwwww and Fern stay at level 5', '*'); });
    const tr = await page.evaluate(() => { const r = document.getElementById('realm-chase-toast').getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height, vw: innerWidth }; });
    check(`${L} the chase toast keeps its natural width (>= 70% of the room it has) and starts on screen`, tr.t >= 0 && tr.h <= 130 && tr.w >= Math.min(160, tr.vw - 40) * 0.7 && tr.l >= 0 && tr.l + tr.w <= tr.vw + 1, JSON.stringify(tr));
    check(`${L} no page errors; db.attempts() === 0`, errors.length === 0 && db.attempts() === 0, errors.slice(0, 2).join(' | ') + ' attempts=' + db.attempts());
    await ctx.close();
  }
  await browser.close();
  done();
})();
