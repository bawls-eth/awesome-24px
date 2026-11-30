// Cycle 25 S (cyc25-gear): the real Mad Maze Realm page at 1280x720, 390x844 and 195x422 (a bruiser: heavy armour), real taps.
//  0. D econ P2: a combine that would spend the worn wand first asks "Sure?" naming it; Confirm combine runs it.
//  1. Owner bug "I had weapon disappear upon combine and stats were lost": a WEAKER Common wand is worn, a Rare T9 Spark Wand and an Uncommon wand
//     are in the bag. Combine is tapped from EACH of the three rows (the save is reset between taps): the hint says the worn wand is used and the
//     Epic T9 Spark Wand takes its place; after the tap the weapon slot is NOT empty, the Epic T9 Spark Wand is worn, and the Stats panel's Damage row
//     shows the survivor's damage (> the no-gear base, = _calcStats).
//  2. Owner "Fix armour upgrade levels": a worn T12 Epic heavy cuirass with a forged Ward: the forge shows "Ward ... Lv 1/50 → Lv 2", a real
//     HP / guard before -> after line and a Level up button (>= 44 px, 12 px); Level up + Confirm: charged the shown cost, f.l = 2, guard = the shown after.
//  3. Replace on that levelled perk: the warning "This loses Ward ... Lv 2 ... not refunded" (>= 12 px) on the pick list and on the confirm, the
//     confirm button says "lose Lv 2"; every target >= 44 px; Cancel keeps the level.
//  4. Epic Swift Charm worn: row "-5% dash cooldown", the gear total line names it, the Stats panel has "Dash cooldown cut 5%", the Dash cooldown is x0.95.
//  5. Combine hint for a robe (cannot be worn by a bruiser) + 2 heavies: "keeps the best one you can wear".
//  6. No horizontal scroll; ?stack=0: no armour level UI, no cooldown extra, a combine with the worn identical copy keeps the slot.
// Offline: blockDb + every WebSocket closed, db.attempts() === 0.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc25-realm-gear.test.js   (SHOT_DIR=dir for screenshots)
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const F = require('../shared/mm-gear-forge.js'), G = require('../shared/mm-gear.js');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1';
const SHOT = process.env.SHOT_DIR || '';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (items, eq) => ({ shards: 5000, dust: 5000, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 30, xp: 0, items, nextUid: 100, eq });
let seed = 1; const HV = G.armorId('heavy', 12);
for (; seed < 3000; seed++) { const p = F.perks({ n: 1, id: HV, r: 3, t: 12, a: seed, f: { id: 'ward', v: 2 } }); if (p && p.length === 1) break; }
const WARD = F.perks({ n: 1, id: HV, r: 3, t: 12, a: seed, f: { id: 'ward', v: 2 } })[0];
const WANDS = [{ n: 1, id: 'quickwand', r: 0 }, { n: 2, id: 'sparkwand', r: 2, t: 9, a: 7 }, { n: 3, id: 'sparkwand', r: 1 }];
const ITEMS = WANDS.concat([
  { n: 10, id: HV, r: 3, t: 12, a: seed, f: { id: 'ward', v: WARD.v } },
  { n: 11, id: G.armorId('robe', 9), r: 2, t: 9, a: 3 }, { n: 12, id: G.armorId('heavy', 9), r: 1, t: 9, a: 4 }, { n: 13, id: G.armorId('heavy', 9), r: 0, t: 9, a: 5 },
  { n: 20, id: 'swiftcharm', r: 3 },
]);
const EQ = { weapon: 1, armor: 10, charm: 20 };

async function open(browser, query, vp, items, eq) {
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
    [MM, prof([hero('h-1', 'bruiser', 30)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, realm(items || ITEMS, eq || EQ)]);
  errors.length = 0;
  await page.goto(MAZE + (query || ''));
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a._calcStats(); a.setPaused(true); a.renderBackpack(); });
  return { ctx, page, errors, db };
}
const settle = (page) => page.waitForFunction(() => !document.querySelector('#realm-bp-list button[data-arm]'), null, { timeout: 3000 }).catch(() => {});
async function tap(page, sel) {
  await settle(page); await page.waitForTimeout(450);
  await page.evaluate((s) => { const b = document.querySelector(s); if (b) b.scrollIntoView({ block: 'center' }); }, sel);
  await page.click(sel); await settle(page);
}
const forge = (page) => page.evaluate(() => {
  const box = document.getElementById('realm-bp-forge'); const fs = (e) => parseFloat(getComputedStyle(e).fontSize);
  const q = (c) => (box ? Array.from(box.querySelectorAll(c)).map((e) => ({ t: e.textContent, fs: fs(e), d: Object.assign({}, e.dataset) })) : []);
  const btns = box ? Array.from(box.querySelectorAll('button.fg')).map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent, h: r.height, w: r.width, fs: fs(b), dis: b.disabled, d: Object.assign({}, b.dataset) }; }) : [];
  const a = window.__mm.arena; const arm = a.save.items.find((x) => x.n === a.save.eq.armor); const s = a._calcStats();
  return { box: box ? box.textContent : '', lv: q('.rm-forge-lv'), def: q('.rm-forge-lvdef'), loss: q('.rm-forge-lvloss'), btns, arm: arm ? JSON.parse(JSON.stringify(arm)) : null, guard: s.guard, hp: s.maxHp, dust: a.save.dust,
    docW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth };
});

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 195, height: 422 }]) {
    const tag = `${vp.width}x${vp.height}`;
    const A = await open(browser, '', vp); const page = A.page;
    // ---- 1. combine from each of the three wand rows, the weaker Common wand worn ----
    for (const row of [1, 2, 3]) {
      await page.evaluate((w) => { const a = window.__mm.arena; const keep = a.save.items.filter((x) => !['quickwand', 'sparkwand'].includes(x.id)); a.save.items = JSON.parse(w).concat(keep); a.save.eq.weapon = 1; a.markStatsDirty(); a._calcStats(); a.renderBackpack(); }, JSON.stringify(WANDS));
      await settle(page);
      const pre = await page.evaluate((r) => { const b = document.querySelector(`#realm-bp-list li[data-uid="${r}"] button[data-combine]`); const h = document.querySelector(`#realm-bp-list [data-cb-hint="${r}"]`); return { b: b ? { t: b.textContent, aria: b.getAttribute('aria-label'), dis: b.disabled, h: b.getBoundingClientRect().height } : null, hint: h ? h.textContent : '', hfs: h ? parseFloat(getComputedStyle(h).fontSize) : 0 }; }, row);
      check(`${tag}: row #${row}: Combine button and hint: "Your equipped Common Quickfire... will be used and the Epic T9 Spark Wand takes its place"`, pre.b && !pre.b.dis && pre.b.h >= 44 && /Your equipped Common .* will be used and the Epic T9 Spark Wand takes its place\.$/.test(pre.hint) && pre.b.aria === pre.hint && pre.hfs >= 12, JSON.stringify(pre));
      await tap(page, `#realm-bp-list li[data-uid="${row}"] button[data-combine]`);
      // D econ P2: the worn wand would be spent, so the first tap asks "Sure?" (naming it) and consumes nothing
      const sure = await page.evaluate((r) => { const a = window.__mm.arena; const l = document.querySelector(`#realm-bp-list [data-cb-sure="${r}"]`); const bs = Array.from(document.querySelectorAll(`#realm-bp-list li[data-uid="${r}"] .rm-cb-yes, #realm-bp-list li[data-uid="${r}"] .rm-cb-no`)).map((b) => { const q = b.getBoundingClientRect(); return { h: q.height, w: q.width, fs: parseFloat(getComputedStyle(b).fontSize) }; });
        const all = Array.from(document.querySelectorAll(`#realm-bp-list li[data-uid="${r}"] > button`)).map((b) => b.getBoundingClientRect()).filter((q) => q.width > 0);
        const over = all.some((p, i) => all.some((q, j) => j > i && p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1));
        return { over, nb: all.length, t: l ? l.textContent : '', fs: l ? parseFloat(getComputedStyle(l).fontSize) : 0, bs, wands: a.save.items.filter((x) => /wand/.test(x.id)).length, eq: a.save.eq.weapon }; }, row);
      check(`${tag}: row #${row}: the first tap asks "Sure?" naming the equipped wand (>= 12 px, Confirm / Cancel >= 44 px) and spends nothing yet`, /^Sure\? This combine uses Common Quickfire Wand \(equipped\)/.test(sure.t) && sure.fs >= 12 && sure.bs.length === 2 && sure.bs.every((b) => b.h >= 44 && b.w >= 44 && b.fs >= 12) && sure.wands === 3 && sure.eq === 1 && !sure.over && sure.nb === 5, JSON.stringify(sure));
      if (SHOT && row === 1) await page.screenshot({ path: `${SHOT}/cyc25-gear-combine-sure-${vp.width}.jpg`, quality: 70, type: 'jpeg' });
      await tap(page, `#realm-bp-list li[data-uid="${row}"] button[data-combine-yes]`);
      await page.evaluate(() => { const a = window.__mm.arena; a.bpTab('stats'); if (!a._statsOpen()) document.getElementById('realm-bp-stats-toggle').click(); });
      const post = await page.evaluate(() => { const a = window.__mm.arena; a.markStatsDirty(); const s = a._calcStats(); const b = a._calcStats({ noGear: true }); const w = a.save.items.find((x) => x.n === a.save.eq.weapon);
        const tr = document.querySelector('#realm-bp-stats-box tr[data-stat="dmg"]'); return { w: w ? JSON.parse(JSON.stringify(w)) : null, eq: a.save.eq.weapon, wands: a.save.items.filter((x) => /wand/.test(x.id)).length, dmg: s.dmg, base: b.dmg, cell: tr ? tr.querySelector('.tt').textContent : '' }; });
      check(`${tag}: row #${row}: after the tap the weapon slot is NOT empty: the Epic T9 Spark Wand is worn (one wand left)`, post.w && post.w.id === 'sparkwand' && post.w.r === 3 && post.w.t === 9 && post.wands === 1, JSON.stringify(post));
      check(`${tag}: row #${row}: the Stats panel Damage shows the survivor's damage (above the no-gear base)`, post.dmg > post.base && post.cell === String(Math.round(post.dmg * 10) / 10), JSON.stringify(post));
      await page.evaluate(() => window.__mm.arena.bpTab('gear'));
    }
    // ---- 5. wearable hint (robe cannot be worn by a bruiser) ----
    const wh = await page.evaluate(() => { const h = document.querySelector('#realm-bp-list [data-cb-hint="13"]'); return h ? h.textContent : ''; });
    check(`${tag}: Rare robe (cannot wear) + Uncommon + Common heavy: the hint keeps the best one the hero can wear`, /keeps the best one you can wear \(Uncommon T9 /.test(wh), wh);
    // ---- 2. armour perk levels ----
    await tap(page, 'button.fg[data-forge-open="10"]');
    let u = await forge(page);
    check(`${tag}: armour forge: "Ward ... Lv 1/50 → Lv 2" and a real before -> after line (guard rises) with the cost`, u.lv.length === 1 && /^Ward \+\d+ guard · Lv 1\/50 → Lv 2: Ward \+\d+ guard$/.test(u.lv[0].t) && u.def.length === 1 && /guard [\d.]+ → [\d.]+/.test(u.def[0].t) && JSON.parse(u.def[0].d.defNext).guard > JSON.parse(u.def[0].d.def).guard && u.def[0].fs >= 12, JSON.stringify({ lv: u.lv, def: u.def }));
    const lb = u.btns.find((b) => b.d.forgeLv === '0'); const promised = u.def[0] ? JSON.parse(u.def[0].d.defNext) : null;
    check(`${tag}: a "Level up Ward → Lv 2" button >= 44 px, text >= 12 px`, lb && /Level up Ward → Lv 2 · /.test(lb.t) && lb.h >= 44 && lb.w >= 44 && lb.fs >= 12 && !lb.dis, JSON.stringify(lb));
    const d0 = u.dust;
    await tap(page, 'button.fg[data-forge-lv="0"]'); await tap(page, 'button.fg[data-forge-yes="level"]');
    u = await forge(page);
    check(`${tag}: Confirm: charged the shown cost, armour f.l = 2, still worn, guard = the shown after`, u.arm && u.arm.f.id === 'ward' && u.arm.f.l === 2 && d0 - u.dust === Number(lb.d.dust) && Math.round(u.guard * 10) / 10 === promised.guard, JSON.stringify({ arm: u.arm, d: d0 - u.dust, guard: u.guard, promised }));
    // ---- 3. replace warns about the lost level ----
    await tap(page, 'button.fg[data-forge-rep="0"]');
    u = await forge(page);
    check(`${tag}: Replace list: the warning names Lv 2 and the spent cost, >= 12 px`, u.loss.length === 1 && /^⚠ This loses Ward \+\d+ guard Lv 2: the new perk starts at Lv 1 and the 1 level \([\d.K]+ dust \+ [\d.K]+ 💎 spent\) is not refunded\.$/.test(u.loss[0].t) && u.loss[0].fs >= 12, JSON.stringify(u.loss));
    const pick = u.btns.find((b) => b.d.forgeRepPick && !b.dis);
    await tap(page, `button.fg[data-forge-rep-pick="${pick.d.forgeRepPick}"]`);
    u = await forge(page);
    const yes = u.btns.find((b) => b.d.forgeYes === 'reforge');
    check(`${tag}: Replace confirm: the warning again, the confirm button says "lose Lv 2", every target >= 44 px`, u.loss.length === 1 && yes && /lose Lv 2$/.test(yes.t) && u.btns.every((b) => b.h >= 44 && b.w >= 44 && b.fs >= 12) && /Replace the forged Ward \+\d+ guard \(Lv 2\) with/.test(u.box), JSON.stringify({ loss: u.loss, b: u.btns.map((b) => [b.t, b.h, b.w, b.fs]) }));
    if (SHOT) { await page.evaluate(() => document.getElementById('realm-bp-forge').scrollIntoView({ block: 'start' })); await page.screenshot({ path: `${SHOT}/cyc25-gear-replace-${vp.width}.jpg`, quality: 70, type: 'jpeg' }); }
    await tap(page, 'button.fg[data-forge-no="1"]');
    u = await forge(page);
    check(`${tag}: Cancel keeps the level; no horizontal scroll`, u.arm.f.l === 2 && u.docW <= u.vw, JSON.stringify({ f: u.arm.f, docW: u.docW, vw: u.vw }));
    // ---- 4. Epic Swift Charm ----
    const sc = await page.evaluate(() => { const a = window.__mm.arena; a.bpTab('stats'); if (!a._statsOpen()) document.getElementById('realm-bp-stats-toggle').click(); a.renderBackpack();
      const row = document.querySelector('#realm-bp-list li[data-uid="20"] .st'); const tot = document.getElementById('realm-bp-gear-total'); const tr = document.querySelector('#realm-bp-stats-box tr[data-stat="dashCd"]');
      const dash = [0, 1, 2, 3].map((i) => a._ab(i)).find((x) => x && x.id === 'dash'); const cd = a._abCd(dash); const c = a.save.eq.charm; delete a.save.eq.charm; const cd0 = a._abCd(dash); a.save.eq.charm = c;
      return { row: row ? row.textContent : '', tot: tot ? tot.textContent : '', totFs: tot ? parseFloat(getComputedStyle(tot).fontSize) : 0, tr: tr ? tr.textContent : '', cd, cd0 }; });
    check(`${tag}: Epic Swift Charm: row, gear total and Stats panel name the dash cooldown cut, the Dash cooldown is x0.95`, /Epic: \+0\.05 s safe time, -5% dash cooldown/.test(sc.row) && /Epic: Swift Charm: \+0\.05 s safe time, -5% dash cooldown/.test(sc.tot) && sc.totFs >= 12 && /Dash cooldown cut.*5%/.test(sc.tr) && Math.abs(sc.cd - sc.cd0 * 0.95) < 1e-9, JSON.stringify(sc));
    if (SHOT) await page.screenshot({ path: `${SHOT}/cyc25-gear-stats-${vp.width}.jpg`, quality: 70, type: 'jpeg' });
    check(`${tag}: no DB traffic (db.attempts() === 0)`, A.db.attempts() === 0, JSON.stringify({ http: A.db.http, ws: A.db.ws }));
    errs.push(...A.errors); await A.ctx.close();
  }
  // ---- 6. ?stack=0 ----
  { const OFF = [{ n: 1, id: 'sparkwand', r: 0 }, { n: 2, id: 'sparkwand', r: 0 }, { n: 3, id: 'sparkwand', r: 0 }, { n: 10, id: HV, r: 3, t: 12, a: seed, f: { id: 'ward', v: WARD.v, l: 4 } }, { n: 20, id: 'swiftcharm', r: 3 }];
    const B = await open(browser, '&stack=0', { width: 390, height: 844 }, OFF, { weapon: 2, armor: 10, charm: 20 });
    await tap(B.page, 'button.fg[data-forge-open="10"]');
    const u = await forge(B.page);
    const o = await B.page.evaluate(() => { const a = window.__mm.arena; const dash = [0, 1, 2, 3].map((i) => a._ab(i)).find((x) => x && x.id === 'dash'); const row = document.querySelector('#realm-bp-list li[data-uid="20"] .st'); return { cd: a._abCd(dash), base: dash.cd, row: row ? row.textContent : '', lvo: a.forgeLevelOptions(10) }; });
    check('?stack=0: no armour level UI (stored Lv 4 kept in the save), no Epic / cooldown text, Dash cooldown unchanged', u.lv.length === 0 && u.def.length === 0 && !/Lv \d+\/50/.test(u.box) && u.arm.f.l === 4 && o.lvo === null && !/Epic/.test(o.row) && !/dash cooldown/.test(o.row), JSON.stringify({ u: u.box, o }));
    await tap(B.page, '#realm-bp-list li[data-uid="3"] button[data-combine]');
    const w = await B.page.evaluate(() => { const a = window.__mm.arena; const w = a.save.items.find((x) => x.n === a.save.eq.weapon); return w ? JSON.parse(JSON.stringify(w)) : null; });
    check('?stack=0: combining 3 identical wands from an unworn row keeps the weapon slot (the worn copy survives)', w && w.id === 'sparkwand' && w.r === 1, JSON.stringify(w));
    check('?stack=0: no DB traffic', B.db.attempts() === 0);
    errs.push(...B.errors); await B.ctx.close(); }
  check('no page or console errors', errs.length === 0, errs.join(' | '));
  await browser.close();
  done();
})();
