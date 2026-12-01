// Cycle 27 (owner: "Make it more explode splash damage"): the Blast perk in the real Realm arena, offline (blockDb + closed WebSockets).
//  - a forged Blast weapon: stats splashR / splashFrac / splashMax = the new blastSpec (r 30 + px, frac >= .5, max 4), an adjacent enemy takes >= +60% over the old
//    Blast (old code: frac .30 -> 3.0 of a 10 hit; new 5.08), the primary never takes splash, one splash per bolt, a neighbour twice as far takes less;
//  - FX budget: 60 splashes in one frame draw <= 24 rings and <= 1 splash number (6 / s), the ring is code-drawn and bigger (r 38 + overshoot);
//  - forge Damage/s (_gearDps) includes the group bonus and equals the stats it is computed from; Damage/s rises with every forge level 2..50 and the enemy
//    HP threat ratio of a Blast-only levelled weapon stays exactly 1 (no HP scaling, bosses untouched);
//  - ?splash=0: no splash and no group bonus (Damage/s back to the single-target number); ?stack=0 still loads.
// Run: BASE=http://localhost:9251/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc27-blast-realm.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (items) => ({ shards: 3000, dust: 3000, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items, nextUid: 100, eq: { weapon: 1 } });
const ITEMS = [{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'blast', v: 8 } }];

async function open(browser, query) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  const db = await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await page.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, JSON.stringify({ realm: s })); localStorage.setItem('mm-aim-assist', '0'); },
    [MM, prof([hero('h-1', 'warlock', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, realm(ITEMS)]);
  errors.length = 0;
  await page.goto(MAZE + (query || ''));
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 15000 });
  await page.evaluate(() => {
    const a = window.__mm.arena; a.state = 'play'; a.setPaused(false);
    a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a.pBullets.forEach((b) => { b.active = false; }); a.drifters.forEach((d) => { d.active = false; });
    a.player.iframes = 1e9; a.player.x = 200; a.player.y = 300; a._calcStats();
    window.__en = (x, y) => { const e = a.spawnEnemy('spiral', x, y); e.hp = e.maxHp = 1000; e.cd = 999; e.flash = 0; return e; };
    window.__clear = () => { a.enemies.forEach((e) => { e.active = false; }); a.pBullets.forEach((b) => { b.active = false; }); a.texts.forEach((t) => { t.active = false; }); };
  });
  return { ctx, page, errors, db };
}
const withLevel = (page, l) => page.evaluate((lv) => { const a = window.__mm.arena; const w = a.save.items.find((x) => x.n === 1); if (lv > 1) w.f.l = lv; else delete w.f.l; a.setHeroWeapon(null); const s = a._calcStats(); return { r: s.splashR, f: s.splashFrac, m: s.splashMax, dps: a._gearDps(s), thr: a._threatR, blast: s.blast }; }, l);

(async () => {
  const browser = await chromium.launch();
  const A = await open(browser, ''); const page = A.page;
  const s1 = await withLevel(page, 1);
  check('stats: the Blast weapon splash is r 38 (30 + 8 px), share >= .5 (old .30), 4 targets (old 3)', s1.r === 38 && s1.f > 0.5 && s1.f < 0.52 && s1.m === 4, JSON.stringify(s1));
  const r = await page.evaluate(() => {
    const a = window.__mm.arena; window.__clear(); a.setHeroWeapon(null);
    const P = window.__en(300, 300), N1 = window.__en(300, 300 + 0), N2 = window.__en(300, 340), F = window.__en(300, 300 + 120);
    N1.x = 310; N1.y = 300;
    const bolt = { x: 300, y: 300, own: 0, dmg: 10 }, sp = a._splashSpec(bolt);
    const spec = sp ? { r: sp.r, frac: sp.frac, inner: sp.inner, edge: sp.edge, max: sp.max } : null;
    a._spFrame = 0; const c0 = (a.splashN || 0), n = a._splashAt(bolt, 300, 300, a.enemies.indexOf(P), 10, sp);
    const hp = (e) => 1000 - e.hp, L = a.lastSplash;
    const out = { spec, n, primary: hp(P), adj: hp(N1), far2: hp(N2), far: hp(F), L: { r: L.r, n: L.n }, events: (a.splashN || 0) - c0 };
    // FX budget: 60 splashes in one frame
    window.__clear(); const E = [window.__en(300, 300), window.__en(310, 300), window.__en(320, 300)]; const rn0 = (a.splashRingN || 0) + (a.splashArtN || 0);
    a._spFrame = 0; a._spTxtT = undefined; a._stT = 100; for (let i = 0; i < 60; i++) a._splashAt({ x: 300, y: 300, own: 0, dmg: 10 }, 300, 300, 0, 10, sp);
    out.fx = { rings: (a.splashRingN || 0) + (a.splashArtN || 0) - rn0, nums: a.texts.filter((t) => t.active && t.color === '#ffb36b').length, ringR: a._spRings ? Math.max(...a._spRings.filter((q) => q.active).map((q) => q.r)) : 0 };
    return out;
  });
  check('adjacent enemy (10 px) takes 5.08 of a 10 hit = +69% over the old Blast (3.0); old code fails here', r.adj > 4.9 && r.adj <= 5.1 && r.adj >= 3.0 * 1.6, JSON.stringify(r));
  check('the primary target takes no splash (never hit twice by one bolt); one event; the 120 px enemy takes none; 40 px takes less than the adjacent', r.primary === 0 && r.events === 1 && r.far === 0 && r.far2 > 0 && r.far2 < r.adj && r.n === 2, JSON.stringify(r));
  check('FX budget: 60 splashes in one frame draw <= 24 rings and <= 1 splash number; the ring radius is the blast radius 38', r.fx.rings <= 24 && r.fx.rings >= 1 && r.fx.nums <= 1 && r.fx.ringR === 38, JSON.stringify(r.fx));
  // one bolt through the real bolt path: a piercing bolt splashes once
  const once = await page.evaluate(() => {
    const a = window.__mm.arena; window.__clear(); a.setHeroWeapon(null); a.stats.pierce = 2;
    const P = window.__en(300, 300), Q = window.__en(330, 300), N = window.__en(300, 318); const c0 = a.splashN || 0;
    const b = a.firePlayerBulletFrom(a.player.x, a.player.y, 0, 10, 0); for (let i = 0; i < 120 && b.active; i++) a._updateBullets(1 / 60);
    return { events: (a.splashN || 0) - c0, hp: [P, Q, N].map((e) => 1000 - e.hp) };
  });
  check('a piercing bolt that crosses two enemies splashes once (b.sq)', once.events === 1, JSON.stringify(once));
  // forge levels: Damage/s rises with each level, splash share rises, threat ratio stays 1
  const rows = []; for (const L of [1, 2, 3, 5, 10, 20, 35, 50]) rows.push(Object.assign({ L }, await withLevel(page, L)));
  check('forge Lv 1..50: Damage/s (single-target x group bonus) and splash share rise at every step, the threat ratio stays exactly 1, the radius reaches 80',
    rows.every((x, i) => i === 0 || (x.dps > rows[i - 1].dps && x.f > rows[i - 1].f && x.r >= rows[i - 1].r)) && rows.every((x) => x.thr === 1) && rows[rows.length - 1].r === 80, JSON.stringify(rows));
  const dp = await page.evaluate(() => { const a = window.__mm.arena; const s = a._calcStats(); const c = a._critCtx(); const base = s.dmg * s.rate * (1 + Math.min(c.critCap, c.crit0 + (s.crit || 0))) * (1 + 0.5 * Math.min(1, s.venom || 0)); const o = { r: s.splashR, frac: s.splashFrac, inner: MMSplash.BLAST.INNER, edge: MMSplash.BLAST.EDGE, max: s.splashMax }; return { dps: a._gearDps(s), base, gain: MMSplash.groupGain(o) }; });
  check('forge Damage/s = single-target proxy x the documented group gain (groupGain of the real stats)', Math.abs(dp.dps - dp.base * dp.gain) < 1e-9 && dp.gain > 1.6, JSON.stringify(dp));
  check('no page errors', A.errors.length === 0, A.errors.join(' | '));
  check('no Firebase attempts', A.db.attempts() === 0);
  await A.ctx.close();
  // ?splash=0: no splash, no group bonus
  const B = await open(browser, '&splash=0');
  const off = await B.page.evaluate(() => { const a = window.__mm.arena; window.__clear(); a.setHeroWeapon(null); const s = a._calcStats(); const c = a._critCtx(); const base = s.dmg * s.rate * (1 + Math.min(c.critCap, c.crit0 + (s.crit || 0))) * (1 + 0.5 * Math.min(1, s.venom || 0)); const sp = a._splashSpec({ x: 0, y: 0, own: 0 }); return { sp, dps: a._gearDps(s), base }; });
  check('?splash=0: no splash spec and Damage/s = the single-target proxy', off.sp === null && Math.abs(off.dps - off.base) < 1e-9, JSON.stringify(off));
  check('?splash=0: no page errors', B.errors.length === 0, B.errors.join(' | '));
  await B.ctx.close();
  const C = await open(browser, '&stack=0');
  check('?stack=0: loads, no page errors', C.errors.length === 0, C.errors.join(' | '));
  await C.ctx.close();
  await browser.close();
  done();
})();
