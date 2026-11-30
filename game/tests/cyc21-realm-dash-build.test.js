// Cycle 21 S: ID-64 dash build B in the real Mad Maze Realm page. A Lv 5 bruiser with realm.build1 = "b" presses Q (a real key press): the Dash goes on
// a 2.7 s cooldown (3.0 s without the key) and the Q ability ring shows it; it still moves the hero (distance unchanged). setBuild1("b") from the default
// writes realm.build1 into the Town save and the next Q starts 2.7 s. An old save (no key) and a reload keep the default / the choice.
// Checked at 1280x720, 390x844 and 195x422 (screenshots with SHOT_DIR). Offline: blockDb + every WebSocket closed, db.attempts() === 0; no page errors.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc21-realm-dash-build.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1';
const SHOT = process.env.SHOT_DIR || '';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (extra) => Object.assign({ shards: 10, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 5, xp: 0, items: [], nextUid: 1, eq: {} }, extra);

async function open(browser, vp, rs) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 500, isMobile: vp.width < 500 });
  const db = await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await page.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, JSON.stringify({ realm: s })); },
    [MM, prof([hero('h-1', 'bruiser', 5)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, rs]);
  await page.goto(MAZE);
  await ready(page);
  return { ctx, page, errors, db };
}
async function ready(page) {
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a.abilityCd[0] = 0; a.keys = {}; a.moveVec = { x: 1, y: 0 }; });
}
// a real Q key press on the focused canvas; returns the cooldown it started and how far the hero moved
async function pressQ(page) {
  await page.evaluate(() => { const a = window.__mm.arena; a.abilityCd[0] = 0; if (!window.__qStart) window.__qStart = { x: a.player.x, y: a.player.y }; a.player.x = window.__qStart.x; a.player.y = window.__qStart.y; /* every dash starts from the same spot: a dash from where the last one ended can run into an obstacle and come up short */ a._q0 = { x: a.player.x, y: a.player.y }; /* cycle 25 flakes: record the cooldown the press SETS (first write above 0) instead of the value left after a 60 ms wall-clock wait: on a loaded box a few long frames counted it down past the window (2.63 < 2.7 read as 'not 2.7') */ const arr = a.abilityCd; let v = 0; window.__cdSet = 0; Object.defineProperty(arr, 0, { configurable: true, enumerable: true, get() { return v; }, set(n) { if (!(v > 0) && n > 0 && !window.__cdSet) window.__cdSet = n; v = n; } }); window.__cdArr = arr; const c = document.querySelector('#realm-canvas-wrap canvas') || document.querySelector('canvas'); if (c && c.focus) c.focus(); });
  await page.keyboard.press('q');
  await page.waitForTimeout(60);
  // the cooldown is read right after the press (it only counts down); the DISTANCE is polled for up to ~1.5 s until the dash has covered 50 px, so a loaded
  // machine that ran few frames in 60 ms does not read a half-finished dash (stamp: 47 px). The assertions are unchanged.
  const cdAt = await page.evaluate(() => { const a = window.__mm.arena; const arr = window.__cdArr; const set = window.__cdSet; const now = arr[0]; Object.defineProperty(arr, 0, { value: now, writable: true, configurable: true, enumerable: true }); return { cd: set || a.abilityCd[0], max: a._abCd(a.abilities ? a.abilities[0] : { id: 'dash', cd: 3 }), b1: a.save.build1 || null }; });
  let moved = 0;
  for (let i = 0; i < 25 && !(moved > 50); i++) { moved = Math.max(moved, await page.evaluate(() => { const a = window.__mm.arena; return Math.hypot(a.player.x - a._q0.x, a.player.y - a._q0.y); })); if (!(moved > 50)) await page.waitForTimeout(60); }
  return { cd: cdAt.cd, max: cdAt.max, moved, b1: cdAt.b1 };
}

(async () => {
  const browser = await chromium.launch();
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 195, height: 422 }]) {
    const tag = `${vp.width}x${vp.height}`;
    // ---- an old save: default Dash ----
    const O = await open(browser, vp, realm({}));
    let q = await pressQ(O.page);
    check(`${tag}: old save (no build1): Q starts the default 3.0 s cooldown and moves the hero`, q.cd > 2.85 && q.cd <= 3 && q.moved > 50 && q.b1 === null, JSON.stringify(q));
    // ---- choose b through the arena API: written to the Town save, the next Q is 2.7 s ----
    const ok = await O.page.evaluate(() => window.__mm.arena.setBuild1('b'));
    const stored = await O.page.evaluate((k) => JSON.parse(localStorage.getItem(k)).realm.build1, SAVE);
    check(`${tag}: setBuild1("b") writes realm.build1 = "b" to the Town save`, ok === true && stored === 'b', JSON.stringify([ok, stored]));
    await O.page.waitForTimeout(150);
    q = await pressQ(O.page);
    check(`${tag}: after choosing b, a real Q press starts a 2.7 s cooldown (distance unchanged)`, q.cd > 2.55 && q.cd <= 2.7 + 1e-9 && q.moved > 50, JSON.stringify(q));
    await O.page.reload(); await ready(O.page);
    q = await pressQ(O.page);
    check(`${tag}: the choice survives a reload (2.7 s)`, q.b1 === 'b' && q.cd > 2.55 && q.cd <= 2.7 + 1e-9, JSON.stringify(q));
    const ring = await O.page.evaluate(() => { const a = window.__mm.arena; a._syncAbilities(); const el = document.querySelector('#realm-abilities .realm-ab'); return el ? { cls: el.className, style: el.getAttribute('style') || '', text: el.textContent } : null; });
    check(`${tag}: the Q button shows it is cooling down`, ring && (/cool|cd|busy/.test(ring.cls) || /--/.test(ring.style) || /\d/.test(ring.text)), JSON.stringify(ring));
    if (SHOT) await O.page.screenshot({ path: `${SHOT}/cyc21-systems-dash-b-${vp.width}.jpg`, quality: 70, type: 'jpeg' });
    check(`${tag}: no horizontal scroll`, await O.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
    check(`${tag}: no page errors`, O.errors.length === 0, O.errors.join(' | '));
    check(`${tag}: no DB traffic (db.attempts() === 0)`, O.db.attempts() === 0, JSON.stringify([O.db.http, O.db.ws]));
    await O.ctx.close();
  }
  await browser.close();
  done();
})().catch((e) => { console.error(e); process.exit(1); });
