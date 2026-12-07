// Cycle 29 A7 (combat feel): two real defects found by sim.
//  1. The hero's fire rate depended on the frame time. `p.fireCd = 1/rate` threw away the overshoot of the frame the shot landed in, so a stat of
//     7.5 shots/s gave 6.7/s at 60 Hz, 6.0/s at 30 fps and 7.1/s at 120 Hz (old code). Now the overshoot (at most one frame) is carried: every frame
//     rate is within 3% of the stat, and idle time never banks a burst.
//  2. A boss ground slam (world and dungeon) called _hitPlayer straight through the hero's i-frames: a dash (0.4 s) or the 0.5 s after a hit did not
//     protect against a slam that landed, unlike every bolt and the lava. Now a hero with i-frames > 0 takes nothing from the landing slam.
// Offline only: blockDb, closed WebSockets, a stubbed Town / hub, no chat, no DB writes. Own server:
//   BASE=http://localhost:9307/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc29-a7-combat-feel.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html';
const SAVE = { realm: { level: 6, xp: 0, shards: 50, bestWave: 2, items: [{ n: 1, id: 'sparkwand', r: 0 }], nextUid: 2, eq: { weapon: 1 } } };

async function open(browser, url) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await page.evaluate((v) => { localStorage.clear(); localStorage.setItem('pixeltown-save-v1', v); localStorage.setItem('mm-aim-assist', '0'); }, JSON.stringify(SAVE));
  await page.goto(url);
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active && window.__mm.arena.state === 'play', null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.active = false; cancelAnimationFrame(a._raf); a.paused = false; });
  return { ctx, page, errors };
}

(async () => {
  const browser = await chromium.launch();

  // ---- 1. fire rate vs frame time (classic arena, stepped with fixed dt: no wall-clock) ----
  let o = await open(browser, MAZE + '?test=1&offline=1');
  const rate = await o.page.evaluate(() => {
    const a = window.__mm.arena; const p = a.player; a.save.level = 6; a._beginRun(); a._calcStats(); a.state = 'play'; a.nextWaveIn = 1e9;
    const run = (dt, secs, idle) => {
      a.enemies.forEach((e) => { e.active = false; }); p.hp = 1e9; p.iframes = 1e9; p.fireCd = 0; a.mouse.seen = true; a.mouse.down = false; a.mouse.x = 400; a.mouse.y = 100;
      let n = 0; const orig = a.firePlayerBullet.bind(a); a.firePlayerBullet = function () { n++; return orig.apply(a, arguments); };
      for (let i = 0; i < Math.round(idle / dt); i++) { a.pBullets.forEach((b) => { b.active = false; }); a._update(dt); } // idle: the cooldown runs far below 0
      a.mouse.down = true; n = 0; const N = Math.round(secs / dt); let early = 0;
      for (let i = 0; i < N; i++) { a.pBullets.forEach((b) => { b.active = false; }); a._update(dt); if ((i + 1) * dt <= 0.2 + 1e-9) early = n; }
      a.firePlayerBullet = orig; a.mouse.down = false; return { perS: n / secs, early };
    };
    const out = { stat: a.stats.rate };
    [1 / 144, 1 / 120, 1 / 60, 1 / 30, 0.05].forEach((dt) => { out[Math.round(1 / dt)] = run(dt, 20, 3); });
    return out;
  });
  const within = (v) => Math.abs(v - rate.stat) / rate.stat <= 0.03;
  check('fire rate: the real shots/s equal the stat (+-3%) at 144, 120, 60, 30 and 20 fps (old code: 6.7 at 60, 6.0 at 30)',
    [144, 120, 60, 30, 20].every((k) => within(rate[k].perS)), JSON.stringify(rate));
  check('fire rate: after 3 s idle the first 0.2 s hold at most 2 shots (the carry never banks a burst)', [144, 120, 60, 30, 20].every((k) => rate[k].early <= 2), JSON.stringify(rate));
  check('fire rate: no console errors', o.errors.length === 0, o.errors.join(' | '));
  await o.ctx.close();

  // ---- 2. a landing slam respects i-frames (world boss tier 3, phase 2) ----
  o = await open(browser, MAZE + '?mode=world&test=1&seed=12345');
  const slam = await o.page.evaluate(() => {
    const a = window.__mm.arena; const p = a.player;
    const trial = (iframes) => {
      a.enemies.forEach((q) => { q.active = false; }); a.eBullets.forEach((b) => { b.active = false; });
      const e = a.spawnEnemy('boss', p.x + 300, p.y); e.bossTier = 3; e.dmgMul = 1.5; e.hp = e.maxHp = 1e7; e.cd = 99; e.cd2 = 99; e._sl = null; e.phase = 2; e.invuln = 0; e.spdMul = 0; e.ax = e.x; e.ay = e.y;
      a._camStep && a._camStep(-1);
      let hits = 0; const hp0 = a._hitPlayer; a._hitPlayer = function () { hits++; };
      const wins0 = window.__mm.world.slam.winds();
      for (let i = 0; i < 60 * 14; i++) { a.enemies.forEach((q) => { if (q !== e && q.active) q.active = false; }); a.eBullets.forEach((b) => { b.active = false; }); p.x = e.x + 20; p.y = e.y; p.iframes = iframes; a._update(1 / 60); }
      a._hitPlayer = hp0; e.active = false; return { hits, winds: window.__mm.world.slam.winds() - wins0 };
    };
    return { guarded: trial(1e9), open: trial(0) };
  });
  check('slam: with i-frames up the landing slam hits 0 times (it landed: winds >= 1)', slam.guarded.winds >= 1 && slam.guarded.hits === 0, JSON.stringify(slam));
  check('slam: the same fight without i-frames is hit by every landed slam (the guard is the i-frames, not a dead slam)', slam.open.winds >= 1 && slam.open.hits >= 1, JSON.stringify(slam));
  check('slam: no console errors', o.errors.length === 0, o.errors.join(' | '));
  await o.ctx.close();

  await browser.close();
  done();
})();
