// Cycle 29 A4: a new player on a 195x422 phone. The portal prompt ("Enter Warren dungeon") was forced onto one line (inline nowrap) 220 px wide
// on a 195 px screen (clipped on both sides), and the unlock toast ("Unlocked: Keen Eye ...") shrank to half the screen and stacked its text one
// letter per line (252 px tall, over the HUD). Both must now fit the screen. Also checks the 390x844 phone keeps both inside the screen.
// Offline: blockDb + every WebSocket closed, Town/hub stubbed, no Firebase writes.
// Run: BASE=http://localhost:8440/game/index.html node game/tests/cyc29-a4-narrow-phone.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1&mode=world&heropick=1&seed=12345&build1card=0'; /* the Dash card (a dialog) would hold the toast out of sight */

(async () => {
  const browser = await chromium.launch();
  for (const vp of [{ width: 195, height: 422 }, { width: 390, height: 844 }]) {
    const tag = vp.width + 'px: ';
    const ctx = await browser.newContext({ viewport: vp, hasTouch: true, isMobile: true });
    const db = await blockDb(ctx);
    await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
    await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
    await ctx.routeWebSocket(/.*/, (ws) => ws.close());
    const p = await ctx.newPage(); const errors = [];
    p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    await p.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
    await p.evaluate(() => localStorage.clear());
    await p.goto(MAZE);
    await p.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 });
    await p.tap('button:has-text("Thicket Ranger")');
    await p.waitForFunction(() => window.__mm.arena.heroClass() === 'ranger', null, { timeout: 25000 });
    // the unlock toast (Lv 5 unlocks a passive)
    await p.evaluate(() => { const a = window.__mm.arena; a.enemies.forEach((e) => { e.active = false; }); let g = 0; while (a.save.level < 5 && g++ < 999) a._gainXp(20); });
    await p.waitForFunction(() => { const e = document.getElementById('mm-unlock-toast'); return e && e.getClientRects().length > 0 && !e.classList.contains('hidden'); }, null, { timeout: 25000 });
    const t = await p.evaluate(() => { const r = document.getElementById('mm-unlock-toast').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, vw: innerWidth }; });
    check(tag + 'the unlock toast is inside the screen sideways', t.x >= 0 && t.x + t.w <= t.vw + 0.5, JSON.stringify(t));
    check(tag + 'the unlock toast is wide enough to read (>= 150 px, or >= 60% of the screen) and not a one-letter column (height < 40% of the screen)', t.w >= Math.min(150, t.vw * 0.6) && t.h < vp.height * 0.4, JSON.stringify(t));
    await p.evaluate(() => document.getElementById('mm-unlock-toast-x').click());
    // the portal prompt
    await p.evaluate(() => { const w = window.__mm.world, a = window.__mm.arena; const q = w.portals()[0]; a.player.x = q.x; a.player.y = q.y + 20; a.enemies.forEach((e) => { e.active = false; }); });
    await p.waitForFunction(() => { const e = document.getElementById('rw-portal'); return e && !e.classList.contains('hidden'); }, null, { timeout: 25000 });
    const b = await p.evaluate(() => { const e = document.getElementById('rw-portal'); const r = e.getBoundingClientRect(); return { x: r.x, r: r.right, w: r.width, h: r.height, sw: e.scrollWidth, cw: e.clientWidth, vw: innerWidth }; });
    check(tag + 'the portal prompt is fully inside the screen sideways and its text is not clipped', b.x >= 0 && b.r <= b.vw + 0.5 && b.sw <= b.cw + 1 && b.h >= 44, JSON.stringify(b));
    // a long banner (the dungeon fall line) must not be a half-width one-word-per-line column
    await p.evaluate(() => window.__mm.arena._showBanner('You fell in the Warren…  no 💎 lost — no cache this time (3 kills or a minute alive earns one)  ·  0 kills, +0 💎 this run', 30));
    const bn = await p.evaluate(() => { const e = document.getElementById('realm-banner'); e.getAnimations().forEach((a) => a.finish()); const r = e.getBoundingClientRect(); return { x: r.x, r: r.right, w: r.width, h: r.height, vw: innerWidth }; });
    check(tag + 'a long banner is inside the screen and at least 60% of its width (not a half-width column)', bn.x >= 0 && bn.r <= bn.vw + 0.5 && bn.w >= bn.vw * 0.6, JSON.stringify(bn));
    check(tag + 'no page errors', errors.length === 0, errors.join(' | '));
    check(tag + 'no database attempts', db.attempts() === 0, String(db.attempts()));
    await ctx.close();
  }
  await browser.close();
  done();
})().catch((e) => { console.error(e); process.exit(1); });
