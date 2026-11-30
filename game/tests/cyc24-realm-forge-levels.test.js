// Cycle 24 S (owner: "realm bullet weapons should have stacked perks so you can max weapons to very high levels stacking perks of the same to add more
// dps"): the forge levels a forged WEAPON perk through the real buttons, on the Mad Maze Realm page, at 1280x720, 390x844 and 195x422.
//  - a T9 Rare Spark Wand with a forged Swift: the forge shows "Swift ... Lv 1/50 -> Lv 2", the damage/s before -> after and the cost, and a
//    "Level up Swift" button (>= 44 px, text >= 12 px); tap it, then Confirm: charged exactly the shown cost, the item has f.l = 2, the stats rate went up
//    by the shown amount (damage/s after = what the panel said), the displayed level reads Lv 2/50; three level-ups in a row (cost x1.25 each);
//  - the backpack row says "(forged, Lv 4/50)" and the compare line "Lv 4"; the levels survive a reload;
//  - the cycle 20 cap note is not shown below the levelled ceiling; no horizontal scroll; every forge target >= 44 px, text >= 12 px;
//  - ?stack=0: no level UI, a stored level is ignored in the stats (the old numbers).
// Offline: blockDb + every WebSocket closed, db.attempts() === 0.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc24-realm-forge-levels.test.js   (SHOT_DIR=dir for screenshots)
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1';
const SHOT = process.env.SHOT_DIR || '';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (items) => ({ shards: 3000, dust: 3000, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items, nextUid: 100, eq: { weapon: 1 } });
const ITEMS = [{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 0.037 } }];

async function open(browser, query, vp, items) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 500, isMobile: vp.width < 500 });
  const db = await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await page.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, JSON.stringify({ realm: s })); },
    [MM, prof([hero('h-1', 'bruiser', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, realm(items || ITEMS)]);
  errors.length = 0;
  await page.goto(MAZE + (query || ''));
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a._calcStats(); a.setPaused(true); });
  return { ctx, page, errors, db };
}
const settle = (page) => page.waitForFunction(() => !document.querySelector('#realm-bp-list button[data-arm]'), null, { timeout: 3000 }).catch(() => {});
async function tap(page, sel) {
  await settle(page);
  await page.waitForTimeout(450); // RM_FORGE_ARM_MS
  await page.evaluate((s) => { const b = document.querySelector(s); if (b) b.scrollIntoView({ block: 'center' }); }, sel);
  await page.click(sel);
  await settle(page);
}
const ui = (page) => page.evaluate(() => {
  const box = document.getElementById('realm-bp-forge'); const a = window.__mm.arena; const s = a._calcStats();
  const bt = (b) => { const r = b.getBoundingClientRect(); return { t: b.textContent, h: r.height, w: r.width, dis: b.disabled, fs: parseFloat(getComputedStyle(b).fontSize), d: Object.assign({}, b.dataset) }; };
  const w = a.save.items.find((x) => x.n === a.save.eq.weapon);
  const lv = box ? Array.from(box.querySelectorAll('.rm-forge-lv')).map((e) => ({ t: e.textContent, fs: parseFloat(getComputedStyle(e).fontSize), lv: e.dataset.lv })) : [];
  const dps = box ? Array.from(box.querySelectorAll('.rm-forge-lvdps')).map((e) => ({ t: e.textContent, fs: parseFloat(getComputedStyle(e).fontSize), a: Number(e.dataset.dps), b: Number(e.dataset.dpsNext) })) : [];
  const texts = box ? Array.from(box.querySelectorAll('*')).filter((e) => e.children.length === 0 && e.textContent.trim()).map((e) => parseFloat(getComputedStyle(e).fontSize)) : [];
  return { box: box ? box.textContent : '', btns: box ? Array.from(box.querySelectorAll('button.fg')).map(bt) : [], lv, dps, minFs: texts.length ? Math.min(...texts) : 0, dust: a.save.dust, shards: a.save.shards,
    w: w ? JSON.parse(JSON.stringify(w)) : null, rate: s.rate, dpsNow: a._gearDps(s), cap: a.powerAtCap(), capNotes: box ? box.querySelectorAll('.rm-forge-cap').length : -1,
    docW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth };
});

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 195, height: 422 }]) {
    const tag = `${vp.width}x${vp.height}`;
    const A = await open(browser, '', vp); const page = A.page;
    await tap(page, 'button.fg[data-forge-open="1"]');
    let u = await ui(page);
    const rate0 = u.rate;
    check(`${tag}: the forge shows "Swift ... Lv 1/50 → Lv 2" with the next value`, u.lv.length === 1 && /^Swift \+3\.7% fire rate · Lv 1\/50 → Lv 2: Swift \+6\.7% fire rate$/.test(u.lv[0].t), JSON.stringify(u.lv));
    const lb = u.btns.find((b) => b.d.forgeLv === '0');
    check(`${tag}: a "Level up Swift → Lv 2" button with the cost (T9 Rare base 80 dust + 75 shards x 1.25)`, lb && /Level up Swift → Lv 2 · 100 dust \+ 94 💎/.test(lb.t) && !lb.dis, JSON.stringify(lb));
    check(`${tag}: the damage/s before -> after line (after > before)`, u.dps.length === 1 && u.dps[0].b > u.dps[0].a && /^Damage\/s [\d.]+ → [\d.]+ \(\+[\d.]+%\) · 100 dust \+ 94 💎$/.test(u.dps[0].t) && Math.abs(u.dps[0].a - u.dpsNow) < 1e-6, JSON.stringify(u.dps) + ' now ' + u.dpsNow);
    const promised = u.dps[0].b;
    await tap(page, 'button.fg[data-forge-lv="0"]');
    u = await ui(page);
    check(`${tag}: Level up asks first (the confirm repeats the cost and damage/s)`, /Level up Swift \+3\.7% fire rate to Lv 2\/50 \(Swift \+6\.7% fire rate\) for 100 dust \+ 94 💎\? Damage\/s/.test(u.box) && u.btns.some((b) => b.d.forgeYes === 'level'), u.box);
    await tap(page, 'button.fg[data-forge-yes="level"]');
    u = await ui(page);
    check(`${tag}: confirm: charged exactly 100 dust + 94 shards, the item has f.l = 2 (stored v still the level-1 value)`, 3000 - u.dust === 100 && 3000 - u.shards === 94 && u.w.f.id === 'swift' && u.w.f.l === 2 && u.w.f.v === 0.037, JSON.stringify({ d: u.dust, s: u.shards, w: u.w }));
    check(`${tag}: the stats went up: fire rate higher, damage/s = what the panel promised`, u.rate > rate0 && Math.abs(u.dpsNow - promised) < 1e-6, JSON.stringify({ rate0, rate: u.rate, dps: u.dpsNow, promised }));
    check(`${tag}: the panel now reads Lv 2/50 → Lv 3 with the next cost (x1.25: 125 dust + 117)`, u.lv[0] && u.lv[0].lv === '2' && /Lv 2\/50 → Lv 3/.test(u.lv[0].t) && u.btns.some((b) => b.d.forgeLv === '0' && /→ Lv 3 · 125 dust \+ 117 💎/.test(b.t)), JSON.stringify(u.lv) + JSON.stringify(u.btns.map((b) => b.t)));
    const costs = [];
    for (let k = 0; k < 2; k++) {
      const before = await ui(page); const b = before.btns.find((x) => x.d.forgeLv === '0'); costs.push(Number(b.d.dust));
      await tap(page, 'button.fg[data-forge-lv="0"]'); await tap(page, 'button.fg[data-forge-yes="level"]');
    }
    u = await ui(page);
    check(`${tag}: two more level-ups: Lv 4, charged 125 + 156 dust (geometric)`, u.w.f.l === 4 && JSON.stringify(costs) === '[125,156]' && 3000 - u.dust === 100 + 125 + 156 && /Lv 4\/50 → Lv 5/.test(u.lv[0].t), JSON.stringify({ costs, w: u.w, dust: u.dust }));
    check(`${tag}: every forge target >= 44 px, every forge text >= 12 px, no horizontal scroll`, u.btns.every((b) => b.h >= 44 && b.w >= 44 && b.fs >= 12) && u.minFs >= 12 && u.docW <= u.vw, JSON.stringify({ b: u.btns.map((b) => [b.h, b.w, b.fs]), minFs: u.minFs, docW: u.docW, vw: u.vw }));
    check(`${tag}: no cap note (owner: no DPS cap with stacking on)`, !u.cap && u.capNotes === 0, JSON.stringify({ cap: u.cap, n: u.capNotes }));
    if (SHOT) { await page.evaluate(() => document.getElementById('realm-bp-forge').scrollIntoView({ block: 'start' })); await page.screenshot({ path: `${SHOT}/cyc24-systems-forge-levels-${vp.width}.jpg`, quality: 70, type: 'jpeg' }); }
    const row = await page.evaluate(() => { const a = window.__mm.arena; const uid = a.save.eq.weapon; return { row: Array.from(document.querySelectorAll(`#realm-bp-list li[data-uid="${uid}"] .rm-afx-i[data-forged="1"]`)).map((e) => e.textContent), cmp: a._cmpHtml(a.save.items.find((x) => x.n === uid), true) }; });
    check(`${tag}: the backpack row shows "(forged, Lv 4/50)" and the compare line "Lv 4"`, row.row.some((t) => /Swift .*\(forged, Lv 4\/50\)/.test(t)) && /Swift \+[\d.]+% fire rate Lv 4/.test(row.cmp), JSON.stringify(row));
    await page.reload();
    await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 15000 });
    const rl = await page.evaluate(() => { const a = window.__mm.arena; const w = a.save.items.find((x) => x.n === a.save.eq.weapon); return w ? JSON.parse(JSON.stringify(w)) : null; });
    check(`${tag}: the level survives a reload`, rl && rl.f && rl.f.l === 4, JSON.stringify(rl));
    check(`${tag}: no DB traffic (db.attempts() === 0)`, A.db.attempts() === 0, JSON.stringify({ http: A.db.http, ws: A.db.ws }));
    errs.push(...A.errors); await A.ctx.close();
  }
  // ---- no DPS cap, engine-safe (cycle 24 owner: "There shouldn't be a cap on dps") ----
  { const HI = [{ n: 1, id: 'sparkwand', r: 3, t: 12, a: 4, sig: 'venom', f: { id: 'swift', v: 0.054, l: 50 }, fx: [{ id: 'keen', v: 0.081, l: 50 }, { id: 'pierce', v: 1, l: 50 }] }];
    const H = await open(browser, '', { width: 390, height: 844 }, HI);
    const h = await H.page.evaluate(() => { const a = window.__mm.arena; const s = a._calcStats(); const it = a.save.items[0]; const keep = [it.f, it.fx]; it.f = { id: 'swift', v: 0.054 }; it.fx = [{ id: 'keen', v: 0.081 }, { id: 'pierce', v: 1 }]; a.markStatsDirty();
      const s1 = a._calcStats(); it.f = keep[0]; it.fx = keep[1]; a.markStatsDirty(); a._calcStats();
      a.player._stm = { dmg: 1, rate: 3, speed: 1 }; a.markStatsDirty(); const sf = a._calcStats(); a.player._stm = null; a.markStatsDirty(); a._calcStats(); // a x3 fire-rate status pushes the hero past the engine limit
      return { rate: s.rate, dmg: s.dmg, crit: s.crit, pierce: s.pierce, dps: a._gearDps(s), dps1: a._gearDps(s1), rate1: s1.rate, fast: { rate: sf.rate, dmg: sf.dmg, dps: a._gearDps(sf) }, txt: [a._numTxt(9999.5, 0), a._numTxt(12500, 0), a._numTxt(3.2e6, -1), a._numTxt(4.1e9, 2)] }; });
    check('Lv 50 perks: damage/s far above level 1 (no cap), fire rate held at the 20 shots/s engine limit (the surplus became damage), crit <= 100%, pierce 3, all finite; with a x3 rate status the rate stops at 20 shots/s and DPS is still exactly x3 (surplus -> damage)', h.dps > h.dps1 * 2 && h.rate <= 20 + 1e-9 && h.crit <= 1 && h.crit > 0.5 && h.pierce === 3 && [h.rate, h.dmg, h.dps].every(Number.isFinite) &&
      Math.abs(h.fast.rate - 20) < 1e-9 && h.fast.dmg > h.dmg * 1.5 && Math.abs(h.fast.dps / h.dps - 3) < 1e-6, JSON.stringify(h));
    check('compact damage numbers: 9999.5 stays, 12.5K, 3.2M!, 4.1B ×2', JSON.stringify(h.txt) === JSON.stringify(['9999.5', '12.5K', '3.2M!', '4.1B ×2']), JSON.stringify(h.txt));
    check('Lv 50: no DB traffic', H.db.attempts() === 0); errs.push(...H.errors); await H.ctx.close(); }
  // ---- ?stack=0: no levels anywhere (the old numbers) ----
  const LV = [{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 0.037, l: 6 } }];
  const B = await open(browser, '&stack=0', { width: 1280, height: 720 }, LV);
  const C = await open(browser, '&stack=0', { width: 1280, height: 720 }, ITEMS);
  const off = await B.page.evaluate(() => { const a = window.__mm.arena; return { rate: a._calcStats().rate, lvo: a.forgeLevelOptions(1), f: a.save.items[0].f }; });
  const off0 = await C.page.evaluate(() => window.__mm.arena._calcStats().rate);
  await tap(B.page, 'button.fg[data-forge-open="1"]');
  const ub = await ui(B.page);
  check('?stack=0: a stored level is ignored in the stats (same fire rate as level 1) but kept in the save', off.rate === off0 && off.lvo === null && off.f.l === 6, JSON.stringify({ off, off0 }));
  check('?stack=0: no level UI in the forge', ub.lv.length === 0 && !ub.btns.some((b) => b.d.forgeLv !== undefined) && !/Lv \d+\/50/.test(ub.box), ub.box);
  check('?stack=0: no DB traffic', B.db.attempts() === 0 && C.db.attempts() === 0);
  errs.push(...B.errors, ...C.errors); await B.ctx.close(); await C.ctx.close();
  check('no page or console errors', errs.length === 0, errs.join(' | '));
  await browser.close();
  done();
})();
