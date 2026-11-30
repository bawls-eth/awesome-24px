// Cycle 26 beta tester: shared helpers for the cyc27-beta-*.js scripts (offline, blockDb, every WebSocket closed).
// Run: BASE=http://localhost:9201/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-beta-<name>.js
const path = require('path');
const { chromium } = require('playwright');
const { blockDb } = require('../../../tests/helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:9201/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html';
const IMG = path.join(__dirname, '..', 'img');
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (o) => Object.assign({ shards: 0, dust: 0, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 1, xp: 0, items: [], nextUid: 1, eq: {} }, o || {});
// storage for a seeded hero + realm save
const seeded = (cls, level, realmO) => ({ [MM]: prof([hero('h-1', cls, level)]), [ACTIVE]: JSON.stringify({ v: 1, heroId: 'h-1' }), [SAVE]: { realm: realm(Object.assign({ level }, realmO)) } });
// open(browser, { query, vp, storage: {key: value|object} | null (fresh) | undefined (keep), touch, ctx, db })
async function open(browser, o) {
  o = o || {}; const vp = o.vp || { width: 1280, height: 720 }; const touch = o.touch !== undefined ? o.touch : vp.width < 500;
  const ctx = o.ctx || await browser.newContext({ viewport: vp, hasTouch: touch, isMobile: touch });
  const db = o.db || await blockDb(ctx);
  if (!o.ctx) {
    await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
    await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
    await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  }
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  if (o.storage !== undefined) {
    await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
    await page.evaluate((st) => { localStorage.clear(); if (st) Object.keys(st).forEach((k) => localStorage.setItem(k, typeof st[k] === 'string' ? st[k] : JSON.stringify(st[k]))); }, o.storage);
  }
  await page.goto(MAZE + (o.query || '?test=1&offline=1'));
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 }).catch(() => {});
  return { ctx, page, errors, db };
}
const shot = (page, name) => page.screenshot({ path: path.join(IMG, 'cyc27-beta1-' + name + '.jpg'), type: 'jpeg', quality: 70 });
// every visible text node under 12 px and every visible button under 44 px (or off screen sideways) inside `sel`
const LAYOUT = `(sel) => { const root = document.querySelector(sel || 'body'); if (!root) return null;
  const vis = (e) => { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight; };
  const tiny = []; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let t = w.nextNode(); t; t = w.nextNode()) { if (!t.textContent.trim()) continue; const e = t.parentElement; if (!e || !vis(e)) continue; const fs = parseFloat(getComputedStyle(e).fontSize); if (fs < 12) tiny.push((e.id || e.className || e.tagName) + ' ' + fs + 'px "' + t.textContent.trim().slice(0, 30) + '"'); }
  const small = [...root.querySelectorAll('button,[role=button],a[href]')].filter(vis).map((b) => { const r = b.getBoundingClientRect(); return { n: (b.id || b.className || '') + ' "' + b.textContent.trim().slice(0, 18) + '"', w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left), r: Math.round(r.right) }; }).filter((b) => b.w < 44 || b.h < 44 || b.x < -1 || b.r > innerWidth + 1);
  return { tiny: [...new Set(tiny)], small, docW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth }; }`;
const layout = (page, sel) => page.evaluate(`(${LAYOUT})(${JSON.stringify(sel || 'body')})`);
// scan any JSON-able value for NaN / Infinity / negative numbers; returns the paths
const badNums = (v, p, out) => { out = out || []; p = p || ''; if (typeof v === 'number') { if (!isFinite(v)) out.push(p + '=' + v); } else if (v && typeof v === 'object') Object.keys(v).forEach((k) => badNums(v[k], p + '.' + k, out)); return out; };
module.exports = { chromium, open, shot, layout, badNums, ORIGIN, MAZE, IMG, SAVE, MM, ACTIVE, hero, prof, realm, seeded };
