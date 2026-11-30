// Cycle 25 U: Realm / Mad Maze embed touch controls, measured with REAL touch input (hasTouch + isMobile contexts, CDP touch events,
// page.touchscreen) at 390x844, 844x390 and 195x422, right-handed and left-handed.
//  1. touch-action: none on the play surface (canvas wrap, both sticks, the ability pad): the page never scrolls or zooms while playing.
//  2. Layout: every interactive control that sits over the field (sticks, abilities, minimap, aim toggle) is >= 44 px, inside the screen,
//     overlaps no other, and none covers the hero (a 14 px circle at the canvas centre).
//  3. Safe area: --sl / --sr / --sb push the sticks and the pad inward (the notch).
//  4. Fire button: a real touch PRESS on the aim pad (no drag) fires at the nearest enemy in range with aim assist on (p.aim points at it),
//     keeps firing while held, stops on release; a drag still aims where it points.
//  5. Left-handed layout (device pref mm-touch-left = '1', additive, never in pixeltown-save-v1): the move stick is on the right, the aim /
//     fire pad and the abilities on the left; the floating move stick starts in the RIGHT half only; the Settings row exists and writes the pref.
//  6. Reduce motion: with mm-reduce-motion = '1' the sticks have no transition.
// Offline: blockDb, every WebSocket closed, the town stubbed (0 database attempts, asserted).
// Run: BASE=http://localhost:9115/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc25-u-touch.test.js   (SHOT_DIR=<dir> saves screenshots)
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const URL = ORIGIN + '/game/games/mad-maze/index.html?mode=world&test=1&seed=12345&qdate=2030-05-01';
const SHOT = process.env.SHOT_DIR || '';
const SIZES = [[390, 844], [844, 390], [195, 422]];

async function open(browser, w, h, left, extra) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
  const db = await blockDb(ctx); await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>town' }));
  await ctx.addInitScript((o) => { try { localStorage.clear(); if (o.left) localStorage.setItem('mm-touch-left', '1'); Object.keys(o.extra || {}).forEach((k) => localStorage.setItem(k, o.extra[k])); } catch (e) { /* ignore */ } }, { left, extra });
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL);
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.state === 'play' && document.getElementById('rw-minimap'), null, { timeout: 40000 });
  await page.waitForTimeout(900);
  return { ctx, page, db, errors };
}

const GEO = () => {
  const vis = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none';
  const R = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
  const items = {};
  const add = (name, sel) => [...document.querySelectorAll(sel)].filter(vis).forEach((e, i) => { items[name + (i || '')] = R(e); });
  add('move', '#realm-stick-move'); add('aim', '#realm-stick-aim'); add('ab', '.realm-ab'); add('mini', '#rw-minimap'); add('aimbtn', '#realm-aim-btn');
  const c = document.getElementById('realm-canvas-wrap').getBoundingClientRect();
  const hero = { x: c.left + c.width / 2, y: c.top + c.height / 2, r: 14 };
  const names = Object.keys(items); const overlaps = [];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const a = items[names[i]], b = items[names[j]];
    if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1) overlaps.push(names[i] + '/' + names[j]);
  }
  const coverHero = names.filter((n) => { const a = items[n]; const nx = Math.max(a.l, Math.min(hero.x, a.r)), ny = Math.max(a.t, Math.min(hero.y, a.b)); return Math.hypot(nx - hero.x, ny - hero.y) < hero.r; });
  const small = names.filter((n) => items[n].w < 43.5 || items[n].h < 43.5);
  const outside = names.filter((n) => items[n].l < -0.5 || items[n].t < -0.5 || items[n].r > innerWidth + 0.5 || items[n].b > innerHeight + 0.5);
  const ta = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e).touchAction : 'missing'; };
  return { items, overlaps, coverHero, small, outside, hero, vw: innerWidth, vh: innerHeight, sx: document.documentElement.scrollWidth,
    ta: { wrap: ta('#realm-canvas-wrap'), move: ta('#realm-stick-move'), aim: ta('#realm-stick-aim'), ab: ta('#realm-ab-0') } };
};

// real touch through CDP (Input.dispatchTouchEvent): a press that stays down, so a hold can be measured
const touch = async (cdp, type, x, y, id) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: id || 1 }] });

(async () => {
  const browser = await chromium.launch();
  for (const left of [false, true]) {
    for (const [w, h] of SIZES) {
      const L = `[${w}x${h}${left ? ' left' : ''}]`;
      const s = await open(browser, w, h, left);
      const g = await s.page.evaluate(GEO);
      check(`${L} touch-action is none on the canvas, both sticks and the ability pad (no page scroll / zoom while playing)`, Object.values(g.ta).every((v) => v === 'none'), JSON.stringify(g.ta));
      check(`${L} every control over the field is >= 44 px and inside the screen`, g.small.length === 0 && g.outside.length === 0, JSON.stringify({ small: g.small, outside: g.outside }));
      check(`${L} no two controls overlap (sticks, abilities, minimap, aim toggle)`, g.overlaps.length === 0, g.overlaps.join(', '));
      check(`${L} nothing covers the hero (14 px circle at the canvas centre ${Math.round(g.hero.x)},${Math.round(g.hero.y)})`, g.coverHero.length === 0, g.coverHero.join(', '));
      check(`${L} no horizontal page scroll`, g.sx <= g.vw, g.sx + ' > ' + g.vw);
      const mv = g.items.move, am = g.items.aim;
      check(`${L} ${left ? 'left-handed: the move stick is in the right half, the aim / fire pad and abilities in the left half' : 'the move stick is in the left half, the aim / fire pad in the right half'}`,
        left ? (mv.l + mv.w / 2 > w / 2 && am.l + am.w / 2 < w / 2 && g.items.ab.l + g.items.ab.w / 2 < w / 2) : (mv.l + mv.w / 2 < w / 2 && am.l + am.w / 2 > w / 2), JSON.stringify({ mv, am }));
      // safe area: every rule that places a stick or the ability pad from an edge adds env(safe-area-inset-*) or var(--sl / --sr / --sb)
      // (a headless browser has no notch, so the declarations are audited)
      const sa = await s.page.evaluate(() => {
        const bad = []; let n = 0;
        const walk = (rules) => { for (const r of rules) { if (r.cssRules && !r.selectorText) { try { walk(r.cssRules); } catch (e) { /* ignore */ } continue; }
          if (!r.selectorText || !/#realm-stick-(move|aim)|#realm-abilities/.test(r.selectorText) || /\.realm-ab\b|\.knob/.test(r.selectorText)) continue;
          for (const k of ['left', 'right', 'bottom']) { const v = r.style && r.style[k]; if (!v || v === 'auto' || /50%/.test(v)) continue; n++; if (!/env\(safe-area|var\(--s[lrb]\)/.test(v)) bad.push(r.selectorText.slice(-40) + ' ' + k + ':' + v); } } };
        for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch (e) { /* cross-origin */ } }
        return { n, bad };
      });
      check(`${L} safe-area: all ${sa.n} edge offsets of the sticks and the pad add env(safe-area-inset-*) / var(--s*)`, sa.n > 6 && sa.bad.length === 0, JSON.stringify(sa));
      if (SHOT && w === 390 && !left) await s.page.screenshot({ path: SHOT + '/cyc25-touch-390x844.jpg', type: 'jpeg', quality: 70 });
      if (SHOT) await s.page.screenshot({ path: `${SHOT}/cyc25-touch-${w}x${h}${left ? '-left' : ''}.jpg`, type: 'jpeg', quality: 70 });
      check(`${L} no page errors, 0 database attempts`, s.errors.length === 0 && s.db.attempts() === 0, s.errors.join(' | ') + ' db=' + s.db.attempts());
      await s.ctx.close();
    }
  }

  // ---- fire button: real touch press on the aim pad (390x844) ----
  {
    const s = await open(browser, 390, 844, false);
    const cdp = await s.ctx.newCDPSession(s.page);
    const c = await s.page.evaluate(() => { const b = document.getElementById('realm-stick-aim').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    // one quiet enemy up-left of the hero (a 'ring' that never fires); aim must swing to it with no drag at all
    await s.page.evaluate(() => { const a = window.__mm.arena, p = a.player; a.enemies.forEach((e) => { e.active = false; }); const e = a.spawnEnemy('ring', p.x - 150, p.y - 150); e.cd = 999; e.hp = e.maxHp = 1e6; window.__t = { e }; a.aimVec.on = false; });
    await s.page.waitForTimeout(150);
    await touch(cdp, 'touchStart', c.x, c.y);
    await s.page.waitForTimeout(450);
    const f1 = await s.page.evaluate(() => { const a = window.__mm.arena, p = a.player, e = window.__t.e; const want = Math.atan2(e.y - p.y, e.x - p.x); let d = Math.abs(p.aim - want) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d; return { firing: !!a._firing, aimOn: a.aimVec.on, err: d, hp: e.hp }; });
    check('[fire pad] a real touch press on the aim pad (no drag) fires', f1.firing && f1.aimOn, JSON.stringify(f1));
    check('[fire pad] it auto-aims at the nearest enemy (aim within 0.1 rad of it)', f1.err < 0.1, JSON.stringify(f1));
    await s.page.waitForTimeout(500);
    const f2 = await s.page.evaluate(() => window.__t.e.hp);
    check('[fire pad] holding the press keeps shooting and hurts the enemy', f2 < f1.hp, f1.hp + ' -> ' + f2);
    await touch(cdp, 'touchEnd');
    await s.page.waitForTimeout(250);
    const f3 = await s.page.evaluate(() => { const a = window.__mm.arena; return { firing: !!a._firing, on: a.aimVec.on }; });
    check('[fire pad] releasing the touch stops firing', !f3.firing && !f3.on, JSON.stringify(f3));
    // a drag to the right still aims right (manual aim stick unchanged), and with aim assist off a press fires along the last aim
    await touch(cdp, 'touchStart', c.x, c.y); await touch(cdp, 'touchMove', c.x + 44, c.y); await s.page.waitForTimeout(250);
    const d1 = await s.page.evaluate(() => { const a = window.__mm.arena; return { aim: a.player.aim, firing: !!a._firing, vx: a.aimVec.x }; });
    check('[aim stick] dragging right still aims right (|aim| < 0.5 rad) and fires', Math.abs(d1.aim) < 0.5 && d1.firing && d1.vx > 0.6, JSON.stringify(d1));
    await touch(cdp, 'touchEnd');
    await s.page.evaluate(() => { const a = window.__mm.arena; a.setAimAssist(false); a.player.aim = 2.0; });
    await touch(cdp, 'touchStart', c.x, c.y); await s.page.waitForTimeout(250);
    const d2 = await s.page.evaluate(() => { const a = window.__mm.arena; return { aim: a.player.aim, firing: !!a._firing }; });
    check('[fire pad] aim assist off: a press fires along the last aim (not snapped to the enemy)', d2.firing && Math.abs(d2.aim - 2.0) < 0.05, JSON.stringify(d2));
    await touch(cdp, 'touchEnd');
    check('[fire pad] no page errors, 0 database attempts', s.errors.length === 0 && s.db.attempts() === 0, s.errors.join(' | ') + ' db=' + s.db.attempts());
    await s.ctx.close();
  }

  // ---- floating move stick: left half normally, RIGHT half when left-handed (real touch, pref on) ----
  for (const left of [false, true]) {
    const s = await open(browser, 390, 844, left, { 'mm-move-float': '1' });
    const cdp = await s.ctx.newCDPSession(s.page);
    const tryAt = async (x, y) => {
      await touch(cdp, 'touchStart', x, y); await s.page.waitForTimeout(120);
      const r = await s.page.evaluate(() => document.getElementById('realm-stick-move').classList.contains('mm-floating'));
      await touch(cdp, 'touchEnd'); await s.page.waitForTimeout(100); return r;
    };
    const near = await tryAt(left ? 300 : 90, 470), far = await tryAt(left ? 90 : 300, 470);
    check(`[float${left ? ' left' : ''}] a thumb on bare ground in the ${left ? 'right' : 'left'} half floats the move stick, the other half does not`, near === true && far === false, JSON.stringify({ near, far }));
    await s.ctx.close();
  }

  // ---- Settings row writes the pref (additive key; the realm save is untouched) ----
  {
    const s = await open(browser, 390, 844, false);
    const row = await s.page.evaluate(() => { const S = window.MMSettings; return !!S && S.ITEMS.some((x) => x.id === 'touch-left'); });
    check('[settings] a "Left-handed layout" row exists in the shared Settings rows', row === true, String(row));
    const w = await s.page.evaluate(() => { try { const S = window.MMSettings; S.set(localStorage, 'touch-left', true); const v = localStorage.getItem('mm-touch-left'); const g = S.read(localStorage)['touch-left']; S.set(localStorage, 'touch-left', false); return { v, g, off: localStorage.getItem('mm-touch-left'), save: localStorage.getItem('pixeltown-save-v1') === null }; } catch (e) { return { err: String(e) }; } });
    check('[settings] the row writes mm-touch-left = 1 / 0 and never touches pixeltown-save-v1', w.v === '1' && w.g === true && w.off === '0' && w.save === true, JSON.stringify(w));
    const bk = await s.page.evaluate(() => !!window.MMBackup && MMBackup.FLAG_KEYS.indexOf('mm-touch-left') >= 0);
    check('[backup] mm-touch-left is a Backup flag key', bk === true, String(bk));
    await s.ctx.close();
  }

  // ---- reduce motion ----
  {
    const s = await open(browser, 390, 844, false, { 'mm-reduce-motion': '1' });
    const tr = await s.page.evaluate(() => ['realm-stick-move', 'realm-stick-aim', 'realm-ab-0'].map((id) => { const e = document.getElementById(id); const c = getComputedStyle(e), k = e.querySelector('.knob') ? getComputedStyle(e.querySelector('.knob')) : c; return [c.transitionDuration, c.animationName, k.transitionDuration]; }));
    const ok = tr.every((t) => /^(0s,?\s*)*$/.test(t[0]) && (t[1] === 'none' || t[1] === '') && /^(0s,?\s*)*$/.test(t[2]));
    check('[reduce-motion] with mm-reduce-motion=1 the sticks and ability buttons have no transition or animation', ok, JSON.stringify(tr));
    check('[reduce-motion] no page errors, 0 database attempts', s.errors.length === 0 && s.db.attempts() === 0, s.errors.join(' | '));
    await s.ctx.close();
  }
  await browser.close();
  done();
})();
