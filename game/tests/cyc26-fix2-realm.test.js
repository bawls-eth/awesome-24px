// Cycle 26 S (cyc26-fix2), from the cycle 26 Fable beta (game/design/beta/cycle26-beta-realm.md on cyc26-beta). Mad Maze Realm page, real browser.
//  M2. Site storage blocked (the throwingStorage helper: the localStorage getter throws SecurityError): the run starts with the ID-65 "Not saved" chip
//      visible (12 px+, 44 px target), arena.saveOk false, and a real save call keeps it false (saveFails counts it). Before: saveOk true, no chip, no text.
//  M4. A worn Epic T12 wand with Keen Lv 39 / Blast Lv 38 / Venom Lv 38: Forge > Salvage names the equipped slot, every perk level and what was spent
//      (12 px+, inside the screen); Confirm salvage stays a 44 px target that a tap reaches; Sell's "Sure?" shows the same loss line. 1280x720 and 195x422.
//  m7. The Keen Level up button / line say "no visible change: at its limit" (crit 100%); the confirm step says so too.
//  m3. The rarity word and the perk lines of a bag row are >= 12 px.
// Offline: blockDb + every WebSocket closed, db.attempts() === 0. No Firebase write, no chat.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc26-fix2-realm.test.js   (SHOT_DIR=dir for screenshots)
const { chromium } = require('playwright');
const { check, done, blockDb, throwingStorage } = require('./helpers');
const F = require('../shared/mm-gear-forge.js');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1';
const SHOT = process.env.SHOT_DIR || '';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (items, dust, eq) => ({ shards: dust, dust, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items, nextUid: 100, eq });
let W = F.addPerk(F.addPerk(F.addPerk({ n: 1, id: 'sparkwand', r: 3, t: 12, a: 3 }, 'keen'), 'blast'), 'venom');
for (let l = 1; l < 39; l++) W = F.levelUp(W, 0); for (let l = 1; l < 38; l++) { W = F.levelUp(W, 1); W = F.levelUp(W, 2); }
const ITEMS = [JSON.parse(JSON.stringify(W)), { n: 2, id: 'heartcharm', r: 1 }];

async function ctxFor(browser, vp, blocked) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 500, isMobile: vp.width < 500 });
  const db = await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  if (blocked) await throwingStorage(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  return { ctx, page, errors, db };
}
const settle = (page) => page.waitForFunction(() => !document.querySelector('#realm-bp-list button[data-arm]'), null, { timeout: 3000 }).catch(() => {});
async function tap(page, sel, touch) {
  await settle(page); await page.waitForTimeout(950);
  await page.evaluate((s) => { const b = document.querySelector(s); if (b) b.scrollIntoView({ block: 'center' }); }, sel);
  if (touch) await page.tap(sel); else await page.click(sel);
  await settle(page);
}
const reach = (page, sel) => page.evaluate((s) => { const b = document.querySelector(s); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { w: r.width, h: r.height, l: r.left, r: r.right, vw: document.documentElement.clientWidth, hit: !!hit && (hit === b || b.contains(hit)), dis: b.disabled }; }, sel);
const textInfo = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { t: e.textContent, fs: parseFloat(getComputedStyle(e).fontSize), l: r.left, r: r.right, vw: document.documentElement.clientWidth, docW: document.documentElement.scrollWidth }; }, sel);

(async () => {
  const browser = await chromium.launch();
  let attempts = 0;
  try {
    // ---------- M2: blocked storage ----------
    for (const vp of [{ width: 1280, height: 720 }, { width: 195, height: 422 }]) {
      const tag = `M2 ${vp.width}x${vp.height}`;
      const A = await ctxFor(browser, vp, true); const page = A.page;
      await page.goto(MAZE);
      check(`${tag}: the storage getter really throws in this page`, await page.evaluate(() => { try { void window.localStorage; return false; } catch (e) { return true; } }));
      const up = await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 20000 }).then(() => true).catch(() => false);
      check(`${tag}: the Realm runs with storage blocked`, up);
      const chip = await page.waitForFunction(() => { const c = document.getElementById('realm-save-warn'); return c && !c.hidden && c.getBoundingClientRect().width > 0; }, null, { timeout: 5000 }).then(() => true).catch(() => false);
      const st = await page.evaluate(() => { const a = window.__mm.arena; const c = document.getElementById('realm-save-warn'); const r = c ? c.getBoundingClientRect() : null; return { saveOk: a.saveOk, chip: c ? c.textContent : null, fs: c ? parseFloat(getComputedStyle(c).fontSize) : 0, w: r ? r.width : 0, h: r ? r.height : 0 }; });
      check(`${tag}: the "Not saved" chip shows from the start, saveOk false, chip >= 12 px text`, chip && st.saveOk === false && /Not saved/.test(st.chip || '') && st.fs >= 12, JSON.stringify(st));
      const after = await page.evaluate(() => { const a = window.__mm.arena; a.save.shards += 3; const f0 = a.saveFails || 0; const ok = a._persist(a.save); return { ok, saveOk: a.saveOk, fails: (a.saveFails || 0) - f0 }; });
      check(`${tag}: a real save call with blocked storage reports not saved and counts the fail`, after.ok === false && after.saveOk === false && after.fails === 1, JSON.stringify(after));
      if (SHOT) await page.screenshot({ path: `${SHOT}/cyc26-fix2-storage-blocked-${vp.width}.jpg`, quality: 70, type: 'jpeg' });
      check(`${tag}: no page error`, A.errors.length === 0, A.errors.join(' | '));
      attempts += A.db.attempts ? A.db.attempts() : A.db.count();
      await A.ctx.close();
    }
    // ---------- M4 / m7 / m3: salvage + sell warnings, no-gain level, fonts ----------
    for (const vp of [{ width: 1280, height: 720 }, { width: 195, height: 422 }]) {
      const tag = `M4 ${vp.width}x${vp.height}`, touch = vp.width < 500;
      const A = await ctxFor(browser, vp, false); const page = A.page;
      await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
      await page.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, JSON.stringify({ realm: s })); },
        [MM, prof([hero('h-1', 'warlock', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, realm(ITEMS, 9000000, { weapon: 1, charm: 2 })]);
      A.errors.length = 0;
      await page.goto(MAZE);
      await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 20000 });
      await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a._calcStats(); a.setPaused(true); a.renderBackpack(); });
      const fonts = await page.evaluate(() => { const li = document.querySelector('#realm-bp-list li[data-uid="1"]'); const fs = (s) => Array.from(li.querySelectorAll(s)).map((e) => parseFloat(getComputedStyle(e).fontSize)); return { rar: fs('.rar'), afx: fs('.rm-afx, .rm-afx-i') }; });
      check(`${tag}: m3 the rarity word and the perk lines of the bag row are >= 12 px`, fonts.rar.length && fonts.afx.length && fonts.rar.concat(fonts.afx).every((x) => x >= 12), JSON.stringify(fonts));
      await tap(page, 'button.fg[data-forge-open="1"]', touch);
      const ng = await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#realm-bp-forge button[data-forge-lv]')); const k = b.find((x) => /Keen/.test(x.textContent)); const l = Array.from(document.querySelectorAll('#realm-bp-forge .rm-forge-lvdps')); return { k: k ? k.textContent : null, kNo: k ? k.dataset.noGain : null, lines: l.map((x) => x.textContent), others: b.filter((x) => x !== k).map((x) => x.dataset.noGain || '') }; });
      check(`${tag}: m7 the Keen Level up button and line say "no visible change: at its limit (crit 100%)"`, ng.k && ng.kNo === '1' && /no visible change: at its limit/.test(ng.k) && ng.lines.some((t) => /no visible change: at its limit \(crit 100%\)/.test(t)), JSON.stringify(ng));
      await tap(page, '#realm-bp-forge button[data-forge-lv="0"]', touch);
      const cq = await textInfo(page, '#realm-bp-forge .rm-forge-nogain');
      check(`${tag}: m7 the Keen confirm step warns it adds nothing now (12 px+)`, cq && /No visible change: crit 100% is already reached/.test(cq.t) && cq.fs >= 12, JSON.stringify(cq));
      await tap(page, '#realm-bp-forge button[data-forge-no]', touch);
      await tap(page, '#realm-bp-forge button[data-forge-salvage]', touch);
      const sl = await textInfo(page, '#realm-bp-forge .rm-sal-loss');
      check(`${tag}: M4 Salvage names the EQUIPPED weapon, Keen Lv 39 / Blast Lv 38 / Venom Lv 38 and about what was spent`, sl && /EQUIPPED weapon/.test(sl.t) && /Keen Lv 39/.test(sl.t) && /Blast Lv 38/.test(sl.t) && /Venom Lv 38/.test(sl.t) && /about [\d.]+M dust \+ [\d.]+M 💎 spent, not refunded/.test(sl.t), JSON.stringify(sl));
      check(`${tag}: M4 the salvage warning is >= 12 px, inside the screen, no sideways scroll`, sl && sl.fs >= 12 && sl.l >= -0.5 && sl.r <= sl.vw + 0.5 && sl.docW <= sl.vw, JSON.stringify(sl));
      const yes = await reach(page, '#realm-bp-forge button[data-forge-yes="salvage"]');
      check(`${tag}: M4 Confirm salvage is a 44 px target a tap reaches`, yes && yes.w >= 43.5 && yes.h >= 43.5 && yes.hit && yes.r <= yes.vw + 0.5, JSON.stringify(yes));
      if (SHOT) await page.screenshot({ path: `${SHOT}/cyc26-fix2-salvage-ask-${vp.width}.jpg`, quality: 70, type: 'jpeg' });
      await tap(page, '#realm-bp-forge button[data-forge-no]', touch);
      check(`${tag}: Cancel keeps the wand worn with its perk levels`, await page.evaluate(() => { const a = window.__mm.arena; const w = a.save.items.find((x) => x.n === a.save.eq.weapon); return !!w && w.f && w.f.l === 39; }));
      await tap(page, '#realm-bp-forge button[data-forge-open], button.fg[data-forge-open="1"]', touch); // close the forge
      const sr = await reach(page, '#realm-bp-list li[data-uid="1"] button.dc[data-act="sell-ask"]');
      check(`${tag}: the protected Sell is a 44 px target a tap reaches`, sr && sr.h >= 43.5 && sr.w >= 43.5 && sr.hit, JSON.stringify(sr));
      await tap(page, '#realm-bp-list li[data-uid="1"] button.dc[data-act="sell-ask"]', touch);
      await page.waitForTimeout(150);
      const sell = await textInfo(page, '#realm-bp-list .rm-sell-loss');
      const sb = await page.evaluate(() => { const b = document.querySelector('#realm-bp-list li[data-uid="1"] button.dc'); return b ? b.textContent : null; });
      check(`${tag}: M4 Sell's "Sure?" shows the same loss line (worn + perk levels, 12 px+, inside the screen)`, sell && /Sure\? Sell/.test(sb || '') && /EQUIPPED weapon/.test(sell.t) && /Keen Lv 39/.test(sell.t) && sell.fs >= 12 && sell.r <= sell.vw + 0.5, JSON.stringify({ sell, sb }));
      if (SHOT) await page.screenshot({ path: `${SHOT}/cyc26-fix2-sell-ask-${vp.width}.jpg`, quality: 70, type: 'jpeg' });
      await page.waitForTimeout(3300);
      check(`${tag}: after 3 s the Sell button and the line go back (nothing sold)`, await page.evaluate(() => !document.querySelector('#realm-bp-list .rm-sell-loss') && window.__mm.arena.save.items.some((x) => x.n === 1)));
      check(`${tag}: no page error`, A.errors.length === 0, A.errors.join(' | '));
      attempts += A.db.attempts ? A.db.attempts() : A.db.count();
      await A.ctx.close();
    }
    check('no database traffic (db.attempts() === 0)', attempts === 0, String(attempts));
  } catch (e) {
    check('test ran to the end', false, e && e.stack);
  } finally {
    await browser.close();
    done();
  }
})();
