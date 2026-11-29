// Cycle 21 S: stale-tab forge perks, two real tabs on the Mad Maze Realm page (one browser context = one shared localStorage).
// Tab A (this build) holds a T9 Rare Spark Wand with three forged perks (f + fx). Tab B plays a tab still running pre-cycle-19 code: it writes the Town
// save the way every old page does ({ ...stored, realm }) with a realm whose cleaner does not know `fx`, so storage loses perks 2 and 3.
//  - tab A's next resync / write keeps perks 2 and 3 on the same item (and writes them back to storage);
//  - after another old write, a NEW tab C (fresh load, nothing in memory) still reads all three perks on the same item, its stats count them, and its
//    first write puts fx back into storage;
//  - realmFx (the top-level mirror) is only present while an item has fx; a save without fx is never given one.
// Offline: blockDb + every WebSocket closed, db.attempts() === 0; no page errors.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc21-realm-fx-stale-tab.test.js   (SHOT_DIR=dir for a screenshot)
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1';
const SHOT = process.env.SHOT_DIR || '';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (items, eq) => ({ shards: 3000, dust: 3000, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items, nextUid: 100, eq });
const FX = [{ id: 'blast', v: 0.05 }, { id: 'reach', v: 0.06 }];
const ITEMS = [{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, u: 4242, f: { id: 'swift', v: 0.037 }, fx: FX }, { n: 21, id: 'sparkwand', r: 1, t: 5 }];
const WANT = JSON.stringify(['swift', 'blast', 'reach']);

async function arenaPage(ctx, errors) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(MAZE);
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a.setPaused(true); });
  return page;
}
// the item's perk ids as tab `page` holds it in memory, and as storage holds it
const mem = (page) => page.evaluate(() => { const it = window.__mm.arena.save.items.find((x) => x.n === 1); return it ? JSON.stringify([it.f && it.f.id].concat((it.fx || []).map((p) => p.id))) : 'missing'; });
const disk = (page) => page.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k) || '{}'); const it = ((s.realm || {}).items || []).find((x) => x.n === 1); return { ids: it ? JSON.stringify([it.f && it.f.id].concat((it.fx || []).map((p) => p.id))) : 'missing', mirror: 'realmFx' in s, coins: s.coins }; }, SAVE);
// Tab B = a pre-cycle-19 tab: { ...loadSave(), realm: oldClean(realm) } where the old cleaner keeps every field it knows (f, u, ...) but not fx.
const oldWrite = (page, coins) => page.evaluate(([k, c]) => {
  const s = JSON.parse(localStorage.getItem(k) || '{}');
  const r = JSON.parse(JSON.stringify(s.realm), (key, v) => (key === 'fx' ? undefined : v));
  r.kills = (r.kills || 0) + 1;
  localStorage.setItem(k, JSON.stringify({ ...s, coins: c, realm: r }));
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

  // ---- tab A: this build ----
  const A = await arenaPage(ctx, errors);
  check('tab A holds three forged perks on the wand (setup)', (await mem(A)) === WANT, await mem(A));
  await A.evaluate(() => window.__mm.arena.onSave(window.__mm.arena.save));
  let d = await disk(A);
  check('tab A write: storage has the three perks and the top-level realmFx mirror', d.ids === WANT && d.mirror, JSON.stringify(d));

  // ---- tab B: the old writer ----
  const B = seed;
  await oldWrite(B, 2);
  d = await disk(B);
  check('tab B (old code) write: storage lost perks 2 and 3 (f kept), other top-level keys kept', d.ids === JSON.stringify(['swift']) && d.coins === 2 && d.mirror, JSON.stringify(d));

  // ---- tab A resyncs and writes again ----
  await A.evaluate(() => window.__mm.arena.resyncSave());
  check('tab A after resync: still three perks on the same item', (await mem(A)) === WANT, await mem(A));
  await A.evaluate(() => window.__mm.arena.onSave(window.__mm.arena.save));
  d = await disk(A);
  check('tab A write after the old write: perks 2 and 3 back in storage, the old tab\'s kill kept', d.ids === WANT && d.coins === 2 && (await A.evaluate((k) => JSON.parse(localStorage.getItem(k)).realm.kills, SAVE)) === 1, JSON.stringify(d));

  // ---- old write again, tab A closes, a NEW tab C loads ----
  await oldWrite(B, 3);
  await A.close();
  check('storage after the second old write: perks 2 and 3 gone again (setup)', (await disk(B)).ids === JSON.stringify(['swift']));
  const C = await arenaPage(ctx, errors);
  check('new tab C (fresh load) reads all three perks on the same item', (await mem(C)) === WANT, await mem(C));
  const stats = await C.evaluate(() => { const a = window.__mm.arena; const it = a.save.items.find((x) => x.n === 1); return a._forgedListOf(it, true).map((p) => p.id); });
  check('tab C counts all three forged perks for the wand', JSON.stringify(stats) === WANT, JSON.stringify(stats));
  await C.evaluate(() => window.__mm.arena.onSave(window.__mm.arena.save));
  d = await disk(C);
  check('tab C\'s first write puts fx back into storage', d.ids === WANT && d.mirror && d.coins === 3, JSON.stringify(d));
  if (SHOT) {
    await C.evaluate(() => { const a = window.__mm.arena; if (typeof a.openBackpack === 'function') a.openBackpack(); });
    await C.waitForTimeout(300);
    await C.screenshot({ path: SHOT + '/cyc21-systems-fx-stale-tab-1280.jpg', quality: 70, type: 'jpeg' });
  }
  await C.close();

  // ---- a save without fx never gets a mirror ----
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const db2 = await blockDb(ctx2);
  await ctx2.routeWebSocket(/.*/, (ws) => ws.close());
  const s2 = await ctx2.newPage();
  await s2.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await s2.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, JSON.stringify({ coins: 1, realm: s })); },
    [MM, prof([hero('h-1', 'bruiser', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, realm([{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 0.037 } }], { weapon: 1 })]);
  const D = await arenaPage(ctx2, errors);
  await D.evaluate(() => window.__mm.arena.onSave(window.__mm.arena.save));
  check('a save whose items have no fx is never given realmFx', (await disk(D)).mirror === false);

  check('no page errors', errors.length === 0, errors.join(' | '));
  check('no DB traffic (db.attempts() === 0 in both contexts)', db.attempts() === 0 && db2.attempts() === 0, JSON.stringify([db.http, db.ws, db2.http, db2.ws]));
  await browser.close();
  done();
})().catch((e) => { console.error(e); process.exit(1); });
