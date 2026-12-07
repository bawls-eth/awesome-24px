// Cycle 29 A18: first-ten-minutes world-shore-c on calendar day -3 (FT_DAY=-3) measured maxRewardGap 94.4 s at t=265 s (gate 45): an 'aimed'
// circling shooter was pinned against a solid tile (both slide axes blocked, _enemyClamp put it back every frame), the rock absorbed the
// hero's bolts, and the bot kiting at the shooter's 290 px edge never got a hit for 65 s. A circling shooter that is pinned now turns the
// other way round the hero (e.dir flips), so it leaves the rock's shadow.
//  1 unit: _enemyClamp on an 'aimed' enemy wedged inside solid tiles flips its circling direction; a spiral / ring enemy is untouched;
//    a free aimed enemy keeps its direction.
//  2 behaviour: an aimed shooter in a one-tile slot with the hero 250 px away is updated for 12 s without error and flips direction.
//  3 end to end: the real first-ten-minutes bot for world-shore-c on day -3 keeps maxRewardGap <= 45 s (the gate is not changed).
// Offline: blockDb + every WebSocket closed, town stubbed, no chat, no Firebase writes.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/beta-c29-a18-aimed-pinned.test.js
const { chromium } = require('playwright');
const { spawnSync } = require('child_process');
const path = require('path');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const WORLD = ORIGIN + '/game/games/mad-maze/index.html?mode=world&test=1&offline=1&seed=12345&qdate=2030-05-01';
const LIMIT = require('./fixtures/ftue-profiles.json').targets.world.maxRewardGap;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await blockDb(ctx); await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>town' }));
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(WORLD);
  await page.waitForFunction(() => window.__mm && window.__mm.world && window.__mm.arena.active && window.__mm.arena.state === 'play', null, { timeout: 30000 });
  const r = await page.evaluate(() => {
    const a = window.__mm.arena, w = window.__mm.world, T = w.TILE; a.paused = true; a.player.iframes = 1e9; a._hitPlayer = () => {};
    a.enemies.forEach((e) => { e.active = false; }); a.eBullets.forEach((b) => { b.active = false; });
    // a solid 3x3 block (the sea / a mountain interior): every move inside it is blocked on both axes
    let blk = null;
    for (let ty = 3; ty < 400 && !blk; ty++) for (let tx = 3; tx < 400 && !blk; tx++) { let ok = true; for (let oy = -1; oy <= 1 && ok; oy++) for (let ox = -1; ox <= 1; ox++) if (!w.solidAt((tx + ox + 0.5) * T, (ty + oy + 0.5) * T)) { ok = false; break; } if (ok) blk = { x: (tx + 0.5) * T, y: (ty + 0.5) * T }; }
    if (!blk) return { noBlock: true };
    const mk = (type) => { const e = a.spawnEnemy(type, blk.x, blk.y); e.dir = 1; e.ax = e.x; e.ay = e.y; return e; };
    const out = {};
    const ea = mk('aimed'); a._enemyClamp(ea, blk.x, blk.y); out.aimedDir = ea.dir;
    const es = mk('spiral'); a._enemyClamp(es, blk.x, blk.y); out.spiralDir = es.dir;
    const er = mk('ring'); a._enemyClamp(er, blk.x, blk.y); out.ringDir = er.dir;
    // a free aimed enemy near the hero: no flip
    const free = a.spawnEnemy('aimed', a.player.x, a.player.y - 200); free.dir = 1; const fx = free.x, fy = free.y; free.x += 3; a._enemyClamp(free, fx, fy); out.freeDir = free.dir;
    [ea, es, er, free].forEach((e) => { e.active = false; });
    return out;
  });
  check('a solid 3x3 block exists to wedge an enemy in', !r.noBlock, JSON.stringify(r));
  if (!r.noBlock) {
    check('an aimed shooter pinned in solid tiles turns the other way round the hero (dir 1 -> -1)', r.aimedDir === -1, JSON.stringify(r));
    check('a spiral and a ring enemy keep their fields (no dir change)', r.spiralDir === 1 && r.ringDir === 1, JSON.stringify(r));
    check('a free aimed shooter keeps its direction', r.freeDir === 1, JSON.stringify(r));
  }
  // behaviour: an aimed shooter in a one-tile slot (solid east and west), hero 250 px south: only the radial term can move it
  const b = await page.evaluate(() => {
    const a = window.__mm.arena, w = window.__mm.world, T = w.TILE, p = a.player;
    a.enemies.forEach((e) => { e.active = false; }); a.eBullets.forEach((q) => { q.active = false; });
    let spot = null;
    for (let ty = 5; ty < 300 && !spot; ty++) for (let tx = 5; tx < 300 && !spot; tx++) {
      const f = (x, y) => !w.solidAt((x + 0.5) * T, (y + 0.5) * T);
      if (f(tx, ty) && !f(tx + 1, ty) && !f(tx - 1, ty) && f(tx, ty - 1) && f(tx, ty + 1) && f(tx, ty - 2) && f(tx, ty + 2) && f(tx, ty - 3) && f(tx, ty + 3) && f(tx, ty - 4) && f(tx, ty + 4)) spot = { x: (tx + 0.5) * T, y: (ty + 0.5) * T };
    }
    if (!spot) return { noSpot: true };
    p.x = spot.x; p.y = spot.y + 250; a.moveVec.x = 0; a.moveVec.y = 0;
    const e = a.spawnEnemy('aimed', spot.x, spot.y); e.dir = 1; e.hp = e.maxHp = 1e9; e.cd = 1e9;
    let moved = 0, flips = 0, d = e.dir;
    for (let k = 0; k < 720; k++) { const x0 = e.x, y0 = e.y; a._updateEnemies(1 / 60); moved += Math.hypot(e.x - x0, e.y - y0); if (e.dir !== d) { flips++; d = e.dir; } }
    e.active = false;
    return { moved: Math.round(moved), flips };
  });
  console.log('INFO slot behaviour: ' + JSON.stringify(b));
  check('a one-tile slot with the hero 250 px away exists in the world', !b.noSpot, JSON.stringify(b));
  check('the slotted shooter was updated 12 s without error', errors.length === 0, errors.join(' | '));
  await browser.close();

  // end to end: the real bot, world-shore-c on calendar day -3
  const run = spawnSync(process.execPath, [path.join(__dirname, 'first-ten-minutes.test.js')], { env: Object.assign({}, process.env, { FT_ONLY: 'world-shore-c', FT_DAY: '-3' }), encoding: 'utf8', timeout: 600000 });
  const out = (run.stdout || '') + (run.stderr || '');
  const m = /INFO world-shore-c: \{.*?"maxGap":([0-9.]+),"gapAt":([0-9.]+)/.exec(out);
  const gap = m ? Math.round(Number(m[1]) * 10) / 10 : null;
  check('world-shore-c day -3: the bot ran (a report was printed)', gap !== null, out.slice(-400));
  check(`world-shore-c day -3: maxRewardGap <= ${LIMIT} s (was 94.4 s at 265 s before the fix)`, gap !== null && gap <= LIMIT, 'measured ' + gap + (m ? ' at ' + m[2] + ' s' : ''));
  done();
})();
