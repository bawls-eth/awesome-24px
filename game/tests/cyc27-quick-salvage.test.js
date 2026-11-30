// Cycle 27 (owner: "Add quick salvage feature, select only one you want"): every tiered row in the Realm backpack has a one-tap
// "♻ Salvage N" button. It picks ONLY that item and opens the same "Sure?" step as Forge > Salvage (so every guard and loss warning stays):
// nothing is spent by the tap, a double-tap cannot confirm, Confirm salvages exactly that item and pays its dust, Cancel keeps it.
// Offline: blockDb + every WebSocket closed, town/hub stubbed, no chat, no Firebase writes.
// Run: BASE=http://localhost:8440/game/index.html node game/tests/cyc27-quick-salvage.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1&forge=1';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (items, eq, extra) => Object.assign({ shards: 100, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items, nextUid: 100, eq, gc: ['combine', 'forge', 'epic'] }, extra || {});

async function open(browser, rm, opts) {
  const ctx = await browser.newContext(opts || { viewport: { width: 1000, height: 700 } });
  await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await page.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, s); },
    [MM, prof([hero('h-1', 'bruiser', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, JSON.stringify({ realm: rm })]);
  await page.goto(MAZE);
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a._calcStats(); a.setPaused(true); });
  return { ctx, page, errors };
}
const box = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
const awake = (page, sel) => page.waitForFunction((s) => { const b = document.querySelector(s); return b && !b.disabled; }, sel, { timeout: 3000 });
const items = (page) => page.evaluate(() => window.__mm.arena.save.items.map((x) => x.n));

(async () => {
  const browser = await chromium.launch();
  const IT = [{ n: 11, id: 'heartcharm', r: 0 }, { n: 13, id: 'sparkwand', r: 0, t: 8, a: 111 }, { n: 14, id: 'sparkwand', r: 2, t: 6, a: 222 }, { n: 15, id: 'sparkwand', r: 1, t: 8, a: 333 }];
  for (const [label, vp] of [['desktop 1000x700', { viewport: { width: 1000, height: 700 } }], ['phone 390x844', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
    const A = await open(browser, realm(IT.map((x) => Object.assign({}, x)), { weapon: 15 }, { dust: 50 }), vp); const p = A.page;
    const q = (n) => `#realm-bp-list li[data-uid="${n}"] button[data-forge-quick]`;
    const info = await p.evaluate(() => { const a = window.__mm.arena; return { d13: a.salvageInfo(13).dust, d14: a.salvageInfo(14).dust }; });
    const btns = await p.evaluate(() => Array.from(document.querySelectorAll('#realm-bp-list button[data-forge-quick]')).map((b) => { const r = b.getBoundingClientRect(); return { u: b.closest('li').dataset.uid, t: b.textContent, h: r.height, w: r.width, fs: parseFloat(getComputedStyle(b).fontSize) }; }));
    check(`${label}: each tiered row has a Quick salvage button with its dust (44 px, 12 px+); the untiered charm has none`, btns.length === 3 && btns.every((b) => b.h >= 43.5 && b.w >= 43.5 && b.fs >= 12 && /^♻ Salvage \d+/.test(b.t)) && !btns.some((b) => b.u === '11') && btns.find((b) => b.u === '13').t === '♻ Salvage ' + info.d13, JSON.stringify(btns));
    const tap = async (sel) => { await awake(p, sel); const c = await box(p, sel); if (vp.hasTouch) await p.touchscreen.tap(c.x, c.y); else { await p.mouse.move(c.x, c.y); await p.waitForTimeout(800); const c2 = await box(p, sel); await p.mouse.click(c2.x, c2.y); } }; // desktop: hover first (the row re-renders for the compare line), then click once the 300 ms arm has passed
    await tap(q(13)); await p.waitForTimeout(200);
    const ask = await p.evaluate(() => ({ q: (document.querySelector('#realm-bp-forge .rm-forge-q') || {}).textContent || '', uid: window.__mm.arena._forgeUid, kind: (window.__mm.arena._forgeAsk || {}).kind, n: window.__mm.arena.save.items.length, dust: window.__mm.arena.save.dust }));
    check(`${label}: the tap only opens the Sure? step for THAT item; nothing is spent or removed`, ask.kind === 'salvage' && ask.uid === 13 && /^Salvage this item for \d+ dust\?/.test(ask.q) && ask.n === 4 && ask.dust === 50, JSON.stringify(ask));
    const Y = '#realm-bp-forge button[data-forge-yes="salvage"]';
    await p.waitForSelector(Y);
    const c0 = await box(p, Y); if (vp.hasTouch) { await p.touchscreen.tap(c0.x, c0.y); await p.touchscreen.tap(c0.x, c0.y); } else await p.mouse.dblclick(c0.x, c0.y); // too soon after the ask opened: asleep
    await p.waitForTimeout(150);
    check(`${label}: a rushed double-tap on Confirm does nothing yet (the confirm wakes after a short delay)`, (await items(p)).length === 4, JSON.stringify(await items(p)));
    await tap(Y); await p.waitForTimeout(300);
    const after = await p.evaluate(() => ({ it: window.__mm.arena.save.items.map((x) => x.n), dust: window.__mm.arena.save.dust, ask: window.__mm.arena._forgeAsk }));
    check(`${label}: Confirm salvages exactly that item and pays its dust; the others stay`, after.it.join() === '11,14,15' && after.dust === 50 + info.d13 && !after.ask, JSON.stringify(after));
    // Cancel keeps the item
    await tap(q(14)); await p.waitForSelector('#realm-bp-forge button[data-forge-no]'); await p.waitForTimeout(100);
    await tap('#realm-bp-forge button[data-forge-no]'); await p.waitForTimeout(200);
    check(`${label}: Cancel closes the step and keeps the item`, (await items(p)).join() === '11,14,15' && (await p.evaluate(() => !window.__mm.arena._forgeAsk)));
    // the equipped weapon: same warning as Forge > Salvage names the worn slot
    await p.waitForTimeout(500); await tap(q(15)); await p.waitForTimeout(250);
    const warn = await p.evaluate(() => (document.querySelector('#realm-bp-forge') || {}).textContent || '');
    check(`${label}: quick salvage of the WORN weapon shows the same loss warning (equipped) before anything is spent`, /equipped|worn/i.test(warn) && (await items(p)).length === 3, warn.slice(0, 200));
    check(`${label}: no page errors`, A.errors.length === 0, A.errors.join(' | '));
    await A.ctx.close();
  }
  await browser.close();
  done();
})().catch((e) => { console.error(e); process.exit(1); });
