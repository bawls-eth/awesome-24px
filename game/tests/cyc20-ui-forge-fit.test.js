// Cycle 20 U item 1: every forge / replace / salvage button stays INSIDE the backpack card (cycle 19 S saw the forge buttons run past the card's right
// border at 1280x720 while still on screen: the old check only compared against the viewport). Measured at 1280x720, 390x844 and 195x422 in every
// forge state: the add list, the add confirm, the Replace pick list, the replace confirm, the salvage ask. Each .fg button and the forge box must sit
// inside the card (#realm-backpack-body and the item row), be >= 44 px tall, text >= 12 px, and the page must not scroll sideways.
// Offline: blockDb + every WebSocket closed, db.attempts() === 0.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc20-ui-forge-fit.test.js   (SHOT_DIR=dir for screenshots)
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1';
const SHOT = process.env.SHOT_DIR || '';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const ITEMS = [{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 0.037 }, fx: [{ id: 'blast', v: 8 }] }, { n: 21, id: 'sparkwand', r: 1, t: 5 }];
const realm = () => ({ shards: 3000, dust: 3000, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items: ITEMS, nextUid: 100, eq: { weapon: 1 } });

async function open(browser, vp) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 500, isMobile: vp.width < 500 });
  const db = await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await page.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, JSON.stringify({ realm: s })); },
    [MM, prof([hero('h-1', 'bruiser', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, realm()]);
  await page.goto(MAZE);
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a._calcStats(); a.setPaused(true); });
  return { ctx, page, errors, db };
}
const settle = (page) => page.waitForFunction(() => !document.querySelector('#realm-bp-list button[data-arm]'), null, { timeout: 3000 }).catch(() => {});
async function setAsk(page, ask) { await page.evaluate((a) => { const g = window.__mm.arena; g._forgeUid = 1; g._forgeAsk = a; g.renderBackpack(); }, ask); await settle(page); }
const measure = (page) => page.evaluate(() => {
  const box = document.getElementById('realm-bp-forge'); const body = document.getElementById('realm-backpack-body');
  const li = box && box.closest('li'); const R = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; };
  const card = body ? R(body) : null; const cs = body ? getComputedStyle(body) : null;
  // the card's inner edge: the body's own right edge minus its border / padding
  const inner = card ? card.r - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth) : 0;
  return { has: !!box, card, inner, li: li ? R(li) : null, box: box ? R(box) : null,
    btns: box ? Array.from(box.querySelectorAll('button.fg')).map((b) => Object.assign(R(b), { t: b.textContent.slice(0, 24), fs: parseFloat(getComputedStyle(b).fontSize) })) : [],
    docW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth };
});
const fits = (m) => m.has && m.btns.length > 0 && m.btns.every((b) => b.r <= m.li.r + 0.5 && b.l >= m.li.l - 0.5 && b.r <= m.card.r + 0.5 && b.h >= 43.5 && b.fs >= 12) && m.box.r <= m.li.r + 0.5 && m.docW <= m.vw;

if (process.env.PROBE) module.exports = { open, setAsk }; else (async () => {
  const browser = await chromium.launch();
  const errs = [];
  const STATES = [['add list', { kind: 'none' }], ['replace picks', { kind: 'rep', index: 0 }], ['salvage ask', { kind: 'salvage' }], ['add confirm', { kind: 'reforge', id: 'pierce' }], ['replace confirm', { kind: 'repPick', index: 0, id: 'pierce' }]];
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 195, height: 422 }]) {
    const tag = `${vp.width}x${vp.height}`;
    const A = await open(browser, vp);
    for (const [name, ask] of STATES) {
      await setAsk(A.page, ask.kind === 'none' ? null : ask);
      const m = await measure(A.page);
      const bad = m.btns.filter((b) => b.r > m.li.r + 0.5 || b.l < m.li.l - 0.5 || b.r > m.card.r + 0.5 || b.h < 43.5 || b.fs < 12).map((b) => [b.t, Math.round(b.l), Math.round(b.r), Math.round(b.h), b.fs]);
      check(`${tag} ${name}: every forge button inside the card (li right ${m.li && Math.round(m.li.r)}), >= 44 px tall, text >= 12 px, no sideways scroll`, fits(m), JSON.stringify({ li: m.li, card: m.card, bad, docW: m.docW, vw: m.vw }));
      if (SHOT && name === 'add list') { await A.page.evaluate(() => document.getElementById('realm-bp-forge').scrollIntoView({ block: 'start' })); await A.page.screenshot({ path: `${SHOT}/cyc20-ui-forge-${vp.width}.jpg`, quality: 70 }); }
    }
    check(`${tag}: no DB traffic (db.attempts() === 0)`, A.db.attempts() === 0, JSON.stringify({ http: A.db.http, ws: A.db.ws }));
    errs.push(...A.errors); await A.ctx.close();
  }
  check('no page errors', errs.length === 0, errs.join(' | '));
  await browser.close();
  done();
})();
