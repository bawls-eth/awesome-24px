// Cycle 27 fixC #1 (journey beta 1, Major): switching hero silently unequipped the class weapon and armour and never put them back
// (Ranger -> new Frostcaller -> back to Ranger: eq lost weapon + armour, damage 4.75 -> 1.6, no message).
// Now: the worn pieces are remembered per hero (additive save keys `eqHero` / `eqByHero`), put back when that hero is picked again, and a piece the
// new hero cannot wear stays in the bag with a 12 px+ toast that says so. Old saves (no keys) load unchanged; garbage keys are cleaned.
// Offline: blockDb + every WebSocket closed, town/hub stubbed, no chat, no Firebase writes (db.attempts() === 0).
// Run: BASE=http://localhost:9213/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/tests/cyc27-fixc-hero-gear.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1&mode=world&seed=12345&heropick=1';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const items = [{ n: 1, id: 'wpn_bow_triple', r: 2, t: 8, a: 3 }, { n: 2, id: 'arm_light_storm', r: 2, t: 8 }, { n: 3, id: 'swiftcharm', r: 1 }, { n: 4, id: 'wardring', r: 2 }, { n: 5, id: 'wpn_quickwand', r: 2 }];
const realm = (extra) => Object.assign({ shards: 500, dust: 40, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items, nextUid: 9, eq: { weapon: 1, armor: 2, charm: 3, ring: 4 }, gc: ['combine', 'forge', 'epic'] }, extra || {});

async function open(browser, rm, vp) {
  const ctx = await browser.newContext({ viewport: vp || { width: 1000, height: 700 } });
  const db = await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await page.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, s); },
    [MM, prof([hero('h-1', 'ranger', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, JSON.stringify({ realm: rm })]);
  await page.goto(MAZE);
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  return { ctx, page, errors, db };
}
const snap = (page) => page.evaluate(() => { const a = window.__mm.arena; const c = a._calcStats(); const st = JSON.parse(localStorage.getItem('pixeltown-save-v1') || '{}').realm || {};
  return { cls: a.heroClass(), eq: Object.assign({}, a.save.eq), dmg: c.dmg !== undefined ? c.dmg : (c.damage !== undefined ? c.damage : null), stored: { eq: st.eq, eqHero: st.eqHero, eqByHero: st.eqByHero }, mem: { eqHero: a.save.eqHero, eqByHero: a.save.eqByHero }, items: a.save.items.length }; });
const toast = (page) => page.evaluate(() => { const e = document.getElementById('realm-chase-toast'); if (!e || e.hidden) return null; return { t: e.textContent, fs: parseFloat(getComputedStyle(e.querySelector('.txt')).fontSize) }; });

(async () => {
  const browser = await chromium.launch();
  const A = await open(browser, realm());
  const p = A.page;
  const s0 = await snap(p);
  check('0. seeded Ranger wears weapon, armour, charm and ring', s0.cls === 'ranger' && s0.eq.weapon === 1 && s0.eq.armor === 2 && s0.eq.charm === 3 && s0.eq.ring === 4, JSON.stringify(s0.eq));
  check('0b. opening the page does not write the new keys to storage (old saves stay byte-identical until a switch)', s0.stored.eqByHero === undefined, JSON.stringify(s0.stored));

  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.click('#realm-pause button:has-text("Pick hero")'); await p.waitForTimeout(500);
  await p.click('button[data-newhero]'); await p.waitForTimeout(500);
  await p.click('#realm-hero button:has-text("Frostcaller")'); await p.waitForTimeout(1000);
  const s1 = await snap(p);
  check('1. as a new Frostcaller the bow and armour do not fit: weapon + armour off, charm + ring still worn', s1.cls === 'frostcaller' && !s1.eq.weapon && !s1.eq.armor && s1.eq.charm === 3 && s1.eq.ring === 4, JSON.stringify(s1));
  check('1b. the bag still holds every item (nothing is sold or lost)', s1.items === 5, String(s1.items));
  const t1 = await toast(p);
  check('1c. a toast says the pieces stay in the bag (12 px or more)', !!t1 && /bag/i.test(t1.t) && /Bow|Armor|armour|Storm/i.test(t1.t) && t1.fs >= 12, JSON.stringify(t1));
  check('1d. the Ranger\'s gear is remembered under its hero id (memory in the save)', !!(s1.mem.eqByHero && s1.mem.eqByHero['h-1'] && s1.mem.eqByHero['h-1'].weapon === 1 && s1.mem.eqByHero['h-1'].armor === 2) && s1.mem.eqHero !== 'h-1', JSON.stringify(s1.mem));

  await p.evaluate(() => { const a = window.__mm.arena; a.flushSave && a.flushSave(); });
  await p.waitForTimeout(300);
  await p.evaluate(() => { window.__mm.arena.openHeroPanel('pick'); }); await p.waitForTimeout(500);
  await p.click('#realm-hero button:has-text("Thicket Ranger")'); await p.waitForTimeout(1000);
  const s2 = await snap(p);
  check('2. back on the Ranger: the same weapon and armour are worn again (no silent loss)', s2.cls === 'ranger' && s2.eq.weapon === 1 && s2.eq.armor === 2 && s2.eq.charm === 3 && s2.eq.ring === 4, JSON.stringify(s2.eq));
  check('2b. the Ranger hits as hard as before the round trip', s2.dmg !== null && s2.dmg === s0.dmg, s0.dmg + ' -> ' + s2.dmg);
  await p.evaluate(() => { window.__mm.arena.flushSave && window.__mm.arena.flushSave(); }); await p.waitForTimeout(300);
  const s3 = await snap(p);
  check('2c. storage holds the restored gear too (reload would keep it)', s3.stored.eq && s3.stored.eq.weapon === 1 && s3.stored.eq.armor === 2 && s3.stored.eqHero === 'h-1', JSON.stringify(s3.stored));
  await p.reload(); await p.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 }); await p.waitForTimeout(1200);
  const s4 = await snap(p);
  check('2d. after a reload the Ranger still wears bow + armour', s4.eq.weapon === 1 && s4.eq.armor === 2, JSON.stringify(s4.eq));
  check('3. no page errors, no database traffic', A.errors.length === 0 && A.db.attempts() === 0, A.errors.join('|') + ' db=' + A.db.attempts());
  await A.ctx.close();

  // 4: an OLD save (no new keys) with hero memory garbage / hostile keys is cleaned, never trusted
  const B = await open(browser, realm({ eqHero: 'h-1', eqByHero: { 'h-1': { weapon: 999, armor: 2, ring: 'x' }, '../x': { weapon: 1 }, 'h-9': [1] } }));
  const sb = await snap(B.page);
  const mem = sb.mem.eqByHero;
  check('4. garbage per-hero memory is cleaned (unknown uid, bad id, wrong shape dropped; the valid armour kept)', !!mem && Object.keys(mem).length === 1 && mem['h-1'] && mem['h-1'].armor === 2 && mem['h-1'].weapon === undefined && mem['h-1'].ring === undefined, JSON.stringify(mem));
  check('4b. the worn gear is untouched by the cleaning', sb.eq.weapon === 1 && sb.eq.armor === 2, JSON.stringify(sb.eq));
  await B.ctx.close();
  await browser.close();
  done();
})();
