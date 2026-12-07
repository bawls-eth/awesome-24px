// Cycle 29 A16 (performance + memory on a weak phone): the 60-row backpack render and panel open/close hygiene. RELATIVE / COUNTED metrics only.
//  1. renderBackpack forced a style recalculation per action button: _armButtons read getComputedStyle(b) and wrote b.style in one loop (read-write-read-write).
//     Now every read comes first. Counted with the CDP Performance metric RecalcStyleCount (a count, not milliseconds): old code about 1 per button (~170 for
//     60 rows), new code a handful.
//  2. combinable() asked "can the hero wear it" O(n log n) times per row. renderBackpack now memoises that per render (this._cwMemo). Counted: calls of
//     _gearWhy per render; and the memo is gone after the render (no stale answers: equip level changes are seen by the next combinable call).
//  3. Same plans with and without the memo (60 rows, every uid).
//  4. 20 open/close cycles of bp / shop / menu / board: DOM node count, window/document listener count and live setInterval count stay flat.
// Offline: blockDb, every WebSocket closed, Town/hub stubbed, no Firebase writes. Also run under 6x CPU throttle (CDP) for the same counts.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc29-a16-backpack-render.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1&forge=1';

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.__L = new Map(); window.__iv = new Set();
    const a = EventTarget.prototype.addEventListener, r = EventTarget.prototype.removeEventListener;
    const tgt = (t) => (t === window ? 'window' : t === document ? 'document' : t === document.body ? 'body' : '');
    EventTarget.prototype.addEventListener = function (type, fn, o) { const k = tgt(this); if (k) window.__L.set(k + ':' + type, (window.__L.get(k + ':' + type) || 0) + 1); return a.call(this, type, fn, o); };
    EventTarget.prototype.removeEventListener = function (type, fn, o) { const k = tgt(this); if (k) window.__L.set(k + ':' + type, (window.__L.get(k + ':' + type) || 0) - 1); return r.call(this, type, fn, o); };
    const si = window.setInterval, ci = window.clearInterval;
    window.setInterval = function () { const id = si.apply(window, arguments); window.__iv.add(id); return id; };
    window.clearInterval = function (id) { window.__iv.delete(id); return ci(id); };
  });
  const items = []; const ids = ['heartcharm', 'sparkwand', 'quickwand'];
  for (let i = 0; i < 60; i++) items.push({ n: 10 + i, id: ids[i % 3], r: i % 4 });
  await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await page.evaluate(([items]) => {
    localStorage.clear();
    localStorage.setItem('pixeltown-mm-v1', JSON.stringify({ v: 1, heroes: [{ id: 'h-1', name: 'b', cls: 'bruiser', level: 20, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] }], stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null }));
    localStorage.setItem('pixeltown-mm-active-v1', JSON.stringify({ v: 1, heroId: 'h-1' }));
    localStorage.setItem('pixeltown-save-v1', JSON.stringify({ realm: { shards: 5000, level: 20, xp: 0, items, nextUid: 200, eq: { weapon: 13 }, gc: ['combine', 'forge', 'epic'], dust: 50 } }));
  }, [items]);
  await page.goto(MAZE);
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.enemies.forEach((e) => { e.active = false; }); a._calcStats(); a._panel('bp'); });

  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  const metric = async (name) => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === name).value;
  const buttons = await page.evaluate(() => document.querySelectorAll('#realm-bp-list button[data-act], #realm-bp-list button[data-combine], #realm-bp-list button.fg').length);
  check('the scene has a 60-row backpack with many action buttons', buttons >= 60, String(buttons));

  for (const throttle of [1, 6]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
    await page.evaluate(() => window.__mm.arena.renderBackpack()); // warm
    // 1. style recalcs per render
    const r0 = await metric('RecalcStyleCount');
    await page.evaluate(() => { for (let i = 0; i < 5; i++) window.__mm.arena.renderBackpack(); });
    const per = ((await metric('RecalcStyleCount')) - r0) / 5;
    check('x' + throttle + ' one renderBackpack of 60 rows costs fewer style recalcs than buttons / 4 (was about one per button)', per < buttons / 4, per.toFixed(1) + ' recalcs, ' + buttons + ' buttons');
    // 2. wearability asked per render
    const calls = await page.evaluate(() => { const a = window.__mm.arena; const o = a._gearWhy; let n = 0; a._gearWhy = function () { n++; return o.apply(this, arguments); }; try { a.renderBackpack(); } finally { a._gearWhy = o; } return { n, items: a.save.items.length }; });
    check('x' + throttle + ' _gearWhy calls per render <= 4 per item (was ~O(n log n) per row)', calls.n <= calls.items * 4, JSON.stringify(calls));
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

  // 3. same plans with and without the memo; the memo is gone after the render
  const same = await page.evaluate(() => {
    const a = window.__mm.arena; const out = { n: 0, bad: 0, memoAfter: a._cwMemo, first: '' };
    const plain = a.save.items.map((it) => JSON.stringify(a.combinable(it.n)));
    a._cwMemo = new Map(); let memo; try { memo = a.save.items.map((it) => JSON.stringify(a.combinable(it.n))); } finally { a._cwMemo = null; }
    memo.forEach((m, i) => { out.n++; if (m !== plain[i]) { out.bad++; if (!out.first) out.first = a.save.items[i].n + ''; } });
    a.renderBackpack(); out.memoAfter = a._cwMemo || null;
    return out;
  });
  check('combinable() gives the same plan for all 60 items with the render memo on and off', same.bad === 0 && same.n === 60, JSON.stringify(same));
  check('the render memo is cleared after renderBackpack', same.memoAfter === null, String(same.memoAfter));

  // 4. open/close hygiene
  const snap = () => page.evaluate(() => ({ nodes: document.getElementsByTagName('*').length, L: JSON.stringify([...window.__L].filter((e) => e[1]).sort()), iv: window.__iv.size }));
  for (const name of ['bp', 'shop', 'menu', 'board']) {
    await page.evaluate((n) => { const a = window.__mm.arena; for (let i = 0; i < 4; i++) { a._panel(n); a._panel(null); } }, name);
    const s0 = await snap();
    await page.evaluate((n) => { const a = window.__mm.arena; for (let i = 0; i < 20; i++) { a._panel(n); a._panel(null); } }, name);
    const s1 = await snap();
    check('20 open/close cycles of "' + name + '": DOM nodes, window/document listeners and intervals stay flat', s0.nodes === s1.nodes && s0.L === s1.L && s0.iv === s1.iv, JSON.stringify([s0.nodes, s1.nodes, s0.iv, s1.iv, s0.L === s1.L ? 'L same' : s0.L + ' => ' + s1.L]));
  }
  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  done();
})();
