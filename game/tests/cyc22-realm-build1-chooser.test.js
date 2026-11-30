// Cycle 22 S: the ID-64 Dash choice in the real Mad Maze Realm world page (offline). A Lv 4 hero levels to 5 and the Dash card opens once (focus on the
// first option, at the top of the screen, not over the hero); a real click on "Quick dash" stores realm.build1 = "b" and a real Q press starts 2.7 s; a
// reload keeps it; the Settings line shows "Normal dash 3.0 s / Quick dash 2.7 s" and a real click on Normal stores "n" and the next Q is 3.0 s (kept on a
// reload). Two tabs: a still-open tab that holds the older "b" writes after Normal was chosen elsewhere and Normal stays (the newest choice wins, the
// cycle 21 merge problem); an old tab that rewrites the save without build1 / build1T / build1Ask does not lose the choice (the realmB1 mirror), for a
// fresh tab or a resync. "Decide later" (and Esc) bumps build1Ask and the card comes back at the next level-up, never a third time.
// 1280x720, 390x844 and 195x422: targets >= 44 px, text >= 12 px, no horizontal scroll. blockDb + every WebSocket closed, db.attempts() === 0.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc22-realm-build1-chooser.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?mode=world&test=1&offline=1&heropick=0&tutorial=0&seed=12345&qdate=2030-05-01&firstend=0';
const SHOT = process.env.SHOT_DIR || '';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (extra) => Object.assign({ shards: 10, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 4, xp: 0, items: [], nextUid: 1, eq: {} }, extra);
const near = (x, y) => Math.abs(x - y) < 1e-9;
const QUICK = (q) => near(q.max, 2.7) && q.cd > 2.2 && q.cd <= 2.7 + 1e-9; // a real press on the 2.7 s cooldown
const NORMAL = (q) => near(q.max, 3) && q.cd > 2.5 && q.cd <= 3 + 1e-9; // a real press on the 3.0 s cooldown
const stored = (page) => page.evaluate((k) => { const p = JSON.parse(localStorage.getItem(k)); return { b: p.realm.build1 || null, t: p.realm.build1T || 0, k: p.realm.build1Ask || 0, m: p.realmB1 || null }; }, SAVE);

async function newCtx(browser, vp) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 500, isMobile: vp.width < 500 });
  const db = await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  return { ctx, db, errors: [] };
}
async function tab(C, seed) {
  const page = await C.ctx.newPage();
  page.on('pageerror', (e) => C.errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) C.errors.push('console: ' + m.text()); });
  if (seed) {
    await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
    await page.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, JSON.stringify({ realm: s })); },
      [MM, prof([hero('h-1', 'bruiser', 4)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, seed]);
  }
  await page.goto(MAZE);
  await ready(page);
  return page;
}
async function ready(page) {
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active && window.__mm.world, null, { timeout: 30000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a.abilityCd[0] = 0; a.keys = {}; a.moveVec = { x: 1, y: 0 }; });
}
const calm = (page) => page.evaluate(() => { const a = window.__mm.arena; a.enemies.forEach((e) => { e.active = false; }); a.eBullets.forEach((b) => { b.active = false; }); a.player.hp = a.stats.maxHp; });
// level up by real XP (the arena's own _gainXp), then wait (keeping the world quiet) for the card or `ms`
async function levelUp(page, ms) {
  await page.evaluate(() => { const a = window.__mm.arena; a._gainXp(rmXpNeeded(a.save.level)); });
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { await calm(page); if (await page.evaluate(() => window.__mm.world.build1Card().open)) return true; await page.waitForTimeout(150); }
  return false;
}
async function pressQ(page) {
  await page.evaluate(() => { const a = window.__mm.arena; a.abilityCd[0] = 0; a.keys = {}; a.moveVec = { x: 1, y: 0 }; const cw = document.getElementById('realm-canvas-wrap'); if (cw) cw.focus(); });
  await calm(page);
  await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'realm-canvas-wrap', null, { timeout: 3000 }).catch(() => {}); // the key goes to the game
  await page.keyboard.press('q');
  await page.waitForTimeout(60);
  // cd = what the real press started, already counting down (a loaded machine may run a few frames before the read); max = the cooldown the game sets
  // for this Dash right now (_abCd, the value the press used). Both are checked: the press really happened and it used 2.7 / 3.0.
  return page.evaluate(() => { const a = window.__mm.arena; const ab = (a.abilities && a.abilities[0]) || RM_ABILITIES.find((x) => x.id === 'dash'); return { cd: a.abilityCd[0], max: a._abCd(ab), b1: a.save.build1 || null }; });
}
// the card's layout: targets, text sizes, place vs the hero, horizontal scroll
const layout = (page) => page.evaluate(() => {
  const el = document.getElementById('rw-build1'); const r = el.getBoundingClientRect(); const a = window.__mm.arena;
  const bs = Array.from(el.querySelectorAll('button')).map((b) => { const q = b.getBoundingClientRect(); return { h: q.height, w: q.width, fs: parseFloat(getComputedStyle(b).fontSize), right: q.right, left: q.left, top: q.top, bottom: q.bottom }; });
  const cv = document.querySelector('#realm-canvas-wrap canvas') || document.querySelector('canvas'); const cr = cv.getBoundingClientRect(); const cam = a.camera;
  const hy = cr.top + (a.player.y - cam.y) * cr.height / (cam.vh || cr.height), hx = cr.left + (a.player.x - cam.x) * cr.width / (cam.vw || cr.width);
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, bs, headFs: parseFloat(getComputedStyle(el.querySelector('h3')).fontSize), hero: { x: hx, y: hy },
    focus: document.activeElement && document.activeElement.id, scroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1, vw: innerWidth };
});

(async () => {
  const browser = await chromium.launch();
  // ---------- the full flow at 1280x720 (+ the two-tab cases) ----------
  {
    const vp = { width: 1280, height: 720 }; const C = await newCtx(browser, vp);
    const A = await tab(C, realm({}));
    const q0 = await pressQ(A); const open0 = await A.evaluate(() => window.__mm.world.build1Card().open);
    check('old save (Lv 4, no build1): no card before Lv 5, Q is the default 3.0 s', !open0 && NORMAL(q0), JSON.stringify([open0, q0]));
    const shown = await levelUp(A, 8000);
    const L = await layout(A);
    check('1280: Lv 5 opens the Dash card once, focus on the first option (Quick dash)', shown && L.focus === 'rw-b1-quick' && (await A.evaluate(() => window.__mm.world.build1Card().shown)) === 1, JSON.stringify([shown, L.focus]));
    check('1280: the card shows both times (Quick 2.7 s, Normal 3.0 s)', await A.evaluate(() => /2\.7 s/.test(document.getElementById('rw-b1-quick').textContent) && /3\.0 s/.test(document.getElementById('rw-b1-normal').textContent)));
    check('1280: card targets >= 44 px, text >= 12 px, above the hero, no horizontal scroll', L.bs.every((b) => b.h >= 44 && b.fs >= 12) && L.headFs >= 12 && L.bottom < L.hero.y - 24 && L.scroll, JSON.stringify(L));
    if (SHOT) await A.screenshot({ path: `${SHOT}/cyc22-systems-card-1280.jpg`, quality: 70, type: 'jpeg' });
    await A.click('#rw-b1-quick');
    let s = await stored(A);
    check('a real click on Quick dash stores build1 = "b" with a build1T stamp and the realmB1 mirror; the card closes', s.b === 'b' && s.t > 0 && s.m && s.m.b === 'b' && s.m.t === s.t && !(await A.evaluate(() => window.__mm.world.build1Card().open)), JSON.stringify(s));
    let q = await pressQ(A);
    check('after Quick: a real Q press starts 2.7 s', QUICK(q) && q.b1 === 'b', JSON.stringify(q));
    await A.reload(); await ready(A);
    q = await pressQ(A);
    check('reload keeps Quick (2.7 s)', q.b1 === 'b' && QUICK(q), JSON.stringify(q));
    check('a later level-up does not show the card again once chosen', !(await levelUp(A, 3500)));
    // ---- Settings line ----
    await A.evaluate(() => window.__mmAccess.open());
    const line = await A.evaluate(() => Array.from(document.querySelectorAll('#mm-settings button[data-ax="build1"]')).map((b) => ({ v: b.dataset.v, t: b.textContent, on: b.getAttribute('aria-pressed'), h: b.getBoundingClientRect().height })));
    check('Settings shows "Normal dash 3.0 s" / "Quick dash 2.7 s" with Quick pressed', line.length === 2 && /Normal dash 3\.0 s/.test(line[0].t) && /Quick dash 2\.7 s/.test(line[1].t) && line[1].on === 'true' && line[0].on === 'false', JSON.stringify(line));
    if (SHOT) await A.screenshot({ path: `${SHOT}/cyc22-systems-settings-1280.jpg`, quality: 70, type: 'jpeg' });
    await A.click('#mm-settings button[data-ax="build1"][data-v="n"]');
    s = await stored(A);
    check('a real click on Normal dash stores build1 = "n" with a newer stamp', s.b === 'n' && s.t > 0 && s.m && s.m.b === 'n', JSON.stringify(s));
    await A.evaluate(() => window.__mmAccess.close());
    q = await pressQ(A);
    check('after Normal: a real Q press starts 3.0 s', NORMAL(q) && q.b1 === 'n', JSON.stringify(q));
    await A.reload(); await ready(A);
    q = await pressQ(A);
    check('reload keeps Normal (3.0 s, stored "n")', q.b1 === 'n' && NORMAL(q), JSON.stringify(q));

    // ---- two tabs: tab A still holds an OLDER "b" (memory), tab B chooses Normal; A writes; Normal stays ----
    await A.evaluate(() => window.__mm.arena.setBuild1('b'));
    const tOld = await A.evaluate(() => window.__mm.arena.save.build1T); // A's choice and its stamp, before B chooses
    const B = await tab(C, null);
    check('tab B reads Quick from the shared storage', (await B.evaluate(() => window.__mm.arena.save.build1)) === 'b');
    await B.evaluate(() => window.__mm.arena.setBuild1('n'));
    // A's memory still holds its own older choice (a tab that has not resynced yet; a storage event may already have synced it, so it is put back)
    await A.evaluate((t) => { const a = window.__mm.arena; a.save.build1 = 'b'; a.save.build1T = t; a.save.shards += 1; a.onSave(a.save); }, tOld);
    s = await stored(A);
    check('two tabs: a stale tab with the older "b" writes after Normal was chosen elsewhere: Normal stays (newest stamp wins)', s.b === 'n' && (await A.evaluate(() => window.__mm.arena.save.build1)) === 'n', JSON.stringify(s));
    // ---- an old tab rewrites the save without the keys (the way a pre-cycle-21 page writes: { ...stored, realm } with its own cleaner) ----
    await B.evaluate(() => window.__mm.arena.setBuild1('b'));
    const oldWrite = (page) => page.evaluate((k) => { const p = JSON.parse(localStorage.getItem(k)); const r = Object.assign({}, p.realm); delete r.build1; delete r.build1T; delete r.build1Ask; localStorage.setItem(k, JSON.stringify(Object.assign({}, p, { realm: r }))); }, SAVE);
    await oldWrite(B);
    check('the old write really stripped the keys (the mirror is still there)', await B.evaluate((k) => { const p = JSON.parse(localStorage.getItem(k)); return !('build1' in p.realm) && !!p.realmB1; }, SAVE));
    await A.evaluate(() => { const a = window.__mm.arena; a.save.shards += 1; a.onSave(a.save); }); // a modern tab's next write
    s = await stored(A);
    check('after an old tab stripped the choice, the modern tab\'s next write puts Quick back in storage', s.b === 'b' && s.t > 0, JSON.stringify(s));
    await oldWrite(B);
    await A.close(); await B.close();
    const F = await tab(C, null);
    q = await pressQ(F);
    check('a fresh tab opened after the old write reads Quick from the mirror: a real Q press starts 2.7 s', q.b1 === 'b' && QUICK(q), JSON.stringify(q));
    check('1280: no page errors', C.errors.length === 0, C.errors.join(' | '));
    check('1280: no DB traffic (db.attempts() === 0)', C.db.attempts() === 0, String(C.db.attempts()));
    await C.ctx.close();
  }
  // ---------- Decide later / Esc: shown at most twice ----------
  {
    const C = await newCtx(browser, { width: 1280, height: 720 });
    const P = await tab(C, realm({}));
    check('Lv 5: the card opens', await levelUp(P, 8000));
    await P.keyboard.press('Escape');
    let s = await stored(P);
    check('Esc = Decide later: build1Ask 1, no build1, the card closes, focus back on the game', s.k === 1 && !s.b && !(await P.evaluate(() => window.__mm.world.build1Card().open))
      && (await P.evaluate(() => document.activeElement && document.activeElement.id)) === 'realm-canvas-wrap', JSON.stringify(s));
    check('Lv 6: the card comes back (second time)', await levelUp(P, 8000));
    await P.click('#rw-b1-later');
    s = await stored(P);
    check('"Decide later" again: build1Ask 2', s.k === 2 && !s.b, JSON.stringify(s));
    check('Lv 7: never a third time', !(await levelUp(P, 4000)) && (await P.evaluate(() => window.__mm.world.build1Card().shown)) === 2);
    await P.reload(); await ready(P);
    check('after a reload with build1Ask 2: still no card at Lv 8', !(await levelUp(P, 4000)));
    check('Decide later: no page errors, no DB traffic', C.errors.length === 0 && C.db.attempts() === 0, C.errors.join(' | ') + ' ' + C.db.attempts());
    await C.ctx.close();
  }
  // ---------- phones: card + Settings line readable and tappable ----------
  for (const vp of [{ width: 390, height: 844 }, { width: 195, height: 422 }]) {
    const tag = `${vp.width}x${vp.height}`;
    const C = await newCtx(browser, vp);
    const P = await tab(C, realm({}));
    const shown = await levelUp(P, 8000);
    const L = await layout(P);
    check(`${tag}: the card opens at Lv 5`, shown);
    check(`${tag}: card targets >= 44 px, text >= 12 px, all three fully visible (no scrolling), inside the screen, above the hero, no horizontal scroll`,
      L.bs.every((b) => b.h >= 44 && b.fs >= 12 && b.left >= 0 && b.right <= L.vw && b.top >= L.top && b.bottom <= L.bottom + 0.5) && L.headFs >= 12 && L.left >= 0 && L.right <= L.vw && (L.bottom < L.hero.y - 16 || L.top > L.hero.y + 16) && L.scroll, JSON.stringify(L));
    if (SHOT) await P.screenshot({ path: `${SHOT}/cyc22-systems-card-${vp.width}.jpg`, quality: 70, type: 'jpeg' });
    await P.tap('#rw-b1-quick');
    const q = await pressQ(P);
    check(`${tag}: a tap on Quick dash, then Q starts 2.7 s`, q.b1 === 'b' && QUICK(q), JSON.stringify(q));
    await P.evaluate(() => window.__mmAccess.open());
    await P.evaluate(() => { const g = document.getElementById('mm-set-build1'); if (g) g.scrollIntoView({ block: 'center' }); });
    const line = await P.evaluate(() => Array.from(document.querySelectorAll('#mm-settings button[data-ax="build1"]')).map((b) => { const r = b.getBoundingClientRect(); return { h: r.height, fs: parseFloat(getComputedStyle(b).fontSize), l: r.left, r: r.right }; }));
    check(`${tag}: the Settings line buttons are >= 44 px tall, text >= 12 px, inside the screen`, line.length === 2 && line.every((b) => b.h >= 44 && b.fs >= 12 && b.l >= 0 && b.r <= vp.width), JSON.stringify(line));
    if (SHOT) await P.screenshot({ path: `${SHOT}/cyc22-systems-settings-${vp.width}.jpg`, quality: 70, type: 'jpeg' });
    await P.tap('#mm-settings button[data-ax="build1"][data-v="n"]');
    check(`${tag}: a tap on Normal dash stores "n"`, (await stored(P)).b === 'n');
    check(`${tag}: no horizontal scroll with Settings open`, await P.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
    check(`${tag}: no page errors, no DB traffic`, C.errors.length === 0 && C.db.attempts() === 0, C.errors.join(' | ') + ' ' + C.db.attempts());
    await C.ctx.close();
  }
  await browser.close();
  done();
})().catch((e) => { console.error(e); process.exit(1); });
