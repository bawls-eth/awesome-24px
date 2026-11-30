// Cycle 27 (owner: "Yea tap a bunch and salvage at once"): the Realm backpack has a "Select several to salvage" mode. Tiered rows get a Select button
// (a worn piece cannot be ticked), the bar counts the pieces and their dust, "Salvage N" opens one Sure? step (forged / Epic pieces are named), a fast
// double-tap on Confirm does nothing, Cancel keeps everything, Confirm takes exactly the ticked pieces and pays their dust in one save.
// Offline: blockDb + every WebSocket closed, town/hub stubbed, no chat, no Firebase writes.
// Run: BASE=http://localhost:8440/game/index.html node game/tests/cyc27-multi-salvage.test.js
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
  const IT = [{ n: 11, id: 'heartcharm', r: 0 }, { n: 13, id: 'sparkwand', r: 0, t: 8, a: 111 }, { n: 14, id: 'sparkwand', r: 2, t: 6, a: 222 }, { n: 15, id: 'sparkwand', r: 1, t: 8, a: 333 }, { n: 16, id: 'sparkwand', r: 0, t: 5, a: 444 }, { n: 17, id: 'sparkwand', r: 1, t: 7, a: 555 }, { n: 18, id: 'sparkwand', r: 3, t: 12, a: 666, f: { id: 'keen', v: 0.1 } }];
  for (const [label, vp] of [['desktop 1000x700', { viewport: { width: 1000, height: 700 } }], ['phone 390x844', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
    const A = await open(browser, realm(IT.map((x) => Object.assign({}, x)), { weapon: 15 }, { dust: 50 }), vp); const p = A.page;
    const tap = async (sel) => { await awake(p, sel); const c = await box(p, sel); if (vp.hasTouch) await p.touchscreen.tap(c.x, c.y); else { await p.mouse.move(c.x, c.y); await p.waitForTimeout(800); const c2 = await box(p, sel); await p.mouse.click(c2.x, c2.y); } await p.waitForTimeout(150); };
    const pick = (n) => `#realm-bp-list li[data-uid="${n}"] button[data-ms-pick]`;
    const state = () => p.evaluate(() => { const a = window.__mm.arena; return { items: a.save.items.map((x) => x.n), dust: a.save.dust, sel: Array.from(a._msSel || []).sort((x, y) => x - y), on: !!a._msOn, ask: !!a._msAsk, count: (document.querySelector('.rm-ms-count') || {}).textContent || '', q: (document.querySelector('.rm-ms-q') || {}).textContent || '', warn: (document.querySelector('.rm-ms-warn') || {}).textContent || '' }; });
    const dustOf = (ns) => p.evaluate((l) => l.reduce((s, n) => s + window.__mm.arena.salvageInfo(n).dust, 0), ns);
    await tap('#realm-bp-ms button[data-ms-toggle]');
    let st = await state();
    const ui = await p.evaluate(() => ({ picks: Array.from(document.querySelectorAll('#realm-bp-list button[data-ms-pick]')).map((b) => ({ u: b.closest('li').dataset.uid, h: b.getBoundingClientRect().height, fs: parseFloat(getComputedStyle(b).fontSize) })), worn: !!document.querySelector('#realm-bp-list li[data-uid="15"] button[data-ms-worn]:disabled'), forgeBtns: document.querySelectorAll('#realm-bp-list button[data-forge-open], #realm-bp-list button[data-forge-quick]').length, go: !!document.querySelector('[data-ms-go]') }));
    check(`${label}: select mode: a Select button on every salvageable unworn row (44 px, 12 px+), the worn weapon shows a disabled "Worn", Forge buttons are out of the way, no Salvage button yet`, st.on && ui.picks.length === 5 && ui.picks.every((b) => b.h >= 43.5 && b.fs >= 12) && ui.worn && ui.forgeBtns === 0 && !ui.go && /^0 selected/.test(st.count), JSON.stringify({ st, ui }));
    await tap(pick(13)); await tap(pick(14)); await tap(pick(16));
    st = await state(); const d3 = await dustOf([13, 14, 16]);
    check(`${label}: tapping three rows ticks exactly those and the bar adds their dust`, st.sel.join() === '13,14,16' && new RegExp('^3 selected').test(st.count) && st.items.length === 7 && st.dust === 50, JSON.stringify({ st, d3 }));
    await tap(pick(14)); await tap(pick(14)); // untick then tick again: a toggle
    st = await state();
    check(`${label}: a second tap on a ticked row unticks it, a third ticks it again`, st.sel.join() === '13,14,16', JSON.stringify(st.sel));
    await tap('#realm-bp-ms button[data-ms-go]');
    st = await state();
    check(`${label}: "Salvage 3" only opens the Sure? step; nothing is removed or paid`, st.ask && /^Salvage 3 pieces for/.test(st.q) && st.items.length === 7 && st.dust === 50 && st.warn === '', JSON.stringify(st));
    const Y = '#realm-bp-ms button[data-ms-yes]'; await p.waitForSelector(Y);
    const c0 = await box(p, Y); if (vp.hasTouch) { await p.touchscreen.tap(c0.x, c0.y); await p.touchscreen.tap(c0.x, c0.y); } else await p.mouse.dblclick(c0.x, c0.y);
    await p.waitForTimeout(150);
    check(`${label}: a rushed double-tap on Confirm does nothing (it wakes after a short delay)`, (await state()).items.length === 7);
    await p.waitForTimeout(1100); await tap('#realm-bp-ms button[data-ms-no]');
    st = await state();
    check(`${label}: Cancel closes the step and keeps every piece and the ticks`, !st.ask && st.items.length === 7 && st.sel.join() === '13,14,16', JSON.stringify(st));
    await tap('#realm-bp-ms button[data-ms-all]');
    st = await state();
    check(`${label}: "Tick all unworn" ticks every salvageable piece except the worn weapon`, st.sel.join() === '13,14,16,17,18' && st.sel.indexOf(15) < 0, JSON.stringify(st.sel));
    await tap('#realm-bp-ms button[data-ms-go]'); st = await state();
    check(`${label}: with an Epic forged piece ticked the Sure? step warns about it (forged perks, Epic) in amber`, st.ask && /forged perks/.test(st.warn) && /Epic/.test(st.warn), JSON.stringify(st));
    await tap('#realm-bp-ms button[data-ms-no]'); await tap(pick(18)); await tap(pick(17)); // keep the Epic and the T7
    st = await state(); const dsum = await dustOf([13, 14, 16]);
    check(`${label}: unticking the Epic and the T7 leaves exactly 13, 14, 16`, st.sel.join() === '13,14,16', JSON.stringify(st.sel));
    await tap('#realm-bp-ms button[data-ms-go]'); await p.waitForSelector(Y); await p.waitForTimeout(1100); await tap(Y); await p.waitForTimeout(300);
    st = await state();
    check(`${label}: Confirm salvages exactly the ticked pieces (the worn weapon, the Epic, the T7 and the charm stay), pays all their dust once and leaves select mode`, st.items.join() === '11,15,17,18' && st.dust === 50 + dsum && !st.on && !st.ask, JSON.stringify({ st, dsum }));
    check(`${label}: no page errors`, A.errors.length === 0, A.errors.join(' | '));
    await A.ctx.close();
  }
  await browser.close();
  done();
})().catch((e) => { console.error(e); process.exit(1); });
