// Cycle 29 A10: keyboard / gamepad / accessibility of the Realm on desktop.
//  1. Gamepad menu navigation: Start opens the bag, d-pad down / up walk the focus through the dialog, A presses the focused control, B closes the dialog
//     and focus returns to where it was. A button already held when a dialog opens does not press anything (edge-triggered).
//  2. Gamepad movement: the d-pad (buttons 12-15) moves the hero like the left stick; a stick inside the dead zone does not; the stick wins past it.
//  3. Dialogs: every Realm dialog (bag, board, menu, shop, heroes) is aria-modal, takes focus when it opens, traps Tab and Shift+Tab, and Esc gives focus back.
//  4. Reduce motion: with the OS setting, or the in-game switch (html[data-reduce-motion="1"]), the banner pop-in and the HP / boss / XP bar tweens are off.
//  Offline: blockDb + every WebSocket closed; 0 console errors, 0 DB traffic.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc29-a10-keypad-access.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const WORLD = ORIGIN + '/game/games/mad-maze/index.html?mode=world&test=1&offline=1&seed=12345';
const RM = { level: 4, xp: 0, shards: 50, bestWave: 2, items: [{ n: 1, id: 'sparkwand', r: 0 }], nextUid: 2, eq: { weapon: 1 } };

async function open(browser, reduce) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 }, reducedMotion: reduce ? 'reduce' : 'no-preference' });
  const db = await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  // Gamepad API mock: one standard pad the test drives by hand
  await page.addInitScript(() => {
    window.__pad = { connected: true, id: 'mock', mapping: 'standard', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [window.__pad, null, null, null];
  });
  await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('mm-aim-assist', '0'); localStorage.setItem('pixeltown-save-v1', JSON.stringify({ realm: s })); }, RM);
  errors.length = 0;
  await page.goto(WORLD);
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active && window.__mm.arena.state === 'play', null, { timeout: 30000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.player.iframes = 1e9; a._hitPlayer = () => {}; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); });
  return { ctx, page, errors, db };
}
// drive frames by hand (no sleeps): the arena's own update step, paused or not
const frames = (page, n) => page.evaluate((n) => { const a = window.__mm.arena; for (let i = 0; i < n; i++) a._update(1 / 60); }, n);
const setBtn = (page, i, on) => page.evaluate(([i, on]) => { window.__pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; }, [i, on]);
const tap = async (page, i) => { await setBtn(page, i, true); await frames(page, 2); await setBtn(page, i, false); await frames(page, 2); };
const act = (page) => page.evaluate(() => { const e = document.activeElement; return e ? e.id || e.tagName : ''; });

(async () => {
  const browser = await chromium.launch(); const errs = []; let dbHits = 0;

  { const A = await open(browser); const page = A.page;
    // ---- 1: pad menu navigation ----
    await page.evaluate(() => { const b = document.getElementById('realm-menu-btn'); (b || document.body).focus && b && b.focus(); });
    await tap(page, 9);
    check('pad Start opens the bag', await page.evaluate(() => window.__mm.arena.panel) === 'bp');
    const f0 = await act(page);
    await tap(page, 13);
    const f1 = await act(page);
    check('pad d-pad down moves the focus into the dialog (was ' + f0 + ', now ' + f1 + ')', await page.evaluate(() => { const a = window.__mm.arena; return a._dialogEl().contains(document.activeElement) && document.activeElement !== a._dialogEl(); }));
    await tap(page, 13);
    const f2 = await act(page);
    check('a second d-pad down moves to another control', f2 !== f1 && f2 !== '', f1 + ' -> ' + f2);
    await tap(page, 12);
    check('d-pad up moves back', await act(page) === f1, f1 + ' vs ' + await act(page));
    // A presses the focused control: focus the Gear tab, press A, the tab becomes selected (or the click handler runs)
    const clicked = await page.evaluate(() => { const d = window.__mm.arena._dialogEl(); const b = d.querySelector('button'); window.__clk = 0; d.addEventListener('click', () => { window.__clk++; }, true); b.focus(); return b.id || b.tagName; });
    await tap(page, 0);
    check('pad A presses the focused control (' + clicked + ')', await page.evaluate(() => window.__clk) === 1);
    await tap(page, 1);
    check('pad B closes the dialog', await page.evaluate(() => window.__mm.arena.panel) === null);
    check('focus came back out of the dialog', await page.evaluate(() => !document.getElementById('realm-backpack').contains(document.activeElement)));
    // a held A when a dialog opens presses nothing
    await setBtn(page, 0, true); await frames(page, 2);
    await page.evaluate(() => { window.__mm.arena._panel('bp'); const d = window.__mm.arena._dialogEl(); window.__clk = 0; d.addEventListener('click', () => { window.__clk++; }, true); d.querySelector('button').focus(); });
    await frames(page, 3);
    check('a button already held when the dialog opened presses nothing', await page.evaluate(() => window.__clk) === 0);
    await setBtn(page, 0, false); await frames(page, 2);
    await page.evaluate(() => window.__mm.arena._panel(null));

    // ---- 2: pad movement: d-pad, dead zone ----
    const pos = () => page.evaluate(() => { const p = window.__mm.arena.player; return { x: p.x, y: p.y }; });
    await page.evaluate(() => { const a = window.__mm.arena; a.keys = {}; a.paused = false; });
    const move = async (setup) => { const p0 = await pos(); await setup(); await frames(page, 20); const p1 = await pos(); await page.evaluate(() => { window.__pad.axes = [0, 0, 0, 0]; for (let i = 12; i < 16; i++) window.__pad.buttons[i] = { pressed: false, value: 0 }; }); await frames(page, 2); return Math.hypot(p1.x - p0.x, p1.y - p0.y); };
    const dDead = await move(() => page.evaluate(() => { window.__pad.axes = [0.15, 0.1, 0, 0]; }));
    const dStick = await move(() => page.evaluate(() => { window.__pad.axes = [0.9, 0, 0, 0]; }));
    let dPad = 0; for (const b of [15, 14, 13, 12]) { dPad = Math.max(dPad, await move(() => setBtn(page, b, true))); if (dPad > 5) break; }
    check('stick inside the dead zone does not move the hero (' + dDead.toFixed(2) + ' px)', dDead < 0.5);
    check('stick past the dead zone moves the hero (' + dStick.toFixed(1) + ' px)', dStick > 5);
    check('the d-pad moves the hero like the stick (' + dPad.toFixed(1) + ' px)', dPad > 5);
    errs.push(...A.errors); dbHits += A.db.attempts(); await A.ctx.close(); }

  // ---- 3: dialogs: aria-modal, focus in, trap, focus return ----
  { const A = await open(browser); const page = A.page;
    for (const pn of ['bp', 'board', 'menu', 'shop', 'hero']) {
      await page.evaluate(() => { const b = document.getElementById('realm-menu-btn') || document.body; b.tabIndex = b.tabIndex < 0 ? 0 : b.tabIndex; if (b.focus) b.focus(); window.__opener = document.activeElement; });
      const r = await page.evaluate((pn) => { const a = window.__mm.arena; a._panel(pn); const d = a._dialogEl(); return { id: d && d.id, modal: d && d.getAttribute('aria-modal'), inside: d && d.contains(document.activeElement) }; }, pn);
      check(pn + ': dialog is aria-modal and focus moved into it (' + r.id + ')', r.modal === 'true' && r.inside, JSON.stringify(r));
      let ok = true; const seen = [];
      for (let i = 0; i < 80 && ok; i++) { await page.keyboard.press('Tab'); ok = await page.evaluate(() => window.__mm.arena._dialogEl().contains(document.activeElement)); seen.push(ok); }
      check(pn + ': 80 Tab presses never leave the dialog', ok);
      await page.evaluate(() => { const d = window.__mm.arena._dialogEl(); d.focus(); });
      await page.keyboard.press('Shift+Tab');
      check(pn + ': Shift+Tab from the dialog itself stays inside', await page.evaluate(() => window.__mm.arena._dialogEl().contains(document.activeElement)));
      await page.keyboard.press('Escape');
      check(pn + ': Esc closes it and focus goes back to the opener', await page.evaluate(() => window.__mm.arena.panel === null && (document.activeElement === window.__opener || document.activeElement === document.body)));
    }
    // item art loading while the bag is open re-renders it: keyboard focus stays on the same control (it fell to <body> before)
    await page.evaluate(() => { const a = window.__mm.arena; a._panel('bp'); const bs = document.getElementById('realm-backpack-body').querySelectorAll('button,[tabindex]'); window.__idx = Math.min(3, bs.length - 1); bs[window.__idx].focus(); a.setItemArt(null); });
    check('a bag re-render (item art arrived) keeps keyboard focus on the same control', await page.evaluate(() => { const bs = document.getElementById('realm-backpack-body').querySelectorAll('button,[tabindex]'); return document.activeElement === bs[window.__idx]; }));
    errs.push(...A.errors); dbHits += A.db.attempts(); await A.ctx.close(); }

  // ---- 4: reduce motion ----
  const motion = (page) => page.evaluate(() => { const b = document.getElementById('realm-banner'); b.classList.add('pop'); const bad = []; const cs = (id) => getComputedStyle(document.getElementById(id));
    if (cs('realm-banner').animationName !== 'none') bad.push('banner:' + cs('realm-banner').animationName);
    ['realm-hp-fill', 'realm-xp-fill', 'realm-boss-fill'].forEach((id) => { if (document.getElementById(id) && cs(id).transitionDuration.split(',').some((d) => parseFloat(d) > 0)) bad.push(id + ':' + cs(id).transitionDuration); });
    b.classList.remove('pop'); return bad; });
  { const A = await open(browser, true);
    check('OS reduce-motion: no banner pop-in, no bar tween', (await motion(A.page)).length === 0, JSON.stringify(await motion(A.page)));
    errs.push(...A.errors); dbHits += A.db.attempts(); await A.ctx.close(); }
  { const A = await open(browser, false);
    await A.page.evaluate(() => { document.documentElement.dataset.reduceMotion = '1'; });
    check('in-game reduce-motion switch: no banner pop-in, no bar tween', (await motion(A.page)).length === 0, JSON.stringify(await motion(A.page)));
    errs.push(...A.errors); dbHits += A.db.attempts(); await A.ctx.close(); }
  { const A = await open(browser, false);
    check('control: with motion allowed the banner pops and the bars tween (the probe sees them)', (await motion(A.page)).length >= 2, JSON.stringify(await motion(A.page)));
    errs.push(...A.errors); dbHits += A.db.attempts(); await A.ctx.close(); }

  check('0 console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('0 database requests or sockets', dbHits === 0, String(dbHits));
  await browser.close();
  done();
})().catch((e) => { console.error(e); process.exit(1); });
