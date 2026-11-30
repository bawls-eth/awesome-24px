// cyc25 L (owner: "hit box smaller than enemy often", follow-up of cycle 16). Offline, real bolts (I.fire + I.step), 0 DB requests.
//  1 ice (frost dragon, code-baked, no strip): its measured art box is x -64..64, top 115 px above the feet; the old circle (48 px at
//    feet - 36) ends at feet - 84. A bolt level with its head (feet - 100) now damages it; one above the drawn top (feet - 135) does not.
//  2 mars (red titan, code-baked): box top 106; a bolt at feet - 98 damages it, one at feet - 130 does not.
//  3 an Isles creature with a strip (glacier shellback): old circle c.rad + 5 at feet - 8 ends ~31 px above the feet, the strip body
//    ~50 px; a bolt at feet - 42 now hits it, one at feet - 70 does not.
//  4 ?hitdbg=1 overlay: off by default (nothing drawn), on draws the circles (Isles and the Realm page); the Realm hurt circle stays 15.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc25-hitbox.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const PAGE = ORIGIN + '/game/games/isles/index.html';
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1';
const TOWN = '{"realm":{"level":3},"name":"Bo"}';
const all = [];

async function open(browser, url) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const db = await blockDb(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript((s) => { localStorage.clear(); localStorage.setItem('pixeltown-save-v1', s); }, TOWN);
  await page.goto(url);
  const o = { ctx, page, errors, db }; all.push(o); return o;
}
const isle = async (browser, id, q) => { const o = await open(browser, PAGE + '?test=1&seed=7&isle=' + id + (q || '')); await o.page.waitForFunction(() => window.__isles && window.__isles.world, null, { timeout: 20000 }); await o.page.waitForTimeout(1500); return o; };

// one level bolt from 90 px to the side of the boss at height (feet + dyFeet); returns the boss damage
const SHOOT = (I, dyFeet) => {
  I.pause(true); I.god(true); I.clearCreatures();
  if (!I.boss().st) I.bossSpawn();
  const site = I.boss().site;
  I.place(site.px + 90, site.py + dyFeet + 6);
  I.step(0, 0, 1 / 60); I.render(); const bb = I.boss(); I.place(bb.x + 90, bb.y + dyFeet + 6);
  const b0 = I.boss(); const h = I.hero(); const hp0 = b0.hp; const sh = I.hitShapes().boss;
  const fired = I.fire(b0.x - h.x, 0);
  for (let k = 0; k < 24; k++) I.step(0, 0, 1 / 60);
  return { id: b0.id, fired, dmg: hp0 - I.boss().hp, box: sh && sh.box, strip: sh && sh.strip };
};
// a spawned creature, a level bolt from 70 px to its side at (feet + dyFeet)
const SHOOT_C = (I, sp, dyFeet) => {
  I.pause(true); I.god(true); I.clearCreatures();
  const h0 = I.hero(); const T = 32; const tx = Math.floor(h0.x / T) + 3, ty = Math.floor(h0.y / T);
  const uid = I.spawn(sp, tx, ty); if (uid === null) return { err: 'spawn' };
  const c0 = I.creatures().find((c) => c.uid === uid);
  I.place(c0.x + 70, c0.y + dyFeet + 6); I.render();
  const c = I.creatures().find((q) => q.uid === uid); const h = I.hero(); const hp0 = c.hp;
  const sh = I.hitShapes().creatures.find((q) => q.uid === uid);
  const fired = I.fire(c.x - h.x, 0);
  for (let k = 0; k < 20; k++) I.step(0, 0, 1 / 60);
  const c1 = I.creatures().find((q) => q.uid === uid);
  return { fired, dmg: hp0 - (c1 ? c1.hp : 0), strip: sh && sh.strip, ell: sh && sh.ell, r: sh && sh.circle.r, moved: c1 ? Math.round(Math.hypot(c1.x - c.x, c1.y - c.y)) : -1 };
};

(async () => {
  const browser = await chromium.launch();
  const ice = await isle(browser, 'ice');
  const dHead = await ice.page.evaluate(`(${SHOOT.toString()})(window.__isles, -100)`);
  const dAbove = await ice.page.evaluate(`(${SHOOT.toString()})(window.__isles, -135)`);
  check('ice: the island boss is the code-baked frost dragon (no strip)', dHead.id === 'frost_dragon' && dHead.strip === false && !!dHead.box, JSON.stringify(dHead));
  check('ice: a bolt level with the dragon head (feet - 100, above the old circle) damages it', dHead.fired && dHead.dmg > 0, JSON.stringify(dHead));
  check('ice: a bolt above its drawn top (feet - 135) does not', dAbove.fired && dAbove.dmg === 0, JSON.stringify(dAbove));
  const cIn = await ice.page.evaluate(`(${SHOOT_C.toString()})(window.__isles, 'glacier_shellback', -42)`);
  const cOut = await ice.page.evaluate(`(${SHOOT_C.toString()})(window.__isles, 'glacier_shellback', -70)`);
  check('ice: a bolt at a creature\'s drawn back (feet - 42, above the old circle) hits it', cIn.fired && cIn.strip && cIn.dmg > 0, JSON.stringify(cIn));
  check('ice: a bolt well above that creature (feet - 70) does not', cOut.fired && cOut.dmg === 0, JSON.stringify(cOut));
  const dbgOff = await ice.page.evaluate(() => { window.__isles.render(); return window.__isles.hitDbg(); });
  check('isles: hit overlay off by default (nothing drawn)', dbgOff.on === false && dbgOff.drawn === 0, JSON.stringify(dbgOff));

  const mars = await isle(browser, 'mars', '&hitdbg=1');
  const tHead = await mars.page.evaluate(`(${SHOOT.toString()})(window.__isles, -98)`);
  const tAbove = await mars.page.evaluate(`(${SHOOT.toString()})(window.__isles, -130)`);
  check('mars: the island boss is the code-baked red titan', tHead.id === 'red_titan' && tHead.strip === false && !!tHead.box, JSON.stringify(tHead));
  check('mars: a bolt at feet - 98 (above the old circle, inside the drawn body) damages it', tHead.fired && tHead.dmg > 0, JSON.stringify(tHead));
  check('mars: a bolt above its drawn top (feet - 130) does not', tAbove.fired && tAbove.dmg === 0, JSON.stringify(tAbove));
  const dbgOn = await mars.page.evaluate(() => { window.__isles.render(); return window.__isles.hitDbg(); });
  check('isles ?hitdbg=1: the hit circles are drawn', dbgOn.on === true && dbgOn.drawn > 0, JSON.stringify(dbgOn));

  for (const q of ['', '&hitdbg=1']) {
    const R = await open(browser, MAZE + q);
    await R.page.waitForFunction(() => window.__mm && window.__mm.arena);
    await R.page.waitForTimeout(400);
    const r = await R.page.evaluate(() => { const a = window.__mm.arena; cancelAnimationFrame(a._raf); a.state = 'play'; a.spawnEnemy('aimed', 300, 200); a._draw(); return { on: a._hitDbg, n: a.hitDbgN, hurt: a._hurtR }; });
    if (q) check('realm ?hitdbg=1: enemy / hero circles are drawn', r.on === true && r.n >= 3, JSON.stringify(r));
    else check('realm: overlay off by default (nothing drawn); hero hurt circle unchanged at 15', r.on === false && r.n === 0 && r.hurt === 15, JSON.stringify(r));
  }
  for (const o of all) {
    check('0 console errors', o.errors.length === 0, o.errors.join(' | '));
    check('0 DB requests', o.db.attempts() === 0, String(o.db.attempts()));
  }
  await browser.close();
  done();
})().catch((e) => { console.error(e); process.exit(1); });
