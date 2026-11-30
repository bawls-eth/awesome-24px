// Cycle 24 S: stale-tab forge LEVELS, two real tabs on the Mad Maze Realm page (one browser context = one shared localStorage). Extends the cycle 21 mirror
// idea: every tab before cycle 24 cleans `l` off f / fx entries, and a cycle 21-23 tab also rebuilds `realmFx` without `l`, so the levels live in the
// sibling top-level key `realmLv`, which every page keeps when it writes ({ ...stored, realm }).
//  - tab A (this build) holds a T9 Rare Spark Wand: Swift Lv 4 (f), Blast Lv 3 + Reach (fx); its write puts realmLv in storage;
//  - tab B plays a cycle 21-23 tab: it strips every `l` from realm AND from realmFx (keeps realmLv: an unknown top-level key);
//  - tab A after a resync still holds the levels, and its next write puts them back into storage;
//  - after another old write, a NEW tab C reads the levels on the same item, its stats count them (fire rate above the level-1 value), and its first write
//    restores them in storage; a save without levels never gets realmLv.
// Offline: blockDb + every WebSocket closed, db.attempts() === 0; no page errors.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc24-realm-lv-stale-tab.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (items, eq) => ({ shards: 3000, dust: 3000, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items, nextUid: 100, eq });
const ITEMS = [{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, u: 4242, f: { id: 'swift', v: 0.037, l: 4 }, fx: [{ id: 'blast', v: 8, l: 3 }, { id: 'reach', v: 0.074 }] }, { n: 21, id: 'sparkwand', r: 1, t: 5 }];
const WANT = JSON.stringify([['swift', 4], ['blast', 3], ['reach', 1]]);

async function arenaPage(ctx, errors) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(MAZE);
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a.setPaused(true); });
  return page;
}
const lvs = (it) => (it ? JSON.stringify([it.f].concat(it.fx || []).filter(Boolean).map((p) => [p.id, p.l || 1])) : 'missing');
const mem = (page) => page.evaluate(() => { const it = window.__mm.arena.save.items.find((x) => x.n === 1); return it ? JSON.parse(JSON.stringify(it)) : null; }).then(lvs);
const disk = (page) => page.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k) || '{}'); const it = ((s.realm || {}).items || []).find((x) => x.n === 1); return { it: it || null, mirror: 'realmLv' in s, fxm: 'realmFx' in s, coins: s.coins }; }, SAVE)
  .then((d) => ({ lv: lvs(d.it), mirror: d.mirror, fxm: d.fxm, coins: d.coins }));
// a cycle 21-23 tab's write: its cleaner drops `l` everywhere in realm, and it rebuilds realmFx from its own (level-less) fields; other top-level keys stay
const oldWrite = (page, coins) => page.evaluate(([k, c]) => {
  const s = JSON.parse(localStorage.getItem(k) || '{}');
  const noL = (o) => JSON.parse(JSON.stringify(o), (key, v) => (key === 'l' ? undefined : v));
  const r = noL(s.realm); r.kills = (r.kills || 0) + 1;
  localStorage.setItem(k, JSON.stringify({ ...s, coins: c, realm: r, realmFx: s.realmFx ? noL(s.realmFx) : undefined }));
}, [SAVE, coins]);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const db = await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const seed = await ctx.newPage();
  await seed.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await seed.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, JSON.stringify({ coins: 1, realm: s })); },
    [MM, prof([hero('h-1', 'bruiser', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, realm(ITEMS, { weapon: 1 })]);

  const A = await arenaPage(ctx, errors);
  check('tab A holds Swift Lv 4, Blast Lv 3, Reach (setup)', (await mem(A)) === WANT, await mem(A));
  await A.evaluate(() => window.__mm.arena.onSave(window.__mm.arena.save));
  let d = await disk(A);
  check('tab A write: storage has the levels, the realmLv mirror and realmFx', d.lv === WANT && d.mirror && d.fxm, JSON.stringify(d));
  await oldWrite(seed, 2);
  d = await disk(seed);
  check('tab B (cycle 21-23 code) write: storage lost every level (perks kept), realmLv and the other top-level keys kept', d.lv === JSON.stringify([['swift', 1], ['blast', 1], ['reach', 1]]) && d.mirror && d.coins === 2, JSON.stringify(d));
  await A.evaluate(() => window.__mm.arena.resyncSave());
  check('tab A after resync: still the levels on the same item', (await mem(A)) === WANT, await mem(A));
  await A.evaluate(() => window.__mm.arena.onSave(window.__mm.arena.save));
  d = await disk(A);
  check('tab A write after the old write: the levels are back in storage, the old tab\'s kill kept', d.lv === WANT && d.coins === 2 && (await A.evaluate((k) => JSON.parse(localStorage.getItem(k)).realm.kills, SAVE)) === 1, JSON.stringify(d));
  await oldWrite(seed, 3);
  await A.close();
  check('storage after the second old write: the levels are gone again (setup)', (await disk(seed)).lv !== WANT);
  const C = await arenaPage(ctx, errors);
  check('new tab C (fresh load) reads the levels on the same item', (await mem(C)) === WANT, await mem(C));
  const rates = await C.evaluate(() => { const a = window.__mm.arena; const lv = a._calcStats().rate; const it = a.save.items.find((x) => x.n === 1); const keep = it.f; it.f = { id: keep.id, v: keep.v }; a.markStatsDirty(); const l1 = a._calcStats().rate; it.f = keep; a.markStatsDirty(); a._calcStats(); return { lv, l1 }; });
  check('tab C\'s stats count the Swift level (fire rate above the level-1 value)', rates.lv > rates.l1 * 1.05, JSON.stringify(rates));
  await C.evaluate(() => window.__mm.arena.onSave(window.__mm.arena.save));
  d = await disk(C);
  check('tab C\'s first write puts the levels back into storage', d.lv === WANT && d.mirror && d.coins === 3, JSON.stringify(d));
  await C.close();

  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const db2 = await blockDb(ctx2);
  await ctx2.routeWebSocket(/.*/, (ws) => ws.close());
  const s2 = await ctx2.newPage();
  await s2.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await s2.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, JSON.stringify({ coins: 1, realm: s })); },
    [MM, prof([hero('h-1', 'bruiser', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, realm([{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 0.037 }, fx: [{ id: 'blast', v: 8 }] }], { weapon: 1 })]);
  const D = await arenaPage(ctx2, errors);
  await D.evaluate(() => window.__mm.arena.onSave(window.__mm.arena.save));
  const dd = await disk(D);
  check('a save without levels is never given realmLv (realmFx still written for its fx)', dd.mirror === false && dd.fxm === true, JSON.stringify(dd));
  check('no page errors', errors.length === 0, errors.join(' | '));
  check('no DB traffic (db.attempts() === 0)', db.attempts() === 0 && db2.attempts() === 0);
  await browser.close();
  done();
})();
