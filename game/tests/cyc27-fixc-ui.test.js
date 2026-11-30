// Cycle 27 fixC (journey beta 1 + beta 3, phone UI / flow). Offline: blockDb + every WebSocket closed, town/hub stubbed, no chat, no Firebase writes.
//  2  the "Choose your Dash" card is docked BELOW the top HUD on a phone (menu, Leave, goal line stay visible and tappable)
//  3  the Unlock toast is held out of the way while a dialog is open (comes back after), sits below the goal line, and a node never toasts twice
//  4  Nexus help text is not under the move stick; the F slot label is not clipped ('Blizzard'), a locked slot shows only 'Lv7';
//     hero-picker 'Active' tag is 12 px; stats rows show 'Unlocked:' (no literal '[x]'); locked class cards name the class once
//  5  the Trial of Six end card says what to do next; crossing Lv 20 puts the same next step on a banner
//  6  Tab / Shift+Tab stay inside the open pause menu / hero picker, and focus goes back to the opener on close
// Run: BASE=http://localhost:9213/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/tests/cyc27-fixc-ui.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (level, extra) => Object.assign({ shards: 100, dust: 0, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level, xp: 0, items: [], nextUid: 1, eq: {}, gc: ['combine', 'forge', 'epic'] }, extra || {});
const PHONE = { width: 390, height: 844 };

async function open(browser, o) {
  const touch = o.vp.width < 500;
  const ctx = await browser.newContext({ viewport: o.vp, hasTouch: touch, isMobile: touch });
  const db = await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await page.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, s); },
    [MM, prof([hero('h-1', o.cls || 'ranger', o.hlv || 1)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, JSON.stringify({ realm: realm(o.level || 1, o.realm) })]);
  await page.goto(MAZE + '?test=1&offline=1&mode=world&heropick=1&seed=12345');
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  return { ctx, page, errors, db };
}
const lvlTo = (page, lv) => page.evaluate((t) => { const a = window.__mm.arena; let g = 0; while (a.save.level < t && g++ < 9999) a._gainXp(20); }, lv);
const rect = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, b: r.bottom, r: r.right, vis: getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' }; }, sel);
const topAt = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return 'missing'; const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return t === e || e.contains(t) ? 'self' : ((t && (t.id || t.className || t.tagName)) + ''); }, sel);
const active = (page) => page.evaluate(() => { const a = document.activeElement; return a ? (a.id || a.className || a.tagName) : null; });
const inside = (page, sel) => page.evaluate((s) => { const d = document.querySelector(s); const a = document.activeElement; return !!d && !!a && d.contains(a); }, sel);

(async () => {
  const browser = await chromium.launch();
  const all = [];

  // ---- 2: Dash card docked below the HUD (phone) ----
  { const A = await open(browser, { vp: PHONE, cls: 'ranger', level: 3 }); const p = A.page; all.push(A);
    await lvlTo(p, 5);
    await p.waitForFunction(() => { const c = document.getElementById('rw-build1'); return c && !c.hidden; }, null, { timeout: 15000 }).catch(() => {});
    const c = await rect(p, '#rw-build1');
    check('2. the Choose-your-Dash card appears at Lv 5', !!c && c.vis, JSON.stringify(c));
    if (c) {
      const hud = await p.evaluate(() => { let low = 0; ['realm-menu-btn', 'realm-bp-btn', 'realm-board-btn', 'realm-leave-btn', 'rw-goal', 'rw-zone'].forEach((id) => { const e = document.getElementById(id); if (!e || !e.getClientRects().length) return; low = Math.max(low, e.getBoundingClientRect().bottom); }); return low; });
      check('2b. the card starts below the lowest HUD control / goal line (HP, bag, menu, Leave stay visible)', c.y >= hud - 1, 'card top ' + Math.round(c.y) + ' hud bottom ' + Math.round(hud));
      check('2c. the menu button and the Leave button are not covered by the card', (await topAt(p, '#realm-menu-btn')) === 'self' && (await topAt(p, '#realm-leave-btn')) === 'self', (await topAt(p, '#realm-menu-btn')) + ' / ' + (await topAt(p, '#realm-leave-btn')));
      check('2d. the card is on screen with its three buttons >= 44 px and in the top half (the hero in the middle stays visible)', c.b < 844 * 0.5 && (await p.evaluate(() => [...document.querySelectorAll('#rw-build1 button')].every((b) => b.getBoundingClientRect().height >= 44))), JSON.stringify(c));
    }
  }

  // ---- 3: Unlock toast ----
  { const A = await open(browser, { vp: PHONE, cls: 'ranger', level: 1, realm: { build1: 'n' } }); const p = A.page; all.push(A);
    await lvlTo(p, 4);
    await p.waitForFunction(() => { const t = document.getElementById('mm-unlock-toast'); return t && !t.classList.contains('hidden'); }, null, { timeout: 8000 }).catch(() => {});
    const t0 = await rect(p, '#mm-unlock-toast');
    check('3. the Unlock toast shows when the hero reaches a passive (Keen Eye, Lv 4)', !!t0 && t0.vis, JSON.stringify(t0));
    const goal = await rect(p, '#rw-goal');
    if (t0 && goal && goal.vis) check('3b. the toast sits below the goal line (never over it)', t0.y >= goal.b - 1, 'toast top ' + Math.round(t0.y) + ' goal bottom ' + Math.round(goal.b));
    await p.evaluate(() => { window.__mm.arena.openHeroPanel('pick'); }); await p.waitForTimeout(700);
    const t1 = await rect(p, '#mm-unlock-toast');
    check('3c. with the Heroes panel open the toast is out of the way (not over the tabs)', !t1 || !t1.vis, JSON.stringify(t1));
    await p.evaluate(() => { window.__mm.arena.setPaused(false); }); await p.waitForTimeout(700);
    const t2 = await rect(p, '#mm-unlock-toast');
    check('3d. it is held, not dropped: back after the panel closes', !!t2 && t2.vis, JSON.stringify(t2));
    await p.click('#mm-unlock-toast-x'); await p.waitForTimeout(400);
    // the toast for a node already shown never repeats: wipe the stored "seen" list (a lost write) and watch
    await p.evaluate(() => { const k = 'pixeltown-arms-v1'; const a = JSON.parse(localStorage.getItem(k) || '{}'); a.seen = []; localStorage.setItem(k, JSON.stringify(a)); });
    await p.waitForTimeout(1200);
    check('3e. an already shown passive is not toasted again', await p.evaluate(() => { const t = document.getElementById('mm-unlock-toast'); return !t || t.classList.contains('hidden'); }), '');
  }

  // ---- 4: Nexus text vs stick, ability labels, picker + stats wording ----
  { const A = await open(browser, { vp: PHONE, cls: 'ranger', level: 8, realm: { build1: 'n' } }); const p = A.page; all.push(A);
    await p.evaluate(() => { const w = window.__mm.world, a = window.__mm.arena; const s = w.nexus.site; a.player.x = s.x; a.player.y = s.y + w.TILE * 1.5; return !!(w.nexus.open && w.nexus.open()); });
    await p.waitForTimeout(900);
    const ov = await p.evaluate(() => { const t = document.querySelector('#rw-nexus .nx-talk'); const st = document.getElementById('realm-stick-move'); if (!t || !st) return null; const sr = st.getBoundingClientRect(); const rg = document.createRange(); rg.selectNodeContents(t); const rs = [...rg.getClientRects()]; const hit = rs.some((r) => r.width > 0 && r.left < sr.right && r.right > sr.left && r.top < sr.bottom && r.bottom > sr.top); return { hit, stick: [Math.round(sr.left), Math.round(sr.top), Math.round(sr.right), Math.round(sr.bottom)], lines: rs.map((r) => [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]) }; });
    check('4. the Nexus help text is not under the move stick at 390 wide', !!ov && !ov.hit, JSON.stringify(ov));
  }
  { const A = await open(browser, { vp: PHONE, cls: 'frostcaller', level: 1, realm: { build1: 'n' } }); const p = A.page; all.push(A);
    const clip = () => p.evaluate(() => { const bad = []; document.querySelectorAll('#realm-abilities .realm-ab').forEach((b) => { const br = b.getBoundingClientRect(); b.querySelectorAll('.nm,.cd').forEach((e) => { if (getComputedStyle(e).display === 'none' || !e.textContent.trim()) return; const rg = document.createRange(); rg.selectNodeContents(e); const r = rg.getBoundingClientRect(); const cut = e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible'; if (cut || r.width > br.width - 1 || parseFloat(getComputedStyle(e).fontSize) < 12) bad.push(b.id + ' ' + e.className + ' "' + e.textContent + '" w' + Math.round(r.width) + '/' + Math.round(br.width) + ' fs' + getComputedStyle(e).fontSize + (cut ? ' clipped' : '')); }); }); return bad; });
    const c1 = await clip();
    check('4b. locked ability slots (Lv3 / Lv5 / Lv7 Blizzard) show no clipped label and no text under 12 px', c1.length === 0, JSON.stringify(c1));
    await lvlTo(p, 7); await p.waitForTimeout(600);
    const c2 = await clip();
    check('4c. at Lv 7 the Blizzard label fits its 56 px slot', c2.length === 0, JSON.stringify(c2));
  }
  { const A = await open(browser, { vp: { width: 1000, height: 700 }, cls: 'ranger', level: 20, hlv: 20, realm: { build1: 'n' } }); const p = A.page; all.push(A);
    await p.evaluate(() => { window.__mm.arena.openHeroPanel('pick'); }); await p.waitForTimeout(600);
    const pk = await p.evaluate(() => { const tag = document.querySelector('#realm-hero .hp-tag'); const dup = []; document.querySelectorAll('#realm-hero .hp-hero').forEach((b) => { const nm = b.querySelector('.hp-name'); const sub = b.querySelector('.hp-sub'); if (nm && sub && sub.textContent.indexOf(nm.textContent) >= 0 && b.classList.contains('locked')) dup.push(nm.textContent); const t = b.textContent; const n = nm ? nm.textContent : ''; if (b.classList.contains('locked') && n && t.split(n).length - 1 > 1) dup.push(n + ' x' + (t.split(n).length - 1)); if (!b.classList.contains('locked') && sub && sub.textContent.split(n).length > 2) dup.push('owned ' + n); }); return { fs: tag ? parseFloat(getComputedStyle(tag).fontSize) : null, dup, locked: document.querySelectorAll('#realm-hero .hp-hero.locked').length, own: (document.querySelector('#realm-hero .hp-hero:not(.locked)') || {}).textContent }; });
    check('4d. the hero-picker Active tag is 12 px', pk.fs !== null && pk.fs >= 12, JSON.stringify(pk));
    check('4e. locked class cards and an owned hero card name the class once', pk.locked > 0 && pk.dup.length === 0, JSON.stringify(pk));
    await p.evaluate(() => { window.__mm.arena.openHeroPanel('stats'); }); await p.waitForTimeout(600);
    const stx = await p.evaluate(() => document.getElementById('realm-hero').textContent);
    check('4f. the stats rows show "Unlocked" for reached passives and never a literal [x]', /Unlocked/.test(stx) && stx.indexOf('[x]') < 0, stx.slice(0, 240));
  }

  // ---- 5: end cards ----
  { const A = await open(browser, { vp: { width: 1000, height: 700 }, cls: 'ranger', level: 20, hlv: 20, realm: { build1: 'n' } }); const p = A.page; all.push(A);
    await p.evaluate(() => { const a = window.__mm.arena; a.player.iframes = 1e9; a._hitPlayer = () => {}; });
    const E = (fn) => p.evaluate(`(${fn.toString()})(window.__mm.arena, window.__mm.world)`);
    const r0 = await E((a, w) => String(w.rush.start()));
    for (let i = 0; i < 6; i++) { await E((a, w) => { const e = w.rush.entity(); if (e) { e.invuln = 0; let k = 0; while (e.active && k++ < 200) a._hitEnemy(e, 1e6); } return 1; }); await p.waitForTimeout(150); if (i < 5) await E((a, w) => w.rush.next()); }
    await p.waitForTimeout(400);
    const end = await p.evaluate(() => { const el = document.getElementById('rw-rush'); const n = document.getElementById('rw-rush-after'); return { phase: window.__mm.world.rush.state().phase, shown: !!el && !el.classList.contains('hidden'), after: n ? n.textContent : null, fs: n ? parseFloat(getComputedStyle(n).fontSize) : null }; });
    check('5. after the sixth boss the Trial card says what to do next (second hero, new classes), 12 px or more', r0 === 'rush' && end.phase === 'done' && end.shown && /second hero/.test(end.after || '') && /Lv 5, 10 and 20/.test(end.after || '') && end.fs >= 12, JSON.stringify(end));
  }
  { const A = await open(browser, { vp: { width: 1000, height: 700 }, cls: 'ranger', level: 19, hlv: 19, realm: { build1: 'n' } }); const p = A.page; all.push(A);
    await lvlTo(p, 20);
    await p.waitForFunction(() => /Trial of Six/.test((document.getElementById('realm-banner') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
    const bn = await p.evaluate(() => { const b = document.getElementById('realm-banner'); return { t: b ? b.textContent : '', fs: b ? parseFloat(getComputedStyle(b).fontSize) : 0 }; });
    check('5b. reaching Lv 20 puts "what now" (the Trial of Six, a 2nd hero) on a 12 px+ banner', /Level 20/.test(bn.t) && /Trial of Six/.test(bn.t) && /2nd hero/.test(bn.t) && bn.fs >= 12, JSON.stringify(bn));
  }

  // ---- 6: focus trap ----
  { const A = await open(browser, { vp: { width: 1000, height: 700 }, cls: 'ranger', level: 20, hlv: 20, realm: { build1: 'n' } }); const p = A.page; all.push(A);
    await p.focus('#realm-menu-btn');
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    check('6. the pause menu is open', (await rect(p, '#realm-pause')) !== null);
    let ok = true; const seen = [];
    for (let i = 0; i < 30; i++) { await p.keyboard.press('Tab'); if (!(await inside(p, '#realm-pause'))) { ok = false; seen.push(i + ':' + (await active(p))); break; } }
    check('6b. 30 x Tab never leaves the pause menu', ok, seen.join(','));
    for (let i = 0; i < 30; i++) { await p.keyboard.press('Shift+Tab'); if (!(await inside(p, '#realm-pause'))) { ok = false; seen.push('s' + i + ':' + (await active(p))); break; } }
    check('6c. 30 x Shift+Tab never leaves the pause menu', ok, seen.join(','));
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    check('6d. closing the menu returns focus to the menu button that opened it', (await active(p)) === 'realm-menu-btn', String(await active(p)));
    await p.evaluate(() => { window.__mm.arena.openHeroPanel('pick'); }); await p.waitForTimeout(500);
    ok = true; seen.length = 0;
    for (let i = 0; i < 40; i++) { await p.keyboard.press(i % 2 ? 'Shift+Tab' : 'Tab'); if (!(await inside(p, '#realm-hero'))) { ok = false; seen.push(i + ':' + (await active(p))); break; } }
    check('6e. Tab inside the hero picker stays in the picker', ok, seen.join(','));
  }

  check('no page errors in any run', all.every((a) => a.errors.length === 0), all.map((a) => a.errors.join('|')).join(' || '));
  check('no database traffic in any run', all.every((a) => a.db.attempts() === 0), all.map((a) => a.db.attempts()).join(','));
  for (const a of all) await a.ctx.close();
  await browser.close();
  done();
})();
